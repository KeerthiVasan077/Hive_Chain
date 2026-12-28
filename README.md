# HiveChain

Full-stack honey traceability and anti-fraud platform built with **FastAPI + SQLite + SQLAlchemy + Pydantic** (`backend/`) and **React + TypeScript + Vite + Tailwind CSS + Framer Motion + Recharts + React Flow** (`frontend/`).

## Features
- **SHA-256 Hash-Chained Ledger:** Every harvest, lab report, batch blend/split, transaction, and QR mint is appended to `LedgerBlock` and verified via `GET /api/ledger/verify`.
- **AI Hive Health Monitoring:** Rolling Z-score + IsolationForest (with NumPy fallback) anomaly detection on temperature, humidity, weight, and acoustic telemetry, plus live stress simulation.
- **Batch Lineage Graph & Mass-Balance Checks:** Interactive React Flow DAG tracing raw harvests (`B1`, `B2`, `B3`) through blended batches (`B_MIX`) to serialized QR jars, flagging `MASS_BALANCE_VIOLATION` when output exceeds input.
- **Lab Quality & Fair-Price Ledger:** Purity threshold verification (moisture, HMF, C4 sugar), SHA-256 report hashes, and fair-trade benchmark comparison.
- **Fraud Watchdog & Attack Simulator:** Live alert triage console with one-click triggers for duplicate batch IDs, missing lab hops, and cloned QR scans.

## Quick Start

### Backend
```powershell
cd backend
pip install -r requirements.txt
python seed.py --reset
uvicorn main:app --reload
```
API runs at `http://localhost:8000` (health check: `GET /api/health`).

### Frontend
```powershell
cd frontend
npm install
npm run dev
```
UI runs at `http://localhost:5173`.
