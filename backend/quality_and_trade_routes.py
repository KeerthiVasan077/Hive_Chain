import hashlib
import json
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

import ledger_service
from database import get_db
from models import (
    Batch,
    FraudAlert,
    Hive,
    LabReport,
    LedgerBlock,
    QRCodeTag,
    Transaction,
    User,
)
from schemas import (
    FraudAlertRead,
    LabReportRead,
    PaymentStatus,
    TransactionRead,
)
from services.fraud_service import check_missing_lab_verification, create_alert

router = APIRouter(prefix="/api", tags=["quality-trade-passport"])


class LabReportSubmit(BaseModel):
    batch_code: str
    lab_id: int
    moisture_pct: float
    hmf_level: float
    c4_sugar_pct: float
    pollen_origin: str
    document_content: Optional[str] = None
    tested_at: Optional[datetime] = None


class TransactionSubmit(BaseModel):
    batch_code: str
    seller_id: int
    buyer_id: int
    quantity_kg: float = Field(gt=0)
    unit_price_inr: float = Field(gt=0)
    total_amount_inr: Optional[float] = Field(default=None, gt=0)
    market_benchmark_inr: float = Field(gt=0)
    payment_status: PaymentStatus = "ESCROW"


@router.get("/lab-reports", response_model=list[LabReportRead])
def list_lab_reports(db: Session = Depends(get_db)) -> list[LabReport]:
    """List all lab reports ordered by most recent test date."""
    return db.query(LabReport).order_by(LabReport.tested_at.desc(), LabReport.id.desc()).all()


@router.post("/lab-reports")
def submit_lab_report(
    payload: LabReportSubmit,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Save lab metrics, auto-verify thresholds, compute SHA-256 hash, and log to ledger."""
    batch = db.query(Batch).filter(Batch.batch_code == payload.batch_code).first()
    if batch is None:
        raise HTTPException(
            status_code=404, detail=f"Batch '{payload.batch_code}' not found."
        )

    is_pure = (
        payload.moisture_pct <= 20.0
        and payload.c4_sugar_pct <= 7.0
        and payload.hmf_level <= 40.0
    )
    verified_status = "verified" if is_pure else "flagged"
    tested_at = payload.tested_at or datetime.now(timezone.utc)

    hash_source = json.dumps(
        {
            "batch_code": payload.batch_code,
            "lab_id": payload.lab_id,
            "moisture_pct": payload.moisture_pct,
            "hmf_level": payload.hmf_level,
            "c4_sugar_pct": payload.c4_sugar_pct,
            "pollen_origin": payload.pollen_origin,
            "document_content": payload.document_content or "",
            "tested_at": tested_at.isoformat(),
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    document_hash = hashlib.sha256(hash_source.encode("utf-8")).hexdigest()

    report = LabReport(
        batch_code=payload.batch_code,
        lab_id=payload.lab_id,
        moisture_pct=payload.moisture_pct,
        hmf_level=payload.hmf_level,
        c4_sugar_pct=payload.c4_sugar_pct,
        pollen_origin=payload.pollen_origin,
        document_hash=document_hash,
        verified_status=verified_status,
        tested_at=tested_at,
    )
    db.add(report)
    db.flush()

    alert: Optional[FraudAlert] = None
    if verified_status == "flagged":
        batch.status = "flagged"
        alert = create_alert(
            db,
            severity="high",
            alert_type="LAB_QUALITY_FLAGGED",
            batch_code=batch.batch_code,
            message=(
                f"Lab report flagged for batch '{batch.batch_code}' "
                f"(moisture={payload.moisture_pct}%, c4_sugar={payload.c4_sugar_pct}%, "
                f"hmf={payload.hmf_level})."
            ),
        )
    elif batch.stage == "harvested":
        batch.stage = "lab_tested"

    block = ledger_service.append_event(
        db,
        event_type="LAB_REPORT_ATTACHED",
        payload={
            "report_id": report.id,
            "batch_code": report.batch_code,
            "lab_id": report.lab_id,
            "moisture_pct": report.moisture_pct,
            "hmf_level": report.hmf_level,
            "c4_sugar_pct": report.c4_sugar_pct,
            "document_hash": report.document_hash,
            "verified_status": report.verified_status,
        },
        timestamp=tested_at.isoformat(),
        commit=False,
    )

    db.commit()
    db.refresh(report)
    if alert is not None:
        db.refresh(alert)

    return {
        "lab_report": LabReportRead.model_validate(report).model_dump(mode="json"),
        "ledger_block_index": block.index,
        "alert": (
            FraudAlertRead.model_validate(alert).model_dump(mode="json")
            if alert
            else None
        ),
    }


def _enrich_transaction(tx: Transaction, user_map: dict[int, User]) -> dict[str, Any]:
    seller = user_map.get(tx.seller_id)
    buyer = user_map.get(tx.buyer_id)
    diff_inr = round(tx.unit_price_inr - tx.market_benchmark_inr, 2)
    diff_pct = (
        round((diff_inr / tx.market_benchmark_inr) * 100.0, 2)
        if tx.market_benchmark_inr > 0
        else 0.0
    )
    if diff_inr > 0:
        fairness = "above_benchmark"
    elif diff_inr < 0:
        fairness = "below_benchmark"
    else:
        fairness = "at_benchmark"

    data = TransactionRead.model_validate(tx).model_dump(mode="json")
    data.update(
        {
            "seller_name": seller.name if seller else f"User #{tx.seller_id}",
            "buyer_name": buyer.name if buyer else f"User #{tx.buyer_id}",
            "price_diff_inr": diff_inr,
            "price_diff_pct": diff_pct,
            "benchmark_comparison": fairness,
        }
    )
    return data


@router.get("/transactions")
def list_transactions(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    """Return fair-price transparency log with benchmark price comparison."""
    users = db.query(User).all()
    user_map = {u.id: u for u in users}
    txs = db.query(Transaction).order_by(Transaction.created_at.desc()).all()
    return [_enrich_transaction(tx, user_map) for tx in txs]


@router.post("/transactions")
def create_transaction(
    payload: TransactionSubmit,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Create a trade transaction, check lab compliance, and log to the ledger."""
    batch = db.query(Batch).filter(Batch.batch_code == payload.batch_code).first()
    if batch is None:
        raise HTTPException(
            status_code=404, detail=f"Batch '{payload.batch_code}' not found."
        )

    alerts: list[FraudAlert] = []
    lab_alert = check_missing_lab_verification(db, batch.batch_code, "sold")
    if lab_alert is not None:
        batch.status = "flagged"
        alerts.append(lab_alert)

    total_amount_inr = (
        payload.total_amount_inr
        if payload.total_amount_inr is not None
        else round(payload.quantity_kg * payload.unit_price_inr, 2)
    )

    tx = Transaction(
        batch_code=payload.batch_code,
        seller_id=payload.seller_id,
        buyer_id=payload.buyer_id,
        quantity_kg=payload.quantity_kg,
        unit_price_inr=payload.unit_price_inr,
        total_amount_inr=total_amount_inr,
        market_benchmark_inr=payload.market_benchmark_inr,
        payment_status=payload.payment_status,
        created_at=datetime.now(timezone.utc),
    )
    db.add(tx)
    db.flush()

    block = ledger_service.append_event(
        db,
        event_type="TRANSACTION_CREATED",
        payload={
            "transaction_id": tx.id,
            "batch_code": tx.batch_code,
            "seller_id": tx.seller_id,
            "buyer_id": tx.buyer_id,
            "quantity_kg": tx.quantity_kg,
            "unit_price_inr": tx.unit_price_inr,
            "total_amount_inr": tx.total_amount_inr,
            "market_benchmark_inr": tx.market_benchmark_inr,
            "payment_status": tx.payment_status,
        },
        commit=False,
    )

    db.commit()
    db.refresh(tx)
    for a in alerts:
        db.refresh(a)

    users = db.query(User).all()
    user_map = {u.id: u for u in users}
    return {
        "transaction": _enrich_transaction(tx, user_map),
        "ledger_block_index": block.index,
        "alerts": [FraudAlertRead.model_validate(a).model_dump(mode="json") for a in alerts],
    }


@router.get("/passport/{qr_token}")
def get_consumer_passport(
    qr_token: str,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Public consumer passport with jar details, lab reports, apiaries, and ledger proof."""
    tag = db.query(QRCodeTag).filter(QRCodeTag.qr_token == qr_token).first()
    if tag is None:
        raise HTTPException(status_code=404, detail=f"QR token '{qr_token}' not found.")

    batch = db.query(Batch).filter(Batch.batch_code == tag.batch_code).first()
    if batch is None:
        raise HTTPException(
            status_code=404, detail=f"Linked batch '{tag.batch_code}' not found."
        )

    # Collect target batch and all upstream parent batches
    all_batches = {b.batch_code: b for b in db.query(Batch).all()}
    lineage_batches: list[Batch] = []
    visited: set[str] = set()

    def collect_upstream(code: str) -> None:
        if code in visited or code not in all_batches:
            return
        visited.add(code)
        current = all_batches[code]
        lineage_batches.append(current)
        for p in current.parent_batch_ids or []:
            p_code = p.get("batch_code")
            if p_code:
                collect_upstream(p_code)

    collect_upstream(batch.batch_code)
    batch_codes = list(visited)

    # Linked lab reports across the jar's batch and upstream source batches
    lab_reports = (
        db.query(LabReport)
        .filter(LabReport.batch_code.in_(batch_codes))
        .order_by(LabReport.tested_at.desc())
        .all()
    )

    # Upstream beekeepers and apiaries
    owner_ids = {b.owner_id for b in lineage_batches}
    owners = db.query(User).filter(User.id.in_(owner_ids)).all()
    owner_map = {u.id: u for u in owners}

    beekeeper_ids = [u.id for u in owners if u.role == "beekeeper"]
    hives = (
        db.query(Hive).filter(Hive.beekeeper_id.in_(beekeeper_ids)).all()
        if beekeeper_ids
        else []
    )

    apiaries = [
        {
            "hive_id": h.id,
            "hive_name": h.name,
            "location": h.location,
            "gps_lat": h.gps_lat,
            "gps_lng": h.gps_lng,
            "status": h.status,
            "beekeeper_name": owner_map[h.beekeeper_id].name
            if h.beekeeper_id in owner_map
            else None,
        }
        for h in hives
    ]

    ledger_proof = ledger_service.verify_chain(db)
    related_blocks = [
        {
            "index": blk.index,
            "event_type": blk.event_type,
            "current_hash": blk.current_hash,
            "prev_hash": blk.prev_hash,
            "created_at": blk.created_at,
        }
        for blk in db.query(LedgerBlock).order_by(LedgerBlock.index.asc()).all()
        if any(f'"{code}"' in blk.payload_json for code in batch_codes)
        or qr_token in blk.payload_json
    ]

    return {
        "jar": {
            "qr_token": tag.qr_token,
            "batch_code": tag.batch_code,
            "jar_weight_g": tag.jar_weight_g,
            "scan_count": tag.scan_count,
            "last_scan_city": tag.last_scan_city,
            "last_scan_at": tag.last_scan_at.isoformat() if tag.last_scan_at else None,
            "status": tag.status,
        },
        "batch": {
            "batch_code": batch.batch_code,
            "stage": batch.stage,
            "quantity_kg": batch.quantity_kg,
            "floral_source": batch.floral_source,
            "harvest_date": batch.harvest_date.isoformat(),
            "processing_date": batch.processing_date.isoformat()
            if batch.processing_date
            else None,
            "status": batch.status,
            "parent_batch_ids": batch.parent_batch_ids,
        },
        "upstream_beekeepers": [
            {"id": u.id, "name": u.name, "role": u.role} for u in owners
        ],
        "apiaries": apiaries,
        "lab_reports": [
            LabReportRead.model_validate(lr).model_dump(mode="json")
            for lr in lab_reports
        ],
        "ledger_proof": {
            **ledger_proof,
            "related_blocks": related_blocks,
        },
    }
