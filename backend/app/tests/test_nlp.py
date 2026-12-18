import json
import os
import time
from pathlib import Path
from unittest.mock import patch

import pytest

os.environ.setdefault("DATABASE_URL", "sqlite:///./test_civicfix.db")
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-jwt-secret-key-for-pytest-only")

from app.core.database import Base, SessionLocal, engine
from app.models.issue import Issue, IssueCategory
from app.models.user import Profile
from app.services.nlp.classification_service import IssueClassificationService
from app.services.nlp.duplicate_service import DuplicateDetectionService
from app.services.nlp.language_detection_service import LanguageDetectionService
from app.services.nlp.pipeline import analyze_issue_text, enrich_issue_nlp_sync
from app.services.nlp.translation_service import MultilingualTranslationService
from app.utils.seed import seed_database

EVAL_DATASET_PATH = Path(__file__).parent / "nlp_eval_dataset.json"


@pytest.fixture(scope="module", autouse=True)
def setup_nlp_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_database(db)
    yield
    Base.metadata.drop_all(bind=engine)


def test_language_detection_en_bn_hi_and_code_switched():
    svc = LanguageDetectionService()

    en_res = svc.detect("Broken streetlight near school gate")
    assert en_res.detected_language == "en"

    bn_res = svc.detect("রাস্তায় বড় গর্ত হয়েছে")
    assert bn_res.detected_language == "bn"
    assert bn_res.confidence >= 0.8

    hi_res = svc.detect("सड़क पर बड़ा गड्ढा है")
    assert hi_res.detected_language == "hi"
    assert hi_res.confidence >= 0.8

    # Mixed / code-switched Hinglish & Banglish
    hinglish = svc.detect("Main road par bada gaddha hai aur pani bhar gaya hai")
    assert hinglish.detected_language == "hi"
    assert hinglish.is_code_switched is True

    banglish = svc.detect("Ekhaner rasta khub bhanga ar moyla jome ache")
    assert banglish.detected_language == "bn"
    assert banglish.is_code_switched is True

    # Very short / unclear text must never fail or reject
    short_res = svc.detect("ok?")
    assert short_res.detected_language in {"en", "bn", "hi"}


def test_translation_failure_preserves_original_and_falls_back():
    svc = MultilingualTranslationService()
    original_bn = "রাস্তায় বড় গর্ত হয়েছে"

    with patch("app.services.nlp.model_registry.model_registry.post_inference_api", return_value=None):
        res = svc.translate_to_english(original_bn, "bn")
        assert res.original_text == original_bn
        assert res.source_language == "bn"
        assert res.fallback_used is True
        assert len(res.translated_text) > 0


def test_multilingual_classification_and_eval_metrics():
    samples = json.loads(EVAL_DATASET_PATH.read_text(encoding="utf-8"))
    lang_svc = LanguageDetectionService()
    cls_svc = IssueClassificationService()

    lang_correct = 0
    cls_correct = 0
    latencies_ms: list[float] = []

    with (
        patch("app.services.nlp.model_registry.model_registry.is_hf_api_configured", return_value=False),
        patch("app.services.nlp.classification_service.IssueClassificationService._classify_via_gemini", return_value=None),
    ):
        # Warm up any local model weights once before measuring per-request latency
        cls_svc.classify("Warmup road pothole check")
        for item in samples:
            t0 = time.perf_counter()
            lang_res = lang_svc.detect(item["text"])
            cls_res = cls_svc.classify(item["text"])
            latencies_ms.append((time.perf_counter() - t0) * 1000.0)

            if lang_res.detected_language == item["expected_language"]:
                lang_correct += 1
            if cls_res.predicted_slug == item["expected_category"]:
                cls_correct += 1

    lang_acc = lang_correct / len(samples)
    cls_acc = cls_correct / len(samples)
    avg_latency_ms = sum(latencies_ms) / len(latencies_ms)

    assert lang_acc >= 0.9, f"Language detection accuracy too low: {lang_acc}"
    assert cls_acc >= 0.8, f"Classification accuracy too low: {cls_acc}"
    assert avg_latency_ms < 200.0, f"Offline fallback latency too high: {avg_latency_ms}ms"


def test_low_confidence_and_model_unavailability():
    res = analyze_issue_text(
        title="Help",
        description="Something strange happened here near block 4",
        preferred_language="auto",
    )
    assert res.classification.predicted_slug is not None
    assert res.confidence_summary.requires_human_review is True
    assert res.nlp_status in {"completed", "partial"}


def test_cross_language_duplicate_detection_and_geo_distance():
    dup_svc = DuplicateDetectionService()
    with SessionLocal() as db:
        citizen = db.query(Profile).filter(Profile.email == "citizen@civicfix.demo").first()
        road_cat = db.query(IssueCategory).filter(IssueCategory.slug == "road-damage").first()
        assert citizen is not None and road_cat is not None

        # Create a Bengali road-damage issue at Salt Lake Sector V (22.5726, 88.4310)
        bn_issue = Issue(
            report_code="CF-2026-BNTEST",
            title="রাস্তায় বড় গর্ত",
            description="সল্টলেক সেক্টর ফাইভের রাস্তায় বড় গর্ত হয়েছে গাড়ি চলতে পারছে না",
            category_id=road_cat.id,
            severity="high",
            status="submitted",
            latitude=22.5726,
            longitude=88.4310,
            reporter_id=citizen.id,
            preferred_language="bn",
        )
        db.add(bn_issue)
        db.commit()
        db.refresh(bn_issue)
        enrich_issue_nlp_sync(db, bn_issue.id)

        # Query in English at nearly the same location -> should detect Bengali duplicate
        near_matches = dup_svc.find_duplicates(
            db=db,
            text="Large pothole on road damaging cars in Sector V",
            latitude=22.5730,
            longitude=88.4312,
            category_slug="road-damage",
        )
        assert any(m.issue_id == bn_issue.id for m in near_matches)

        # Query far away (> 5 km) -> must NOT match
        far_matches = dup_svc.find_duplicates(
            db=db,
            text="Large pothole on road damaging cars",
            latitude=22.6500,
            longitude=88.5500,
            category_slug="road-damage",
        )
        assert not any(m.issue_id == bn_issue.id for m in far_matches)
