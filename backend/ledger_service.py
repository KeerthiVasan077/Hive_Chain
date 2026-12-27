import hashlib
import json
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy.orm import Session

from models import LedgerBlock

GENESIS_HASH = "0" * 64


def compute_block_hash(prev_hash: str, payload_json: str, timestamp: str) -> str:
    """Compute SHA-256 hash chaining prev_hash + payload_json + timestamp."""
    raw = f"{prev_hash}{payload_json}{timestamp}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def serialize_payload(payload: dict[str, Any]) -> str:
    """Serialize event payload deterministically as compact sorted JSON."""
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)


def append_event(
    db: Session,
    event_type: str,
    payload: dict[str, Any],
    timestamp: Optional[str] = None,
    commit: bool = True,
) -> LedgerBlock:
    """Append a critical supply-chain event as a hash-chained LedgerBlock."""
    last_block = db.query(LedgerBlock).order_by(LedgerBlock.index.desc()).first()
    next_index = last_block.index + 1 if last_block else 0
    prev_hash = last_block.current_hash if last_block else GENESIS_HASH

    created_at = timestamp or datetime.now(timezone.utc).isoformat()
    payload_json = serialize_payload(payload)
    current_hash = compute_block_hash(prev_hash, payload_json, created_at)

    block = LedgerBlock(
        index=next_index,
        event_type=event_type,
        payload_json=payload_json,
        prev_hash=prev_hash,
        current_hash=current_hash,
        created_at=created_at,
    )
    db.add(block)
    if commit:
        db.commit()
        db.refresh(block)
    else:
        db.flush()
    return block


def verify_chain(db: Session) -> dict[str, Any]:
    """Recompute all block hashes and verify prev_hash linkage across the chain."""
    blocks = db.query(LedgerBlock).order_by(LedgerBlock.index.asc()).all()
    expected_prev_hash = GENESIS_HASH

    for block in blocks:
        if block.prev_hash != expected_prev_hash:
            return {
                "valid": False,
                "total_blocks": len(blocks),
                "tampered_block_id": block.id,
            }

        recomputed_hash = compute_block_hash(
            block.prev_hash, block.payload_json, block.created_at
        )
        if block.current_hash != recomputed_hash:
            return {
                "valid": False,
                "total_blocks": len(blocks),
                "tampered_block_id": block.id,
            }

        expected_prev_hash = block.current_hash

    return {
        "valid": True,
        "total_blocks": len(blocks),
        "tampered_block_id": None,
    }
