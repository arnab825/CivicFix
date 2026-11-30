from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.operations import AssignmentStatus
from app.schemas.common import ORMBase
from app.schemas.issue import IssueOut
from app.schemas.user import ProfileOut


class AssignmentCreate(BaseModel):
    issue_id: UUID
    department_id: UUID
    worker_id: UUID | None = None
    resolution_deadline: datetime | None = None
    notes: str | None = Field(default=None, max_length=1000)


class AssignmentUpdate(BaseModel):
    status: AssignmentStatus
    notes: str | None = Field(default=None, max_length=1000)


class AssignmentOut(ORMBase):
    id: UUID
    issue_id: UUID
    worker_id: UUID
    assigned_by: UUID
    status: str
    notes: str | None = None
    created_at: datetime
    updated_at: datetime
    issue: IssueOut | None = None
    worker: ProfileOut | None = None


class NotificationOut(ORMBase):
    id: UUID
    user_id: UUID
    issue_id: UUID | None = None
    type: str
    title: str
    message: str
    is_read: bool
    created_at: datetime


class AuditLogOut(ORMBase):
    id: UUID
    actor_id: UUID | None = None
    action: str
    entity_type: str
    entity_id: UUID | None = None
    details: dict | None = None
    created_at: datetime


class AnalyticsSummaryOut(BaseModel):
    total_issues: int
    pending_issues: int
    verified_issues: int
    assigned_issues: int
    in_progress_issues: int
    resolved_issues: int
    overdue_issues: int
    avg_resolution_hours: float | None = None


class CategoryStat(BaseModel):
    category: str
    count: int


class DepartmentStat(BaseModel):
    department: str
    total: int
    resolved: int


class MonthlyTrendStat(BaseModel):
    month: str
    count: int


class AnalyticsTrendsOut(BaseModel):
    by_category: list[CategoryStat]
    by_department: list[DepartmentStat]
    monthly_trends: list[MonthlyTrendStat]
