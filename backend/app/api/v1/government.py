import csv
import io
import math
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import require_roles, resolve_user_organization_id
from app.models.government import (
    AIDecisionLog,
    CoordinationRoleType,
    CoordinationStatus,
    DepartmentCoordination,
    DepartmentRoutingRule,
    Escalation,
    EscalationLevel,
    EscalationStatus,
    HumanDecisionStatus,
    Organization,
    Ward,
)
from app.models.issue import Issue, IssueCategory, IssueSeverity, IssueStatus, IssueStatusHistory
from app.models.operations import Assignment, AssignmentStatus, AuditLog
from app.models.user import Department, Profile, UserRole
from app.services.issue_service import create_notification, log_audit
from app.services.routing_service import SLAService

router = APIRouter(prefix="/government", tags=["Government Command Centre"])

_OPEN_STATUSES = {
    IssueStatus.SUBMITTED.value,
    IssueStatus.UNDER_REVIEW.value,
    IssueStatus.VERIFIED.value,
    IssueStatus.ASSIGNED.value,
    IssueStatus.IN_PROGRESS.value,
    IssueStatus.ON_HOLD.value,
    IssueStatus.REOPENED.value,
}
_RESOLVED_STATUSES = {IssueStatus.RESOLVED.value, IssueStatus.CLOSED.value}
_SEV_WEIGHT = {"low": 1, "medium": 2, "high": 3, "critical": 5}


def _pdf_escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _fit_cell(text: str, max_chars: int) -> str:
    clean = " ".join(str(text or "").split())
    if len(clean) <= max_chars:
        return clean
    return clean[: max(1, max_chars - 3)] + "..."


def _build_styled_pdf(title: str, subtitle: str, headers: list[str], rows: list[list[str]]) -> bytes:
    """Generate a crisp, multi-page landscape A4 PDF report with CivicFix styling."""
    page_w, page_h = 842, 595
    margin_x = 36
    col_widths = [92, 235, 105, 135, 68, 75, 60]
    col_max_chars = [15, 44, 18, 24, 11, 13, 10]
    table_w = sum(col_widths)
    row_h = 22
    header_h = 24
    rows_per_page = 19

    chunks = [rows[i : i + rows_per_page] for i in range(0, max(1, len(rows)), rows_per_page)]
    total_pages = len(chunks)
    page_streams: list[bytes] = []

    for page_idx, page_rows in enumerate(chunks, start=1):
        ops: list[str] = []
        # Top Forest Green banner (#176B4D)
        ops.append("0.090 0.420 0.302 rg")
        ops.append(f"0 {page_h - 68} {page_w} 68 re f")
        # Banner title & subtitle in white
        ops.append("1 1 1 rg")
        ops.append("BT /F2 15 Tf 36 558 Td (" + _pdf_escape(title) + ") Tj ET")
        ops.append("0.88 0.94 0.91 rg")
        ops.append("BT /F1 9.5 Tf 36 540 Td (" + _pdf_escape(subtitle) + ") Tj ET")

        # Table header background (#E8F1EC)
        y_top = page_h - 88
        ops.append("0.910 0.945 0.925 rg")
        ops.append(f"{margin_x} {y_top - header_h} {table_w} {header_h} re f")
        # Header bottom border
        ops.append("0.80 0.85 0.82 RG 0.8 w")
        ops.append(f"{margin_x} {y_top - header_h} m {margin_x + table_w} {y_top - header_h} l S")

        # Header labels
        ops.append("0.090 0.137 0.118 rg")
        cx = margin_x + 6
        for h_text, cw in zip(headers, col_widths):
            ops.append(f"BT /F2 9 Tf {cx} {y_top - 16} Td (" + _pdf_escape(h_text.upper()) + ") Tj ET")
            cx += cw

        # Table rows
        if not page_rows:
            y_row = y_top - header_h - row_h
            ops.append("0.408 0.463 0.435 rg")
            ops.append(f"BT /F1 9.5 Tf {margin_x + 8} {y_row + 7} Td (No matching records for this report.) Tj ET")
        else:
            for r_idx, row in enumerate(page_rows):
                y_row_top = y_top - header_h - (r_idx * row_h)
                y_row_bot = y_row_top - row_h
                if r_idx % 2 == 1:
                    ops.append("0.973 0.980 0.976 rg")
                    ops.append(f"{margin_x} {y_row_bot} {table_w} {row_h} re f")
                # Subtle row divider
                ops.append("0.898 0.922 0.906 RG 0.5 w")
                ops.append(f"{margin_x} {y_row_bot} m {margin_x + table_w} {y_row_bot} l S")

                cx = margin_x + 6
                for c_idx, (val, cw, mc) in enumerate(zip(row, col_widths, col_max_chars)):
                    cell_text = _fit_cell(val, mc)
                    if c_idx == 0:
                        ops.append("0.090 0.420 0.302 rg")
                        font_tag = "/F2"
                    elif c_idx == 4:
                        low_val = cell_text.lower()
                        if low_val == "critical":
                            ops.append("0.851 0.294 0.294 rg")
                        elif low_val == "high":
                            ops.append("0.851 0.604 0.153 rg")
                        else:
                            ops.append("0.090 0.420 0.302 rg")
                        font_tag = "/F2"
                    else:
                        ops.append("0.090 0.137 0.118 rg")
                        font_tag = "/F1"
                    ops.append(
                        f"BT {font_tag} 8.5 Tf {cx} {y_row_bot + 7} Td (" + _pdf_escape(cell_text) + ") Tj ET"
                    )
                    cx += cw

        # Outer table border
        rendered_rows = max(1, len(page_rows))
        table_total_h = header_h + rendered_rows * row_h
        ops.append("0.85 0.89 0.87 RG 0.8 w")
        ops.append(f"{margin_x} {y_top - table_total_h} {table_w} {table_total_h} re S")

        # Footer
        ops.append("0.408 0.463 0.435 rg")
        ops.append(
            f"BT /F1 8.5 Tf {margin_x} 24 Td (CivicFix Municipal Operations Platform  |  Confidential Official Report) Tj ET"
        )
        ops.append(
            f"BT /F1 8.5 Tf {page_w - 95} 24 Td (Page {page_idx} of {total_pages}) Tj ET"
        )
        page_streams.append("\n".join(ops).encode("latin-1", errors="replace"))

    # Assemble multi-page PDF object graph
    # 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold, then (page_obj, content_obj) pairs
    objs: list[bytes] = []
    page_obj_ids = [5 + i * 2 for i in range(total_pages)]
    kids_str = " ".join(f"{pid} 0 R" for pid in page_obj_ids)
    objs.append(b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n")
    objs.append(f"2 0 obj << /Type /Pages /Kids [{kids_str}] /Count {total_pages} >> endobj\n".encode("ascii"))
    objs.append(b"3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n")
    objs.append(b"4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n")

    for i, stream in enumerate(page_streams):
        page_id = 5 + i * 2
        content_id = page_id + 1
        objs.append(
            f"{page_id} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 {page_w} {page_h}] "
            f"/Contents {content_id} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >> endobj\n".encode("ascii")
        )
        objs.append(
            f"{content_id} 0 obj << /Length {len(stream)} >> stream\n".encode("ascii")
            + stream
            + b"\nendstream endobj\n"
        )

    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for o in objs:
        offsets.append(len(out))
        out.extend(o)
    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(
        f"trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(out)


class OrganizationCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    slug: str = Field(..., min_length=2, max_length=100)
    code: str = Field(..., min_length=2, max_length=32)
    jurisdiction_type: str = "municipality"
    contact_email: str | None = None


class WardCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    code: str = Field(..., min_length=1, max_length=32)
    center_lat: float | None = None
    center_lng: float | None = None
    radius_km: float | None = Field(default=2.5, ge=0.1, le=50.0)


class WardUpdate(BaseModel):
    name: str | None = None
    center_lat: float | None = None
    center_lng: float | None = None
    radius_km: float | None = None
    is_active: bool | None = None


class CoordinationCreate(BaseModel):
    issue_id: UUID
    department_id: UUID
    role_type: CoordinationRoleType = CoordinationRoleType.SUPPORTING
    supervisor_id: UUID | None = None
    assigned_worker_id: UUID | None = None
    task_description: str = Field(..., min_length=3, max_length=1000)
    deadline: datetime | None = None


class CoordinationUpdate(BaseModel):
    status: CoordinationStatus
    assigned_worker_id: UUID | None = None
    task_description: str | None = None


class EscalationCreate(BaseModel):
    issue_id: UUID
    level: EscalationLevel = EscalationLevel.SUPERVISOR
    reason: str = Field(..., min_length=5, max_length=1000)
    assigned_authority_id: UUID | None = None


class EscalationUpdate(BaseModel):
    status: EscalationStatus
    action_taken: str | None = None
    resolution_note: str | None = None


class AIReviewRequest(BaseModel):
    human_decision: HumanDecisionStatus
    notes: str | None = None


@router.get("/organizations")
def list_organizations(
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org_id = resolve_user_organization_id(current_user, db)
    orgs = db.query(Organization).filter(Organization.id == org_id).all() if org_id else []
    return orgs


@router.post("/organizations", status_code=status.HTTP_201_CREATED)
def create_organization(
    payload: OrganizationCreate,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org = Organization(**payload.model_dump())
    db.add(org)
    db.commit()
    db.refresh(org)
    log_audit(db, current_user.id, "organization.created", "organization", org.id, {"name": org.name})
    db.commit()
    return org


@router.get("/dashboard")
def government_dashboard(
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    """Real database aggregation for the Government Command Centre."""
    org_id = resolve_user_organization_id(current_user, db)
    query = db.query(Issue).options(joinedload(Issue.category), joinedload(Issue.department))
    if org_id:
        query = query.filter((Issue.organization_id == org_id) | (Issue.organization_id.is_(None)))
    issues = query.order_by(Issue.created_at.desc()).all()

    now = datetime.now(timezone.utc)
    total = len(issues)
    pending_verification = sum(
        1 for i in issues if i.status in {IssueStatus.SUBMITTED.value, IssueStatus.UNDER_REVIEW.value}
    )
    awaiting_assignment = sum(1 for i in issues if i.status == IssueStatus.VERIFIED.value)
    active_operations = sum(
        1 for i in issues if i.status in {IssueStatus.ASSIGNED.value, IssueStatus.IN_PROGRESS.value}
    )
    resolved = sum(1 for i in issues if i.status in _RESOLVED_STATUSES)
    pending = sum(1 for i in issues if i.status in _OPEN_STATUSES)
    overdue = sum(
        1
        for i in issues
        if i.resolution_deadline is not None
        and (
            i.resolution_deadline.astimezone(timezone.utc)
            if i.resolution_deadline.tzinfo
            else i.resolution_deadline.replace(tzinfo=timezone.utc)
        )
        < now
        and i.status in _OPEN_STATUSES
    )
    res_rate = round((resolved / total) * 100.0, 1) if total > 0 else 0.0

    durations = [
        round((i.updated_at - i.created_at).total_seconds() / 3600.0, 2)
        for i in issues
        if i.status in _RESOLVED_STATUSES
    ]
    avg_hours = round(sum(durations) / len(durations), 1) if durations else None

    dept_stats: dict[str, dict[str, int]] = {}
    for i in issues:
        dname = i.department.name if i.department else "Unassigned"
        entry = dept_stats.setdefault(dname, {"total": 0, "resolved": 0, "pending": 0})
        entry["total"] += 1
        if i.status in _RESOLVED_STATUSES:
            entry["resolved"] += 1
        elif i.status in _OPEN_STATUSES:
            entry["pending"] += 1

    wards = db.query(Ward).filter(Ward.organization_id == org_id).all() if org_id else []
    ward_map = {w.id: w.name for w in wards}
    ward_stats: dict[str, int] = {}
    for i in issues:
        wname = ward_map.get(i.ward_id, "Unassigned Zone") if i.ward_id else "Unassigned Zone"
        ward_stats[wname] = ward_stats.get(wname, 0) + 1

    critical_issues = [
        {
            "id": str(i.id),
            "report_code": i.report_code,
            "title": i.title,
            "status": i.status,
            "severity": i.severity,
            "address": i.address,
            "created_at": i.created_at.isoformat(),
        }
        for i in issues
        if i.severity in {IssueSeverity.CRITICAL.value, IssueSeverity.HIGH.value}
        and i.status in _OPEN_STATUSES
    ][:8]

    recent_reports = [
        {
            "id": str(i.id),
            "report_code": i.report_code,
            "title": i.title,
            "status": i.status,
            "severity": i.severity,
            "department": i.department.name if i.department else "Unassigned",
            "address": i.address,
            "created_at": i.created_at.isoformat(),
        }
        for i in issues[:8]
    ]

    workers_q = db.query(Profile).filter(Profile.role == UserRole.FIELD_WORKER.value)
    if org_id:
        workers_q = workers_q.filter((Profile.organization_id == org_id) | (Profile.organization_id.is_(None)))
    workers = workers_q.all()
    active_workers = [w for w in workers if w.is_active]
    pending_worker_approvals = sum(1 for w in workers if not w.is_active)
    open_assignments = (
        db.query(Assignment)
        .filter(Assignment.status.in_([AssignmentStatus.PENDING.value, AssignmentStatus.ACCEPTED.value]))
        .all()
    )
    busy_worker_ids = {a.worker_id for a in open_assignments}
    busy_workers = sum(1 for w in active_workers if w.id in busy_worker_ids)
    available_workers = max(0, len(active_workers) - busy_workers)

    recent_logs = (
        db.query(AuditLog)
        .filter((AuditLog.organization_id == org_id) | (AuditLog.organization_id.is_(None)))
        .order_by(AuditLog.created_at.desc())
        .limit(12)
        .all()
    )

    return {
        "organization_id": str(org_id) if org_id else None,
        "kpis": {
            "total_issues": total,
            "pending_verification": pending_verification,
            "awaiting_assignment": awaiting_assignment,
            "active_operations": active_operations,
            "resolved_issues": resolved,
            "pending_issues": pending,
            "overdue_issues": overdue,
            "resolution_rate": res_rate,
            "avg_resolution_hours": avg_hours,
        },
        "department_performance": [
            {"department": k, **v} for k, v in dept_stats.items()
        ],
        "ward_distribution": [{"ward": k, "count": v} for k, v in ward_stats.items()],
        "critical_complaints": critical_issues,
        "recent_reports": recent_reports,
        "workforce_overview": {
            "active_workers": len(active_workers),
            "pending_approval": pending_worker_approvals,
            "available_workers": available_workers,
            "busy_workers": busy_workers,
            "open_assignments": len(open_assignments),
        },
        "recent_activity": [
            {
                "id": str(l.id),
                "action": l.action,
                "entity_type": l.entity_type,
                "created_at": l.created_at.isoformat(),
            }
            for l in recent_logs
        ],
    }


@router.get("/wards")
def list_wards(
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org_id = resolve_user_organization_id(current_user, db)
    if not org_id:
        return []
    return db.query(Ward).filter(Ward.organization_id == org_id).order_by(Ward.code).all()


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


@router.post("/wards", status_code=status.HTTP_201_CREATED)
def create_ward(
    payload: WardCreate,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org_id = resolve_user_organization_id(current_user, db)
    if not org_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No organization configured.")
    ward = Ward(organization_id=org_id, **payload.model_dump())
    db.add(ward)
    db.flush()
    if ward.center_lat is not None and ward.center_lng is not None:
        radius = ward.radius_km or 2.5
        unlinked = (
            db.query(Issue)
            .filter(
                (Issue.organization_id == org_id) | (Issue.organization_id.is_(None)),
                Issue.ward_id.is_(None),
            )
            .all()
        )
        for iss in unlinked:
            if _haversine_km(ward.center_lat, ward.center_lng, iss.latitude, iss.longitude) <= radius:
                iss.ward_id = ward.id
    db.commit()
    db.refresh(ward)
    log_audit(db, current_user.id, "ward.created", "ward", ward.id, {"name": ward.name, "code": ward.code})
    db.commit()
    return ward


@router.delete("/wards/{ward_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_ward(
    ward_id: UUID,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org_id = resolve_user_organization_id(current_user, db)
    ward = db.query(Ward).filter(Ward.id == ward_id, Ward.organization_id == org_id).first()
    if not ward:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ward not found.")
    db.query(Issue).filter(Issue.ward_id == ward.id).update({"ward_id": None})
    db.delete(ward)
    log_audit(db, current_user.id, "ward.deleted", "ward", ward.id, {"code": ward.code})
    db.commit()


@router.patch("/wards/{ward_id}")
def update_ward(
    ward_id: UUID,
    payload: WardUpdate,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org_id = resolve_user_organization_id(current_user, db)
    ward = db.query(Ward).filter(Ward.id == ward_id, Ward.organization_id == org_id).first()
    if not ward:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ward not found in organization.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(ward, k, v)
    db.commit()
    db.refresh(ward)
    return ward


@router.get("/wards/intelligence")
def ward_intelligence(
    days: int = Query(default=30, ge=1, le=365),
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org_id = resolve_user_organization_id(current_user, db)
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    wards = db.query(Ward).filter(Ward.organization_id == org_id).all() if org_id else []
    issues = (
        db.query(Issue)
        .options(joinedload(Issue.category))
        .filter((Issue.organization_id == org_id) | (Issue.organization_id.is_(None)))
        .filter(Issue.created_at >= cutoff)
        .all()
    )

    # Auto-link any unlinked issues within configured ward radii
    changed = False
    for iss in issues:
        if iss.ward_id is None:
            for w in wards:
                if w.center_lat is not None and w.center_lng is not None:
                    if _haversine_km(w.center_lat, w.center_lng, iss.latitude, iss.longitude) <= (w.radius_km or 2.5):
                        iss.ward_id = w.id
                        changed = True
                        break
    if changed:
        db.commit()

    ward_summaries = []
    for w in wards:
        w_issues = [i for i in issues if i.ward_id == w.id]
        unresolved = sum(1 for i in w_issues if i.status in _OPEN_STATUSES)
        resolved = sum(1 for i in w_issues if i.status in _RESOLVED_STATUSES)
        ward_summaries.append(
            {
                "ward_id": str(w.id),
                "name": w.name,
                "code": w.code,
                "total": len(w_issues),
                "unresolved": unresolved,
                "resolved": resolved,
                "center_lat": w.center_lat,
                "center_lng": w.center_lng,
                "radius_km": w.radius_km or 2.5,
            }
        )

    cat_dist: dict[str, int] = {}
    location_counts: dict[str, int] = {}
    for i in issues:
        cname = i.category.name if i.category else "Other"
        cat_dist[cname] = cat_dist.get(cname, 0) + 1
        if i.address:
            location_counts[i.address] = location_counts.get(i.address, 0) + 1

    recurring = [
        {"address": addr, "count": cnt}
        for addr, cnt in sorted(location_counts.items(), key=lambda x: -x[1])[:8]
    ]

    return {
        "wards": ward_summaries,
        "category_distribution": [{"category": k, "count": v} for k, v in cat_dist.items()],
        "recurring_locations": recurring,
        "issues": [
            {
                "id": str(i.id),
                "report_code": i.report_code,
                "title": i.title,
                "status": i.status,
                "severity": i.severity,
                "latitude": i.latitude,
                "longitude": i.longitude,
                "address": i.address,
                "ward_id": str(i.ward_id) if i.ward_id else None,
            }
            for i in issues
        ],
    }


@router.get("/coordinations")
def list_coordinations(
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org_id = resolve_user_organization_id(current_user, db)
    coords = (
        db.query(DepartmentCoordination)
        .filter(DepartmentCoordination.organization_id == org_id)
        .order_by(DepartmentCoordination.created_at.desc())
        .all()
        if org_id
        else []
    )
    depts = {d.id: d.name for d in db.query(Department).all()}
    issues = {i.id: i for i in db.query(Issue).all()}
    workers = {p.id: p.full_name for p in db.query(Profile).all()}
    return [
        {
            "id": str(c.id),
            "issue_id": str(c.issue_id),
            "report_code": issues[c.issue_id].report_code if c.issue_id in issues else "",
            "issue_title": issues[c.issue_id].title if c.issue_id in issues else "",
            "department_id": str(c.department_id),
            "department_name": depts.get(c.department_id, "Department"),
            "role_type": c.role_type,
            "worker_name": workers.get(c.assigned_worker_id) if c.assigned_worker_id else None,
            "task_description": c.task_description,
            "deadline": c.deadline.isoformat() if c.deadline else None,
            "status": c.status,
            "completed_at": c.completed_at.isoformat() if c.completed_at else None,
        }
        for c in coords
    ]


@router.post("/coordinations", status_code=status.HTTP_201_CREATED)
def create_coordination(
    payload: CoordinationCreate,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org_id = resolve_user_organization_id(current_user, db)
    issue = db.query(Issue).filter(Issue.id == payload.issue_id).first()
    if not issue:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")
    if org_id and issue.organization_id and issue.organization_id != org_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cross-organization access denied.")

    if payload.assigned_worker_id is not None:
        worker = (
            db.query(Profile)
            .filter(
                Profile.id == payload.assigned_worker_id,
                Profile.role == UserRole.FIELD_WORKER.value,
                Profile.is_active.is_(True),
            )
            .first()
        )
        if worker is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active field worker not found.")

    coord = DepartmentCoordination(
        issue_id=issue.id,
        organization_id=org_id or issue.organization_id,
        department_id=payload.department_id,
        role_type=payload.role_type.value,
        supervisor_id=payload.supervisor_id or current_user.id,
        assigned_worker_id=payload.assigned_worker_id,
        task_description=payload.task_description,
        deadline=payload.deadline,
    )
    db.add(coord)
    log_audit(
        db,
        current_user.id,
        "coordination.created",
        "issue",
        issue.id,
        {"department_id": str(payload.department_id), "role_type": payload.role_type.value},
    )
    db.commit()
    db.refresh(coord)
    return coord


@router.patch("/coordinations/{coord_id}")
def update_coordination(
    coord_id: UUID,
    payload: CoordinationUpdate,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org_id = resolve_user_organization_id(current_user, db)
    coord = (
        db.query(DepartmentCoordination)
        .filter(DepartmentCoordination.id == coord_id, DepartmentCoordination.organization_id == org_id)
        .first()
    )
    if not coord:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Coordination task not found.")
    coord.status = payload.status.value
    if payload.assigned_worker_id is not None:
        worker = (
            db.query(Profile)
            .filter(
                Profile.id == payload.assigned_worker_id,
                Profile.role == UserRole.FIELD_WORKER.value,
                Profile.is_active.is_(True),
            )
            .first()
        )
        if worker is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active field worker not found.")
        coord.assigned_worker_id = payload.assigned_worker_id
    if payload.task_description is not None:
        coord.task_description = payload.task_description
    if payload.status == CoordinationStatus.COMPLETED:
        coord.completed_at = datetime.now(timezone.utc)
    log_audit(
        db,
        current_user.id,
        "coordination.updated",
        "department_coordination",
        coord.id,
        {"status": coord.status},
    )
    db.commit()
    db.refresh(coord)
    return coord


@router.get("/workforce")
def government_workforce(
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org_id = resolve_user_organization_id(current_user, db)
    workers = (
        db.query(Profile)
        .options(joinedload(Profile.department))
        .filter(Profile.role == UserRole.FIELD_WORKER.value)
        .filter((Profile.organization_id == org_id) | (Profile.organization_id.is_(None)))
        .all()
    )
    assignments = (
        db.query(Assignment)
        .options(joinedload(Assignment.issue).joinedload(Issue.department))
        .all()
    )

    out = []
    for w in workers:
        w_assigns = [a for a in assignments if a.worker_id == w.id]
        active = [a for a in w_assigns if a.status in {AssignmentStatus.PENDING.value, AssignmentStatus.ACCEPTED.value}]
        completed = [a for a in w_assigns if a.status == AssignmentStatus.COMPLETED.value]
        complexity_load = sum(_SEV_WEIGHT.get(a.issue.severity, 2) for a in active if a.issue)
        inferred_dept = next(
            (a.issue.department for a in active if a.issue and a.issue.department),
            None,
        )
        dept_obj = w.department or inferred_dept
        out.append(
            {
                "id": str(w.id),
                "full_name": w.full_name,
                "email": w.email,
                "phone": w.phone,
                "avatar_url": w.avatar_url,
                "department_id": str(dept_obj.id) if dept_obj else None,
                "department": dept_obj.name if dept_obj else "Unassigned",
                "is_active": w.is_active,
                "availability": "Busy" if complexity_load >= 6 else "Available" if w.is_active else "Pending Approval",
                "active_assignments": len(active),
                "completed_assignments": len(completed),
                "complexity_weighted_load": complexity_load,
            }
        )
    return {
        "active_workers": sum(1 for w in out if w["is_active"]),
        "pending_approval": sum(1 for w in out if not w["is_active"]),
        "workers": out,
    }


@router.get("/accountability")
def government_accountability(
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org_id = resolve_user_organization_id(current_user, db)
    now = datetime.now(timezone.utc)
    issues = (
        db.query(Issue)
        .options(joinedload(Issue.department))
        .filter((Issue.organization_id == org_id) | (Issue.organization_id.is_(None)))
        .all()
    )
    overdue = [
        i
        for i in issues
        if i.resolution_deadline
        and i.resolution_deadline.replace(tzinfo=timezone.utc) < now
        and i.status in _OPEN_STATUSES
    ]
    approaching = [
        i
        for i in issues
        if i.resolution_deadline
        and now <= i.resolution_deadline.replace(tzinfo=timezone.utc) <= now + timedelta(hours=12)
        and i.status in _OPEN_STATUSES
    ]
    disputed = [i for i in issues if i.resolution_verification_status == "disputed"]
    reopened = [i for i in issues if i.status == IssueStatus.REOPENED.value]
    escalations = (
        db.query(Escalation)
        .filter(Escalation.organization_id == org_id)
        .order_by(Escalation.created_at.desc())
        .all()
        if org_id
        else []
    )
    issue_map = {i.id: i for i in issues}
    return {
        "counts": {
            "sla_exceeded": len(overdue),
            "approaching_deadline": len(approaching),
            "disputed_resolutions": len(disputed),
            "reopened_issues": len(reopened),
        },
        "flagged_issues": [
            {
                "id": str(i.id),
                "report_code": i.report_code,
                "title": i.title,
                "status": i.status,
                "severity": i.severity,
                "department": i.department.name if i.department else "Unassigned",
                "verification_status": i.resolution_verification_status,
                "dispute_reason": i.citizen_dispute_reason,
            }
            for i in (disputed + overdue)[:20]
        ],
        "escalations": [
            {
                "id": str(e.id),
                "issue_id": str(e.issue_id),
                "report_code": issue_map[e.issue_id].report_code if e.issue_id in issue_map else "",
                "level": e.level,
                "reason": e.reason,
                "action_taken": e.action_taken,
                "resolution_note": e.resolution_note,
                "status": e.status,
                "created_at": e.created_at.isoformat(),
            }
            for e in escalations
        ],
    }


@router.post("/escalations", status_code=status.HTTP_201_CREATED)
def create_escalation(
    payload: EscalationCreate,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org_id = resolve_user_organization_id(current_user, db)
    issue = db.query(Issue).filter(Issue.id == payload.issue_id).first()
    if not issue:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")
    esc = Escalation(
        issue_id=issue.id,
        organization_id=org_id or issue.organization_id,
        level=payload.level.value,
        reason=payload.reason,
        escalated_by=current_user.id,
        assigned_authority_id=payload.assigned_authority_id or current_user.id,
    )
    db.add(esc)
    log_audit(db, current_user.id, "escalation.created", "issue", issue.id, {"level": payload.level.value})
    db.commit()
    db.refresh(esc)
    return esc


@router.patch("/escalations/{esc_id}")
def update_escalation(
    esc_id: UUID,
    payload: EscalationUpdate,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org_id = resolve_user_organization_id(current_user, db)
    esc = db.query(Escalation).filter(Escalation.id == esc_id, Escalation.organization_id == org_id).first()
    if not esc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Escalation not found.")
    esc.status = payload.status.value
    if payload.action_taken is not None:
        esc.action_taken = payload.action_taken
    if payload.resolution_note is not None:
        esc.resolution_note = payload.resolution_note
    if payload.status == EscalationStatus.RESOLVED:
        esc.resolved_at = datetime.now(timezone.utc)
    log_audit(db, current_user.id, "escalation.updated", "escalation", esc.id, {"status": esc.status})
    db.commit()
    db.refresh(esc)
    return esc


@router.get("/ai-decisions")
def list_ai_decisions(
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    org_id = resolve_user_organization_id(current_user, db)
    logs = (
        db.query(AIDecisionLog)
        .filter((AIDecisionLog.organization_id == org_id) | (AIDecisionLog.organization_id.is_(None)))
        .order_by(AIDecisionLog.created_at.desc())
        .limit(50)
        .all()
    )
    issue_map = {i.id: i for i in db.query(Issue).all()}
    return [
        {
            "id": str(l.id),
            "issue_id": str(l.issue_id),
            "report_code": issue_map[l.issue_id].report_code if l.issue_id in issue_map else "",
            "issue_title": issue_map[l.issue_id].title if l.issue_id in issue_map else "",
            "action_type": l.action_type,
            "recommended_category": l.recommended_category,
            "recommended_priority": l.recommended_priority,
            "confidence": l.confidence,
            "model_version": l.model_version,
            "human_decision": l.human_decision,
            "notes": l.notes,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]


@router.patch("/ai-decisions/{decision_id}/review")
def review_ai_decision(
    decision_id: UUID,
    payload: AIReviewRequest,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    log = db.query(AIDecisionLog).filter(AIDecisionLog.id == decision_id).first()
    if not log:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="AI decision record not found.")
    log.human_decision = payload.human_decision.value
    log.reviewed_by = current_user.id
    log.reviewed_at = datetime.now(timezone.utc)
    log.notes = payload.notes
    log_audit(
        db,
        current_user.id,
        "ai_decision.reviewed",
        "ai_decision_log",
        log.id,
        {"human_decision": log.human_decision},
    )
    db.commit()
    db.refresh(log)
    return log


def _build_report_dataset(
    report_type: str,
    org_id: UUID,
    db: Session,
) -> tuple[list[str], list[list[str]]]:
    """Build headers and string rows for each government operational report type."""
    issues = (
        db.query(Issue)
        .options(joinedload(Issue.category), joinedload(Issue.department))
        .filter((Issue.organization_id == org_id) | (Issue.organization_id.is_(None)))
        .order_by(Issue.created_at.desc())
        .all()
    )

    if report_type == "department":
        depts = (
            db.query(Department)
            .filter((Department.organization_id == org_id) | (Department.organization_id.is_(None)))
            .order_by(Department.name.asc())
            .all()
        )
        headers = ["Department", "Total Issues", "Open / Backlog", "Resolved", "Resolution Rate"]
        rows: list[list[str]] = []
        for dept in depts:
            dept_issues = [i for i in issues if i.department_id == dept.id]
            total = len(dept_issues)
            resolved = sum(1 for i in dept_issues if i.status in _RESOLVED_STATUSES)
            open_cnt = sum(1 for i in dept_issues if i.status in _OPEN_STATUSES)
            rate = f"{round((resolved / total) * 100, 1)}%" if total else "0%"
            rows.append([dept.name, str(total), str(open_cnt), str(resolved), rate])
        unassigned = [i for i in issues if i.department_id is None]
        if unassigned:
            total = len(unassigned)
            resolved = sum(1 for i in unassigned if i.status in _RESOLVED_STATUSES)
            open_cnt = sum(1 for i in unassigned if i.status in _OPEN_STATUSES)
            rate = f"{round((resolved / total) * 100, 1)}%" if total else "0%"
            rows.append(["Unassigned", str(total), str(open_cnt), str(resolved), rate])
        return headers, rows

    if report_type == "ward":
        wards = db.query(Ward).filter(Ward.organization_id == org_id).order_by(Ward.name.asc()).all()
        headers = ["Ward", "Total Issues", "Unresolved", "Critical / High", "Resolution Rate"]
        rows = []
        for ward in wards:
            w_issues = [i for i in issues if i.ward_id == ward.id]
            total = len(w_issues)
            unresolved = sum(1 for i in w_issues if i.status in _OPEN_STATUSES)
            crit_high = sum(1 for i in w_issues if i.severity in {"critical", "high"})
            resolved = sum(1 for i in w_issues if i.status in _RESOLVED_STATUSES)
            rate = f"{round((resolved / total) * 100, 1)}%" if total else "0%"
            rows.append([ward.name, str(total), str(unresolved), str(crit_high), rate])
        no_ward = [i for i in issues if i.ward_id is None]
        if no_ward:
            total = len(no_ward)
            unresolved = sum(1 for i in no_ward if i.status in _OPEN_STATUSES)
            crit_high = sum(1 for i in no_ward if i.severity in {"critical", "high"})
            resolved = sum(1 for i in no_ward if i.status in _RESOLVED_STATUSES)
            rate = f"{round((resolved / total) * 100, 1)}%" if total else "0%"
            rows.append(["Unassigned Ward", str(total), str(unresolved), str(crit_high), rate])
        return headers, rows

    if report_type == "hotspots":
        severity_rank = {"critical": 0, "high": 1, "medium": 2, "low": 3}
        ward_map = {
            w.id: w.name
            for w in db.query(Ward).filter(Ward.organization_id == org_id).all()
        }
        grouped: dict[str, list[Issue]] = {}
        for i in issues:
            ward_name = ward_map.get(i.ward_id) if i.ward_id else None
            area = (i.address or ward_name or "Unspecified Location")[:55]
            grouped.setdefault(area, []).append(i)
        headers = ["Location / Area", "Total Reports", "Open", "Highest Severity"]
        sorted_groups = sorted(grouped.items(), key=lambda kv: len(kv[1]), reverse=True)
        rows = [
            [
                area,
                str(len(grp)),
                str(sum(1 for i in grp if i.status in _OPEN_STATUSES)),
                min((i.severity for i in grp), key=lambda s: severity_rank.get(s, 9)),
            ]
            for area, grp in sorted_groups
        ]
        return headers, rows

    if report_type == "sla":
        now = datetime.now(timezone.utc)
        headers = ["Code", "Title", "Department", "Severity", "Status", "Deadline", "SLA State"]
        rows = []
        for i in issues:
            if not i.resolution_deadline:
                continue
            dl = (
                i.resolution_deadline.astimezone(timezone.utc)
                if i.resolution_deadline.tzinfo
                else i.resolution_deadline.replace(tzinfo=timezone.utc)
            )
            is_overdue = dl < now and i.status in _OPEN_STATUSES
            rows.append(
                [
                    i.report_code,
                    i.title[:50],
                    i.department.name if i.department else "Unassigned",
                    i.severity,
                    i.status,
                    dl.strftime("%Y-%m-%d"),
                    "Overdue" if is_overdue else "On Track",
                ]
            )
        return headers, rows

    filtered = [i for i in issues if i.status in _OPEN_STATUSES] if report_type == "pending" else issues
    headers = ["Code", "Title", "Category", "Department", "Severity", "Status", "Created"]
    rows = [
        [
            i.report_code,
            i.title[:55],
            i.category.name if i.category else "Uncategorized",
            i.department.name if i.department else "Unassigned",
            i.severity,
            i.status,
            i.created_at.strftime("%Y-%m-%d"),
        ]
        for i in filtered
    ]
    return headers, rows


@router.get("/reports/preview")
def preview_government_report(
    report_type: str = Query(default="monthly"),
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    """Return live report counts for all report types plus preview rows for the selected report."""
    org_id = resolve_user_organization_id(current_user, db)
    report_keys = ["monthly", "department", "ward", "sla", "pending", "hotspots"]
    counts = {key: len(_build_report_dataset(key, org_id, db)[1]) for key in report_keys}
    headers, rows = _build_report_dataset(report_type, org_id, db)
    return {
        "report_type": report_type,
        "counts": counts,
        "headers": headers,
        "rows": rows[:25],
        "total_rows": len(rows),
    }


@router.get("/reports/export")
def export_government_report(
    report_type: str = Query(default="monthly"),
    export_format: str = Query(default="csv", alias="format"),
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    """Export government operational reports as CSV or PDF scoped to the organization."""
    org_id = resolve_user_organization_id(current_user, db)
    headers, table_rows = _build_report_dataset(report_type, org_id, db)

    if export_format.lower() == "pdf":
        now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
        pdf_bytes = _build_styled_pdf(
            title=f"CivicFix Municipal Report - {report_type.upper()}",
            subtitle=f"Generated: {now_str}   |   Records: {len(table_rows)}   |   Organization-Scoped Export",
            headers=headers,
            rows=table_rows,
        )
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="civicfix-{report_type}-report.pdf"'},
        )

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    writer.writerows(table_rows)
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="civicfix-{report_type}-report.csv"'},
    )


class WorkerCoordinationUpdate(BaseModel):
    status: CoordinationStatus


@router.get("/my-coordinations")
def list_my_coordinations(
    current_user: Profile = Depends(require_roles(UserRole.FIELD_WORKER, UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    """List interdepartmental coordination tasks assigned to the current field worker."""
    coords = (
        db.query(DepartmentCoordination)
        .filter(DepartmentCoordination.assigned_worker_id == current_user.id)
        .order_by(DepartmentCoordination.created_at.desc())
        .all()
    )
    issue_ids = {c.issue_id for c in coords}
    dept_ids = {c.department_id for c in coords}
    issue_map = (
        {i.id: i for i in db.query(Issue).filter(Issue.id.in_(issue_ids)).all()}
        if issue_ids
        else {}
    )
    dept_map = (
        {d.id: d for d in db.query(Department).filter(Department.id.in_(dept_ids)).all()}
        if dept_ids
        else {}
    )
    return [
        {
            "id": str(c.id),
            "issue_id": str(c.issue_id),
            "report_code": issue_map[c.issue_id].report_code if c.issue_id in issue_map else "",
            "issue_title": issue_map[c.issue_id].title if c.issue_id in issue_map else "",
            "issue_address": issue_map[c.issue_id].address if c.issue_id in issue_map else None,
            "issue_severity": issue_map[c.issue_id].severity if c.issue_id in issue_map else "medium",
            "issue_status": issue_map[c.issue_id].status if c.issue_id in issue_map else "assigned",
            "latitude": issue_map[c.issue_id].latitude if c.issue_id in issue_map else None,
            "longitude": issue_map[c.issue_id].longitude if c.issue_id in issue_map else None,
            "department_name": dept_map[c.department_id].name if c.department_id in dept_map else "",
            "role_type": c.role_type,
            "task_description": c.task_description,
            "status": c.status,
            "deadline": c.deadline.isoformat() if c.deadline else None,
            "created_at": c.created_at.isoformat(),
            "updated_at": c.updated_at.isoformat() if c.updated_at else c.created_at.isoformat(),
        }
        for c in coords
    ]


@router.patch("/my-coordinations/{coord_id}")
def update_my_coordination(
    coord_id: UUID,
    payload: WorkerCoordinationUpdate,
    current_user: Profile = Depends(require_roles(UserRole.FIELD_WORKER, UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    """Allow an assigned field worker to start or complete their coordination task."""
    coord = db.query(DepartmentCoordination).filter(DepartmentCoordination.id == coord_id).first()
    if coord is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Coordination task not found.")
    if (
        current_user.role == UserRole.FIELD_WORKER.value
        and coord.assigned_worker_id != current_user.id
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not assigned to you.")

    if coord.status == payload.status.value:
        return coord

    allowed_coord_transitions = {
        CoordinationStatus.PENDING.value: {CoordinationStatus.IN_PROGRESS.value, CoordinationStatus.COMPLETED.value},
        CoordinationStatus.IN_PROGRESS.value: {CoordinationStatus.COMPLETED.value},
        CoordinationStatus.COMPLETED.value: set(),
    }
    if payload.status.value not in allowed_coord_transitions.get(coord.status, set()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid coordination transition from '{coord.status}' to '{payload.status.value}'.",
        )

    coord.status = payload.status.value
    if payload.status == CoordinationStatus.COMPLETED:
        coord.completed_at = datetime.now(timezone.utc)

    issue = db.query(Issue).filter(Issue.id == coord.issue_id).first()
    if issue and issue.assigned_worker_id and issue.assigned_worker_id != current_user.id:
        create_notification(
            db,
            issue.assigned_worker_id,
            issue.id,
            "coordination_updated",
            "Supporting Task Updated",
            f"Supporting task on {issue.report_code} is now {coord.status.replace('_', ' ')}.",
        )
    if coord.supervisor_id and coord.supervisor_id != current_user.id:
        create_notification(
            db,
            coord.supervisor_id,
            coord.issue_id,
            "coordination_updated",
            "Coordination Task Updated",
            f"Coordination task is now {coord.status.replace('_', ' ')}.",
        )

    log_audit(
        db,
        current_user.id,
        "coordination.worker_updated",
        "department_coordination",
        coord.id,
        {"status": coord.status},
    )
    db.commit()
    db.refresh(coord)
    return coord


class RoutingRuleCreateRequest(BaseModel):
    category_id: UUID
    primary_department_id: UUID
    ward_id: UUID | None = None
    supporting_department_ids: list[UUID] = Field(default_factory=list)
    keywords: list[str] = Field(default_factory=list)
    priority: int = Field(default=10, ge=1, le=1000)
    is_active: bool = True


class RoutingRuleUpdateRequest(BaseModel):
    primary_department_id: UUID | None = None
    ward_id: UUID | None = None
    supporting_department_ids: list[UUID] | None = None
    keywords: list[str] | None = None
    priority: int | None = Field(default=None, ge=1, le=1000)
    is_active: bool | None = None


@router.get("/routing-rules")
def list_routing_rules(
    _admin: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    rules = (
        db.query(DepartmentRoutingRule)
        .order_by(DepartmentRoutingRule.priority.asc(), DepartmentRoutingRule.created_at.asc())
        .all()
    )
    cats = {c.id: c.name for c in db.query(IssueCategory).all()}
    depts = {d.id: d.name for d in db.query(Department).all()}
    wards = {w.id: w.name for w in db.query(Ward).all()}
    return [
        {
            "id": str(r.id),
            "category_id": str(r.category_id),
            "category_name": cats.get(r.category_id, "Unknown"),
            "ward_id": str(r.ward_id) if r.ward_id else None,
            "ward_name": wards.get(r.ward_id) if r.ward_id else "All Wards",
            "primary_department_id": str(r.primary_department_id),
            "primary_department_name": depts.get(r.primary_department_id, "Unknown"),
            "supporting_department_ids": list(r.supporting_department_ids or []),
            "supporting_department_names": [
                depts[UUID(sid)]
                for sid in (r.supporting_department_ids or [])
                if UUID(sid) in depts
            ],
            "keywords": list(r.keywords or []),
            "priority": r.priority,
            "is_active": r.is_active,
        }
        for r in rules
    ]


@router.post("/routing-rules", status_code=status.HTTP_201_CREATED)
def create_routing_rule(
    payload: RoutingRuleCreateRequest,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    cat = db.query(IssueCategory).filter(IssueCategory.id == payload.category_id).first()
    if cat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")
    dept = db.query(Department).filter(Department.id == payload.primary_department_id).first()
    if dept is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Primary department not found.")
    if payload.ward_id is not None:
        ward = db.query(Ward).filter(Ward.id == payload.ward_id).first()
        if ward is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ward not found.")

    rule = DepartmentRoutingRule(
        organization_id=current_user.organization_id,
        category_id=payload.category_id,
        ward_id=payload.ward_id,
        primary_department_id=payload.primary_department_id,
        supporting_department_ids=[str(sid) for sid in payload.supporting_department_ids if sid != payload.primary_department_id],
        keywords=[k.strip().lower() for k in payload.keywords if k.strip()],
        priority=payload.priority,
        is_active=payload.is_active,
    )
    db.add(rule)
    log_audit(
        db,
        current_user.id,
        "routing_rule.created",
        "department_routing_rule",
        None,
        {"category": cat.name, "primary_department": dept.name},
    )
    db.commit()
    db.refresh(rule)
    return {"id": str(rule.id), "priority": rule.priority, "is_active": rule.is_active}


@router.patch("/routing-rules/{rule_id}")
def update_routing_rule(
    rule_id: UUID,
    payload: RoutingRuleUpdateRequest,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    rule = db.query(DepartmentRoutingRule).filter(DepartmentRoutingRule.id == rule_id).first()
    if rule is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Routing rule not found.")
    data = payload.model_dump(exclude_unset=True)
    if "supporting_department_ids" in data and data["supporting_department_ids"] is not None:
        data["supporting_department_ids"] = [str(s) for s in data["supporting_department_ids"]]
    for k, v in data.items():
        setattr(rule, k, v)
    log_audit(db, current_user.id, "routing_rule.updated", "department_routing_rule", rule.id, data)
    db.commit()
    db.refresh(rule)
    return {"id": str(rule.id), "priority": rule.priority, "is_active": rule.is_active}


@router.delete("/routing-rules/{rule_id}")
def delete_routing_rule(
    rule_id: UUID,
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    rule = db.query(DepartmentRoutingRule).filter(DepartmentRoutingRule.id == rule_id).first()
    if rule is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Routing rule not found.")
    db.delete(rule)
    log_audit(db, current_user.id, "routing_rule.deleted", "department_routing_rule", rule_id, {})
    db.commit()
    return {"message": "Routing rule deleted."}


@router.post("/accountability/escalate-sla")
def trigger_sla_escalation_sweep(
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    """Evaluate open issues for SLA deadlines, unaccepted assignments, or repeated reassignments."""
    created = SLAService.run_escalation_sweep(db, actor_id=current_user.id)
    return {
        "escalations_created": len(created),
        "escalation_ids": [str(e.id) for e in created],
    }
