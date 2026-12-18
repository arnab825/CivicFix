from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

SupportedLanguage = Literal["en", "bn", "hi", "unknown"]


class LanguageDetectionResult(BaseModel):
    detected_language: str = "en"
    language_name: str = "English"
    confidence: float = Field(default=0.5, ge=0.0, le=1.0)
    is_code_switched: bool = False
    method: str = "script_heuristic"
    model_id: str | None = None


class TranslationResult(BaseModel):
    original_text: str
    translated_text: str
    source_language: str
    target_language: str = "en"
    was_translated: bool = False
    provider: str = "identity"
    model_id: str | None = None
    fallback_used: bool = False
    error: str | None = None


class ClassificationResult(BaseModel):
    predicted_slug: str
    confidence: float = Field(default=0.5, ge=0.0, le=1.0)
    provider: str = "fallback"
    model_id: str | None = None
    fallback_used: bool = False
    candidate_scores: dict[str, float] = Field(default_factory=dict)


class EmbeddingResult(BaseModel):
    vector: list[float]
    dimensions: int
    provider: str = "fallback"
    model_id: str | None = None
    fallback_used: bool = False


class DuplicateMatch(BaseModel):
    issue_id: UUID
    report_code: str
    title: str
    translated_title: str | None = None
    detected_language: str | None = None
    category_slug: str | None = None
    category_name: str | None = None
    status: str | None = None
    similarity_score: float
    semantic_score: float
    distance_km: float
    match_reason: str


class ConfidenceSummary(BaseModel):
    overall_confidence: float = Field(default=0.5, ge=0.0, le=1.0)
    is_low_confidence: bool = False
    requires_human_review: bool = True
    notes: list[str] = Field(default_factory=list)


class NLPAnalysisResult(BaseModel):
    language: LanguageDetectionResult
    title_translation: TranslationResult | None = None
    description_translation: TranslationResult
    classification: ClassificationResult
    confidence_summary: ConfidenceSummary
    nlp_status: Literal["completed", "partial", "failed", "skipped"] = "completed"
    model_version: str = "civicfix-nlp-v2"
    latency_ms: float = 0.0
