from datetime import datetime, timedelta, timezone
import os
from uuid import UUID

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("DATABASE_URL", "sqlite:///./test_civicfix.db")
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-jwt-secret-key-for-pytest-only")

from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.models.government import DepartmentCoordination, Organization, Ward
from app.models.issue import Issue, IssueCategory
from app.models.user import Department
from app.tests.test_api import ADMIN_TOKEN, CITIZEN_TOKEN, WORKER_TOKEN
from app.utils.seed import seed_database

client = TestClient(app)


@pytest.fixture(scope="module", autouse=True)
def setup_routing_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_database(db)
    yield
    Base.metadata.drop_all(bind=engine)


def test_public_departments_directory_hides_private_contact():
    resp = client.get("/api/v1/departments/public")
    assert resp.status_code == 200
    items = resp.json()
    assert len(items) >= 1
    for item in items:
        assert "contact_email" not in item
        assert "name" in item
        assert "supported_categories" in item
        assert "ward_coverage" in item


def test_routing_rules_rbac_and_geo_matching_and_coordination_and_escalation():
    with SessionLocal() as db:
        org = db.query(Organization).first()
        if org is None:
            org = Organization(name="Test City", slug="test-city", code="TC")
            db.add(org)
            db.flush()
        ward = Ward(
            organization_id=org.id,
            name="Sector V Ward",
            code="W-SEC5",
            center_lat=22.5726,
            center_lng=88.4319,
            radius_km=2.0,
            boundary_geojson={
                "type": "Polygon",
                "coordinates": [[[88.42, 22.56], [88.45, 22.56], [88.45, 22.59], [88.42, 22.59], [88.42, 22.56]]],
            },
            is_active=True,
        )
        db.add(ward)
        depts = db.query(Department).all()
        assert len(depts) >= 2
        primary_dept, supporting_dept = depts[0], depts[1]
        cat = db.query(IssueCategory).first()
        assert cat is not None
        db.commit()
        ward_id = str(ward.id)
        primary_id = str(primary_dept.id)
        supporting_id = str(supporting_dept.id)
        cat_id = str(cat.id)

    # Citizen & Worker cannot create routing rules
    forbidden_c = client.post(
        "/api/v1/government/routing-rules",
        headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
        json={"category_id": cat_id, "primary_department_id": primary_id},
    )
    assert forbidden_c.status_code == 403

    forbidden_w = client.post(
        "/api/v1/government/routing-rules",
        headers={"Authorization": f"Bearer {WORKER_TOKEN}"},
        json={"category_id": cat_id, "primary_department_id": primary_id},
    )
    assert forbidden_w.status_code == 403

    # Admin creates ward-specific routing rule with supporting department
    rule_resp = client.post(
        "/api/v1/government/routing-rules",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={
            "category_id": cat_id,
            "ward_id": ward_id,
            "primary_department_id": primary_id,
            "supporting_department_ids": [supporting_id],
            "priority": 5,
        },
    )
    assert rule_resp.status_code == 201

    # 1. Issue inside ward GeoJSON boundary -> auto-routed + SLA deadline + supporting coordination spawned
    in_ward = client.post(
        "/api/v1/issues",
        headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
        json={
            "title": "Severe waterlogging in Sector V",
            "description": "Drainage blocked and road surface damaged near Sector V gate.",
            "category_id": cat_id,
            "severity": "high",
            "latitude": 22.575,
            "longitude": 88.435,
        },
    )
    assert in_ward.status_code == 201
    issue_data = in_ward.json()
    issue_id = issue_data["id"]
    assert issue_data["ward_id"] == ward_id
    assert issue_data["department_id"] == primary_id
    assert issue_data["resolution_deadline"] is not None

    with SessionLocal() as db:
        coords = db.query(DepartmentCoordination).filter(DepartmentCoordination.issue_id == UUID(issue_id)).all()
        assert len(coords) == 2  # primary + supporting

    # 2. Issue outside ward boundary (with no global rule) -> stays unassigned for manual review
    out_ward = client.post(
        "/api/v1/issues",
        headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
        json={
            "title": "Distant issue outside coverage",
            "description": "Pothole far outside configured ward boundary.",
            "category_id": cat_id,
            "severity": "medium",
            "latitude": 19.076,
            "longitude": 72.877,
        },
    )
    assert out_ward.status_code == 201
    assert out_ward.json()["ward_id"] is None
    assert out_ward.json()["department_id"] is None

    # 3. Manual reroute + routing history
    reroute_1 = client.post(
        f"/api/v1/issues/{issue_id}/reroute",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={"department_id": supporting_id, "reason": "Reassigned to drainage lead"},
    )
    assert reroute_1.status_code == 200
    assert reroute_1.json()["department_id"] == supporting_id

    hist = client.get(
        f"/api/v1/issues/{issue_id}/routing-history",
        headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
    )
    assert hist.status_code == 200
    assert len(hist.json()) == 2
    assert hist.json()[0]["routing_mode"] == "auto_rule"
    assert hist.json()[1]["routing_mode"] == "manual"

    # Worker cannot view another issue's routing history when not assigned
    hist_forbidden = client.get(
        f"/api/v1/issues/{issue_id}/routing-history",
        headers={"Authorization": f"Bearer {WORKER_TOKEN}"},
    )
    assert hist_forbidden.status_code == 403

    # 4. SLA Escalation sweep creates Escalation without rejecting/closing overdue issue
    with SessionLocal() as db:
        db_issue = db.query(Issue).filter(Issue.id == UUID(issue_id)).first()
        assert db_issue is not None
        db_issue.resolution_deadline = datetime.now(timezone.utc) - timedelta(hours=3)
        db.commit()

    esc_resp = client.post(
        "/api/v1/government/accountability/escalate-sla",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
    )
    assert esc_resp.status_code == 200
    assert esc_resp.json()["escalations_created"] >= 1

    with SessionLocal() as db:
        db_issue = db.query(Issue).filter(Issue.id == UUID(issue_id)).first()
        assert db_issue.status == "submitted"  # Never auto-closed or rejected
