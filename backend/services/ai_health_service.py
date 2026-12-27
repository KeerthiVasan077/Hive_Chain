from datetime import datetime, timedelta, timezone
from typing import Any

import numpy as np
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
from models import Hive, SensorReading
from schemas import SensorReadingRead
from services.fraud_service import create_alert

try:
    from sklearn.ensemble import IsolationForest  # type: ignore[import-untyped]
except ImportError:  # pragma: no cover - optional dependency fallback
    IsolationForest = None

router = APIRouter(prefix="/api/hives", tags=["ai-hive-health"])


def _to_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _rolling_z_score(values: np.ndarray) -> float:
    """Compute Z-score of the latest value against preceding readings."""
    if len(values) < 3:
        return 0.0
    history = values[:-1]
    std = float(np.std(history))
    if std < 1e-6:
        return 0.0
    mean = float(np.mean(history))
    return round((float(values[-1]) - mean) / std, 2)


def _isolation_anomaly_check(feature_matrix: np.ndarray) -> tuple[bool, str]:
    """Run IsolationForest when available and enough samples exist, else robust fallback."""
    n_samples = feature_matrix.shape[0]
    if n_samples < 5:
        return False, "insufficient_data"

    if IsolationForest is not None and n_samples >= 8:
        model = IsolationForest(
            n_estimators=100,
            contamination=0.1,
            random_state=42,
        )
        preds = model.fit_predict(feature_matrix)
        return bool(preds[-1] == -1), "isolation_forest"

    # Pure-NumPy fallback: compare latest point distance to historical distribution
    history = feature_matrix[:-1]
    latest = feature_matrix[-1]
    means = np.mean(history, axis=0)
    stds = np.where(np.std(history, axis=0) < 1e-6, 1.0, np.std(history, axis=0))
    z_norm = float(np.linalg.norm((latest - means) / stds))
    return z_norm > 3.5, "numpy_z_norm_fallback"


def analyze_hive_health(db: Session, hive: Hive) -> dict[str, Any]:
    """Compute AI health score, anomaly flags, status, and recommendations for a hive."""
    readings = (
        db.query(SensorReading)
        .filter(SensorReading.hive_id == hive.id)
        .order_by(SensorReading.recorded_at.asc())
        .all()
    )

    if not readings:
        return {
            "id": hive.id,
            "beekeeper_id": hive.beekeeper_id,
            "name": hive.name,
            "location": hive.location,
            "gps_lat": hive.gps_lat,
            "gps_lng": hive.gps_lng,
            "health_score": 100,
            "status": hive.status,
            "anomalies": [],
            "recommendations": ["No sensor readings recorded yet. Awaiting telemetry."],
            "reading_count": 0,
            "latest_reading": None,
            "z_scores": {},
            "model_used": "none",
        }

    # Analyze up to the last 60 readings
    window = readings[-60:]
    latest = window[-1]

    temps = np.array([r.temperature_c for r in window], dtype=float)
    hums = np.array([r.humidity_pct for r in window], dtype=float)
    weights = np.array([r.weight_kg for r in window], dtype=float)
    acoustics = np.array([r.acoustic_hz for r in window], dtype=float)

    z_scores = {
        "temperature_c": _rolling_z_score(temps),
        "humidity_pct": _rolling_z_score(hums),
        "weight_kg": _rolling_z_score(weights),
        "acoustic_hz": _rolling_z_score(acoustics),
    }

    features = np.column_stack([temps, hums, weights, acoustics])
    iforest_outlier, model_used = _isolation_anomaly_check(features)

    anomalies: list[str] = []
    recommendations: list[str] = []
    penalty = 0

    # 1. Rapid weight drop (>1.5 kg in 24h relative to latest timestamp)
    latest_ts = _to_utc(latest.recorded_at)
    cutoff_ts = latest_ts - timedelta(hours=24)
    recent_24h = [r.weight_kg for r in window if _to_utc(r.recorded_at) >= cutoff_ts]
    if len(recent_24h) >= 2:
        drop_24h = max(recent_24h) - latest.weight_kg
        if drop_24h > 1.5:
            anomalies.append("rapid_weight_drop")
            penalty += 30
            recommendations.append(
                f"Rapid weight drop of {drop_24h:.2f} kg in 24h detected. Inspect for "
                "swarming, robbing, or honey theft."
            )

    # 2. Temperature spike (>38°C or <31°C)
    if latest.temperature_c > 38.0:
        anomalies.append("temperature_spike_high")
        penalty += 25
        recommendations.append(
            f"Brood temperature high ({latest.temperature_c:.1f}°C > 38°C). Improve "
            "ventilation and provide shade."
        )
    elif latest.temperature_c < 31.0:
        anomalies.append("temperature_spike_low")
        penalty += 25
        recommendations.append(
            f"Brood temperature low ({latest.temperature_c:.1f}°C < 31°C). Check colony "
            "population and hive insulation."
        )

    # 3. Humidity anomaly
    if latest.humidity_pct > 80.0 or latest.humidity_pct < 40.0 or abs(z_scores["humidity_pct"]) > 2.5:
        anomalies.append("humidity_anomaly")
        penalty += 18
        recommendations.append(
            f"Humidity anomaly detected ({latest.humidity_pct:.1f}%, z={z_scores['humidity_pct']}). "
            "Check for moisture ingress or poor airflow to prevent chalkbrood."
        )

    # 4. Abnormal acoustic frequency (>350Hz)
    if latest.acoustic_hz > 350.0:
        anomalies.append("acoustic_anomaly")
        penalty += 25
        recommendations.append(
            f"High acoustic frequency ({latest.acoustic_hz:.1f} Hz > 350 Hz). Possible "
            "queenlessness, predator stress, or imminent swarm."
        )

    # 5. Multivariate outlier flag
    if iforest_outlier:
        anomalies.append("multivariate_outlier")
        penalty += 15
        if not recommendations:
            recommendations.append(
                "Multivariate sensor pattern deviates from historical baseline. "
                "Schedule a visual inspection."
            )

    if not recommendations:
        recommendations.append("Hive telemetry is stable. Continue routine weekly monitoring.")

    health_score = max(0, min(100, 100 - penalty))
    if health_score >= 80:
        status = "healthy"
    elif health_score >= 50:
        status = "warning"
    else:
        status = "critical"

    return {
        "id": hive.id,
        "beekeeper_id": hive.beekeeper_id,
        "name": hive.name,
        "location": hive.location,
        "gps_lat": hive.gps_lat,
        "gps_lng": hive.gps_lng,
        "health_score": health_score,
        "status": status,
        "anomalies": anomalies,
        "recommendations": recommendations,
        "reading_count": len(readings),
        "latest_reading": {
            "id": latest.id,
            "temperature_c": latest.temperature_c,
            "humidity_pct": latest.humidity_pct,
            "weight_kg": latest.weight_kg,
            "acoustic_hz": latest.acoustic_hz,
            "recorded_at": latest.recorded_at.isoformat(),
        },
        "z_scores": z_scores,
        "model_used": model_used,
    }


@router.get("")
def list_hives(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    hives = db.query(Hive).order_by(Hive.id.asc()).all()
    return [analyze_hive_health(db, hive) for hive in hives]


@router.get("/{hive_id}/readings", response_model=list[SensorReadingRead])
def get_hive_readings(hive_id: int, db: Session = Depends(get_db)) -> list[SensorReading]:
    hive = db.query(Hive).filter(Hive.id == hive_id).first()
    if hive is None:
        raise HTTPException(status_code=404, detail=f"Hive {hive_id} not found.")
    return (
        db.query(SensorReading)
        .filter(SensorReading.hive_id == hive_id)
        .order_by(SensorReading.recorded_at.asc())
        .all()
    )


@router.post("/{hive_id}/simulate-stress")
def simulate_hive_stress(hive_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Inject an abnormal sensor reading and return the live health alert."""
    hive = db.query(Hive).filter(Hive.id == hive_id).first()
    if hive is None:
        raise HTTPException(status_code=404, detail=f"Hive {hive_id} not found.")

    latest = (
        db.query(SensorReading)
        .filter(SensorReading.hive_id == hive_id)
        .order_by(SensorReading.recorded_at.desc())
        .first()
    )
    base_weight = latest.weight_kg if latest else 28.0
    ts = (
        _to_utc(latest.recorded_at) + timedelta(hours=2)
        if latest
        else datetime.now(timezone.utc)
    )

    stress_reading = SensorReading(
        hive_id=hive.id,
        temperature_c=40.4,
        humidity_pct=86.5,
        weight_kg=round(max(1.0, base_weight - 2.8), 2),
        acoustic_hz=418.0,
        recorded_at=ts,
    )
    db.add(stress_reading)
    db.flush()

    analysis = analyze_hive_health(db, hive)
    hive.status = analysis["status"]

    alert = create_alert(
        db,
        severity="high" if analysis["status"] == "critical" else "medium",
        alert_type="HIVE_HEALTH_ANOMALY",
        message=(
            f"Simulated stress detected on hive '{hive.name}' (score "
            f"{analysis['health_score']}/100): {', '.join(analysis['anomalies'])}."
        ),
    )

    db.commit()
    db.refresh(stress_reading)
    db.refresh(alert)

    return {
        "hive_id": hive.id,
        "injected_reading": {
            "id": stress_reading.id,
            "temperature_c": stress_reading.temperature_c,
            "humidity_pct": stress_reading.humidity_pct,
            "weight_kg": stress_reading.weight_kg,
            "acoustic_hz": stress_reading.acoustic_hz,
            "recorded_at": stress_reading.recorded_at.isoformat(),
        },
        "analysis": analysis,
        "alert": {
            "id": alert.id,
            "severity": alert.severity,
            "alert_type": alert.alert_type,
            "batch_code": alert.batch_code,
            "message": alert.message,
            "resolved": alert.resolved,
            "created_at": alert.created_at.isoformat(),
        },
    }
