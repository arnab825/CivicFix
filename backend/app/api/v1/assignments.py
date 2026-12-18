from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import require_roles
from app.models.issue import Issue, IssueStatus, IssueStatusHistory
from app.models.operations import Assignment, AssignmentStatus
from app.models.user import Profile, UserRole
from app.schemas.operations import AssignmentCreate, AssignmentOut, AssignmentUpdate
from app.services.issue_service import create_notification, has_incomplete_coordinations, log_audit

router = APIRouter(prefix="/assignments", tags=["Assignments"])


@router.post("", response_model=AssignmentOut, status_code=status.HTTP_201_CREATED)
def create_assignment(
    payload: AssignmentCreate,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> Assignment:
    """Assign an issue to a department and field worker (Admin only)."""
    if payload.worker_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="worker_id is required to create an assignment.",
        )

    issue = db.query(Issue).filter(Issue.id == payload.issue_id).first()
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")
    if issue.status in {IssueStatus.CLOSED.value, IssueStatus.REJECTED.value}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot assign an issue with status '{issue.status}'.",
        )

    worker = (
        db.query(Profile)
        .filter(
            Profile.id == payload.worker_id,
            Profile.role == UserRole.FIELD_WORKER.value,
            Profile.is_active.is_(True),
        )
        .first()
    )
    if worker is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active field worker not found.",
        )

    active_assignments = (
        db.query(Assignment)
        .filter(
            Assignment.issue_id == issue.id,
            Assignment.status.in_([AssignmentStatus.PENDING.value, AssignmentStatus.ACCEPTED.value]),
        )
        .all()
    )
    for existing in active_assignments:
        if existing.worker_id == worker.id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This field worker already has an active assignment for this issue.",
            )
        existing.status = AssignmentStatus.REJECTED.value
        existing.notes = (existing.notes + " | " if existing.notes else "") + "Reassigned by administrator."

    issue.department_id = payload.department_id
    if payload.resolution_deadline is not None:
        issue.resolution_deadline = payload.resolution_deadline
    issue.assigned_worker_id = worker.id
    prev_status = issue.status
    issue.status = IssueStatus.ASSIGNED.value

    assignment = Assignment(
        issue_id=issue.id,
        worker_id=worker.id,
        assigned_by=current_user.id,
        status=AssignmentStatus.PENDING.value,
        notes=payload.notes,
    )
    db.add(assignment)
    db.add(
        IssueStatusHistory(
            issue_id=issue.id,
            from_status=prev_status,
            to_status=IssueStatus.ASSIGNED.value,
            changed_by=current_user.id,
            note=payload.notes or f"Assigned to {worker.full_name}.",
        )
    )
    create_notification(
        db,
        worker.id,
        issue.id,
        "assignment_created",
        "New Work Assignment",
        f"You have been assigned to {issue.report_code}: {issue.title}.",
    )
    log_audit(
        db,
        current_user.id,
        "issue.assigned",
        "issue",
        issue.id,
        {"worker_id": str(worker.id), "department_id": str(payload.department_id)},
    )
    db.commit()
    db.refresh(assignment)
    return assignment


@router.get("/me", response_model=list[AssignmentOut])
def my_assignments(
    current_user: Profile = Depends(require_roles(UserRole.FIELD_WORKER, UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> list[Assignment]:
    """List assignments for the current field worker."""
    return (
        db.query(Assignment)
        .options(joinedload(Assignment.issue).joinedload(Issue.category))
        .filter(Assignment.worker_id == current_user.id)
        .order_by(Assignment.created_at.desc())
        .all()
    )


@router.patch("/{assignment_id}", response_model=AssignmentOut)
def update_assignment(
    assignment_id: UUID,
    payload: AssignmentUpdate,
    current_user: Profile = Depends(require_roles(UserRole.FIELD_WORKER, UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> Assignment:
    """Accept, reject, or complete an assignment."""
    assignment = db.query(Assignment).filter(Assignment.id == assignment_id).first()
    if assignment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found.")
    if current_user.role == UserRole.FIELD_WORKER.value and assignment.worker_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your assignment.")

    if assignment.status == payload.status.value:
        return assignment

    allowed_assignment_transitions: dict[str, set[str]] = {
        AssignmentStatus.PENDING.value: {
            AssignmentStatus.ACCEPTED.value,
            AssignmentStatus.COMPLETED.value,
            AssignmentStatus.REJECTED.value,
        },
        AssignmentStatus.ACCEPTED.value: {
            AssignmentStatus.COMPLETED.value,
            AssignmentStatus.REJECTED.value,
        },
        AssignmentStatus.COMPLETED.value: set(),
        AssignmentStatus.REJECTED.value: set(),
    }
    if payload.status.value not in allowed_assignment_transitions.get(assignment.status, set()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid assignment transition from '{assignment.status}' to '{payload.status.value}'.",
        )

    issue = db.query(Issue).filter(Issue.id == assignment.issue_id).first()
    if payload.status == AssignmentStatus.COMPLETED and issue and has_incomplete_coordinations(db, issue.id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot mark issue resolved while supporting department coordination tasks remain incomplete.",
        )

    prev_assignment_status = assignment.status
    assignment.status = payload.status.value
    if payload.notes:
        assignment.notes = payload.notes

    if issue:
        prev = issue.status
        if payload.status == AssignmentStatus.ACCEPTED:
            issue.status = IssueStatus.IN_PROGRESS.value
        elif payload.status == AssignmentStatus.COMPLETED:
            issue.status = IssueStatus.RESOLVED.value
            issue.resolved_at = datetime.now(timezone.utc)
            issue.resolution_verification_status = "pending_citizen"
        elif payload.status == AssignmentStatus.REJECTED:
            issue.status = IssueStatus.VERIFIED.value
            issue.assigned_worker_id = None

        if issue.status != prev:
            db.add(
                IssueStatusHistory(
                    issue_id=issue.id,
                    from_status=prev,
                    to_status=issue.status,
                    changed_by=current_user.id,
                    note=payload.notes,
                )
            )
            create_notification(
                db,
                issue.reporter_id,
                issue.id,
                f"issue_{issue.status}",
                f"Issue {issue.status.replace('_', ' ').title()}",
                f"Report {issue.report_code} is now {issue.status.replace('_', ' ')}.",
            )

    log_audit(
        db,
        current_user.id,
        "assignment.updated",
        "assignment",
        assignment.id,
        {"from": prev_assignment_status, "to": assignment.status, "issue_id": str(assignment.issue_id)},
    )
    db.commit()
    db.refresh(assignment)
    return assignment
