import enum
import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, String, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class IssueSeverity(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class IssueStatus(str, enum.Enum):
    SUBMITTED = "submitted"
    UNDER_REVIEW = "under_review"
    VERIFIED = "verified"
    ASSIGNED = "assigned"
    IN_PROGRESS = "in_progress"
    RESOLVED = "resolved"
    CLOSED = "closed"
    REJECTED = "rejected"
    ON_HOLD = "on_hold"
    REOPENED = "reopened"


class ImageType(str, enum.Enum):
    REPORT = "report"
    BEFORE = "before"
    AFTER = "after"


class IssueCategory(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Predefined civic issue categories."""

    __tablename__ = "issue_categories"

    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    icon: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    issues: Mapped[list["Issue"]] = relationship("Issue", back_populates="category")


class Issue(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Core civic issue report."""

    __tablename__ = "issues"

    report_code: Mapped[str] = mapped_column(String(24), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("issue_categories.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    severity: Mapped[str] = mapped_column(
        String(24), default=IssueSeverity.MEDIUM.value, nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(
        String(32), default=IssueStatus.SUBMITTED.value, nullable=False, index=True
    )
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    address: Mapped[str | None] = mapped_column(String(300), nullable=True)

    reporter_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    organization_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("organizations.id", ondelete="SET NULL"), nullable=True, index=True
    )
    ward_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("wards.id", ondelete="SET NULL"), nullable=True, index=True
    )
    department_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    assigned_worker_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True, index=True
    )
    resolution_deadline: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    resolved_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    resolution_verification_status: Mapped[str | None] = mapped_column(
        String(32), nullable=True, index=True
    )
    citizen_dispute_reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Multilingual NLP enrichment fields (non-blocking, preserves original title & description)
    preferred_language: Mapped[str | None] = mapped_column(String(16), nullable=True, default="auto")
    detected_language: Mapped[str | None] = mapped_column(String(16), nullable=True)
    language_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_code_switched: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    translated_title: Mapped[str | None] = mapped_column(String(300), nullable=True)
    translated_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    predicted_category_slug: Mapped[str | None] = mapped_column(String(100), nullable=True)
    classification_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    nlp_status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)
    nlp_model_version: Mapped[str | None] = mapped_column(String(128), nullable=True)
    embedding_vector: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Spam & abuse moderation screening (human admin retains final decision)
    moderation_status: Mapped[str] = mapped_column(String(24), default="clean", nullable=False)
    moderation_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    moderation_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    moderation_flags: Mapped[str | None] = mapped_column(Text, nullable=True)
    moderation_model_version: Mapped[str | None] = mapped_column(String(128), nullable=True)
    moderation_reviewed_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    moderation_reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    moderation_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    category: Mapped["IssueCategory"] = relationship("IssueCategory", back_populates="issues")
    department: Mapped["Department | None"] = relationship("Department", back_populates="issues")
    reporter: Mapped["Profile"] = relationship("Profile", foreign_keys=[reporter_id])
    assigned_worker: Mapped["Profile | None"] = relationship("Profile", foreign_keys=[assigned_worker_id])
    images: Mapped[list["IssueImage"]] = relationship(
        "IssueImage", back_populates="issue", cascade="all, delete-orphan"
    )
    status_history: Mapped[list["IssueStatusHistory"]] = relationship(
        "IssueStatusHistory",
        back_populates="issue",
        cascade="all, delete-orphan",
        order_by="IssueStatusHistory.created_at",
    )
    comments: Mapped[list["IssueComment"]] = relationship(
        "IssueComment",
        back_populates="issue",
        cascade="all, delete-orphan",
        order_by="IssueComment.created_at",
    )


class IssueImage(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Metadata and storage path for issue photographs."""

    __tablename__ = "issue_images"

    issue_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("issues.id", ondelete="CASCADE"), nullable=False, index=True
    )
    uploaded_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    storage_path: Mapped[str] = mapped_column(String(500), nullable=False)
    public_url: Mapped[str] = mapped_column(String(700), nullable=False)
    image_type: Mapped[str] = mapped_column(
        String(24), default=ImageType.REPORT.value, nullable=False
    )

    issue: Mapped["Issue"] = relationship("Issue", back_populates="images")


class IssueStatusHistory(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Immutable audit trail of issue status transitions."""

    __tablename__ = "issue_status_history"

    issue_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("issues.id", ondelete="CASCADE"), nullable=False, index=True
    )
    from_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    to_status: Mapped[str] = mapped_column(String(32), nullable=False)
    changed_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    note: Mapped[str | None] = mapped_column(Text, nullable=True)

    issue: Mapped["Issue"] = relationship("Issue", back_populates="status_history")


class IssueComment(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Comments on an issue."""

    __tablename__ = "issue_comments"

    issue_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("issues.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    is_internal: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    issue: Mapped["Issue"] = relationship("Issue", back_populates="comments")
    author: Mapped["Profile"] = relationship("Profile")


class IssueReaction(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Community reactions / upvotes on public issues."""

    __tablename__ = "issue_reactions"
    __table_args__ = (
        UniqueConstraint("issue_id", "user_id", "reaction_type", name="uq_issue_user_reaction"),
    )

    issue_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("issues.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reaction_type: Mapped[str] = mapped_column(String(24), nullable=False)
