from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_roles
from app.models.user import Profile, UserRole
from app.schemas.user import AdminUserRoleUpdate, ProfileOut
from app.services.issue_service import log_audit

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

    user.role = payload.role.value
    if payload.department_id is not None:
        user.department_id = payload.department_id
    if payload.is_active is not None:
        user.is_active = payload.is_active

    log_audit(
        db,
        current_user.id,
        "user.role_updated",
        "profile",
        user.id,
        {"role": user.role, "department_id": str(user.department_id) if user.department_id else None},
    )
    db.commit()
    db.refresh(user)
    return user
