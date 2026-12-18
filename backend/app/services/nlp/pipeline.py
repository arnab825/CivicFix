import json
import logging
import time
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models.issue import Issue, IssueCategory
from app.services.nlp.classification_service import IssueClassificationService
from app.services.nlp.confidence_service import NLPConfidenceService
from app.services.nlp.duplicate_service import DuplicateDetectionService
from app.services.nlp.embedding_service import MultilingualEmbeddingService
from app.services.nlp.language_detection_service import LanguageDetectionService
from app.services.nlp.moderation_service import ModerationReviewService
from app.services.nlp.schemas import NLPAnalysisResult
from app.services.nlp.translation_service import MultilingualTranslationService

logger = logging.getLogger("civicfix.nlp.pipeline")

language_service = LanguageDetectionService()
translation_service = MultilingualTranslationService()
classification_service = IssueClassificationService()
embedding_service = MultilingualEmbeddingService()
duplicate_service = DuplicateDetectionService(
    lang_service=language_service,
    translation_service=translation_service,
    embedding_service=embedding_service,
)
confidence_service = NLPConfidenceService()
moderation_service = ModerationReviewService()


def analyze_issue_text(
    title: str,
    description: str,
    preferred_language: str | None = None,
    valid_slugs: set[str] | None = None,
) -> NLPAnalysisResult:
    """Run language detection, English translation, and category classification on complaint text."""
    started = time.perf_counter()
    combined = f"{title} {description}".strip()
    lang_res = language_service.detect(combined, preferred_language=preferred_language)

    title_trans = (
        translation_service.translate_to_english(title, lang_res.detected_language)
        if title.strip()
        else None
    )
    desc_trans = translation_service.translate_to_english(description, lang_res.detected_language)

    translated_combined = (
        f"{title_trans.translated_text if title_trans else ''} {desc_trans.translated_text}".strip()
    )
    cls_res = classification_service.classify(
        text=combined,
        translated_text=translated_combined,
        valid_slugs=valid_slugs,
    )
    conf_summary = confidence_service.evaluate(lang_res, desc_trans, cls_res)
    elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)

    model_parts = [
        lang_res.model_id or lang_res.method,
        desc_trans.model_id or desc_trans.provider,
        cls_res.model_id or cls_res.provider,
    ]
    return NLPAnalysisResult(
        language=lang_res,
        title_translation=title_trans,
        description_translation=desc_trans,
        classification=cls_res,
        confidence_summary=conf_summary,
        nlp_status="partial" if (desc_trans.fallback_used and cls_res.fallback_used) else "completed",
        model_version=" | ".join(model_parts)[:128],
        latency_ms=elapsed_ms,
    )


def enrich_issue_nlp_sync(db: Session, issue_id: UUID) -> None:
    """Enrich an existing Issue record with multilingual NLP metadata without altering original text."""
    issue = db.query(Issue).filter(Issue.id == issue_id).first()
    if issue is None:
        return

    try:
        valid_slugs = {
            row[0] for row in db.query(IssueCategory.slug).filter(IssueCategory.is_active.is_(True)).all()
        }
        result = analyze_issue_text(
            title=issue.title,
            description=issue.description,
            preferred_language=issue.preferred_language,
            valid_slugs=valid_slugs or None,
        )
        emb_res = embedding_service.embed(
            f"{issue.title} {issue.description}",
            f"{result.title_translation.translated_text if result.title_translation else ''} {result.description_translation.translated_text}".strip(),
        )

        issue.detected_language = result.language.detected_language
        issue.language_confidence = result.language.confidence
        issue.is_code_switched = result.language.is_code_switched
        issue.translated_title = (
            result.title_translation.translated_text if result.title_translation else issue.title
        )
        issue.translated_description = result.description_translation.translated_text
        issue.predicted_category_slug = result.classification.predicted_slug
        issue.classification_confidence = result.classification.confidence
        issue.nlp_status = result.nlp_status
        issue.nlp_model_version = result.model_version
        issue.embedding_vector = json.dumps(emb_res.vector)

        mod_res = moderation_service.screen_issue(
            title=issue.title,
            description=issue.description,
            translated_text=result.description_translation.translated_text,
            db=db,
            reporter_id=issue.reporter_id,
            exclude_issue_id=issue.id,
        )
        # Preserve any existing human admin decision if already reviewed
        if issue.moderation_reviewed_by is None:
            issue.moderation_status = mod_res.moderation_status
            issue.moderation_reason = mod_res.reason
            issue.moderation_confidence = mod_res.confidence
            issue.moderation_flags = json.dumps(mod_res.flags)
            issue.moderation_model_version = mod_res.model_version

        db.commit()
        print(
            f"  \033[35m[AI Enrich]\033[0m {issue.report_code} lang={issue.detected_language} "
            f"cat={issue.predicted_category_slug}({issue.classification_confidence}) "
            f"mod={issue.moderation_status} status={issue.nlp_status}",
            flush=True,
        )
    except Exception as exc:
        logger.warning("Background NLP enrichment failed for issue %s: %s", issue_id, exc)
        db.rollback()
        try:
            issue = db.query(Issue).filter(Issue.id == issue_id).first()
            if issue is not None:
                issue.nlp_status = "failed"
                db.commit()
        except Exception:
            db.rollback()


def enrich_issue_nlp_background(issue_id: UUID) -> None:
    """FastAPI BackgroundTasks entrypoint using an isolated DB session."""
    with SessionLocal() as db:
        enrich_issue_nlp_sync(db, issue_id)
