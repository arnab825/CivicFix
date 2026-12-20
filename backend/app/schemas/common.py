from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class ORMBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class MessageResponse(BaseModel):
    message: str


class DepartmentOut(ORMBase):
    id: UUID
    name: str
    description: str | None = None
    contact_email: str | None = None
    responsibilities: list[str] | None = None
    coverage_notes: str | None = None
    is_active: bool
    created_at: datetime


class PublicDepartmentOut(BaseModel):
    id: UUID
    name: str
    description: str | None = None
    responsibilities: list[str] = []
    supported_categories: list[dict[str, str]] = []
    ward_coverage: list[str] = []
    coverage_notes: str | None = None
    is_active: bool


class DepartmentCreate(BaseModel):
    name: str
    description: str | None = None
    contact_email: str | None = None
    responsibilities: list[str] | None = None
    coverage_notes: str | None = None


class DepartmentUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    contact_email: str | None = None
    responsibilities: list[str] | None = None
    coverage_notes: str | None = None
    is_active: bool | None = None


class CategoryOut(ORMBase):
    id: UUID
    name: str
    slug: str
    icon: str | None = None
    is_active: bool


class CategoryCreate(BaseModel):
    name: str
    slug: str
    icon: str | None = None


class CategoryUpdate(BaseModel):
    name: str | None = None
    icon: str | None = None
    is_active: bool | None = None
