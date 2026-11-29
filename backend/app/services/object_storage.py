"""Neon Object Storage (S3-compatible) for user uploads.

Neon Object Storage exposes an S3-compatible API per branch. Credentials and
the endpoint come from the variables `neon pull` / `neon deploy` write to
.env.local (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3,
AWS_REGION). The bucket (`uploads`) is declared in neon.ts.

The client is created lazily so importing this module never opens sockets and
tests can monkeypatch `get_client` without touching the network.
"""

import os
import uuid

from ..config import IS_PRODUCTION

BUCKET = os.getenv("NEON_STORAGE_BUCKET", "uploads")
# Keep uploads small; avatars are images only.
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
_ALLOWED_CONTENT_TYPES = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
}


def storage_configured() -> bool:
    """True when the Neon Object Storage env vars are present."""
    return bool(
        os.getenv("AWS_ENDPOINT_URL_S3")
        and os.getenv("AWS_ACCESS_KEY_ID")
        and os.getenv("AWS_SECRET_ACCESS_KEY")
    )


def get_client():
    """Build (and cache) the S3 client for Neon Object Storage."""
    import boto3
    from botocore.config import Config as BotoConfig

    return boto3.client(
        "s3",
        endpoint_url=os.getenv("AWS_ENDPOINT_URL_S3"),
        region_name=os.getenv("AWS_REGION", "us-east-2"),
        aws_access_key_id=os.getenv("AWS_ACCESS_KEY_ID"),
        aws_secret_access_key=os.getenv("AWS_SECRET_ACCESS_KEY"),
        config=BotoConfig(signature_version="s3v4", s3={"addressing_style": "path"}),
    )


def upload_avatar(user_id: int, data: bytes, content_type: str) -> str:
    """Upload avatar bytes under avatars/<user_id>/<uuid>.<ext>.

    Returns the object key (stored on the user's profile; the browser only
    ever sees short-lived presigned URLs).
    """
    ext = _ALLOWED_CONTENT_TYPES.get(content_type)
    if ext is None:
        raise ValueError("Unsupported avatar content type")
    if len(data) > MAX_UPLOAD_BYTES:
        raise ValueError("Avatar too large (max 5 MB)")
    key = f"avatars/{user_id}/{uuid.uuid4().hex}.{ext}"
    get_client().put_object(
        Bucket=BUCKET,
        Key=key,
        Body=data,
        ContentType=content_type,
    )
    return key


def presign_get(key: str, expires: int = 3600) -> str:
    """Short-lived download URL for a stored object."""
    return get_client().generate_presigned_url(
        "get_object",
        Params={"Bucket": BUCKET, "Key": key},
        ExpiresIn=expires,
    )


def health() -> dict:
    """Storage status for /health-style reporting (no network calls)."""
    return {"configured": storage_configured(), "bucket": BUCKET, "env": IS_PRODUCTION}
