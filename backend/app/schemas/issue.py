from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.issue import ImageType, IssueSeverity, IssueStatus
from app.schemas.common import CategoryOut, DepartmentOut, ORMBase
from app.schemas.user import ProfileOut


class IssueImageCreate(BaseModel):
    storage_path: str = Field(..., min_length=1, max_length=500)
    public_url: str = Field(..., min_length=1, max_length=700)
    image_type: ImageType = ImageType.REPORT


class IssueImageOut(ORMBase):
    id: UUID
    issue_id: UUID
    uploaded_by: UUID
    storage_path: str
    public_url: str
    image_type: str
    created_at: datetime


class IssueStatusHistoryOut(ORMBase):
    id: UUID
    issue_id: UUID
    from_status: str | None = None
    to_status: str
    changed_by: UUID
    note: str | None = None
    created_at: datetime


class IssueCommentCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)
    is_internal: bool = False


class IssueCommentOut(ORMBase):
    id: UUID
    issue_id: UUID
    author_id: UUID
    author: ProfileOut | None = None
    content: str
    is_internal: bool
    created_at: datetime


class IssueCreate(BaseModel):
    title: str = Field(..., min_length=5, max_length=200)
    description: str = Field(..., min_length=10, max_length=4000)
    category_id: UUID
    severity: IssueSeverity = IssueSeverity.MEDIUM
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    address: str | None = Field(default=None, max_length=300)
    preferred_language: str | None = Field(default="auto", max_length=16)


class IssueStatusUpdate(BaseModel):
    status: IssueStatus
    note: str | None = Field(default=None, max_length=1000)
    severity: IssueSeverity | None = None
    resolution_deadline: datetime | None = None


class IssueOut(ORMBase):
    id: UUID
    report_code: str
    title: str
    description: str
    category_id: UUID
    category: CategoryOut | None = None
    severity: str
    status: str
    latitude: float
    longitude: float
    address: str | None = None
    reporter_id: UUID
    reporter: ProfileOut | None = None
    ward_id: UUID | None = None
    department_id: UUID | None = None
    department: DepartmentOut | None = None
    assigned_worker_id: UUID | None = None
    resolution_deadline: datetime | None = None
    created_at: datetime
    updated_at: datetime
    images: list[IssueImageOut] = []
    preferred_language: str | None = None
    detected_language: str | None = None
    language_confidence: float | None = None
    is_code_switched: bool = False
    translated_title: str | None = None
    translated_description: str | None = None
    predicted_category_slug: str | None = None
    classification_confidence: float | None = None
    nlp_status: str = "pending"
    nlp_model_version: str | None = None
    moderation_status: str = "clean"
    moderation_reason: str | None = None
    moderation_confidence: float | None = None
    moderation_flags: str | None = None
    moderation_model_version: str | None = None
    moderation_reviewed_by: UUID | None = None
    moderation_reviewed_at: datetime | None = None
    moderation_notes: str | None = None


class IssueDetailOut(IssueOut):
    status_history: list[IssueStatusHistoryOut] = []
    comments: list[IssueCommentOut] = []


class FeedbackCreate(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    comment: str | None = Field(default=None, max_length=2000)


class FeedbackOut(ORMBase):
    id: UUID
    issue_id: UUID
    user_id: UUID
    rating: int
    comment: str | None = None
    created_at: datetime


class PublicReviewOut(ORMBase):
    id: UUID
    issue_id: UUID
    rating: int
    comment: str | None = None
    created_at: datetime
    user_name: str
    user_role: str
    user_avatar: str | None = None
