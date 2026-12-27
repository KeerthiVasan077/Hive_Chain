import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

import ledger_service
from database import get_db
from models import Batch, FraudAlert, QRCodeTag
from schemas import BatchRead, FraudAlertRead, ParentBatchContribution, QRCodeTagRead
from services.fraud_service import (
    check_duplicate_batch,
    check_mass_balance,
    check_missing_lab_verification,
    check_timestamp_conflict,
)

router = APIRouter(prefix="/api/batches", tags=["lineage"])


class BlendRequest(BaseModel):
    inputs: list[ParentBatchContribution] = Field(min_length=1)
    batch_code: str
    output_weight_kg: float = Field(gt=0)
    processing_date: datetime
    owner_id: int
    floral_source: str = "Multi-Floral Blend"


class SplitRequest(BaseModel):
    batch_code: str
    jar_count: int = Field(ge=1, le=500)
    jar_weight_g: float = Field(default=500.0, gt=0)
    token_prefix: Optional[str] = None


@router.get("", response_model=list[BatchRead])
def list_batches(db: Session = Depends(get_db)) -> list[Batch]:
    return db.query(Batch).order_by(Batch.id.asc()).all()


@router.post("/blend")
def blend_batches(
    payload: BlendRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Blend multiple input batches into a new batch with mass-balance verification."""
    # Check duplicate batch code first (persist alert for demo visibility)
    dup_alert = check_duplicate_batch(db, payload.batch_code)
    if dup_alert is not None:
        db.commit()
        db.refresh(dup_alert)
        raise HTTPException(
            status_code=409,
            detail={
                "error": f"Batch '{payload.batch_code}' already exists.",
                "alert": FraudAlertRead.model_validate(dup_alert).model_dump(mode="json"),
            },
        )

    input_sum_kg = round(sum(item.weight_kg for item in payload.inputs), 3)
    alerts: list[FraudAlert] = []

    # Validate parent batches & find earliest harvest date for timestamp check
    harvest_dates: list[datetime] = []
    for item in payload.inputs:
        parent = db.query(Batch).filter(Batch.batch_code == item.batch_code).first()
        if parent is not None:
            harvest_dates.append(parent.harvest_date)

    earliest_harvest = min(harvest_dates) if harvest_dates else datetime.now(timezone.utc)

    # Create batch record first so FraudAlert FK on batch_code is always satisfied
    batch = Batch(
        batch_code=payload.batch_code,
        owner_id=payload.owner_id,
        stage="blended",
        quantity_kg=payload.output_weight_kg,
        floral_source=payload.floral_source,
        parent_batch_ids=[item.model_dump() for item in payload.inputs],
        harvest_date=earliest_harvest,
        processing_date=payload.processing_date,
        status="active",
    )
    db.add(batch)
    db.flush()

    # Mass-balance check: flag batch but still record attempt for real-time demo
    mb_alert = check_mass_balance(
        db, payload.batch_code, input_sum_kg, payload.output_weight_kg
    )
    if mb_alert is not None:
        batch.status = "flagged"
        alerts.append(mb_alert)

    # Timestamp conflict check
    ts_alert = check_timestamp_conflict(
        db, payload.batch_code, earliest_harvest, payload.processing_date
    )
    if ts_alert is not None:
        batch.status = "flagged"
        alerts.append(ts_alert)

    block = ledger_service.append_event(
        db,
        event_type="BATCH_BLENDED",
        payload={
            "batch_code": batch.batch_code,
            "owner_id": batch.owner_id,
            "input_sum_kg": input_sum_kg,
            "output_weight_kg": batch.quantity_kg,
            "parent_batch_ids": batch.parent_batch_ids,
            "status": batch.status,
        },
        commit=False,
    )

    db.commit()
    db.refresh(batch)
    for a in alerts:
        db.refresh(a)

    return {
        "batch": BatchRead.model_validate(batch).model_dump(mode="json"),
        "mass_balance": {
            "input_sum_kg": input_sum_kg,
            "output_weight_kg": payload.output_weight_kg,
            "valid": mb_alert is None,
        },
        "alerts": [FraudAlertRead.model_validate(a).model_dump(mode="json") for a in alerts],
        "ledger_block_index": block.index,
    }


@router.post("/split")
def split_batch(
    payload: SplitRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Split a batch into N serialized QRCodeTag jars and record on the ledger."""
    batch = db.query(Batch).filter(Batch.batch_code == payload.batch_code).first()
    if batch is None:
        raise HTTPException(
            status_code=404, detail=f"Batch '{payload.batch_code}' not found."
        )

    alerts: list[FraudAlert] = []
    lab_alert = check_missing_lab_verification(db, batch.batch_code, "bottled")
    if lab_alert is not None:
        batch.status = "flagged"
        alerts.append(lab_alert)
    else:
        batch.stage = "bottled"

    prefix = (payload.token_prefix or f"HC-QR-{batch.batch_code}").upper()
    short_uid = uuid.uuid4().hex[:6].upper()
    created_tags: list[QRCodeTag] = []

    for idx in range(1, payload.jar_count + 1):
        token = f"{prefix}-{short_uid}-{idx:03d}"
        tag = QRCodeTag(
            qr_token=token,
            batch_code=batch.batch_code,
            jar_weight_g=payload.jar_weight_g,
            scan_count=0,
            status="valid",
        )
        db.add(tag)
        created_tags.append(tag)

    db.flush()

    block = ledger_service.append_event(
        db,
        event_type="BATCH_SPLIT",
        payload={
            "batch_code": batch.batch_code,
            "jar_count": payload.jar_count,
            "jar_weight_g": payload.jar_weight_g,
            "qr_tokens": [t.qr_token for t in created_tags],
        },
        commit=False,
    )

    db.commit()
    for t in created_tags:
        db.refresh(t)
    for a in alerts:
        db.refresh(a)

    return {
        "batch_code": batch.batch_code,
        "jar_count": len(created_tags),
        "jar_weight_g": payload.jar_weight_g,
        "qr_codes": [QRCodeTagRead.model_validate(t).model_dump(mode="json") for t in created_tags],
        "alerts": [FraudAlertRead.model_validate(a).model_dump(mode="json") for a in alerts],
        "ledger_block_index": block.index,
    }


@router.get("/{batch_code}/lineage")
def get_batch_lineage(
    batch_code: str,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return React Flow-ready nodes and edges tracing upstream parents and downstream jars."""
    all_batches = db.query(Batch).all()
    batch_map: dict[str, Batch] = {b.batch_code: b for b in all_batches}

    if batch_code not in batch_map:
        raise HTTPException(
            status_code=404, detail=f"Batch '{batch_code}' not found."
        )

    visited_batches: set[str] = set()
    depths: dict[str, int] = {}
    edge_records: list[tuple[str, str, str]] = []
    seen_edges: set[tuple[str, str]] = set()

    def walk_upstream(code: str, depth: int) -> None:
        if code in visited_batches:
            depths[code] = min(depths[code], depth)
            return
        visited_batches.add(code)
        depths[code] = depth
        batch = batch_map.get(code)
        if batch is None:
            return
        for p in batch.parent_batch_ids or []:
            p_code = p.get("batch_code")
            w_kg = p.get("weight_kg", 0)
            if p_code:
                edge_key = (p_code, code)
                if edge_key not in seen_edges:
                    seen_edges.add(edge_key)
                    edge_records.append((p_code, code, f"{w_kg} kg"))
                walk_upstream(p_code, depth - 1)

    def walk_downstream(code: str, depth: int) -> None:
        for candidate in all_batches:
            for p in candidate.parent_batch_ids or []:
                if p.get("batch_code") == code:
                    w_kg = p.get("weight_kg", 0)
                    edge_key = (code, candidate.batch_code)
                    if edge_key not in seen_edges:
                        seen_edges.add(edge_key)
                        edge_records.append((code, candidate.batch_code, f"{w_kg} kg"))
                    if candidate.batch_code not in visited_batches:
                        visited_batches.add(candidate.batch_code)
                        depths[candidate.batch_code] = depth + 1
                        walk_downstream(candidate.batch_code, depth + 1)

    walk_upstream(batch_code, 0)
    walk_downstream(batch_code, 0)

    # Normalize depths so leftmost layer starts at 0
    min_depth = min(depths.values()) if depths else 0
    layer_groups: dict[int, list[str]] = {}
    for code, d in depths.items():
        norm_d = d - min_depth
        layer_groups.setdefault(norm_d, []).append(code)

    nodes: list[dict[str, Any]] = []
    edges: list[dict[str, Any]] = []

    for layer, codes in sorted(layer_groups.items()):
        for row, code in enumerate(sorted(codes)):
            b = batch_map.get(code)
            nodes.append(
                {
                    "id": f"batch-{code}",
                    "type": "default",
                    "position": {"x": layer * 280, "y": row * 120},
                    "data": {
                        "label": f"{code} ({b.quantity_kg} kg)" if b else code,
                        "node_type": "batch",
                        "batch_code": code,
                        "stage": b.stage if b else "unknown",
                        "quantity_kg": b.quantity_kg if b else 0,
                        "floral_source": b.floral_source if b else "Unknown",
                        "status": b.status if b else "unknown",
                        "is_focus": code == batch_code,
                    },
                }
            )

    for src, tgt, label in edge_records:
        edges.append(
            {
                "id": f"e-{src}-{tgt}",
                "source": f"batch-{src}",
                "target": f"batch-{tgt}",
                "label": label,
                "animated": True,
            }
        )

    # Attach downstream serialized QR jars
    qr_tags = (
        db.query(QRCodeTag)
        .filter(QRCodeTag.batch_code.in_(list(visited_batches)))
        .order_by(QRCodeTag.id.asc())
        .all()
    )
    jar_layer = (max(layer_groups.keys()) + 1) if layer_groups else 1
    for idx, tag in enumerate(qr_tags):
        node_id = f"qr-{tag.qr_token}"
        nodes.append(
            {
                "id": node_id,
                "type": "output",
                "position": {"x": jar_layer * 280, "y": idx * 90},
                "data": {
                    "label": f"{tag.qr_token} ({tag.jar_weight_g:.0f} g)",
                    "node_type": "qr_jar",
                    "qr_token": tag.qr_token,
                    "batch_code": tag.batch_code,
                    "jar_weight_g": tag.jar_weight_g,
                    "scan_count": tag.scan_count,
                    "status": tag.status,
                },
            }
        )
        edges.append(
            {
                "id": f"e-{tag.batch_code}-{tag.qr_token}",
                "source": f"batch-{tag.batch_code}",
                "target": node_id,
                "label": f"{tag.jar_weight_g:.0f} g",
                "animated": False,
            }
        )

    return {"nodes": nodes, "edges": edges}
