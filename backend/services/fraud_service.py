from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import get_db
from models import Batch, FraudAlert, LabReport, QRCodeTag
from schemas import AlertSeverity, FraudAlertRead, QRCodeTagRead

router = APIRouter(prefix="/api", tags=["fraud-and-alerts"])


def _to_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def create_alert(
    db: Session,
    severity: AlertSeverity,
    alert_type: str,
    message: str,
    batch_code: Optional[str] = None,
    commit: bool = False,
) -> FraudAlert:
    """Create and persist a FraudAlert record."""
    alert = FraudAlert(
        severity=severity,
        alert_type=alert_type,
        batch_code=batch_code,
        message=message,
        resolved=False,
        created_at=datetime.now(timezone.utc),
    )
    db.add(alert)
    if commit:
        db.commit()
        db.refresh(alert)
    else:
        db.flush()
    return alert


def check_duplicate_batch(db: Session, batch_code: str) -> Optional[FraudAlert]:
    """Flag duplicate batch_code attempts."""
    existing = db.query(Batch).filter(Batch.batch_code == batch_code).first()
    if existing:
        return create_alert(
            db,
            severity="high",
            alert_type="DUPLICATE_BATCH_CODE",
            batch_code=batch_code,
            message=f"Duplicate batch code attempt detected for '{batch_code}'.",
        )
    return None


def check_mass_balance(
    db: Session,
    batch_code: str,
    input_weight_sum: float,
    output_weight_kg: float,
) -> Optional[FraudAlert]:
    """Flag if blended/output weight exceeds the sum of input weights."""
    if output_weight_kg > input_weight_sum + 1e-6:
        excess = round(output_weight_kg - input_weight_sum, 3)
        return create_alert(
            db,
            severity="high",
            alert_type="MASS_BALANCE_VIOLATION",
            batch_code=batch_code,
            message=(
                f"Mass-balance violation on batch '{batch_code}': output "
                f"{output_weight_kg:.2f} kg exceeds input sum "
                f"{input_weight_sum:.2f} kg by {excess:.2f} kg."
            ),
        )
    return None


def check_timestamp_conflict(
    db: Session,
    batch_code: str,
    harvest_date: datetime,
    processing_date: Optional[datetime],
) -> Optional[FraudAlert]:
    """Flag if processing_date occurs before harvest_date."""
    if processing_date is None:
        return None
    if _to_utc(processing_date) < _to_utc(harvest_date):
        return create_alert(
            db,
            severity="high",
            alert_type="TIMESTAMP_CONFLICT",
            batch_code=batch_code,
            message=(
                f"Timestamp conflict on batch '{batch_code}': processing date "
                f"({_to_utc(processing_date).isoformat()}) precedes harvest date "
                f"({_to_utc(harvest_date).isoformat()})."
            ),
        )
    return None


def check_missing_lab_verification(
    db: Session,
    batch_code: str,
    target_stage: str,
) -> Optional[FraudAlert]:
    """Flag attempts to bottle or sell a batch without a verified LabReport."""
    verified_report = (
        db.query(LabReport)
        .filter(
            LabReport.batch_code == batch_code,
            LabReport.verified_status == "verified",
        )
        .first()
    )
    if verified_report is None:
        # Also allow blended batches whose every parent batch has a verified report
        batch = db.query(Batch).filter(Batch.batch_code == batch_code).first()
        parents = batch.parent_batch_ids if batch and batch.parent_batch_ids else []
        if parents:
            all_parents_verified = all(
                db.query(LabReport)
                .filter(
                    LabReport.batch_code == p.get("batch_code"),
                    LabReport.verified_status == "verified",
                )
                .first()
                is not None
                for p in parents
            )
            if all_parents_verified:
                return None

        return create_alert(
            db,
            severity="high",
            alert_type="MISSING_LAB_VERIFICATION",
            batch_code=batch_code,
            message=(
                f"Missing supply-chain hop: attempted to move batch '{batch_code}' "
                f"to '{target_stage}' without a verified lab report."
            ),
        )
    return None


class QRScanRequest(BaseModel):
    city: str


class QRScanResponse(BaseModel):
    qr_tag: QRCodeTagRead
    cloned_detected: bool
    alert: Optional[FraudAlertRead] = None


@router.post("/qr/{qr_token}/scan", response_model=QRScanResponse)
def scan_qr_code(
    qr_token: str,
    payload: QRScanRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Record a consumer QR scan and detect cloned tags across distant cities."""
    tag = db.query(QRCodeTag).filter(QRCodeTag.qr_token == qr_token).first()
    if tag is None:
        raise HTTPException(status_code=404, detail=f"QR token '{qr_token}' not found.")

    city = payload.city.strip()
    if not city:
        raise HTTPException(status_code=400, detail="Scan city must not be empty.")

    now = datetime.now(timezone.utc)
    cloned_detected = False
    alert: Optional[FraudAlert] = None

    if tag.last_scan_city and tag.last_scan_at:
        prev_time = _to_utc(tag.last_scan_at)
        time_diff = now - prev_time
        if (
            tag.last_scan_city.strip().lower() != city.lower()
            and time_diff <= timedelta(minutes=15)
        ):
            cloned_detected = True
            tag.status = "cloned_alert"
            minutes_ago = max(0.0, round(time_diff.total_seconds() / 60.0, 1))
            alert = create_alert(
                db,
                severity="high",
                alert_type="CLONED_QR_ALERT",
                batch_code=tag.batch_code,
                message=(
                    f"Possible cloned QR tag '{qr_token}': scanned in '{city}' "
                    f"only {minutes_ago} min after scan in '{tag.last_scan_city}'."
                ),
            )

    tag.scan_count += 1
    tag.last_scan_city = city
    tag.last_scan_at = now
    db.commit()
    db.refresh(tag)
    if alert is not None:
        db.refresh(alert)

    return {
        "qr_tag": tag,
        "cloned_detected": cloned_detected,
        "alert": alert,
    }


@router.get("/alerts", response_model=list[FraudAlertRead])
def list_alerts(
    severity: Optional[AlertSeverity] = Query(default=None),
    resolved: Optional[bool] = Query(default=None),
    db: Session = Depends(get_db),
) -> list[FraudAlert]:
    query = db.query(FraudAlert)
    if severity is not None:
        query = query.filter(FraudAlert.severity == severity)
    if resolved is not None:
        query = query.filter(FraudAlert.resolved == resolved)
    return query.order_by(FraudAlert.created_at.desc(), FraudAlert.id.desc()).all()


@router.post("/alerts/resolve/{alert_id}", response_model=FraudAlertRead)
def resolve_alert(alert_id: int, db: Session = Depends(get_db)) -> FraudAlert:
    alert = db.query(FraudAlert).filter(FraudAlert.id == alert_id).first()
    if alert is None:
        raise HTTPException(status_code=404, detail=f"Alert {alert_id} not found.")
    alert.resolved = True
    db.commit()
    db.refresh(alert)
    return alert
