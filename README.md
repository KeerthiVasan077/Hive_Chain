# HiveChain

Full-stack honey traceability and anti-fraud platform built with **FastAPI + SQLite + SQLAlchemy + Pydantic** (`backend/`) and **React + TypeScript + Vite + Tailwind CSS + Framer Motion + Recharts + React Flow + qrcode.react** (`frontend/`).

## Features
- **Overview & Live Integrity (`/`):** KPI dashboard and interactive SHA-256 hash-chain verifier (`GET /api/ledger/verify`).
- **AI Hive Health (`/hive-health`):** Rolling Z-score + IsolationForest (with NumPy fallback) anomaly detection on temperature, humidity, weight, and acoustics, plus one-click stress simulation.
- **Lab Quality & Fair-Price Ledger (`/quality-trade`):** Purity threshold verification (moisture `≤20%`, HMF `≤40`, C4 sugar `≤7%`), copyable SHA-256 hashes, and fair-trade benchmark comparison table.
- **Lineage Graph (`/lineage`):** Interactive React Flow DAG tracing raw harvests (`B1`, `B2`, `B3`) through blended batches (`B_MIX`) to serialized QR jars, with a **Simulate Illegal Blend** mass-balance violation panel.
- **Fraud Watchdog (`/fraud`):** Real-time alert triage console with one-click triggers for duplicate batch IDs, missing lab hops, and cloned QR scans.
- **Consumer Honey Passport (`/passport`):** Public QR verification portal rendered with `qrcode.react`, showing authenticity status, origin breakdown, lab metrics, ledger verification, and multi-city clone scan testing.

## Quick Start

### 1. Backend Setup & Seed
```powershell
cd backend
pip install -r requirements.txt
python seed.py --reset
uvicorn main:app --reload
```
Verify:
- Health: `http://localhost:8000/api/health`
- Ledger Integrity: `http://localhost:8000/api/ledger/verify`

### 2. Frontend Setup & Startup
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.
