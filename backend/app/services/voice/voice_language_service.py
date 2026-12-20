from pydantic import BaseModel

from app.services.nlp.language_detection_service import LANGUAGE_CATALOG, LanguageDetectionService


class VoiceLanguageResult(BaseModel):
    detected_language: str
    language_name: str
    confidence: float
    is_code_switched: bool = False
    method: str


class VoiceLanguageService:
    """Normalizes ASR language codes and runs CivicFix LanguageDetectionService on transcripts."""

    def __init__(self, lang_service: LanguageDetectionService | None = None) -> None:
        self.lang_service = lang_service or LanguageDetectionService()

    def resolve_transcript_language(
        self,
        transcript: str,
        preferred_language: str | None = None,
        asr_detected_language: str | None = None,
    ) -> VoiceLanguageResult:
        # User explicitly selected a supported language
        if preferred_language and preferred_language in LANGUAGE_CATALOG and preferred_language != "auto":
            return VoiceLanguageResult(
                detected_language=preferred_language,
                language_name=str(LANGUAGE_CATALOG[preferred_language]["name"]),
                confidence=0.99,
                is_code_switched=self.lang_service._has_mixed_scripts(transcript),
                method="user_selected",
            )

        # Run CivicFix text language detection on the recognized transcript
        text_res = self.lang_service.detect(transcript, preferred_language="auto")
        if text_res.detected_language in LANGUAGE_CATALOG and text_res.confidence >= 0.7:
            return VoiceLanguageResult(
                detected_language=text_res.detected_language,
                language_name=text_res.language_name,
                confidence=text_res.confidence,
                is_code_switched=text_res.is_code_switched,
                method=f"transcript_{text_res.method}",
            )

        # Fall back to ASR acoustic language hint if text detection was uncertain
        asr_code = (asr_detected_language or "").strip().lower()[:2]
        if asr_code in LANGUAGE_CATALOG:
            return VoiceLanguageResult(
                detected_language=asr_code,
                language_name=str(LANGUAGE_CATALOG[asr_code]["name"]),
                confidence=0.75,
                is_code_switched=text_res.is_code_switched,
                method="asr_acoustic",
            )

        return VoiceLanguageResult(
            detected_language=text_res.detected_language,
            language_name=text_res.language_name,
            confidence=text_res.confidence,
            is_code_switched=text_res.is_code_switched,
            method=text_res.method,
        )
