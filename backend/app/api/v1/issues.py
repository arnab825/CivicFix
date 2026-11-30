import hashlib
import time
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user, get_optional_user
from app.models.issue import Issue, IssueComment, IssueImage, IssueStatus
from app.models.operations import Feedback
from app.models.user import Profile, UserRole
from app.schemas.issue import (
    FeedbackCreate,
    FeedbackOut,
    IssueCommentCreate,
    IssueCommentOut,
    IssueCreate,
    IssueDetailOut,
    IssueImageCreate,
    IssueImageOut,
    IssueOut,
    IssueStatusUpdate,
    PublicReviewOut,
)
from app.services.issue_service import create_issue, transition_issue_status

router = APIRouter(prefix="/issues", tags=["Issues"])


@router.get("", response_model=list[IssueOut])
def list_issues(
    status_filter: str | None = Query(default=None, alias="status"),
    severity: str | None = Query(default=None),
    category_id: UUID | None = Query(default=None),
    department_id: UUID | None = Query(default=None),
    mine: bool = Query(default=False),
    search: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: Profile | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> list[Issue]:
    """List issues with filtering and search. Publicly accessible for map/explore."""
    query = db.query(Issue).options(
        joinedload(Issue.category),
        joinedload(Issue.department),
        joinedload(Issue.images),
        joinedload(Issue.reporter),
    )

    if mine:
        if current_user is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
        query = query.filter(Issue.reporter_id == current_user.id)

    if status_filter:
        query = query.filter(Issue.status == status_filter)
    if severity:
        query = query.filter(Issue.severity == severity)
    if category_id:
        query = query.filter(Issue.category_id == category_id)
    if department_id:
        query = query.filter(Issue.department_id == department_id)
    if search:
        pattern = f"%{search}%"
        query = query.filter(
            or_(
                Issue.title.ilike(pattern),
                Issue.description.ilike(pattern),
                Issue.report_code.ilike(pattern),
                Issue.address.ilike(pattern),
            )
        )

    return query.order_by(Issue.created_at.desc()).offset(offset).limit(limit).all()


@router.post("", response_model=IssueOut, status_code=status.HTTP_201_CREATED)
def submit_issue(
    payload: IssueCreate,
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Issue:
    """Create a new civic issue report."""
    return create_issue(db=db, payload=payload, reporter=current_user)


@router.get("/{issue_id}", response_model=IssueDetailOut)
def get_issue(
    issue_id: UUID,
    current_user: Profile | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> Issue:
    """Get full issue details including status history and comments."""
    issue = (
        db.query(Issue)
        .options(
            joinedload(Issue.category),
            joinedload(Issue.department),
            joinedload(Issue.images),
            joinedload(Issue.status_history),
            joinedload(Issue.comments).joinedload(IssueComment.author),
        )
        .filter(Issue.id == issue_id)
        .first()
    )
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")

    # Hide internal comments from non-staff users
    if current_user is None or current_user.role == UserRole.CITIZEN.value:
        issue.comments = [c for c in issue.comments if not c.is_internal]
    return issue


@router.patch("/{issue_id}/status", response_model=IssueOut)
def update_issue_status(
    issue_id: UUID,
    payload: IssueStatusUpdate,
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Issue:
    """Transition an issue's status with state-machine and role validation."""
    issue = db.query(Issue).filter(Issue.id == issue_id).first()
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")
    return transition_issue_status(db=db, issue=issue, payload=payload, actor=current_user)


@router.post("/{issue_id}/images", response_model=IssueImageOut, status_code=status.HTTP_201_CREATED)
def add_issue_image(
    issue_id: UUID,
    payload: IssueImageCreate,
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> IssueImage:
    """Attach an uploaded Supabase Storage image to an issue."""
    issue = db.query(Issue).filter(Issue.id == issue_id).first()
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")

    image = IssueImage(
        issue_id=issue.id,
        uploaded_by=current_user.id,
        storage_path=payload.storage_path,
        public_url=payload.public_url,
        image_type=payload.image_type.value,
    )
    db.add(image)
    db.commit()
    db.refresh(image)
    return image


@router.post("/{issue_id}/upload", response_model=IssueImageOut, status_code=status.HTTP_201_CREATED)
def upload_issue_image(
    issue_id: UUID,
    file: UploadFile = File(...),
    image_type: str = Query(default="report"),
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> IssueImage:
    """Upload an image file to Cloudinary from the backend using signed credentials."""
    settings = get_settings()
    if not settings.CLOUDINARY_CLOUD_NAME or not settings.CLOUDINARY_API_KEY or not settings.CLOUDINARY_API_SECRET:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Cloudinary credentials are not configured on the backend.",
        )

    issue = db.query(Issue).filter(Issue.id == issue_id).first()
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")

    timestamp = int(time.time())
    folder = f"civicfix/{issue.report_code}"
    params_to_sign = f"folder={folder}&timestamp={timestamp}{settings.CLOUDINARY_API_SECRET}"
    signature = hashlib.sha1(params_to_sign.encode("utf-8")).hexdigest()

    file_bytes = file.file.read()
    resp = httpx.post(
        f"https://api.cloudinary.com/v1_1/{settings.CLOUDINARY_CLOUD_NAME}/image/upload",
        data={
            "api_key": settings.CLOUDINARY_API_KEY,
            "timestamp": str(timestamp),
            "folder": folder,
            "signature": signature,
        },
        files={"file": (file.filename or "upload.jpg", file_bytes, file.content_type or "image/jpeg")},
        timeout=30.0,
    )
    if resp.status_code >= 400:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Cloudinary upload failed.")

    data = resp.json()
    image = IssueImage(
        issue_id=issue.id,
        uploaded_by=current_user.id,
        storage_path=data["public_id"],
        public_url=data["secure_url"],
        image_type=image_type,
    )
    db.add(image)
    db.commit()
    db.refresh(image)
    return image


@router.post("/{issue_id}/comments", response_model=IssueCommentOut, status_code=status.HTTP_201_CREATED)
def add_comment(
    issue_id: UUID,
    payload: IssueCommentCreate,
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> IssueComment:
    """Add a comment to an issue."""
    issue = db.query(Issue).filter(Issue.id == issue_id).first()
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")

    is_internal = payload.is_internal and current_user.role != UserRole.CITIZEN.value
    comment = IssueComment(
        issue_id=issue.id,
        author_id=current_user.id,
        content=payload.content,
        is_internal=is_internal,
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return comment


@router.post("/{issue_id}/feedback", response_model=FeedbackOut, status_code=status.HTTP_201_CREATED)
def submit_feedback(
    issue_id: UUID,
    payload: FeedbackCreate,
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Feedback:
    """Submit citizen feedback for a resolved or closed issue."""
    issue = db.query(Issue).filter(Issue.id == issue_id).first()
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")
    if issue.reporter_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the reporter can submit feedback.")
    if issue.status not in {IssueStatus.RESOLVED.value, IssueStatus.CLOSED.value}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Feedback is only allowed after resolution.")

    existing = db.query(Feedback).filter(Feedback.issue_id == issue.id).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Feedback already submitted for this issue.")

    fb = Feedback(
        issue_id=issue.id,
        user_id=current_user.id,
        rating=payload.rating,
        comment=payload.comment,
    )
    db.add(fb)
    db.commit()
    db.refresh(fb)
    return fb


@router.get("/public/reviews", response_model=list[PublicReviewOut])
def list_public_reviews(
    limit: int = Query(default=6, ge=1, le=20),
    db: Session = Depends(get_db),
) -> list[PublicReviewOut]:
    """Return real citizen reviews joined with their authenticated user profile."""
    rows = (
        db.query(Feedback, Profile)
        .join(Profile, Feedback.user_id == Profile.id)
        .order_by(Feedback.created_at.desc())
        .limit(limit)
        .all()
    )
    return [
        PublicReviewOut(
            id=fb.id,
            issue_id=fb.issue_id,
            rating=fb.rating,
            comment=fb.comment,
            created_at=fb.created_at,
            user_name=prof.full_name,
            user_role=prof.role.replace("_", " ").title(),
            user_avatar=prof.avatar_url,
        )
        for fb, prof in rows
    ]
