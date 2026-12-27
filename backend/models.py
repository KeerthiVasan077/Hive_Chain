from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    role = Column(String(32), nullable=False, index=True)
    email = Column(String(180), unique=True, nullable=False, index=True)

    hives = relationship("Hive", back_populates="beekeeper")
    batches = relationship("Batch", back_populates="owner")


class Hive(Base):
    __tablename__ = "hives"

    id = Column(Integer, primary_key=True, index=True)
    beekeeper_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    location = Column(String(200), nullable=False)
    gps_lat = Column(Float, nullable=False)
    gps_lng = Column(Float, nullable=False)
    status = Column(String(32), nullable=False, default="healthy")

    beekeeper = relationship("User", back_populates="hives")
    readings = relationship(
        "SensorReading", back_populates="hive", cascade="all, delete-orphan"
    )


class SensorReading(Base):
    __tablename__ = "sensor_readings"

    id = Column(Integer, primary_key=True, index=True)
    hive_id = Column(Integer, ForeignKey("hives.id"), nullable=False, index=True)
    temperature_c = Column(Float, nullable=False)
    humidity_pct = Column(Float, nullable=False)
    weight_kg = Column(Float, nullable=False)
    acoustic_hz = Column(Float, nullable=False)
    recorded_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    hive = relationship("Hive", back_populates="readings")


class Batch(Base):
    __tablename__ = "batches"

    id = Column(Integer, primary_key=True, index=True)
    batch_code = Column(String(64), unique=True, nullable=False, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    stage = Column(String(32), nullable=False, default="harvested")
    quantity_kg = Column(Float, nullable=False)
    floral_source = Column(String(120), nullable=False)
    parent_batch_ids = Column(JSON, nullable=False, default=list)
    harvest_date = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    processing_date = Column(DateTime(timezone=True), nullable=True)
    status = Column(String(32), nullable=False, default="active")

    owner = relationship("User", back_populates="batches")
    lab_reports = relationship("LabReport", back_populates="batch")
    transactions = relationship("Transaction", back_populates="batch")
    qr_codes = relationship("QRCodeTag", back_populates="batch")
    fraud_alerts = relationship("FraudAlert", back_populates="batch")


class LabReport(Base):
    __tablename__ = "lab_reports"

    id = Column(Integer, primary_key=True, index=True)
    batch_code = Column(
        String(64), ForeignKey("batches.batch_code"), nullable=False, index=True
    )
    lab_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    moisture_pct = Column(Float, nullable=False)
    hmf_level = Column(Float, nullable=False)
    c4_sugar_pct = Column(Float, nullable=False)
    pollen_origin = Column(String(160), nullable=False)
    document_hash = Column(String(128), nullable=False)
    verified_status = Column(String(32), nullable=False, default="pending")
    tested_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    batch = relationship("Batch", back_populates="lab_reports")
    lab = relationship("User", foreign_keys=[lab_id])


class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(Integer, primary_key=True, index=True)
    batch_code = Column(
        String(64), ForeignKey("batches.batch_code"), nullable=False, index=True
    )
    seller_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    buyer_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    quantity_kg = Column(Float, nullable=False)
    unit_price_inr = Column(Float, nullable=False)
    total_amount_inr = Column(Float, nullable=False)
    market_benchmark_inr = Column(Float, nullable=False)
    payment_status = Column(String(32), nullable=False, default="ESCROW")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    batch = relationship("Batch", back_populates="transactions")
    seller = relationship("User", foreign_keys=[seller_id])
    buyer = relationship("User", foreign_keys=[buyer_id])


class QRCodeTag(Base):
    __tablename__ = "qr_code_tags"

    id = Column(Integer, primary_key=True, index=True)
    qr_token = Column(String(128), unique=True, nullable=False, index=True)
    batch_code = Column(
        String(64), ForeignKey("batches.batch_code"), nullable=False, index=True
    )
    jar_weight_g = Column(Float, nullable=False)
    scan_count = Column(Integer, nullable=False, default=0)
    last_scan_city = Column(String(120), nullable=True)
    last_scan_at = Column(DateTime(timezone=True), nullable=True)
    status = Column(String(32), nullable=False, default="valid")

    batch = relationship("Batch", back_populates="qr_codes")


class LedgerBlock(Base):
    __tablename__ = "ledger_blocks"

    id = Column(Integer, primary_key=True, index=True)
    index = Column(Integer, unique=True, nullable=False, index=True)
    event_type = Column(String(64), nullable=False, index=True)
    payload_json = Column(Text, nullable=False)
    prev_hash = Column(String(64), nullable=False)
    current_hash = Column(String(64), unique=True, nullable=False)
    # Stored as normalized ISO-8601 UTC text for deterministic SHA-256 verification.
    created_at = Column(String(64), nullable=False)


class FraudAlert(Base):
    __tablename__ = "fraud_alerts"

    id = Column(Integer, primary_key=True, index=True)
    severity = Column(String(16), nullable=False)
    alert_type = Column(String(64), nullable=False)
    batch_code = Column(
        String(64), ForeignKey("batches.batch_code"), nullable=True, index=True
    )
    message = Column(Text, nullable=False)
    resolved = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    batch = relationship("Batch", back_populates="fraud_alerts")
