import secrets
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.issue import Issue, IssueStatus, IssueStatusHistory
from app.models.operations import AuditLog, Notification
from app.models.user import Profile, UserRole
from app.schemas.issue import IssueCreate, IssueStatusUpdate
from app.services.email_service import send_email_notification

# Validated state machine transitions
ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    IssueStatus.SUBMITTED.value: {
        IssueStatus.UNDER_REVIEW.value,
        IssueStatus.VERIFIED.value,
        IssueStatus.REJECTED.value,
    },
    IssueStatus.UNDER_REVIEW.value: {
        IssueStatus.VERIFIED.value,
        IssueStatus.REJECTED.value,
        IssueStatus.ON_HOLD.value,
    },
    IssueStatus.VERIFIED.value: {
        IssueStatus.ASSIGNED.value,
        IssueStatus.ON_HOLD.value,
        IssueStatus.REJECTED.value,
    },
    IssueStatus.ASSIGNED.value: {
        IssueStatus.IN_PROGRESS.value,
        IssueStatus.ON_HOLD.value,
        IssueStatus.VERIFIED.value,
    },
    IssueStatus.IN_PROGRESS.value: {
        IssueStatus.RESOLVED.value,
        IssueStatus.ON_HOLD.value,
    },
    IssueStatus.ON_HOLD.value: {
        IssueStatus.UNDER_REVIEW.value,
        IssueStatus.VERIFIED.value,
        IssueStatus.ASSIGNED.value,
        IssueStatus.IN_PROGRESS.value,
        IssueStatus.REJECTED.value,
    },
    IssueStatus.RESOLVED.value: {
        IssueStatus.CLOSED.value,
        IssueStatus.REOPENED.value,
    },
    IssueStatus.REOPENED.value: {
        IssueStatus.UNDER_REVIEW.value,
        IssueStatus.ASSIGNED.value,
        IssueStatus.IN_PROGRESS.value,
    },
    IssueStatus.CLOSED.value: {
        IssueStatus.REOPENED.value,
    },
    IssueStatus.REJECTED.value: {
        IssueStatus.REOPENED.value,
    },
}


def generate_report_code() -> str:
    year = datetime.now(timezone.utc).year
    suffix = secrets.token_hex(3).upper()
    return f"CF-{year}-{suffix}"


def create_notification(
    db: Session,
    user_id: UUID,
    issue_id: UUID | None,
    notif_type: str,
    title: str,
    message: str,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        issue_id=issue_id,
        type=notif_type,
        title=title,
        message=message,
    )
    db.add(notif)
    return notif


def log_audit(
    db: Session,
    actor_id: UUID | None,
    action: str,
    entity_type: str,
    entity_id: UUID | None = None,
    details: dict | None = None,
) -> AuditLog:
    entry = AuditLog(
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details,
    )
    db.add(entry)
    return entry


def create_issue(db: Session, payload: IssueCreate, reporter: Profile) -> Issue:
    issue = Issue(
        report_code=generate_report_code(),
        title=payload.title,
        description=payload.description,
        category_id=payload.category_id,
        severity=payload.severity.value,
        status=IssueStatus.SUBMITTED.value,
        latitude=payload.latitude,
        longitude=payload.longitude,
        address=payload.address,
        preferred_language=(payload.preferred_language or "auto"),
        reporter_id=reporter.id,
    )
    db.add(issue)
    db.flush()

    from app.services.routing_service import RoutingService

    RoutingService.route_issue(db, issue, actor_id=reporter.id)

    history = IssueStatusHistory(
        issue_id=issue.id,
        from_status=None,
        to_status=IssueStatus.SUBMITTED.value,
        changed_by=reporter.id,
        note="Issue submitted by citizen.",
    )
    db.add(history)

    create_notification(
        db=db,
        user_id=reporter.id,
        issue_id=issue.id,
        notif_type="issue_submitted",
        title="Issue Submitted",
        message=f"Your report {issue.report_code} has been submitted and is awaiting review.",
    )
    log_audit(db, reporter.id, "issue.created", "issue", issue.id, {"report_code": issue.report_code})
    db.commit()
    db.refresh(issue)
    send_email_notification(
        to_email=reporter.email,
        subject=f"[CivicFix] Report {issue.report_code} Submitted",
        body=f"Hello {reporter.full_name},\n\nYour report '{issue.title}' ({issue.report_code}) has been received and is awaiting review.\n\nThank you,\nCivicFix",
    )
    return issue


def has_incomplete_coordinations(db: Session, issue_id) -> bool:
    """Return True if any supporting/primary coordination tasks for this issue are not completed."""
    from app.models.government import CoordinationStatus, DepartmentCoordination

    return (
        db.query(DepartmentCoordination)
        .filter(
            DepartmentCoordination.issue_id == issue_id,
            DepartmentCoordination.status != CoordinationStatus.COMPLETED.value,
        )
        .count()
        > 0
    )


def transition_issue_status(
    db: Session,
    issue: Issue,
    payload: IssueStatusUpdate,
    actor: Profile,
) -> Issue:
    target_status = payload.status.value
    current_status = issue.status

    if target_status == current_status:
        # Idempotent: avoid inserting duplicate timeline entries on double-clicks
        return issue

    if (
        target_status in {IssueStatus.RESOLVED.value, IssueStatus.CLOSED.value}
        and has_incomplete_coordinations(db, issue.id)
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot resolve or close issue while supporting department coordination tasks remain incomplete.",
        )

    allowed = ALLOWED_TRANSITIONS.get(current_status, set())
    if target_status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status transition from '{current_status}' to '{target_status}'.",
        )

    # Role-specific transition guards
    if actor.role == UserRole.CITIZEN.value:
        if issue.reporter_id != actor.id or target_status != IssueStatus.REOPENED.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Citizens can only request reopening of their own resolved/closed issues.",
            )
    elif actor.role == UserRole.FIELD_WORKER.value:
        if issue.assigned_worker_id != actor.id or target_status not in {
            IssueStatus.IN_PROGRESS.value,
            IssueStatus.RESOLVED.value,
            IssueStatus.ON_HOLD.value,
        }:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Field workers can only update progress or resolve their assigned issues.",
            )

    issue.status = target_status
    if target_status == IssueStatus.RESOLVED.value:
        if issue.resolved_at is None:
            issue.resolved_at = datetime.now(timezone.utc)
        if not issue.resolution_verification_status:
            issue.resolution_verification_status = "pending_citizen"

    if payload.severity is not None and actor.role == UserRole.ADMINISTRATOR.value:
        issue.severity = payload.severity.value
    if payload.resolution_deadline is not None and actor.role == UserRole.ADMINISTRATOR.value:
        issue.resolution_deadline = payload.resolution_deadline

    # Keep active Assignment records synchronized with Issue status
    from app.models.operations import Assignment, AssignmentStatus

    if target_status in {IssueStatus.RESOLVED.value, IssueStatus.CLOSED.value}:
        active_assignments = (
            db.query(Assignment)
            .filter(
                Assignment.issue_id == issue.id,
                Assignment.status.in_([AssignmentStatus.PENDING.value, AssignmentStatus.ACCEPTED.value]),
            )
            .all()
        )
        for asg in active_assignments:
            asg.status = AssignmentStatus.COMPLETED.value
    elif target_status == IssueStatus.VERIFIED.value:
        active_assignments = (
            db.query(Assignment)
            .filter(
                Assignment.issue_id == issue.id,
                Assignment.status.in_([AssignmentStatus.PENDING.value, AssignmentStatus.ACCEPTED.value]),
            )
            .all()
        )
        for asg in active_assignments:
            asg.status = AssignmentStatus.REJECTED.value
        issue.assigned_worker_id = None

    history = IssueStatusHistory(
        issue_id=issue.id,
        from_status=current_status,
        to_status=target_status,
        changed_by=actor.id,
        note=payload.note,
    )
    db.add(history)

    create_notification(
        db=db,
        user_id=issue.reporter_id,
        issue_id=issue.id,
        notif_type=f"issue_{target_status}",
        title=f"Issue {target_status.replace('_', ' ').title()}",
        message=f"Report {issue.report_code} status changed from {current_status} to {target_status}.",
    )
    log_audit(
        db,
        actor.id,
        "issue.status_changed",
        "issue",
        issue.id,
        {"from": current_status, "to": target_status, "note": payload.note},
    )
    db.commit()
    db.refresh(issue)
    return issue
