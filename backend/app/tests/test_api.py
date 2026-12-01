import os
import uuid
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi.testclient import TestClient

os.environ["DATABASE_URL"] = "sqlite:///./test_civicfix.db"
os.environ["SUPABASE_JWT_SECRET"] = "test-jwt-secret-key-for-pytest-only"

from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.utils.seed import seed_database

JWT_SECRET = os.environ["SUPABASE_JWT_SECRET"]


def make_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "aud": "authenticated",
        "exp": datetime.now(timezone.utc) + timedelta(hours=1),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


@pytest.fixture(scope="module", autouse=True)
def setup_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_database(db)
    yield
    Base.metadata.drop_all(bind=engine)


client = TestClient(app)
CITIZEN_TOKEN = make_token("11111111-1111-1111-1111-111111111111", "citizen@civicfix.demo")
ADMIN_TOKEN = make_token("22222222-2222-2222-2222-222222222222", "admin@civicfix.demo")
WORKER_TOKEN = make_token("33333333-3333-3333-3333-333333333333", "worker@civicfix.demo")


def test_health_check():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_auth_me_and_rbac():
    res = client.get("/api/v1/auth/me")
    assert res.status_code == 401

    res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"})
    assert res.status_code == 200
    assert res.json()["role"] == "citizen"

    # Citizen cannot list all users
    res = client.get("/api/v1/users", headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"})
    assert res.status_code == 403

    # Admin can list users
    res = client.get("/api/v1/users", headers={"Authorization": f"Bearer {ADMIN_TOKEN}"})
    assert res.status_code == 200
    assert len(res.json()) >= 4


def test_full_issue_workflow():
    cats = client.get("/api/v1/categories").json()
    depts = client.get("/api/v1/departments").json()
    assert len(cats) >= 1
    assert len(depts) >= 1

    # 1. Citizen creates issue
    create_res = client.post(
        "/api/v1/issues",
        headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
        json={
            "title": "Broken streetlight on 5th Ave",
            "description": "The streetlight has been completely dark for three nights.",
            "category_id": cats[0]["id"],
            "severity": "high",
            "latitude": 40.715,
            "longitude": -74.002,
            "address": "5th Ave & Pine",
        },
    )
    assert create_res.status_code == 201
    issue_id = create_res.json()["id"]
    assert create_res.json()["status"] == "submitted"

    # 2. Admin verifies issue
    verify_res = client.patch(
        f"/api/v1/issues/{issue_id}/status",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={"status": "verified", "note": "Verified by admin"},
    )
    assert verify_res.status_code == 200
    assert verify_res.json()["status"] == "verified"

    # 3. Invalid transition rejected
    bad_res = client.patch(
        f"/api/v1/issues/{issue_id}/status",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={"status": "closed"},
    )
    assert bad_res.status_code == 400

    # 4. Admin assigns to worker
    assign_res = client.post(
        "/api/v1/assignments",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={
            "issue_id": issue_id,
            "department_id": depts[0]["id"],
            "worker_id": "33333333-3333-3333-3333-333333333333",
            "notes": "Please inspect tonight",
        },
    )
    assert assign_res.status_code == 201
    assignment_id = assign_res.json()["id"]

    # 5. Worker accepts and completes
    acc_res = client.patch(
        f"/api/v1/assignments/{assignment_id}",
        headers={"Authorization": f"Bearer {WORKER_TOKEN}"},
        json={"status": "accepted", "notes": "On my way"},
    )
    assert acc_res.status_code == 200

    comp_res = client.patch(
        f"/api/v1/assignments/{assignment_id}",
        headers={"Authorization": f"Bearer {WORKER_TOKEN}"},
        json={"status": "completed", "notes": "Bulb replaced"},
    )
    assert comp_res.status_code == 200

    # 6. Citizen submits feedback
    fb_res = client.post(
        f"/api/v1/issues/{issue_id}/feedback",
        headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
        json={"rating": 5, "comment": "Fast and clean fix!"},
    )
    assert fb_res.status_code == 201


def test_analytics_and_ml():
    summary = client.get("/api/v1/analytics/summary").json()
    assert summary["total_issues"] >= 40

    ml_cls = client.post("/api/v1/ml/classify", json={"text": "Large pothole on main road"})
    assert ml_cls.status_code == 200
    assert ml_cls.json()["predicted_slug"] == "road-damage"

    ml_prio = client.post(
        "/api/v1/ml/priority-score",
        json={"severity": "high", "related_reports_count": 3, "age_hours": 48, "near_school_or_hospital": True},
    )
    assert ml_prio.status_code == 200
    assert ml_prio.json()["recommended_priority"] == "critical"


def test_government_command_centre_and_coordination():
    # Citizen cannot access Government Command Centre
    denied = client.get(
        "/api/v1/government/dashboard",
        headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
    )
    assert denied.status_code == 403

    # Create organization & ward as Admin
    org_res = client.post(
        "/api/v1/government/organizations",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={"name": "Test Metro Corp", "slug": "test-metro", "code": "TMC-01"},
    )
    assert org_res.status_code == 201

    ward_res = client.post(
        "/api/v1/government/wards",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={"name": "Sector V", "code": "W-05", "center_lat": 22.57, "center_lng": 88.42},
    )
    assert ward_res.status_code == 201

    # Dashboard, Workforce, Accountability, PDF Export
    gov_dash = client.get(
        "/api/v1/government/dashboard",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
    )
    assert gov_dash.status_code == 200
    assert "kpis" in gov_dash.json()

    pdf_res = client.get(
        "/api/v1/government/reports/export?report_type=monthly&format=pdf",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
    )
    assert pdf_res.status_code == 200
    assert pdf_res.content.startswith(b"%PDF-1.4")

    # Supporting department closure guard
    cats = client.get("/api/v1/categories").json()
    depts = client.get("/api/v1/departments").json()
    issue_res = client.post(
        "/api/v1/issues",
        headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
        json={
            "title": "Water leak + road collapse",
            "description": "Requires both water supply and road repair.",
            "category_id": cats[0]["id"],
            "severity": "critical",
            "latitude": 22.57,
            "longitude": 88.42,
        },
    )
    assert issue_res.status_code == 201
    issue_id = issue_res.json()["id"]

    client.patch(
        f"/api/v1/issues/{issue_id}/status",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={"status": "verified"},
    )
    client.post(
        "/api/v1/assignments",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={
            "issue_id": issue_id,
            "department_id": depts[0]["id"],
            "worker_id": "33333333-3333-3333-3333-333333333333",
        },
    )
    client.patch(
        f"/api/v1/issues/{issue_id}/status",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={"status": "in_progress"},
    )
    client.patch(
        f"/api/v1/issues/{issue_id}/status",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={"status": "resolved"},
    )
    coord_res = client.post(
        "/api/v1/government/coordinations",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={
            "issue_id": issue_id,
            "department_id": depts[0]["id"],
            "role_type": "supporting",
            "task_description": "Resurface road after pipe repair",
        },
    )
    assert coord_res.status_code == 201
    coord_id = coord_res.json()["id"]

    # Closing must fail while supporting task is incomplete
    blocked_close = client.patch(
        f"/api/v1/issues/{issue_id}/status",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={"status": "closed"},
    )
    assert blocked_close.status_code == 400

    # Complete supporting task -> citizen confirm closes cleanly
    client.patch(
        f"/api/v1/government/coordinations/{coord_id}",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={"status": "completed"},
    )
    confirm_res = client.post(
        f"/api/v1/issues/{issue_id}/citizen-verify",
        headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
        json={"action": "confirm"},
    )
    assert confirm_res.status_code == 200
    assert confirm_res.json()["status"] == "closed"
