from datetime import datetime, timedelta, timezone
from statistics import median
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import get_optional_user, require_roles
from app.models.issue import Issue, IssueStatus
from app.models.operations import AuditLog
from app.models.user import Profile, UserRole
from app.schemas.issue import IssueOut
from app.schemas.operations import (
    AnalyticsSummaryOut,
    AnalyticsTrendsOut,
    AuditLogOut,
    CategoryStat,
    DepartmentStat,
    MonthlyTrendStat,
)

router = APIRouter(tags=["Analytics & Audit"])


class StatusStat(BaseModel):
    status: str
    count: int


class PriorityStat(BaseModel):
    priority: str
    count: int


class ResolutionPerformanceOut(BaseModel):
    resolved_count: int
    avg_hours: float | None = None
    median_hours: float | None = None
    fastest_hours: float | None = None
    longest_hours: float | None = None
    resolution_rate: float = 0.0
    overdue_count: int = 0


class AnalyticsDashboardOut(BaseModel):
    summary: AnalyticsSummaryOut
    performance: ResolutionPerformanceOut
    by_category: list[CategoryStat]
    by_status: list[StatusStat]
    by_priority: list[PriorityStat]
    by_department: list[DepartmentStat]
    monthly_trends: list[MonthlyTrendStat]
    insights: list[str]
    recent_issues: list[IssueOut]


@router.get("/analytics/dashboard", response_model=AnalyticsDashboardOut)
def get_analytics_dashboard(
    date_range: str = Query(default="all"),
    category_id: UUID | None = Query(default=None),
    department_id: UUID | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    severity: str | None = Query(default=None),
    current_user: Profile | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> AnalyticsDashboardOut:
    """Comprehensive role-aware analytics endpoint with server-side filtering."""
    query = db.query(Issue).options(
        joinedload(Issue.category),
        joinedload(Issue.department),
        joinedload(Issue.images),
    )

    # Scope analytics by user role
    role = current_user.role if current_user else None
    if role == UserRole.CITIZEN.value and current_user:
        query = query.filter(Issue.reporter_id == current_user.id)
    elif role == UserRole.FIELD_WORKER.value and current_user:
        query = query.filter(Issue.assigned_worker_id == current_user.id)

    now = datetime.now(timezone.utc)
    days_map = {"7d": 7, "30d": 30, "90d": 90, "6m": 180, "12m": 365}
    if date_range in days_map:
        cutoff = now - timedelta(days=days_map[date_range])
        query = query.filter(Issue.created_at >= cutoff)

    if category_id:
        query = query.filter(Issue.category_id == category_id)
    if department_id:
        query = query.filter(Issue.department_id == department_id)
    if status_filter:
        query = query.filter(Issue.status == status_filter)
    if severity:
        query = query.filter(Issue.severity == severity)

    issues = query.order_by(Issue.created_at.desc()).all()

    total = len(issues)
    pending = sum(1 for i in issues if i.status in {IssueStatus.SUBMITTED.value, IssueStatus.UNDER_REVIEW.value})
    verified = sum(1 for i in issues if i.status == IssueStatus.VERIFIED.value)
    assigned = sum(1 for i in issues if i.status == IssueStatus.ASSIGNED.value)
    in_progress = sum(1 for i in issues if i.status == IssueStatus.IN_PROGRESS.value)
    resolved = sum(1 for i in issues if i.status in {IssueStatus.RESOLVED.value, IssueStatus.CLOSED.value})
    overdue = sum(
        1
        for i in issues
        if i.resolution_deadline is not None
        and i.resolution_deadline.replace(tzinfo=timezone.utc) < now
        and i.status not in {IssueStatus.RESOLVED.value, IssueStatus.CLOSED.value, IssueStatus.REJECTED.value}
    )

    durations = [
        round((i.updated_at - i.created_at).total_seconds() / 3600.0, 2)
        for i in issues
        if i.status in {IssueStatus.RESOLVED.value, IssueStatus.CLOSED.value}
    ]
    avg_h = round(sum(durations) / len(durations), 2) if durations else None
    med_h = round(median(durations), 2) if durations else None
    min_h = min(durations) if durations else None
    max_h = max(durations) if durations else None
    res_rate = round((resolved / total) * 100.0, 1) if total > 0 else 0.0

    # Aggregations
    cat_counts: dict[str, int] = {}
    status_counts: dict[str, int] = {}
    prio_counts: dict[str, int] = {}
    dept_map: dict[str, dict[str, int]] = {}
    month_counts: dict[str, int] = {}

    for i in issues:
        cname = i.category.name if i.category else "Uncategorized"
        cat_counts[cname] = cat_counts.get(cname, 0) + 1
        status_counts[i.status] = status_counts.get(i.status, 0) + 1
        prio_counts[i.severity] = prio_counts.get(i.severity, 0) + 1
        if i.department:
            d = dept_map.setdefault(i.department.name, {"total": 0, "resolved": 0})
            d["total"] += 1
            if i.status in {IssueStatus.RESOLVED.value, IssueStatus.CLOSED.value}:
                d["resolved"] += 1
        mkey = i.created_at.strftime("%Y-%m")
        month_counts[mkey] = month_counts.get(mkey, 0) + 1

    by_category = [CategoryStat(category=k, count=v) for k, v in sorted(cat_counts.items(), key=lambda x: -x[1])]
    by_status = [StatusStat(status=k, count=v) for k, v in status_counts.items()]
    by_priority = [PriorityStat(priority=k, count=v) for k, v in prio_counts.items()]
    by_department = [DepartmentStat(department=k, total=v["total"], resolved=v["resolved"]) for k, v in dept_map.items()]
    monthly_trends = [MonthlyTrendStat(month=m, count=c) for m, c in sorted(month_counts.items())]

    insights: list[str] = []
    if role == UserRole.FIELD_WORKER.value:
        if by_category:
            top_cat = by_category[0]
            insights.append(f"Your primary assigned category is {top_cat.category} ({top_cat.count} task(s)).")
        insights.append(f"{assigned} task(s) awaiting acceptance and {in_progress} currently in progress.")
        if total > 0:
            insights.append(f"Your task completion rate is {res_rate}% ({resolved} of {total} assigned).")
    elif role == UserRole.CITIZEN.value:
        if by_category:
            top_cat = by_category[0]
            insights.append(f"Your most reported category is {top_cat.category} ({top_cat.count} report(s)).")
        active_count = pending + verified + assigned + in_progress
        if total > 0:
            insights.append(f"You have {active_count} active report(s) and {resolved} resolved ({res_rate}%).")
    else:
        if by_category:
            top_cat = by_category[0]
            insights.append(f"{top_cat.category} is the highest-volume category ({top_cat.count} report(s)).")
        if pending > 0:
            insights.append(f"{pending} report(s) are awaiting administrator triage.")
        if overdue > 0:
            insights.append(f"{overdue} issue(s) have passed their target resolution deadline.")
        if total > 0:
            insights.append(f"Overall resolution rate is {res_rate}% ({resolved} of {total} reports resolved).")

    return AnalyticsDashboardOut(
        summary=AnalyticsSummaryOut(
            total_issues=total,
            pending_issues=pending,
            verified_issues=verified,
            assigned_issues=assigned,
            in_progress_issues=in_progress,
            resolved_issues=resolved,
            overdue_issues=overdue,
            avg_resolution_hours=avg_h,
        ),
        performance=ResolutionPerformanceOut(
            resolved_count=len(durations),
            avg_hours=avg_h,
            median_hours=med_h,
            fastest_hours=min_h,
            longest_hours=max_h,
            resolution_rate=res_rate,
            overdue_count=overdue,
        ),
        by_category=by_category,
        by_status=by_status,
        by_priority=by_priority,
        by_department=by_department,
        monthly_trends=monthly_trends,
        insights=insights,
        recent_issues=issues[:20] if current_user is not None else [],
    )


@router.get("/analytics/summary", response_model=AnalyticsSummaryOut)
def get_analytics_summary(
    department_id: UUID | None = Query(default=None),
    category_id: UUID | None = Query(default=None),
    db: Session = Depends(get_db),
) -> AnalyticsSummaryOut:
    """Compute real-time KPI summary from database records."""
    dash = get_analytics_dashboard(
        date_range="all",
        department_id=department_id,
        category_id=category_id,
        status_filter=None,
        severity=None,
        current_user=None,
        db=db,
    )
    return dash.summary


@router.get("/analytics/trends", response_model=AnalyticsTrendsOut)
def get_analytics_trends(db: Session = Depends(get_db)) -> AnalyticsTrendsOut:
    """Return category distribution, department performance, and monthly trends."""
    dash = get_analytics_dashboard(
        date_range="all",
        category_id=None,
        department_id=None,
        status_filter=None,
        severity=None,
        current_user=None,
        db=db,
    )
    return AnalyticsTrendsOut(
        by_category=dash.by_category,
        by_department=dash.by_department,
        monthly_trends=dash.monthly_trends,
    )


@router.get("/audit-logs", response_model=list[AuditLogOut])
def list_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> list[AuditLog]:
    """List recent audit logs (Admin only)."""
    return db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit).all()
