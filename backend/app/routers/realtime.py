from fastapi import APIRouter, Depends, HTTPException

from ..config import NEON_REALTIME_SECRET, NEON_REALTIME_URL
from ..security import get_current_user
from ..services import realtime_seal

router = APIRouter()


@router.post("/capability")
def realtime_capability(user=Depends(get_current_user)):
    """Return a sealed live query + endpoint URL for the realtime client.

    Sealing is local cryptography (no network, no secret leaves the server):
    the browser only ever receives a short-lived, query-bound capability.
    """
    if not NEON_REALTIME_URL or not NEON_REALTIME_SECRET:
        raise HTTPException(503, "Realtime is not configured")
    try:
        sealed = realtime_seal.seal_session_count(user.id)
    except ValueError as exc:
        raise HTTPException(503, f"Realtime sealing failed: {exc}") from exc
    return {**sealed, "url": NEON_REALTIME_URL}
