from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import logging
import math
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.government import (
    CoordinationRoleType,
    CoordinationStatus,
    DepartmentCoordination,
    DepartmentRoutingRule,
    Escalation,
    EscalationLevel,
    EscalationStatus,
    IssueRoutingHistory,
    Organization,
    Ward,
)
from app.models.issue import Issue, IssueStatus
from app.models.operations import Assignment, AssignmentStatus, SLAPolicy
from app.models.user import Department, Profile, UserRole
from app.services.issue_service import create_notification, log_audit

logger = logging.getLogger("civicfix.routing")

DEFAULT_SLA_HOURS: dict[str, int] = {
    "critical": 12,
    "high": 24,
    "medium": 72,
    "low": 120,
}


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def _point_in_ring(lon: float, lat: float, ring: list[list[float]]) -> bool:
    if len(ring) < 3:
        return False
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = float(ring[i][0]), float(ring[i][1])
        xj, yj = float(ring[j][0]), float(ring[j][1])
        intersects = ((yi > lat) != (yj > lat)) and (
            lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi
        )
        if intersects:
            inside = not inside
        j = i
    return inside


def _point_in_geojson(lat: float, lon: float, geojson: dict) -> bool:
    gtype = geojson.get("type")
    if gtype == "Feature":
        geom = geojson.get("geometry")
        return _point_in_geojson(lat, lon, geom) if isinstance(geom, dict) else False
    if gtype == "FeatureCollection":
        return any(
            _point_in_geojson(lat, lon, feat)
            for feat in geojson.get("features", [])
            if isinstance(feat, dict)
        )
    if gtype == "Polygon":
        coords = geojson.get("coordinates") or []
        if not coords or not _point_in_ring(lon, lat, coords[0]):
            return False
        # Exclude interior holes
        return not any(_point_in_ring(lon, lat, hole) for hole in coords[1:])
    if gtype == "MultiPolygon":
        for poly in geojson.get("coordinates") or []:
            if poly and _point_in_ring(lon, lat, poly[0]):
                if not any(_point_in_ring(lon, lat, hole) for hole in poly[1:]):
                    return True
    return False


class WardMatchingService:
    """Matches GPS coordinates to configured Ward boundaries (GeoJSON polygon with Haversine radius fallback)."""

    @staticmethod
    def match_ward(
        db: Session,
        latitude: float | None,
        longitude: float | None,
        organization_id: UUID | None = None,
    ) -> Ward | None:
        if latitude is None or longitude is None:
            return None
        if abs(latitude) < 1e-6 and abs(longitude) < 1e-6:
            return None

        q = db.query(Ward).filter(Ward.is_active.is_(True))
        if organization_id is not None:
            q = q.filter(Ward.organization_id == organization_id)
        wards = q.all()

        # 1. Exact GeoJSON boundary polygon match
        for ward in wards:
            if isinstance(ward.boundary_geojson, dict) and _point_in_geojson(
                latitude, longitude, ward.boundary_geojson
            ):
                return ward

        # 2. Circular radius_km fallback
        best_ward: Ward | None = None
        best_dist = float("inf")
        for ward in wards:
            if ward.center_lat is None or ward.center_lng is None:
                continue
            radius = float(ward.radius_km or 3.0)
            dist = _haversine_km(latitude, longitude, ward.center_lat, ward.center_lng)
            if dist <= radius and dist < best_dist:
                best_dist = dist
                best_ward = ward
        return best_ward


class SLAService:
    """Resolves SLA deadlines from SLAPolicy and flags overdue / repeatedly reassigned issues."""

    @staticmethod
    def resolve_deadline(
        db: Session,
        category_id: UUID | None,
        department_id: UUID | None,
        severity: str,
        organization_id: UUID | None = None,
    ) -> datetime:
        q = db.query(SLAPolicy).filter(SLAPolicy.severity == severity)
        if organization_id is not None:
            q = q.filter((SLAPolicy.organization_id == organization_id) | (SLAPolicy.organization_id.is_(None)))
        policies = q.all()

        best_hours: int | None = None
        best_score = -1
        for pol in policies:
            score = 0
            if pol.category_id and pol.category_id == category_id:
                score += 4
            elif pol.category_id is not None:
                continue
            if pol.department_id and pol.department_id == department_id:
                score += 2
            elif pol.department_id is not None:
                continue
            if pol.organization_id and pol.organization_id == organization_id:
                score += 1
            if score > best_score:
                best_score = score
                best_hours = pol.target_hours

        hours = best_hours if best_hours is not None else DEFAULT_SLA_HOURS.get(severity, 72)
        return datetime.now(timezone.utc) + timedelta(hours=hours)

    @staticmethod
    def run_escalation_sweep(db: Session, actor_id: UUID | None = None) -> list[Escalation]:
        now = datetime.now(timezone.utc)
        open_statuses = {
            IssueStatus.SUBMITTED.value,
            IssueStatus.UNDER_REVIEW.value,
            IssueStatus.VERIFIED.value,
            IssueStatus.ASSIGNED.value,
            IssueStatus.IN_PROGRESS.value,
        }
        open_issues = db.query(Issue).filter(Issue.status.in_(open_statuses)).all()
        fallback_org = db.query(Organization).first()
        admins = (
            db.query(Profile)
            .filter(Profile.role == UserRole.ADMINISTRATOR.value, Profile.is_active.is_(True))
            .all()
        )
        escalator_id = actor_id or (admins[0].id if admins else None)
        if escalator_id is None:
            return []

        created: list[Escalation] = []
        for issue in open_issues:
            org_id = issue.organization_id or (fallback_org.id if fallback_org else None)
            if org_id is None:
                continue

            reasons: list[str] = []
            if issue.resolution_deadline is not None:
                dl = (
                    issue.resolution_deadline
                    if issue.resolution_deadline.tzinfo
                    else issue.resolution_deadline.replace(tzinfo=timezone.utc)
                )
                if dl < now:
                    reasons.append("SLA deadline exceeded")

            pending_cutoff = now - timedelta(hours=24)
            stale_assignment = (
                db.query(Assignment)
                .filter(
                    Assignment.issue_id == issue.id,
                    Assignment.status == AssignmentStatus.PENDING.value,
                    Assignment.created_at < pending_cutoff,
                )
                .first()
            )
            if stale_assignment is not None:
                reasons.append("Assignment unaccepted for over 24 hours")

            reroute_count = (
                db.query(IssueRoutingHistory)
                .filter(
                    IssueRoutingHistory.issue_id == issue.id,
                    IssueRoutingHistory.routing_mode == "manual",
                )
                .count()
            )
            if reroute_count >= 2:
                reasons.append(f"Repeated department reassignment ({reroute_count} times)")

            if not reasons:
                continue

            existing_open = (
                db.query(Escalation)
                .filter(
                    Escalation.issue_id == issue.id,
                    Escalation.status.in_([EscalationStatus.OPEN.value, EscalationStatus.ACKNOWLEDGED.value]),
                )
                .first()
            )
            if existing_open is not None:
                continue

            esc = Escalation(
                issue_id=issue.id,
                organization_id=org_id,
                level=EscalationLevel.DEPARTMENT_HEAD.value,
                reason="; ".join(reasons),
                escalated_by=escalator_id,
                status=EscalationStatus.OPEN.value,
            )
            db.add(esc)
            created.append(esc)
            for adm in admins:
                create_notification(
                    db,
                    user_id=adm.id,
                    issue_id=issue.id,
                    notif_type="sla_escalation",
                    title=f"SLA Escalation: {issue.report_code}",
                    message=esc.reason,
                )

        if created:
            db.commit()
            for esc in created:
                db.refresh(esc)
        return created


@dataclass
class RoutingOutcome:
    routed: bool
    ward_id: UUID | None
    department_id: UUID | None
    supporting_department_ids: list[UUID]
    rule_id: UUID | None
    reason: str


class RoutingService:
    """Deterministic category + ward routing engine with supporting department coordination."""

    @staticmethod
    def route_issue(
        db: Session,
        issue: Issue,
        actor_id: UUID | None = None,
    ) -> RoutingOutcome:
        ward = WardMatchingService.match_ward(
            db,
            issue.latitude,
            issue.longitude,
            organization_id=issue.organization_id,
        )
        if ward is not None:
            issue.ward_id = ward.id
            if issue.organization_id is None:
                issue.organization_id = ward.organization_id

        # Evaluate active deterministic routing rules (ward-specific first, then global)
        rules = (
            db.query(DepartmentRoutingRule)
            .filter(
                DepartmentRoutingRule.category_id == issue.category_id,
                DepartmentRoutingRule.is_active.is_(True),
            )
            .order_by(DepartmentRoutingRule.priority.asc(), DepartmentRoutingRule.created_at.asc())
            .all()
        )
        matched_rule: DepartmentRoutingRule | None = None
        if ward is not None:
            matched_rule = next((r for r in rules if r.ward_id == ward.id), None)
        if matched_rule is None:
            matched_rule = next((r for r in rules if r.ward_id is None), None)

        if matched_rule is None:
            reason = (
                "No active routing rule matched; awaiting manual review."
                if ward is not None
                else "Location outside configured ward coverage or no routing rule configured; awaiting manual review."
            )
            return RoutingOutcome(
                routed=False,
                ward_id=issue.ward_id,
                department_id=None,
                supporting_department_ids=[],
                rule_id=None,
                reason=reason,
            )

        primary_dept = (
            db.query(Department)
            .filter(Department.id == matched_rule.primary_department_id, Department.is_active.is_(True))
            .first()
        )
        if primary_dept is None:
            return RoutingOutcome(
                routed=False,
                ward_id=issue.ward_id,
                department_id=None,
                supporting_department_ids=[],
                rule_id=matched_rule.id,
                reason="Matched department is inactive; awaiting manual review.",
            )

        prev_dept_id = issue.department_id
        issue.department_id = primary_dept.id
        if issue.resolution_deadline is None:
            issue.resolution_deadline = SLAService.resolve_deadline(
                db,
                category_id=issue.category_id,
                department_id=primary_dept.id,
                severity=issue.severity,
                organization_id=issue.organization_id,
            )

        reason = (
            f"Auto-routed to {primary_dept.name}"
            + (f" (Ward: {ward.name})" if ward is not None else " (Category rule)")
        )
        db.add(
            IssueRoutingHistory(
                issue_id=issue.id,
                from_department_id=prev_dept_id,
                to_department_id=primary_dept.id,
                routing_mode="auto_rule",
                rule_id=matched_rule.id,
                actor_id=actor_id,
                reason=reason,
                confidence=1.0,
            )
        )

        # Spawn supporting department coordination tasks if configured
        supporting_ids: list[UUID] = []
        raw_supp = matched_rule.supporting_department_ids or []
        org_id = issue.organization_id or primary_dept.organization_id
        if org_id is None:
            fallback_org = db.query(Organization).first()
            org_id = fallback_org.id if fallback_org else None

        if raw_supp and org_id is not None:
            existing_primary = (
                db.query(DepartmentCoordination)
                .filter(
                    DepartmentCoordination.issue_id == issue.id,
                    DepartmentCoordination.department_id == primary_dept.id,
                )
                .first()
            )
            if existing_primary is None:
                db.add(
                    DepartmentCoordination(
                        issue_id=issue.id,
                        organization_id=org_id,
                        department_id=primary_dept.id,
                        role_type=CoordinationRoleType.PRIMARY.value,
                        task_description=f"Primary resolution lead for {issue.report_code}: {issue.title}",
                        deadline=issue.resolution_deadline,
                        status=CoordinationStatus.PENDING.value,
                    )
                )

            for sid_str in raw_supp:
                try:
                    sid = UUID(str(sid_str))
                except ValueError:
                    continue
                if sid == primary_dept.id:
                    continue
                supp_dept = (
                    db.query(Department)
                    .filter(Department.id == sid, Department.is_active.is_(True))
                    .first()
                )
                if supp_dept is None:
                    continue
                existing_supp = (
                    db.query(DepartmentCoordination)
                    .filter(
                        DepartmentCoordination.issue_id == issue.id,
                        DepartmentCoordination.department_id == sid,
                    )
                    .first()
                )
                if existing_supp is None:
                    db.add(
                        DepartmentCoordination(
                            issue_id=issue.id,
                            organization_id=org_id,
                            department_id=sid,
                            role_type=CoordinationRoleType.SUPPORTING.value,
                            task_description=f"Supporting coordination for {issue.report_code}: {issue.title}",
                            deadline=issue.resolution_deadline,
                            status=CoordinationStatus.PENDING.value,
                        )
                    )
                supporting_ids.append(sid)

        # Notify primary department staff
        dept_staff = (
            db.query(Profile)
            .filter(Profile.department_id == primary_dept.id, Profile.is_active.is_(True))
            .all()
        )
        for member in dept_staff:
            create_notification(
                db,
                user_id=member.id,
                issue_id=issue.id,
                notif_type="issue_routed",
                title=f"Routed Report: {issue.report_code}",
                message=f"{issue.title} routed to {primary_dept.name}.",
            )

        return RoutingOutcome(
            routed=True,
            ward_id=issue.ward_id,
            department_id=primary_dept.id,
            supporting_department_ids=supporting_ids,
            rule_id=matched_rule.id,
            reason=reason,
        )

    @staticmethod
    def reroute_issue(
        db: Session,
        issue: Issue,
        to_department_id: UUID,
        actor: Profile,
        reason: str,
        supporting_department_ids: list[UUID] | None = None,
    ) -> IssueRoutingHistory:
        target_dept = db.query(Department).filter(Department.id == to_department_id).first()
        if target_dept is None:
            raise ValueError("Target department not found.")

        prev_dept_id = issue.department_id
        issue.department_id = target_dept.id
        if issue.resolution_deadline is None:
            issue.resolution_deadline = SLAService.resolve_deadline(
                db,
                category_id=issue.category_id,
                department_id=target_dept.id,
                severity=issue.severity,
                organization_id=issue.organization_id,
            )

        history = IssueRoutingHistory(
            issue_id=issue.id,
            from_department_id=prev_dept_id,
            to_department_id=target_dept.id,
            routing_mode="manual",
            actor_id=actor.id,
            reason=reason,
            confidence=1.0,
        )
        db.add(history)

        org_id = issue.organization_id or target_dept.organization_id
        if org_id is None:
            fallback_org = db.query(Organization).first()
            org_id = fallback_org.id if fallback_org else None

        if supporting_department_ids and org_id is not None:
            for sid in supporting_department_ids:
                if sid == target_dept.id:
                    continue
                exists = (
                    db.query(DepartmentCoordination)
                    .filter(
                        DepartmentCoordination.issue_id == issue.id,
                        DepartmentCoordination.department_id == sid,
                    )
                    .first()
                )
                if exists is None:
                    db.add(
                        DepartmentCoordination(
                            issue_id=issue.id,
                            organization_id=org_id,
                            department_id=sid,
                            role_type=CoordinationRoleType.SUPPORTING.value,
                            task_description=f"Supporting coordination requested on reroute: {reason}",
                            deadline=issue.resolution_deadline,
                            status=CoordinationStatus.PENDING.value,
                        )
                    )

        log_audit(
            db,
            actor_id=actor.id,
            action="issue.rerouted",
            entity_type="issue",
            entity_id=issue.id,
            details={
                "from_department_id": str(prev_dept_id) if prev_dept_id else None,
                "to_department_id": str(target_dept.id),
                "reason": reason,
            },
        )
        return history
