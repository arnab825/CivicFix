import hashlib
import time

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_authenticated_profile, get_current_user
from app.models.user import Profile, UserRole
from app.schemas.user import ProfileOut, ProfileUpdate

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.get("/me", response_model=ProfileOut)
def get_me(current_user: Profile = Depends(get_authenticated_profile)) -> Profile:
    """Return the authenticated user's profile and role."""
    return current_user


@router.patch("/me", response_model=ProfileOut)
def update_me(
    payload: ProfileUpdate,
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Profile:
    """Update the authenticated user's own profile fields."""
    if payload.full_name is not None:
        current_user.full_name = payload.full_name
    if payload.phone is not None:
        current_user.phone = payload.phone
    if payload.avatar_url is not None:
        current_user.avatar_url = payload.avatar_url
    db.commit()
    db.refresh(current_user)
    return current_user


@router.delete("/me", status_code=204)
def delete_me(
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Delete the authenticated user's profile and associated data."""
    db.delete(current_user)
    db.commit()


@router.post("/me/avatar", response_model=ProfileOut)
def upload_avatar(
    file: UploadFile = File(...),
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Profile:
    """Upload a profile avatar to Cloudinary under civicfix/avatars/{user_id}."""
    settings = get_settings()
    if not settings.CLOUDINARY_CLOUD_NAME or not settings.CLOUDINARY_API_KEY or not settings.CLOUDINARY_API_SECRET:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Cloudinary credentials are not configured on the backend.",
        )

    timestamp = int(time.time())
    folder = f"civicfix/avatars/{current_user.id}"
    params_to_sign = f"folder={folder}&timestamp={timestamp}{settings.CLOUDINARY_API_SECRET}"
    signature = hashlib.sha1(params_to_sign.encode("utf-8")).hexdigest()

    resp = httpx.post(
        f"https://api.cloudinary.com/v1_1/{settings.CLOUDINARY_CLOUD_NAME}/image/upload",
        data={
            "api_key": settings.CLOUDINARY_API_KEY,
            "timestamp": str(timestamp),
            "folder": folder,
            "signature": signature,
        },
        files={"file": (file.filename or "avatar.jpg", file.file.read(), file.content_type or "image/jpeg")},
        timeout=30.0,
    )
    if resp.status_code >= 400:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Cloudinary upload failed.")

    current_user.avatar_url = resp.json()["secure_url"]
    db.commit()
    db.refresh(current_user)
    return current_user


@router.post("/me/request-worker-role", response_model=ProfileOut)
def request_worker_role(
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Profile:
    """
    Allow a citizen who signed up via Google OAuth on the Worker portal
    to self-upgrade their role to field_worker (pending admin approval).
    Safe to call multiple times — idempotent if already field_worker.
    """
    if current_user.role == UserRole.ADMINISTRATOR.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator accounts cannot change roles.",
        )
    if current_user.role != UserRole.FIELD_WORKER.value:
        current_user.role = UserRole.FIELD_WORKER.value
        current_user.is_active = False  # Requires admin approval
        db.commit()
        db.refresh(current_user)
    return current_user
