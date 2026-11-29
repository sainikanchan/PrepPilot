from fastapi import APIRouter, Depends, HTTPException, UploadFile
from pydantic import BaseModel, Field
from ..security import get_current_user
from ..database import get_db
from ..services import object_storage
from sqlalchemy.orm import Session

router = APIRouter()

class ProfileUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    role: str = Field(default="", max_length=120)
    location: str = Field(default="", max_length=120)
    bio: str = Field(default="", max_length=2000)
    resume: str = Field(default="", max_length=255)
    avatar_key: str = Field(default="", max_length=400)

@router.get("")
def profile(user=Depends(get_current_user)):
    return {"id": user.id, "name": user.name, "email": user.email, **(user.profile_data or {})}

@router.put("")
def update_profile(payload: ProfileUpdate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    user.name = payload.name.strip()
    user.profile_data = payload.model_dump(exclude={"name"})
    db.commit(); db.refresh(user)
    return {"id": user.id, "name": user.name, "email": user.email, **(user.profile_data or {})}


@router.post("/avatar")
async def upload_avatar(file: UploadFile, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Store the avatar in Neon Object Storage; returns a presigned URL."""
    if not object_storage.storage_configured():
        raise HTTPException(503, "Object storage is not configured")
    if file.content_type not in ("image/png", "image/jpeg", "image/webp", "image/gif"):
        raise HTTPException(400, "Avatar must be a PNG, JPEG, WEBP or GIF image")
    data = await file.read(object_storage.MAX_UPLOAD_BYTES + 1)
    if len(data) > object_storage.MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Avatar too large (max 5 MB)")
    try:
        key = object_storage.upload_avatar(user.id, data, file.content_type)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    profile_data = dict(user.profile_data or {})
    profile_data["avatar_key"] = key
    user.profile_data = profile_data
    db.commit(); db.refresh(user)
    return {"avatar_key": key, "url": object_storage.presign_get(key)}


@router.get("/avatar")
def get_avatar(user=Depends(get_current_user)):
    """Presigned URL for the stored avatar (kept server-side, never in JS)."""
    if not object_storage.storage_configured():
        raise HTTPException(503, "Object storage is not configured")
    key = (user.profile_data or {}).get("avatar_key", "")
    if not key:
        raise HTTPException(404, "No avatar uploaded")
    return {"url": object_storage.presign_get(key), "avatar_key": key}
