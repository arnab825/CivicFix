import os
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("DATABASE_URL", "sqlite:///./test_civicfix.db")
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-jwt-secret-key-for-pytest-only")

from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.models.issue import Issue, IssueCategory
from app.models.user import Profile
from app.tests.test_api import CITIZEN_TOKEN, make_token
from app.utils.seed import seed_database

client = TestClient(app)


@pytest.fixture(scope="module", autouse=True)
def setup_chat_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_database(db)
    yield
    Base.metadata.drop_all(bind=engine)


def test_chatbot_multilingual_conversations_and_fallback():
    with patch("app.services.nlp.chatbot_service.CivicChatbotService._generate_llm_reply", return_value=None):
        # English
        en_res = client.post(
            "/api/v1/ml/chat",
            json={"message": "How do I report a pothole?", "preferred_language": "auto"},
        )
        assert en_res.status_code == 200
        assert en_res.json()["detected_language"] == "en"
        assert en_res.json()["intent"] == "how_to_report"
        assert any(lnk["path"] == "/report" for lnk in en_res.json()["links"])

        # Bengali
        bn_res = client.post(
            "/api/v1/ml/chat",
            json={"message": "কীভাবে রাস্তার গর্ত রিপোর্ট করব?", "preferred_language": "auto"},
        )
        assert bn_res.status_code == 200
        assert bn_res.json()["detected_language"] == "bn"
        assert "Report Issue" in bn_res.json()["reply"]

        # Hindi
        hi_res = client.post(
            "/api/v1/ml/chat",
            json={"message": "CivicFix में कौन-कौन सी श्रेणियां हैं?", "preferred_language": "auto"},
        )
        assert hi_res.status_code == 200
        assert hi_res.json()["detected_language"] == "hi"
        assert hi_res.json()["intent"] == "categories"

        # Mixed-language (Banglish)
        banglish_res = client.post(
            "/api/v1/ml/chat",
            json={"message": "ki ki laagbe?", "preferred_language": "auto"},
        )
        assert banglish_res.status_code == 200
        assert banglish_res.json()["detected_language"] == "bn"
        assert banglish_res.json()["intent"] == "how_to_report"

        # Mixed-language (Hinglish)
        mix_res = client.post(
            "/api/v1/ml/chat",
            json={"message": "sadak par bada gaddha hai kaise report kare?", "preferred_language": "auto"},
        )
        assert mix_res.status_code == 200
        assert mix_res.json()["is_code_switched"] is True


def test_chatbot_report_status_ownership_and_followup():
    with SessionLocal() as db:
        citizen = db.query(Profile).filter(Profile.email == "citizen@civicfix.demo").first()
        cat = db.query(IssueCategory).first()
        assert citizen and cat
        issue = Issue(
            report_code="CF-2026-CHAT01",
            title="Streetlight out near park",
            description="Lamp post is completely dark",
            category_id=cat.id,
            severity="high",
            status="in_progress",
            latitude=22.57,
            longitude=88.43,
            reporter_id=citizen.id,
        )
        db.add(issue)
        db.commit()

    with patch("app.services.nlp.chatbot_service.CivicChatbotService._generate_llm_reply", return_value=None):
        # 1. Unauthenticated caller cannot retrieve report status
        unauth = client.post(
            "/api/v1/ml/chat",
            json={"message": "What is the status of CF-2026-CHAT01?"},
        )
        assert unauth.status_code == 200
        assert unauth.json()["verified_reports"] == []
        assert any(lnk["path"] == "/login" for lnk in unauth.json()["links"])

        # 2. Another citizen cannot access citizen@civicfix.demo's report
        other_token = make_token("77777777-7777-7777-7777-777777777777", "stranger@civicfix.demo")
        other_res = client.post(
            "/api/v1/ml/chat",
            headers={"Authorization": f"Bearer {other_token}"},
            json={"message": "Check status of CF-2026-CHAT01"},
        )
        assert other_res.status_code == 200
        assert other_res.json()["verified_reports"] == []

        # 3. Owner retrieves verified report snapshot
        owner_res = client.post(
            "/api/v1/ml/chat",
            headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
            json={"message": "Check status of CF-2026-CHAT01"},
        )
        assert owner_res.status_code == 200
        reports = owner_res.json()["verified_reports"]
        assert len(reports) == 1
        assert reports[0]["report_code"] == "CF-2026-CHAT01"
        assert reports[0]["status"] == "in_progress"

        # 4. Follow-up question preserves context
        followup = client.post(
            "/api/v1/ml/chat",
            headers={"Authorization": f"Bearer {CITIZEN_TOKEN}"},
            json={
                "message": "Any update?",
                "history": [
                    {"role": "user", "content": "Check status of CF-2026-CHAT01"},
                    {"role": "assistant", "content": owner_res.json()["reply"]},
                ],
            },
        )
        assert followup.status_code == 200
        assert followup.json()["intent"] == "check_status"


def test_chatbot_voice_report_drafting_en_bn_hi():
    with SessionLocal() as db:
        before_count = db.query(Issue).count()

    # 1. Quota-exhausted / fallback drafting in Bengali
    with patch("app.services.nlp.chatbot_service.CivicChatbotService._generate_llm_reply", return_value=None):
        bn_res = client.post(
            "/api/v1/ml/chat",
            json={"message": "আমি রাস্তার ভাঙা বাতি নিয়ে রিপোর্ট করতে চাই"},
        )
    assert bn_res.status_code == 200
    bn_data = bn_res.json()
    assert bn_data["intent"] == "draft_report"
    assert bn_data["detected_language"] == "bn"
    assert bn_data["report_draft"] is not None
    assert bn_data["report_draft"]["suggested_category_slug"] == "streetlight-problems"
    assert any(lnk["path"] == "/report" for lnk in bn_data["links"])

    # 2. Gemini-assisted drafting in English
    with patch(
        "app.services.nlp.chatbot_service.CivicChatbotService._generate_llm_reply",
        return_value="I prepared a Road Damage draft for you. Please confirm the map pin on Report Issue.",
    ):
        en_res = client.post(
            "/api/v1/ml/chat",
            json={"message": "I want to report a deep pothole near Sector V"},
        )
    assert en_res.status_code == 200
    en_data = en_res.json()
    assert en_data["intent"] == "draft_report"
    assert en_data["provider"] == "gemini_multilingual"
    assert en_data["report_draft"]["suggested_category_slug"] == "road-damage"

    # 3. Chatbot never auto-submits an issue into the database
    with SessionLocal() as db:
        assert db.query(Issue).count() == before_count
