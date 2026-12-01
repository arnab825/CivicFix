from datetime import datetime
from uuid import UUID

import phonenumbers
from pydantic import BaseModel, Field, field_validator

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

    @field_validator("phone")
    @classmethod
    def validate_and_normalize_phone(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            return None
        try:
            region = None if cleaned.startswith("+") else "IN"
            parsed = phonenumbers.parse(cleaned, region)
            if not phonenumbers.is_valid_number(parsed):
                raise ValueError("Invalid phone number.")
            return phonenumbers.format_number(parsed, phonenumbers.PhoneNumberFormat.E164)
        except phonenumbers.NumberParseException as exc:
            raise ValueError(
                "Enter a valid phone number (e.g. +91 98765 43210 or 10-digit mobile)."
            ) from exc


class AdminUserRoleUpdate(BaseModel):
    role: UserRole
    department_id: UUID | None = None
    is_active: bool | None = None
