import os
from uuid import UUID
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("DATABASE_URL", "sqlite:///./test_civicfix.db")
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-jwt-secret-key-for-pytest-only")

from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.models.issue import Issue, IssueCategory
from app.models.operations import AuditLog
from app.models.user import Profile
from app.services.nlp.duplicate_service import DuplicateDetectionService
from app.services.nlp.moderation_service import ModerationReviewService
from app.services.nlp.pipeline import enrich_issue_nlp_sync
from app.tests.test_api import ADMIN_TOKEN, CITIZEN_TOKEN
from app.utils.seed import seed_database

client = TestClient(app)


@pytest.fixture(scope="module", autouse=True)
def setup_mod_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_database(db)
    yield
    Base.metadata.drop_all(bind=engine)


def test_semantic_duplicate_detection_scenarios():
    dup_svc = DuplicateDetectionService()
    with (
        patch("app.services.nlp.model_registry.model_registry.is_hf_api_configured", return_value=False),
        SessionLocal() as db,
    ):
        citizen = db.query(Profile).filter(Profile.email == "citizen@civicfix.demo").first()
        water_cat = db.query(IssueCategory).filter(IssueCategory.slug == "water-leakage").first()
        light_cat = db.query(IssueCategory).filter(IssueCategory.slug == "streetlight-problems").first()
        assert citizen and water_cat and light_cat

        # Seed a water leakage report near (22.5726, 88.4310)
        water_issue = Issue(
            report_code="CF-2026-DUPW1",
            title="Water is overflowing near the school",
            description="Clean drinking water is overflowing near the school gate since morning.",
            category_id=water_cat.id,
            severity="high",
            status="submitted",
            latitude=22.5726,
            longitude=88.4310,
            reporter_id=citizen.id,
        )
        # Seed a totally different category at the exact same location
        light_issue = Issue(
            report_code="CF-2026-DUPL1",
            title="Streetlight not working near the school",
            description="Lamp post bulb is dark at night near the school.",
            category_id=light_cat.id,
            severity="medium",
            status="submitted",
            latitude=22.5726,
            longitude=88.4310,
            reporter_id=citizen.id,
        )
        db.add_all([water_issue, light_issue])
        db.commit()
        db.refresh(water_issue)
        db.refresh(light_issue)
        enrich_issue_nlp_sync(db, water_issue.id)
        enrich_issue_nlp_sync(db, light_issue.id)

        # 1. Same issue with different wording at same location -> matches water_issue, not light_issue
        matches = dup_svc.find_duplicates(
            db=db,
            text="A water pipe has burst beside the school",
            latitude=22.5728,
            longitude=88.4311,
            category_slug="water-leakage",
        )
        matched_ids = [m.issue_id for m in matches]
        assert water_issue.id in matched_ids
        assert light_issue.id not in matched_ids

        # 2. Distant location (> 5 km) -> no match
        far_matches = dup_svc.find_duplicates(
            db=db,
            text="A water pipe has burst beside the school",
            latitude=22.6600,
            longitude=88.5600,
            category_slug="water-leakage",
        )
        assert far_matches == []


def test_spam_and_abuse_screening_precision_and_criticism_safety():
    mod_svc = ModerationReviewService()
    with patch("app.services.nlp.model_registry.model_registry.is_hf_api_configured", return_value=False):
        # Genuine complaint -> clean
        genuine = mod_svc.screen_issue(
            title="Deep pothole on main avenue",
            description="Large pothole damaging cars and bikes near the bus stop.",
        )
        assert genuine.moderation_status == "clean"

        # Strong legitimate criticism (EN, BN, HI) -> MUST remain clean
        criticism_en = mod_svc.screen_issue(
            title="Useless road department",
            description="The municipal department is completely useless and has ignored this broken road for months!",
        )
        assert criticism_en.moderation_status == "clean"

        criticism_bn = mod_svc.screen_issue(
            title="রাস্তা ভাঙা",
            description="নগর নিগম একদম কাজ করছে না, রাস্তায় বড় গর্ত!",
        )
        assert criticism_bn.moderation_status == "clean"

        # Promotional spam + URL -> flagged
        promo = mod_svc.screen_issue(
            title="Free crypto offer",
            description="Buy now and win prize! Click here https://bit.ly/free-cash",
        )
        assert promo.moderation_status == "flagged"

        # XSS / HTML script -> flagged
        xss = mod_svc.screen_issue(
            title="Road issue",
            description="<script>alert('xss')</script> broken road",
        )
        assert xss.moderation_status == "flagged"

        # Gibberish -> flagged
        gibberish = mod_svc.screen_issue(
            title="Test",
            description="qwrtypsdfghjklzxcvbnmqwrtypsdfgh",
        )
        assert gibberish.moderation_status == "flagged"

        # Abusive threat -> flagged
        abuse = mod_svc.screen_issue(
            title="Warning",
            description="I will kill you if you do not fix this today",
        )
        assert abuse.moderation_status == "flagged"


def test_admin_moderation_workflow_and_rbac():
    cats = client.get("/api/v1/categories").json()
    res = client.post(
        "/api/v1/issues",
        headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
        json={
            "title": "Suspicious promo test",
            "description": "Win jackpot free money click https://bit.ly/test",
            "category_id": cats[0]["id"],
            "severity": "low",
            "latitude": 22.57,
            "longitude": 88.43,
        },
    )
    assert res.status_code == 201
    issue_id = res.json()["id"]

    # Citizen cannot perform moderation review
    forbidden = client.post(
        f"/api/v1/issues/{issue_id}/moderation",
        headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
        json={"action": "mark_legitimate"},
    )
    assert forbidden.status_code == 403

    # Admin can confirm spam or mark legitimate with audit trail, without banning reporter
    admin_res = client.post(
        f"/api/v1/issues/{issue_id}/moderation",
        headers={"Authorization": f"Bearer {ADMIN_TOKEN}"},
        json={"action": "confirm_spam", "notes": "Verified promotional spam link"},
    )
    assert admin_res.status_code == 200
    assert admin_res.json()["moderation_status"] == "confirmed_spam"
    assert admin_res.json()["moderation_notes"] == "Verified promotional spam link"

    with SessionLocal() as db:
        audit = (
            db.query(AuditLog)
            .filter(AuditLog.entity_id == UUID(issue_id), AuditLog.action == "issue.moderation_confirm_spam")
            .first()
        )
        assert audit is not None
