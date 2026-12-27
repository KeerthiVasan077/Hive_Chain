from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

UserRole = Literal["beekeeper", "processor", "lab", "buyer", "consumer"]
HiveStatus = Literal["healthy", "warning", "critical"]
BatchStage = Literal["harvested", "lab_tested", "blended", "bottled", "sold"]
BatchStatus = Literal["active", "flagged"]
LabVerifiedStatus = Literal["verified", "pending", "flagged"]
PaymentStatus = Literal["ESCROW", "PAID", "DISPUTED"]
QRStatus = Literal["valid", "cloned_alert"]
AlertSeverity = Literal["low", "medium", "high"]


class UserBase(BaseModel):
    name: str
    role: UserRole
    email: str


class UserCreate(UserBase):
    pass


class UserRead(UserBase):
    id: int
    model_config = ConfigDict(from_attributes=True)


class HiveBase(BaseModel):
    beekeeper_id: int
    name: str
    location: str
    gps_lat: float
    gps_lng: float
    status: HiveStatus = "healthy"


class HiveCreate(HiveBase):
    pass


class HiveRead(HiveBase):
    id: int
    model_config = ConfigDict(from_attributes=True)


class SensorReadingBase(BaseModel):
    hive_id: int
    temperature_c: float
    humidity_pct: float
    weight_kg: float
    acoustic_hz: float
    recorded_at: Optional[datetime] = None


class SensorReadingCreate(SensorReadingBase):
    pass


class SensorReadingRead(SensorReadingBase):
    id: int
    recorded_at: datetime
    model_config = ConfigDict(from_attributes=True)


class ParentBatchContribution(BaseModel):
    batch_code: str
    weight_kg: float = Field(gt=0)


class BatchBase(BaseModel):
    batch_code: str
    owner_id: int
    stage: BatchStage = "harvested"
    quantity_kg: float = Field(gt=0)
    floral_source: str
    parent_batch_ids: list[ParentBatchContribution] = Field(default_factory=list)
    harvest_date: datetime
    processing_date: Optional[datetime] = None
    status: BatchStatus = "active"


class BatchCreate(BatchBase):
    pass


class BatchRead(BatchBase):
    id: int
    model_config = ConfigDict(from_attributes=True)


class LabReportBase(BaseModel):
    batch_code: str
    lab_id: int
    moisture_pct: float
    hmf_level: float
    c4_sugar_pct: float
    pollen_origin: str
    document_hash: str
    verified_status: LabVerifiedStatus = "pending"
    tested_at: Optional[datetime] = None


class LabReportCreate(LabReportBase):
    pass


class LabReportRead(LabReportBase):
    id: int
    tested_at: datetime
    model_config = ConfigDict(from_attributes=True)


class TransactionBase(BaseModel):
    batch_code: str
    seller_id: int
    buyer_id: int
    quantity_kg: float = Field(gt=0)
    unit_price_inr: float = Field(gt=0)
    total_amount_inr: float = Field(gt=0)
    market_benchmark_inr: float = Field(gt=0)
    payment_status: PaymentStatus = "ESCROW"


class TransactionCreate(TransactionBase):
    pass


class TransactionRead(TransactionBase):
    id: int
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class QRCodeTagBase(BaseModel):
    qr_token: str
    batch_code: str
    jar_weight_g: float = Field(gt=0)
    scan_count: int = 0
    last_scan_city: Optional[str] = None
    last_scan_at: Optional[datetime] = None
    status: QRStatus = "valid"


class QRCodeTagCreate(QRCodeTagBase):
    pass


class QRCodeTagRead(QRCodeTagBase):
    id: int
    model_config = ConfigDict(from_attributes=True)


class LedgerBlockRead(BaseModel):
    id: int
    index: int
    event_type: str
    payload_json: str
    prev_hash: str
    current_hash: str
    created_at: str
    model_config = ConfigDict(from_attributes=True)


class LedgerVerifyResponse(BaseModel):
    valid: bool
    total_blocks: int
    tampered_block_id: Optional[int] = None


class FraudAlertBase(BaseModel):
    severity: AlertSeverity
    alert_type: str
    batch_code: Optional[str] = None
    message: str
    resolved: bool = False


class FraudAlertCreate(FraudAlertBase):
    pass


class FraudAlertRead(FraudAlertBase):
    id: int
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)
