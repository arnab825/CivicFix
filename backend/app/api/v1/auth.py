import hashlib
import time
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_authenticated_profile, get_current_user
from app.models.issue import Issue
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


class PortalVerifyRequest(BaseModel):
    expected_role: UserRole


_PORTAL_LABELS = {
    UserRole.CITIZEN.value: ("Citizen", "Citizen tab"),
    UserRole.FIELD_WORKER.value: ("Field Worker", "Worker tab"),
    UserRole.ADMINISTRATOR.value: ("Administrator", "Admin portal (shield icon)"),
}


@router.post("/verify-portal", response_model=ProfileOut)
def verify_portal(
    payload: PortalVerifyRequest,
    current_user: Profile = Depends(get_authenticated_profile),
) -> Profile:
    """Enforce strict 1-account = 1-role isolation across Citizen, Worker, and Admin portals."""
    if current_user.role != payload.expected_role.value:
        actual_name, actual_tab = _PORTAL_LABELS.get(
            current_user.role, (current_user.role, current_user.role)
        )
        expected_name, _ = _PORTAL_LABELS.get(
            payload.expected_role.value, (payload.expected_role.value, payload.expected_role.value)
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"This email is already registered as a {actual_name} account. "
                f"Switch to the {actual_tab} to sign in, or use a different email for {expected_name}."
            ),
        )
    return current_user


@router.post("/me/request-worker-role", response_model=ProfileOut)
def request_worker_role(
    current_user: Profile = Depends(get_authenticated_profile),
    db: Session = Depends(get_db),
) -> Profile:
    """
    Allow ONLY a brand-new Google OAuth signup (created < 2 minutes ago with 0 citizen reports)
    on the Worker portal to set its initial role to field_worker (pending admin approval).
    Existing Citizen or Admin accounts are strictly blocked from switching roles.
    """
    if current_user.role == UserRole.FIELD_WORKER.value:
        return current_user

    if current_user.role == UserRole.ADMINISTRATOR.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is registered only as an Administrator and cannot sign in on the Worker portal.",
        )

    # Check if this is an existing citizen account (older than 2 minutes or has reported issues)
    created_at = current_user.created_at
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=timezone.utc)
    is_brand_new = (datetime.now(timezone.utc) - created_at) <= timedelta(minutes=2)
    has_reports = db.query(Issue).filter(Issue.reporter_id == current_user.id).count() > 0

    if not is_brand_new or has_reports:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "This email is already registered as a Citizen account. "
                "Switch to the Citizen tab to sign in, or use a different email for Field Worker."
            ),
        )

    current_user.role = UserRole.FIELD_WORKER.value
    current_user.is_active = False  # Requires admin approval
    db.commit()
    db.refresh(current_user)
    return current_user
