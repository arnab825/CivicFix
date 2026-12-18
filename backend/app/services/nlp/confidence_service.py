from app.services.nlp.schemas import (
    ClassificationResult,
    ConfidenceSummary,
    LanguageDetectionResult,
    TranslationResult,
)


class NLPConfidenceService:
    """Evaluates overall NLP pipeline confidence and determines human-review flags."""

    LOW_CONFIDENCE_THRESHOLD = 0.6

    def evaluate(
        self,
        lang: LanguageDetectionResult,
        translation: TranslationResult,
        classification: ClassificationResult,
    ) -> ConfidenceSummary:
        notes: list[str] = []
        scores = [lang.confidence, classification.confidence]
        overall = round(sum(scores) / len(scores), 3)

        if lang.confidence < self.LOW_CONFIDENCE_THRESHOLD:
            notes.append("Low language detection confidence; original text preserved.")
        if lang.is_code_switched:
            notes.append("Code-switched / mixed-language input detected.")
        if translation.fallback_used:
            notes.append("Translation used offline/fallback mode; verify meaning if unclear.")
        if classification.confidence < self.LOW_CONFIDENCE_THRESHOLD:
            notes.append("Low category prediction confidence; administrator review recommended.")

        is_low = overall < self.LOW_CONFIDENCE_THRESHOLD or classification.confidence < self.LOW_CONFIDENCE_THRESHOLD
        return ConfidenceSummary(
            overall_confidence=overall,
            is_low_confidence=is_low,
            requires_human_review=True,  # AI suggestions are never authoritative
            notes=notes,
        )
