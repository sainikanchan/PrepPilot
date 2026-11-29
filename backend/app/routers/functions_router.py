"""Proxy to Neon Functions deployed on the Neon branch.

Neon Functions get their own public HTTPS URL (`https://<branch_id>-<slug><suffix>`)
and DATABASE_URL injected at runtime — this router keeps the URL construction
server-side (per Neon guidance, clients never see function env) and adds the
same JWT auth as the rest of the PrepPilot API.
"""

import httpx
from fastapi import APIRouter, Depends, HTTPException

from ..config import NEON_BRANCH_ID, NEON_FUNCTION_HOST_SUFFIX
from ..security import get_current_user

router = APIRouter()


def function_url(slug: str) -> str:
    """https://<branch_id>-<slug><suffix>/ — mirrors @neon/env functionBaseUrl()."""
    return f"https://{NEON_BRANCH_ID}-{slug}{NEON_FUNCTION_HOST_SUFFIX}"


def functions_configured() -> bool:
    return bool(NEON_BRANCH_ID and NEON_FUNCTION_HOST_SUFFIX)


@router.get("/stats")
def stats(user=Depends(get_current_user)):
    """Aggregate project stats computed inside the Neon Function (next to the DB).

    The function only exposes counts — no row data or PII — so its direct URL
    being public is acceptable; this proxy is still auth-gated like every
    other API route.
    """
    if not functions_configured():
        raise HTTPException(503, "Neon Functions are not configured")
    url = function_url("stats")
    try:
        response = httpx.get(url, timeout=20.0)
    except httpx.HTTPError as exc:
        raise HTTPException(502, "Neon Function unreachable") from exc
    if response.status_code != 200:
        raise HTTPException(502, f"Neon Function returned {response.status_code}")
    try:
        payload = response.json()
    except ValueError as exc:
        raise HTTPException(502, "Neon Function returned a non-JSON body") from exc
    return {**payload, "function": "stats", "invoked_url": url}
