import argparse
import hashlib
import random
from datetime import datetime, timedelta, timezone

from database import Base, SessionLocal, engine, init_db
from ledger_service import append_event
from models import (
    Batch,
    Hive,
    LabReport,
    QRCodeTag,
    SensorReading,
    Transaction,
    User,
)


def _doc_hash(seed_text: str) -> str:
    return hashlib.sha256(seed_text.encode("utf-8")).hexdigest()


def seed_database(reset: bool = False) -> None:
    if reset:
        Base.metadata.drop_all(bind=engine)
    init_db()

    db = SessionLocal()
    try:
        if db.query(User).count() > 0:
            print("Database already seeded. Run with --reset to recreate seed data.")
            return

        rng = random.Random(42)
        now = datetime.now(timezone.utc)

        # 3 beekeepers + supporting processor, lab, and buyer accounts
        bk1 = User(
            name="Arjun Nair",
            role="beekeeper",
            email="arjun.nair@hivechain.in",
        )
        bk2 = User(
            name="Meera Devi",
            role="beekeeper",
            email="meera.devi@hivechain.in",
        )
        bk3 = User(
            name="Vikram Singh",
            role="beekeeper",
            email="vikram.singh@hivechain.in",
        )
        processor = User(
            name="Nilgiri Gold Processing",
            role="processor",
            email="ops@nilgirigold.in",
        )
        lab_user = User(
            name="Apex Food Testing Lab",
            role="lab",
            email="reports@apexfoodlab.in",
        )
        buyer = User(
            name="Veda Organics Retail",
            role="buyer",
            email="procurement@vedaorganics.in",
        )
        db.add_all([bk1, bk2, bk3, processor, lab_user, buyer])
        db.flush()

        # 4 hives across the 3 beekeepers
        hives = [
            Hive(
                beekeeper_id=bk1.id,
                name="Nilgiri Ridge Hive A",
                location="Coonoor, Tamil Nadu",
                gps_lat=11.3530,
                gps_lng=76.7959,
                status="healthy",
            ),
            Hive(
                beekeeper_id=bk1.id,
                name="Nilgiri Valley Hive B",
                location="Kotagiri, Tamil Nadu",
                gps_lat=11.4218,
                gps_lng=76.8617,
                status="healthy",
            ),
            Hive(
                beekeeper_id=bk2.id,
                name="Coorg Shade Hive C",
                location="Madikeri, Karnataka",
                gps_lat=12.4244,
                gps_lng=75.7382,
                status="warning",
            ),
            Hive(
                beekeeper_id=bk3.id,
                name="Sundarbans Delta Hive D",
                location="Gosaba, West Bengal",
                gps_lat=22.1652,
                gps_lng=88.8070,
                status="healthy",
            ),
        ]
        db.add_all(hives)
        db.flush()

        # 20 historical sensor readings per hive (80 total)
        readings: list[SensorReading] = []
        for idx, hive in enumerate(hives):
            base_weight = 24.0 + idx * 3.5
            for step in range(20):
                ts = now - timedelta(hours=(20 - step) * 6)
                temp = round(
                    (34.8 if hive.status == "healthy" else 36.9) + rng.uniform(-0.8, 0.8),
                    2,
                )
                humidity = round(
                    (58.0 if hive.status == "healthy" else 69.5) + rng.uniform(-3.0, 3.0),
                    2,
                )
                weight = round(base_weight + step * 0.28 + rng.uniform(-0.15, 0.2), 2)
                acoustic = round(
                    (235.0 if hive.status == "healthy" else 310.0) + rng.uniform(-12.0, 18.0),
                    2,
                )
                readings.append(
                    SensorReading(
                        hive_id=hive.id,
                        temperature_c=temp,
                        humidity_pct=humidity,
                        weight_kg=weight,
                        acoustic_hz=acoustic,
                        recorded_at=ts,
                    )
                )
        db.add_all(readings)
        db.flush()

        # 3 raw honey batches (B1: 40kg, B2: 35kg, B3: 25kg)
        b1_date = now - timedelta(days=14)
        b2_date = now - timedelta(days=12)
        b3_date = now - timedelta(days=10)
        mix_date = now - timedelta(days=5)

        b1 = Batch(
            batch_code="B1",
            owner_id=bk1.id,
            stage="lab_tested",
            quantity_kg=40.0,
            floral_source="Wildflower (Nilgiris)",
            parent_batch_ids=[],
            harvest_date=b1_date,
            processing_date=b1_date + timedelta(days=2),
            status="active",
        )
        b2 = Batch(
            batch_code="B2",
            owner_id=bk2.id,
            stage="lab_tested",
            quantity_kg=35.0,
            floral_source="Coffee Blossom (Coorg)",
            parent_batch_ids=[],
            harvest_date=b2_date,
            processing_date=b2_date + timedelta(days=2),
            status="active",
        )
        b3 = Batch(
            batch_code="B3",
            owner_id=bk3.id,
            stage="harvested",
            quantity_kg=25.0,
            floral_source="Mangrove (Sundarbans)",
            parent_batch_ids=[],
            harvest_date=b3_date,
            processing_date=None,
            status="active",
        )
        b_mix = Batch(
            batch_code="B_MIX",
            owner_id=processor.id,
            stage="bottled",
            quantity_kg=100.0,
            floral_source="Multi-Floral Reserve Blend",
            parent_batch_ids=[
                {"batch_code": "B1", "weight_kg": 40.0},
                {"batch_code": "B2", "weight_kg": 35.0},
                {"batch_code": "B3", "weight_kg": 25.0},
            ],
            harvest_date=b1_date,
            processing_date=mix_date,
            status="active",
        )
        db.add_all([b1, b2, b3, b_mix])
        db.flush()

        for b in (b1, b2, b3):
            append_event(
                db,
                event_type="HARVEST_RECORDED",
                payload={
                    "batch_code": b.batch_code,
                    "owner_id": b.owner_id,
                    "quantity_kg": b.quantity_kg,
                    "floral_source": b.floral_source,
                    "harvest_date": b.harvest_date.isoformat(),
                },
                timestamp=b.harvest_date.isoformat(),
                commit=False,
            )

        append_event(
            db,
            event_type="BATCH_BLENDED",
            payload={
                "batch_code": b_mix.batch_code,
                "owner_id": b_mix.owner_id,
                "quantity_kg": b_mix.quantity_kg,
                "parent_batch_ids": b_mix.parent_batch_ids,
            },
            timestamp=mix_date.isoformat(),
            commit=False,
        )

        # 2 lab reports
        lr1_time = now - timedelta(days=11)
        lr2_time = now - timedelta(days=9)
        lab_reports = [
            LabReport(
                batch_code="B1",
                lab_id=lab_user.id,
                moisture_pct=17.4,
                hmf_level=14.2,
                c4_sugar_pct=1.8,
                pollen_origin="Nilgiri Wildflower (42% Eucalyptus, 31% Acacia)",
                document_hash=_doc_hash("LAB-REPORT-B1-APEX-2026"),
                verified_status="verified",
                tested_at=lr1_time,
            ),
            LabReport(
                batch_code="B2",
                lab_id=lab_user.id,
                moisture_pct=18.1,
                hmf_level=18.6,
                c4_sugar_pct=2.4,
                pollen_origin="Coorg Coffee Blossom (64% Coffea arabica)",
                document_hash=_doc_hash("LAB-REPORT-B2-APEX-2026"),
                verified_status="verified",
                tested_at=lr2_time,
            ),
        ]
        db.add_all(lab_reports)
        db.flush()

        for lr in lab_reports:
            append_event(
                db,
                event_type="LAB_REPORT_ATTACHED",
                payload={
                    "report_id": lr.id,
                    "batch_code": lr.batch_code,
                    "lab_id": lr.lab_id,
                    "moisture_pct": lr.moisture_pct,
                    "hmf_level": lr.hmf_level,
                    "c4_sugar_pct": lr.c4_sugar_pct,
                    "document_hash": lr.document_hash,
                    "verified_status": lr.verified_status,
                },
                timestamp=lr.tested_at.isoformat(),
                commit=False,
            )

        # 3 transactions
        transactions = [
            Transaction(
                batch_code="B1",
                seller_id=bk1.id,
                buyer_id=processor.id,
                quantity_kg=40.0,
                unit_price_inr=620.0,
                total_amount_inr=24800.0,
                market_benchmark_inr=600.0,
                payment_status="PAID",
                created_at=now - timedelta(days=8),
            ),
            Transaction(
                batch_code="B2",
                seller_id=bk2.id,
                buyer_id=processor.id,
                quantity_kg=35.0,
                unit_price_inr=680.0,
                total_amount_inr=23800.0,
                market_benchmark_inr=650.0,
                payment_status="PAID",
                created_at=now - timedelta(days=7),
            ),
            Transaction(
                batch_code="B_MIX",
                seller_id=processor.id,
                buyer_id=buyer.id,
                quantity_kg=100.0,
                unit_price_inr=890.0,
                total_amount_inr=89000.0,
                market_benchmark_inr=850.0,
                payment_status="ESCROW",
                created_at=now - timedelta(days=3),
            ),
        ]
        db.add_all(transactions)
        db.flush()

        for tx in transactions:
            append_event(
                db,
                event_type="TRANSACTION_CREATED",
                payload={
                    "transaction_id": tx.id,
                    "batch_code": tx.batch_code,
                    "seller_id": tx.seller_id,
                    "buyer_id": tx.buyer_id,
                    "quantity_kg": tx.quantity_kg,
                    "total_amount_inr": tx.total_amount_inr,
                    "payment_status": tx.payment_status,
                },
                timestamp=tx.created_at.isoformat(),
                commit=False,
            )

        # 5 QR jar tokens
        qr_specs = [
            ("HC-QR-BMIX-001", 500.0, 2, "Bengaluru"),
            ("HC-QR-BMIX-002", 500.0, 1, "Chennai"),
            ("HC-QR-BMIX-003", 250.0, 0, None),
            ("HC-QR-BMIX-004", 250.0, 3, "Mumbai"),
            ("HC-QR-BMIX-005", 1000.0, 1, "Hyderabad"),
        ]
        qr_mint_base = now - timedelta(days=2)
        qr_tags: list[QRCodeTag] = []
        for i, (token, weight_g, scans, city) in enumerate(qr_specs):
            last_scan_at = (now - timedelta(hours=12 * (i + 1))) if scans > 0 else None
            tag = QRCodeTag(
                qr_token=token,
                batch_code="B_MIX",
                jar_weight_g=weight_g,
                scan_count=scans,
                last_scan_city=city,
                last_scan_at=last_scan_at,
                status="valid",
            )
            qr_tags.append(tag)
        db.add_all(qr_tags)
        db.flush()

        for i, tag in enumerate(qr_tags):
            append_event(
                db,
                event_type="QR_MINTED",
                payload={
                    "qr_token": tag.qr_token,
                    "batch_code": tag.batch_code,
                    "jar_weight_g": tag.jar_weight_g,
                    "status": tag.status,
                },
                timestamp=(qr_mint_base + timedelta(minutes=i * 5)).isoformat(),
                commit=False,
            )

        db.commit()
        print("Seeded Hivechain database successfully:")
        print("  - Users: 6 (3 beekeepers, 1 processor, 1 lab, 1 buyer)")
        print("  - Hives: 4 (20 sensor readings each = 80 total)")
        print("  - Batches: 4 (B1: 40kg, B2: 35kg, B3: 25kg, B_MIX: 100kg)")
        print("  - Lab reports: 2")
        print("  - Transactions: 3")
        print("  - QR code tags: 5")
        print("  - Ledger blocks: 14")
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed the Hivechain SQLite database.")
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Drop and recreate all tables before seeding.",
    )
    args = parser.parse_args()
    seed_database(reset=args.reset)
