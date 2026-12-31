from typing import Optional

from fastapi import APIRouter, Header, HTTPException, Query
from pydantic import BaseModel

from .auth import bearer_token, verify_token
from .neo4j_service import get_commitment_evidence
from .retention import BoundedTTLStore, env_positive_int

router = APIRouter(prefix="/graph", tags=["graph"])

CLASSIFICATION_TTL_SECONDS = env_positive_int("FINSIGHT_CLASSIFICATION_CACHE_TTL_SECONDS", 30 * 60)
CLASSIFICATION_MAX_ENTRIES = env_positive_int("FINSIGHT_CLASSIFICATION_CACHE_MAX_ENTRIES", 512)

# Keyed by (authenticated owner scope, analysis_id, commitment_id): an empty
# owner scope represents anonymous local/demo use.
_classifications = BoundedTTLStore(
    ttl_seconds=CLASSIFICATION_TTL_SECONDS,
    max_entries=CLASSIFICATION_MAX_ENTRIES,
)


class ClassifyRequest(BaseModel):
    expense_category: str


def _owner_scope(authorization: Optional[str]) -> str:
    token = bearer_token(authorization)
    payload = verify_token(token) if token else None
    return payload.get("uid", "") if payload else ""


def _classification_key(owner: str, analysis_id: str, commitment_id: str):
    return (owner, analysis_id, commitment_id)


def release_classifications(analysis_id: Optional[str] = None) -> int:
    """Remove cached classifications for one analysis, or all when omitted."""
    removed = 0
    for key, _ in _classifications.items():
        if analysis_id is None or key[1] == analysis_id:
            if _classifications.delete(key):
                removed += 1
    return removed


def clear_classification_cache() -> None:
    """Drop all cached expense classifications held in process memory."""
    _classifications.clear()


def prune_classifications() -> int:
    """Drop expired classifications and return the number removed."""
    return _classifications.prune()


@router.get("/commitment/{commitment_id}/evidence")
async def get_evidence(
    commitment_id: str,
    analysis_id: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None),
):
    if not analysis_id or not analysis_id.strip():
        raise HTTPException(
            status_code=400,
            detail={"error": "analysis_id query parameter is required"},
        )

    user_id = None
    token = bearer_token(authorization)
    if token:
        payload = verify_token(token)
        if payload:
            user_id = payload.get("uid")

    result = get_commitment_evidence(analysis_id, commitment_id, user_id=user_id)
    if not result.get("graph_available"):
        raise HTTPException(
            status_code=503,
            detail={"error": "Neo4j unavailable", "commitment_id": commitment_id},
        )

    return result


@router.post("/commitment/{commitment_id}/classify")
async def classify_commitment(
    commitment_id: str,
    body: ClassifyRequest,
    analysis_id: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None),
):
    if not analysis_id or not analysis_id.strip():
        raise HTTPException(
            status_code=400,
            detail={"error": "analysis_id query parameter is required"},
        )

    if body.expense_category not in ("business", "personal"):
        raise HTTPException(
            status_code=422,
            detail={"error": "expense_category must be business or personal"},
        )

    entry = {
        "expense_category": body.expense_category,
        "analysis_id": analysis_id,
        "commitment_id": commitment_id,
    }
    _classifications.set(_classification_key(_owner_scope(authorization), analysis_id, commitment_id), entry)

    return {
        "commitment_id": commitment_id,
        "expense_category": body.expense_category,
        "analysis_id": analysis_id,
    }


@router.get("/commitments/classified")
async def list_classified_commitments(
    analysis_id: Optional[str] = Query(None),
    expense_category: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None),
):
    if not analysis_id or not analysis_id.strip():
        raise HTTPException(
            status_code=400,
            detail={"error": "analysis_id query parameter is required"},
        )

    owner = _owner_scope(authorization)
    matching = [
        item for (entry_owner, aid, _), item in _classifications.items()
        if entry_owner == owner and aid == analysis_id
        and (expense_category is None or item["expense_category"] == expense_category)
    ]

    return {
        "analysis_id": analysis_id,
        "commitments": matching,
        "count": len(matching),
    }


@router.get("/summary/business")
def get_business_summary(
    analysis_id: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None),
):
    if not analysis_id or not analysis_id.strip():
        raise HTTPException(status_code=400, detail="analysis_id is required.")

    owner = _owner_scope(authorization)
    classified = [
        entry
        for (entry_owner, aid, _), entry in _classifications.items()
        if entry_owner == owner and aid == analysis_id
        and entry.get("expense_category") == "business"
    ]

    total_commitments = len(classified)
    commitment_ids = [entry["commitment_id"] for entry in classified]
    total_estimated_spend = round(
        sum(
            float(entry.get("typical_amount") or 0.0)
            for entry in classified
            if entry.get("typical_amount") is not None
        ),
        2,
    )

    return {
        "analysis_id": analysis_id,
        "total_business_commitments": total_commitments,
        "commitment_ids": commitment_ids,
        "total_estimated_spend": total_estimated_spend,
    }
