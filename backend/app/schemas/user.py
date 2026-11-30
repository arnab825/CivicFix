from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.user import UserRole
from app.schemas.common import DepartmentOut, ORMBase


class ProfileOut(ORMBase):
    id: UUID
    email: str
    full_name: str
    role: str
    department_id: UUID | None = None
    department: DepartmentOut | None = None
    phone: str | None = None
    avatar_url: str | None = None
    is_active: bool
    created_at: datetime


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    phone: str | None = Field(default=None, max_length=32)
    avatar_url: str | None = Field(default=None, max_length=500)


class AdminUserRoleUpdate(BaseModel):
    role: UserRole
    department_id: UUID | None = None
    is_active: bool | None = None
