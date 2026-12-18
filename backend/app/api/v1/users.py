from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_roles
from app.models.user import Department, Profile, UserRole
from app.schemas.user import AdminUserRoleUpdate, ProfileOut
from app.services.email_service import send_email_notification
from app.services.issue_service import create_notification, log_audit

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("", response_model=list[ProfileOut])
def list_users(
    role: UserRole | None = Query(default=None),
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> list[Profile]:
    """List users, optionally filtered by role (Admin only)."""
    query = db.query(Profile)
    if role is not None:
        query = query.filter(Profile.role == role.value)
    return query.order_by(Profile.created_at.desc()).all()


@router.patch("/{user_id}/role", response_model=ProfileOut)
def update_user_role(
    user_id: UUID,
    payload: AdminUserRoleUpdate,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> Profile:
    """Update a user's role, department, or active status (Admin only)."""
    user = db.query(Profile).filter(Profile.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if user.id == current_user.id and (
        payload.role != UserRole.ADMINISTRATOR or payload.is_active is False
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot demote or deactivate your own administrator account.",
        )

    was_active = user.is_active
    old_role = user.role
    old_dept = user.department_id

    if "department_id" in payload.model_fields_set:
        if payload.department_id is not None:
            dept = db.query(Department).filter(Department.id == payload.department_id).first()
            if dept is None:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found.")
        user.department_id = payload.department_id

    user.role = payload.role.value
    if payload.is_active is not None:
        user.is_active = payload.is_active

    active_changed = user.is_active != was_active
    if active_changed and user.is_active:
        audit_action = "user.approved"
    elif active_changed and not user.is_active:
        audit_action = "user.deactivated"
    elif user.department_id != old_dept and user.role == old_role:
        audit_action = "user.department_allocated"
    else:
        audit_action = "user.role_updated"

    log_audit(
        db,
        current_user.id,
        audit_action,
        "profile",
        user.id,
        {
            "role": user.role,
            "is_active": user.is_active,
            "department_id": str(user.department_id) if user.department_id else None,
        },
    )

    if active_changed:
        create_notification(
            db=db,
            user_id=user.id,
            issue_id=None,
            notif_type="account_status",
            title="Account Approved" if user.is_active else "Account Deactivated",
            message=(
                "Your CivicFix account has been approved and activated by an administrator."
                if user.is_active
                else "Your CivicFix account has been deactivated by an administrator."
            ),
        )

    db.commit()
    db.refresh(user)

    if active_changed:
        send_email_notification(
            user.email,
            "CivicFix: Account Approved" if user.is_active else "CivicFix: Account Deactivated",
            (
                f"Hello {user.full_name},\n\n"
                f"Your CivicFix account has been {'approved and activated' if user.is_active else 'deactivated'} by an administrator."
            ),
        )

    return user


class ModerationRequest(BaseModel):
    reason: str = Field(..., min_length=3, max_length=500)


class BanToggleRequest(BaseModel):
    action: Literal["ban", "unban"]
    reason: str | None = Field(default=None, max_length=500)


@router.post("/{user_id}/warn", status_code=status.HTTP_200_OK)
def warn_user(
    user_id: UUID,
    payload: ModerationRequest,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Issue an official policy warning to a citizen or field worker (Admin only)."""
    user = db.query(Profile).filter(Profile.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if user.role == UserRole.ADMINISTRATOR.value:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot warn an administrator.")

    create_notification(
        db,
        user.id,
        None,
        "moderation_warning",
        "Official Policy Warning",
        f"Administrator warning: {payload.reason}",
    )
    log_audit(
        db,
        current_user.id,
        "user.warned",
        "profile",
        user.id,
        {"email": user.email, "role": user.role, "reason": payload.reason},
    )
    db.commit()
    send_email_notification(
        user.email,
        "CivicFix: Official Policy Warning",
        f"Hello {user.full_name},\n\nYou have received an official warning from a CivicFix administrator:\n{payload.reason}\n\nRepeated violations may result in account suspension.",
    )
    return {"status": "warned", "user_id": str(user.id)}


@router.post("/{user_id}/moderate", response_model=ProfileOut)
def moderate_user(
    user_id: UUID,
    payload: BanToggleRequest,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> Profile:
    """Ban or unban a citizen or field worker account (Admin only)."""
    user = db.query(Profile).filter(Profile.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if user.role == UserRole.ADMINISTRATOR.value or user.id == current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot ban an administrator.")

    is_ban = payload.action == "ban"
    user.is_active = not is_ban
    reason_text = payload.reason or ("Policy violation" if is_ban else "Account reinstated by administrator")

    create_notification(
        db,
        user.id,
        None,
        "moderation_ban" if is_ban else "moderation_unban",
        "Account Suspended" if is_ban else "Account Reinstated",
        reason_text,
    )
    log_audit(
        db,
        current_user.id,
        "user.banned" if is_ban else "user.unbanned",
        "profile",
        user.id,
        {"email": user.email, "role": user.role, "reason": reason_text},
    )
    db.commit()
    db.refresh(user)
    send_email_notification(
        user.email,
        "CivicFix: Account Suspended" if is_ban else "CivicFix: Account Reinstated",
        f"Hello {user.full_name},\n\nYour CivicFix account status has been updated: {'Suspended' if is_ban else 'Reinstated'}.\nReason: {reason_text}",
    )
    return user
