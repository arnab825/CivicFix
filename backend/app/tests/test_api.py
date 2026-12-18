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


def test_stage6_security_assignments_and_coordination_workflows():
    # 1. Unsupported JWT algorithm ('none') must be rejected
    none_token = jwt.encode(
        {"sub": "11111111-1111-1111-1111-111111111111", "aud": "authenticated"},
        "",
        algorithm="none",
    )
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {none_token}"}).status_code == 401

    # 2. Unauthenticated analytics dashboard must not leak recent_issues
    anon_analytics = client.get("/api/v1/analytics/dashboard")
    assert anon_analytics.status_code == 200
    assert anon_analytics.json()["recent_issues"] == []

    # 3. Pending field worker signup auto-provisions as inactive (is_active=False)
    pending_worker_id = "99999999-9999-9999-9999-999999999999"
    pending_worker_token = jwt.encode(
        {
            "sub": pending_worker_id,
            "email": "pending.worker@civicfix.demo",
            "aud": "authenticated",
            "user_metadata": {"requested_role": "field_worker", "full_name": "Pending Worker"},
            "exp": datetime.now(timezone.utc) + timedelta(hours=1),
        },
        JWT_SECRET,
        algorithm="HS256",
    )
    me_res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {pending_worker_token}"})
    assert me_res.status_code == 200
    assert me_res.json()["role"] == "field_worker"
    assert me_res.json()["is_active"] is False

    # 4. Create an issue as citizen and verify as admin
    cats = client.get("/api/v1/categories").json()
    depts = client.get("/api/v1/departments").json()
    create_res = client.post(
        "/api/v1/issues",
        headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
        json={
            "title": "Waterlogging near Sector V",
            "description": "Blocked storm drain causing deep waterlogging on the main avenue.",
            "category_id": cats[0]["id"],
            "severity": "high",
            "latitude": 22.5726,
            "longitude": 88.4310,
            "address": "Sector V, Salt Lake",
        },
    )
    assert create_res.status_code == 201
    issue_id = create_res.json()["id"]

    # Unrelated citizen cannot attach images to someone else's issue
    other_citizen_token = make_token("88888888-8888-8888-8888-888888888888", "other@civicfix.demo")
    forbidden_img = client.post(
        f"/api/v1/issues/{issue_id}/images",
        headers={"Authorization": f"Bearer {other_citizen_token}"},
        json={
            "storage_path": "civicfix/evil.jpg",
            "public_url": "https://example.com/evil.jpg",
            "image_type": "report",
        },
    )
    assert forbidden_img.status_code == 403

    verify_res = client.patch(
        f"/api/v1/issues/{issue_id}/status",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={"status": "verified"},
    )
    assert verify_res.status_code == 200

    # 5. Assigning unapproved worker must fail
    bad_assign = client.post(
        "/api/v1/assignments",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={
            "issue_id": issue_id,
            "department_id": depts[0]["id"],
            "worker_id": pending_worker_id,
        },
    )
    assert bad_assign.status_code == 404

    # 6. Assign active worker & verify duplicate assignment returns 409
    assign_res = client.post(
        "/api/v1/assignments",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={
            "issue_id": issue_id,
            "department_id": depts[0]["id"],
            "worker_id": "33333333-3333-3333-3333-333333333333",
        },
    )
    assert assign_res.status_code == 201
    dup_assign = client.post(
        "/api/v1/assignments",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={
            "issue_id": issue_id,
            "department_id": depts[0]["id"],
            "worker_id": "33333333-3333-3333-3333-333333333333",
        },
    )
    assert dup_assign.status_code == 409

    # 7. Approve pending worker and assign as supporting coordination worker
    approve_res = client.patch(
        f"/api/v1/users/{pending_worker_id}/role",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={"role": "field_worker", "is_active": True},
    )
    assert approve_res.status_code == 200

    coord_res = client.post(
        "/api/v1/government/coordinations",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={
            "issue_id": issue_id,
            "department_id": depts[0]["id"],
            "role_type": "supporting",
            "assigned_worker_id": pending_worker_id,
            "task_description": "Clear electrical conduit before drainage work",
        },
    )
    assert coord_res.status_code == 201
    coord_id = coord_res.json()["id"]

    # Supporting worker can view issue coordinations and their own coordination list
    coord_overview = client.get(
        f"/api/v1/issues/{issue_id}/coordinations",
        headers={"Authorization": f"Bearer {pending_worker_token}"},
    )
    assert coord_overview.status_code == 200
    assert len(coord_overview.json()["coordinations"]) == 1

    my_coords = client.get(
        "/api/v1/government/my-coordinations",
        headers={"Authorization": f"Bearer {pending_worker_token}"},
    )
    assert my_coords.status_code == 200
    assert any(c["id"] == coord_id for c in my_coords.json())

    # 8. Primary worker accepts -> IN_PROGRESS, but cannot resolve while supporting task is incomplete
    asg_id = assign_res.json()["id"]
    accept_res = client.patch(
        f"/api/v1/assignments/{asg_id}",
        headers={"Authorization": f"Bearer {WORKER_TOKEN}"},
        json={"status": "accepted"},
    )
    assert accept_res.status_code == 200

    blocked_resolve = client.patch(
        f"/api/v1/assignments/{asg_id}",
        headers={"Authorization": f"Bearer {WORKER_TOKEN}"},
        json={"status": "completed"},
    )
    assert blocked_resolve.status_code == 400

    # Complete supporting task -> primary worker can now complete
    assert (
        client.patch(
            f"/api/v1/government/my-coordinations/{coord_id}",
            headers={"Authorization": f"Bearer {pending_worker_token}"},
            json={"status": "completed"},
        ).status_code
        == 200
    )
    done_res = client.patch(
        f"/api/v1/assignments/{asg_id}",
        headers={"Authorization": f"Bearer {WORKER_TOKEN}"},
        json={"status": "completed"},
    )
    assert done_res.status_code == 200

    # 9. Citizen disputes resolution -> issue reopens
    dispute_res = client.post(
        f"/api/v1/issues/{issue_id}/citizen-verify",
        headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
        json={"action": "dispute", "reason": "Drain is still partially blocked"},
    )
    assert dispute_res.status_code == 200
    assert dispute_res.json()["status"] == "reopened"
