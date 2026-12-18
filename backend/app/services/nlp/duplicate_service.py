import json
from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy.orm import Session, joinedload

from app.models.issue import Issue, IssueStatus
from app.services.nlp.embedding_service import MultilingualEmbeddingService
from app.services.nlp.geo_service import GeographicSimilarityService
from app.services.nlp.language_detection_service import LanguageDetectionService
from app.services.nlp.schemas import DuplicateMatch
from app.services.nlp.translation_service import MultilingualTranslationService


class DuplicateDetectionService:
    """Identifies cross-language semantic duplicates with geo bounding-box pre-filtering, category, status, and recency."""

    def __init__(
        self,
        lang_service: LanguageDetectionService | None = None,
        translation_service: MultilingualTranslationService | None = None,
        embedding_service: MultilingualEmbeddingService | None = None,
        geo_service: GeographicSimilarityService | None = None,
    ) -> None:
        self.lang_service = lang_service or LanguageDetectionService()
        self.translation_service = translation_service or MultilingualTranslationService()
        self.embedding_service = embedding_service or MultilingualEmbeddingService()
        self.geo_service = geo_service or GeographicSimilarityService()

    def find_duplicates(
        self,
        db: Session,
        text: str,
        latitude: float,
        longitude: float,
        category_slug: str | None = None,
        exclude_issue_id: UUID | None = None,
        max_distance_km: float = 2.0,
        min_similarity: float = 0.28,
        limit: int = 5,
    ) -> list[DuplicateMatch]:
        min_lat, max_lat, min_lng, max_lng = self.geo_service.bounding_box(
            latitude, longitude, max_distance_km
        )
        now = datetime.now(timezone.utc)
        historical_cutoff = now - timedelta(days=180)

        candidates_query = (
            db.query(Issue)
            .options(joinedload(Issue.category))
            .filter(
                Issue.status != IssueStatus.REJECTED.value,
                Issue.latitude.between(min_lat, max_lat),
                Issue.longitude.between(min_lng, max_lng),
                Issue.created_at >= historical_cutoff,
            )
        )
        if exclude_issue_id is not None:
            candidates_query = candidates_query.filter(Issue.id != exclude_issue_id)

        nearby_issues = candidates_query.order_by(Issue.created_at.desc()).limit(200).all()
        if not nearby_issues:
            return []

        lang_res = self.lang_service.detect(text)
        trans_res = self.translation_service.translate_to_english(text, lang_res.detected_language)
        query_emb = self.embedding_service.embed(text, trans_res.translated_text)

        matches: list[DuplicateMatch] = []
        for issue in nearby_issues:
            dist = self.geo_service.haversine_km(latitude, longitude, issue.latitude, issue.longitude)
            if dist > max_distance_km:
                continue

            issue_vec = self._load_or_compute_issue_embedding(issue)
            semantic_score = self.embedding_service.cosine_similarity(query_emb.vector, issue_vec)

            geo_bonus = max(0.0, (1.0 - (dist / max_distance_km))) * 0.12
            issue_cat_slug = issue.category.slug if issue.category else issue.predicted_category_slug
            issue_cat_name = issue.category.name if issue.category else None
            cat_bonus = 0.08 if (category_slug and issue_cat_slug == category_slug) else 0.0
            recency_bonus = self.geo_service.recency_weight(issue.created_at, now)
            status_adj = self.geo_service.status_weight(issue.status)

            combined_score = max(
                0.0,
                min(1.0, semantic_score + geo_bonus + cat_bonus + recency_bonus + status_adj),
            )

            if semantic_score >= min_similarity or (combined_score >= min_similarity + 0.08 and dist <= 0.75):
                reason_parts = [f"semantic={round(semantic_score * 100)}%"]
                if issue.detected_language and issue.detected_language != lang_res.detected_language:
                    reason_parts.append(f"cross-lingual ({lang_res.detected_language}↔{issue.detected_language})")
                if category_slug and issue_cat_slug == category_slug:
                    reason_parts.append("same category")
                reason_parts.append(f"{round(dist, 2)} km away")

                matches.append(
                    DuplicateMatch(
                        issue_id=issue.id,
                        report_code=issue.report_code,
                        title=issue.title,
                        translated_title=issue.translated_title,
                        detected_language=issue.detected_language,
                        category_slug=issue_cat_slug,
                        category_name=issue_cat_name,
                        status=issue.status,
                        similarity_score=round(combined_score, 3),
                        semantic_score=round(semantic_score, 3),
                        distance_km=round(dist, 3),
                        match_reason=" · ".join(reason_parts),
                    )
                )

        matches.sort(key=lambda m: (m.similarity_score, -m.distance_km), reverse=True)
        return matches[:limit]

    def _load_or_compute_issue_embedding(self, issue: Issue) -> list[float]:
        if issue.embedding_vector:
            try:
                parsed = json.loads(issue.embedding_vector)
                if isinstance(parsed, list) and parsed:
                    return [float(x) for x in parsed]
            except Exception:
                pass
        raw = f"{issue.title} {issue.description}"
        trans = (
            f"{issue.translated_title or ''} {issue.translated_description or ''}".strip()
            or None
        )
        return self.embedding_service.embed(raw, trans).vector
