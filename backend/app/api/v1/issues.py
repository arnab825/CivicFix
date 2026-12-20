import hashlib
import time
from typing import Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user, get_optional_user, require_roles
from app.models.issue import ImageType, Issue, IssueComment, IssueImage, IssueStatus
from app.models.operations import Feedback
from app.models.user import Department, Profile, UserRole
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
from app.services.nlp import enrich_issue_nlp_background

router = APIRouter(prefix="/issues", tags=["Issues"])


@router.get("", response_model=list[IssueOut])
def list_issues(
    status_filter: str | None = Query(default=None, alias="status"),
    severity: str | None = Query(default=None),
    category_id: UUID | None = Query(default=None),
    department_id: UUID | None = Query(default=None),
    mine: bool = Query(default=False),
    search: str | None = Query(default=None),
    min_lat: float | None = Query(default=None),
    max_lat: float | None = Query(default=None),
    min_lng: float | None = Query(default=None),
    max_lng: float | None = Query(default=None),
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
    if (
        min_lat is not None
        and max_lat is not None
        and min_lng is not None
        and max_lng is not None
    ):
        query = query.filter(
            Issue.latitude.between(min_lat, max_lat),
            Issue.longitude.between(min_lng, max_lng),
        )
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


@router.get("/map-clusters")
def get_map_clusters(
    zoom: int = Query(default=12, ge=1, le=18),
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
):
    """Aggregate large issue volumes into geographic grid clusters for scalable map rendering."""
    from sqlalchemy import Numeric, cast, func

    precision = 0 if zoom <= 6 else 1 if zoom <= 10 else 2 if zoom <= 13 else 3
    lat_bucket = func.round(cast(Issue.latitude, Numeric), precision).label("lat")
    lng_bucket = func.round(cast(Issue.longitude, Numeric), precision).label("lng")

    q = db.query(lat_bucket, lng_bucket, func.count(Issue.id).label("count"))
    if status_filter:
        q = q.filter(Issue.status == status_filter)
    rows = q.group_by(lat_bucket, lng_bucket).limit(500).all()
    return [
        {"lat": float(r.lat), "lng": float(r.lng), "count": int(r.count)}
        for r in rows
        if r.lat is not None and r.lng is not None
    ]


@router.post("", response_model=IssueOut, status_code=status.HTTP_201_CREATED)
def submit_issue(
    payload: IssueCreate,
    background_tasks: BackgroundTasks,
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Issue:
    """Create a new civic issue report and enqueue non-blocking multilingual NLP enrichment."""
    issue = create_issue(db=db, payload=payload, reporter=current_user)
    background_tasks.add_task(enrich_issue_nlp_background, issue.id)
    return issue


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


def _ensure_issue_image_access(db: Session, issue: Issue, current_user: Profile) -> None:
    """Allow image uploads only by administrators, the reporter, primary worker, or supporting workers."""
    if current_user.role == UserRole.ADMINISTRATOR.value:
        return
    if issue.reporter_id == current_user.id or issue.assigned_worker_id == current_user.id:
        return
    from app.models.government import DepartmentCoordination

    is_supporting_worker = (
        db.query(DepartmentCoordination.id)
        .filter(
            DepartmentCoordination.issue_id == issue.id,
            DepartmentCoordination.assigned_worker_id == current_user.id,
        )
        .first()
        is not None
    )
    if not is_supporting_worker:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to upload images for this issue.",
        )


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
    _ensure_issue_image_access(db, issue, current_user)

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
    image_type: ImageType = Query(default=ImageType.REPORT),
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
    _ensure_issue_image_access(db, issue, current_user)

    if file.content_type and not file.content_type.startswith("image/"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only image files are allowed.")

    file_bytes = file.file.read()
    if len(file_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Image size exceeds 10MB limit.")

    timestamp = int(time.time())
    folder = f"civicfix/{issue.report_code}"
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
        image_type=image_type.value,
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


class CitizenVerifyRequest(BaseModel):
    action: Literal["confirm", "dispute"]
    reason: str | None = None


@router.post("/{issue_id}/citizen-verify", response_model=IssueOut)
def citizen_verify_resolution(
    issue_id: UUID,
    payload: CitizenVerifyRequest,
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Issue:
    """Allow the reporting citizen to confirm or dispute a resolved issue."""
    from app.models.government import (
        CoordinationStatus,
        DepartmentCoordination,
        Escalation,
        EscalationLevel,
    )
    from app.models.issue import IssueStatusHistory
    from app.services.issue_service import create_notification, log_audit

    issue = db.query(Issue).filter(Issue.id == issue_id).first()
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")
    if issue.reporter_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the reporting citizen can confirm or dispute resolution.",
        )
    if issue.status not in {IssueStatus.RESOLVED.value, IssueStatus.CLOSED.value}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Issue must be resolved before citizen verification.",
        )

    prev = issue.status
    if payload.action == "confirm":
        incomplete = (
            db.query(DepartmentCoordination)
            .filter(
                DepartmentCoordination.issue_id == issue.id,
                DepartmentCoordination.status != CoordinationStatus.COMPLETED.value,
            )
            .count()
        )
        if incomplete > 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Supporting department coordination tasks are still incomplete.",
            )
        issue.resolution_verification_status = "confirmed"
        issue.status = IssueStatus.CLOSED.value
        note = "Resolution confirmed by citizen."
    else:
        reason = (payload.reason or "").strip() or "Citizen disputed resolution quality."
        issue.resolution_verification_status = "disputed"
        issue.citizen_dispute_reason = reason
        issue.status = IssueStatus.REOPENED.value
        note = f"Citizen disputed resolution: {reason}"

        if issue.organization_id:
            db.add(
                Escalation(
                    issue_id=issue.id,
                    organization_id=issue.organization_id,
                    level=EscalationLevel.GOV_ADMIN.value,
                    reason=note,
                    escalated_by=current_user.id,
                )
            )
        from app.models.operations import Assignment, AssignmentStatus

        latest_assign = (
            db.query(Assignment)
            .filter(Assignment.issue_id == issue.id)
            .order_by(Assignment.created_at.desc())
            .first()
        )
        if latest_assign and latest_assign.status == AssignmentStatus.COMPLETED.value:
            latest_assign.status = AssignmentStatus.ACCEPTED.value
            latest_assign.notes = note
        if issue.assigned_worker_id:
            create_notification(
                db,
                issue.assigned_worker_id,
                issue.id,
                "resolution_disputed",
                "Resolution Disputed by Citizen",
                f"{issue.report_code} was reopened: {reason}",
            )
        admins = db.query(Profile).filter(Profile.role == UserRole.ADMINISTRATOR.value).all()
        for adm in admins:
            create_notification(
                db,
                adm.id,
                issue.id,
                "resolution_disputed",
                "Citizen Disputed Resolution",
                f"{issue.report_code}: {reason}",
            )

    db.add(
        IssueStatusHistory(
            issue_id=issue.id,
            from_status=prev,
            to_status=issue.status,
            changed_by=current_user.id,
            note=note,
        )
    )
    log_audit(
        db,
        current_user.id,
        f"issue.citizen_{payload.action}",
        "issue",
        issue.id,
        {"reason": payload.reason},
    )
    db.commit()
    db.refresh(issue)
    return issue


@router.get("/{issue_id}/coordinations")
def get_issue_coordinations(
    issue_id: UUID,
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return ward and multi-department coordination progress for an issue."""
    from app.models.government import DepartmentCoordination, Ward
    from app.models.user import Department

    issue = db.query(Issue).filter(Issue.id == issue_id).first()
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")

    coords = (
        db.query(DepartmentCoordination)
        .filter(DepartmentCoordination.issue_id == issue.id)
        .order_by(DepartmentCoordination.created_at.asc())
        .all()
    )
    coord_worker_ids = {c.assigned_worker_id for c in coords if c.assigned_worker_id}
    is_allowed = (
        current_user.role == UserRole.ADMINISTRATOR.value
        or issue.reporter_id == current_user.id
        or issue.assigned_worker_id == current_user.id
        or current_user.id in coord_worker_ids
    )
    if not is_allowed:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    ward_name: str | None = None
    if issue.ward_id:
        ward = db.query(Ward).filter(Ward.id == issue.ward_id).first()
        if ward:
            ward_name = f"{ward.name} ({ward.code})"

    dept_ids = {c.department_id for c in coords}
    if issue.department_id:
        dept_ids.add(issue.department_id)
    dept_map = (
        {d.id: d for d in db.query(Department).filter(Department.id.in_(dept_ids)).all()}
        if dept_ids
        else {}
    )

    worker_ids = set(coord_worker_ids)
    if issue.assigned_worker_id:
        worker_ids.add(issue.assigned_worker_id)
    worker_map = (
        {w.id: w for w in db.query(Profile).filter(Profile.id.in_(worker_ids)).all()}
        if worker_ids
        else {}
    )

    return {
        "ward_name": ward_name,
        "primary_department_name": (
            dept_map[issue.department_id].name if issue.department_id in dept_map else None
        ),
        "primary_worker_name": (
            worker_map[issue.assigned_worker_id].full_name
            if issue.assigned_worker_id in worker_map
            else None
        ),
        "coordinations": [
            {
                "id": str(c.id),
                "department_name": dept_map[c.department_id].name if c.department_id in dept_map else "Department",
                "role_type": c.role_type,
                "task_description": c.task_description,
                "status": c.status,
                "assigned_worker_id": str(c.assigned_worker_id) if c.assigned_worker_id else None,
                "assigned_worker_name": (
                    worker_map[c.assigned_worker_id].full_name
                    if c.assigned_worker_id in worker_map
                    else None
                ),
                "deadline": c.deadline.isoformat() if c.deadline else None,
            }
            for c in coords
        ],
    }


_VALID_REACTIONS = ("support", "urgent", "affecting_me")


class ReactionToggleRequest(BaseModel):
    reaction_type: str = Field(..., pattern="^(support|urgent|affecting_me)$")


def _reaction_summary(db: Session, issue_id: UUID, user_id: UUID | None) -> dict:
    from app.models.issue import IssueReaction

    rows = db.query(IssueReaction).filter(IssueReaction.issue_id == issue_id).all()
    counts = {r: 0 for r in _VALID_REACTIONS}
    my_reactions: list[str] = []
    for row in rows:
        if row.reaction_type in counts:
            counts[row.reaction_type] += 1
        if user_id and row.user_id == user_id:
            my_reactions.append(row.reaction_type)
    return {
        "counts": counts,
        "total": sum(counts.values()),
        "my_reactions": my_reactions,
    }


@router.get("/{issue_id}/reactions")
def get_issue_reactions(
    issue_id: UUID,
    current_user: Profile | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Get community reaction counts and the current user's active reactions."""
    issue = db.query(Issue).filter(Issue.id == issue_id).first()
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")
    return _reaction_summary(db, issue_id, current_user.id if current_user else None)


@router.post("/{issue_id}/reactions")
def toggle_issue_reaction(
    issue_id: UUID,
    payload: ReactionToggleRequest,
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Toggle a community reaction (support, urgent, affecting_me) on an issue."""
    from app.models.issue import IssueReaction

    issue = db.query(Issue).filter(Issue.id == issue_id).first()
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")

    existing = (
        db.query(IssueReaction)
        .filter(
            IssueReaction.issue_id == issue_id,
            IssueReaction.user_id == current_user.id,
            IssueReaction.reaction_type == payload.reaction_type,
        )
        .first()
    )
    if existing:
        db.delete(existing)
    else:
        db.add(
            IssueReaction(
                issue_id=issue_id,
                user_id=current_user.id,
                reaction_type=payload.reaction_type,
            )
        )
    db.commit()
    return _reaction_summary(db, issue_id, current_user.id)


class ModerationDecisionRequest(BaseModel):
    action: Literal["mark_legitimate", "confirm_spam", "dismiss_flag"]
    notes: str | None = Field(default=None, max_length=1000)


@router.post("/{issue_id}/moderation", response_model=IssueOut)
def review_issue_moderation(
    issue_id: UUID,
    payload: ModerationDecisionRequest,
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Issue:
    """Allow administrators to review, approve, dismiss, or confirm spam flags on an issue."""
    if current_user.role != UserRole.ADMINISTRATOR.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only administrators can perform moderation reviews.",
        )
    issue = db.query(Issue).filter(Issue.id == issue_id).first()
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")

    from app.services.nlp import ModerationReviewService

    return ModerationReviewService.apply_admin_decision(
        db=db,
        issue=issue,
        admin=current_user,
        action=payload.action,
        notes=payload.notes,
    )


class IssueRerouteRequest(BaseModel):
    department_id: UUID
    reason: str = Field(..., min_length=3, max_length=500)
    supporting_department_ids: list[UUID] = Field(default_factory=list)


@router.post("/{issue_id}/reroute", response_model=IssueOut)
def reroute_issue_department(
    issue_id: UUID,
    payload: IssueRerouteRequest,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> Issue:
    """Reassign an issue to a responsible department, record routing history, and request supporting departments."""
    issue = db.query(Issue).filter(Issue.id == issue_id).first()
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")

    from app.services.routing_service import RoutingService

    try:
        RoutingService.reroute_issue(
            db=db,
            issue=issue,
            to_department_id=payload.department_id,
            actor=current_user,
            reason=payload.reason,
            supporting_department_ids=payload.supporting_department_ids,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))

    db.commit()
    db.refresh(issue)
    return issue


@router.get("/{issue_id}/routing-history")
def get_issue_routing_history(
    issue_id: UUID,
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return structured department routing and reassignment history for an authorized user."""
    issue = db.query(Issue).filter(Issue.id == issue_id).first()
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")

    if (
        current_user.role != UserRole.ADMINISTRATOR.value
        and issue.reporter_id != current_user.id
        and issue.assigned_worker_id != current_user.id
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view routing history.")

    from app.models.government import IssueRoutingHistory

    rows = (
        db.query(IssueRoutingHistory)
        .filter(IssueRoutingHistory.issue_id == issue.id)
        .order_by(IssueRoutingHistory.created_at.asc())
        .all()
    )
    depts = {d.id: d.name for d in db.query(Department).all()}
    return [
        {
            "id": str(r.id),
            "from_department_id": str(r.from_department_id) if r.from_department_id else None,
            "from_department_name": depts.get(r.from_department_id) if r.from_department_id else None,
            "to_department_id": str(r.to_department_id) if r.to_department_id else None,
            "to_department_name": depts.get(r.to_department_id) if r.to_department_id else None,
            "routing_mode": r.routing_mode,
            "reason": r.reason,
            "confidence": r.confidence,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]
