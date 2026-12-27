from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

import ledger_service
from database import get_db, init_db
from models import LedgerBlock
from quality_and_trade_routes import router as quality_trade_router
from schemas import LedgerBlockRead, LedgerVerifyResponse
from services.ai_health_service import router as ai_health_router
from services.fraud_service import router as fraud_router
from services.lineage_service import router as lineage_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Hivechain API",
    version="0.1.0",
    description="Blockchain-backed honey traceability backend.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ai_health_router)
app.include_router(lineage_router)
app.include_router(fraud_router)
app.include_router(quality_trade_router)


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "hivechain-backend"}


@app.get("/api/ledger/verify", response_model=LedgerVerifyResponse)
def verify_ledger(db: Session = Depends(get_db)) -> LedgerVerifyResponse:
    result = ledger_service.verify_chain(db)
    return LedgerVerifyResponse(**result)


@app.get("/api/ledger/blocks", response_model=list[LedgerBlockRead])
def list_ledger_blocks(db: Session = Depends(get_db)) -> list[LedgerBlock]:
    return db.query(LedgerBlock).order_by(LedgerBlock.index.asc()).all()
