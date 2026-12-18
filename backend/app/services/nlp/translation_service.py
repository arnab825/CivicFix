import json
import logging

import httpx

from app.core.config import get_settings
from app.services.nlp.model_registry import model_registry
from app.services.nlp.schemas import TranslationResult

logger = logging.getLogger("civicfix.nlp.translation")

# Lightweight civic-domain glossary fallback when remote HF translation is offline/unavailable
_DOMAIN_GLOSSARY_BN: dict[str, str] = {
    "রাস্তা": "road",
    "গর্ত": "pothole",
    "ভাঙা": "broken",
    "ময়লা": "garbage",
    "আবর্জনা": "waste",
    "জল": "water",
    "পানি": "water",
    "নর্দমা": "drain",
    "ড্রেন": "drain",
    "বাতি": "streetlight",
    "লাইট": "light",
    "বিদ্যুৎ": "electricity",
    "অন্ধকার": "dark",
    "জমে": "stagnant",
    "বর্জ্য": "garbage",
    "ফুটপাথ": "sidewalk",
}

_DOMAIN_GLOSSARY_HI: dict[str, str] = {
    "सड़क": "road",
    "गड्ढा": "pothole",
    "टूटी": "broken",
    "टूटा": "broken",
    "कचरा": "garbage",
    "कूड़ा": "garbage",
    "पानी": "water",
    "पाइप": "pipe",
    "नाली": "drain",
    "नाला": "drain",
    "सीवर": "sewer",
    "स्ट्रीटलाइट": "streetlight",
    "लाइट": "light",
    "बिजली": "electricity",
    "अंधेरा": "dark",
    "गंदगी": "sanitation",
    "sadak": "road",
    "gaddha": "pothole",
    "kachra": "garbage",
    "pani": "water",
    "nala": "drain",
    "batti": "streetlight",
    "rasta": "road",
    "moyla": "garbage",
    "jol": "water",
}


class MultilingualTranslationService:
    """Translates Bengali/Hindi complaints to English while preserving the original text."""

    def get_model_for_pair(self, source_language: str, target_language: str = "en") -> str | None:
        settings = get_settings()
        pair_map: dict[tuple[str, str], str] = {
            ("bn", "en"): settings.HF_TRANSLATION_MODEL_BN_EN,
            ("hi", "en"): settings.HF_TRANSLATION_MODEL_HI_EN,
        }
        return pair_map.get((source_language, target_language))

    def translate_to_english(self, text: str, source_language: str) -> TranslationResult:
        cleaned = (text or "").strip()
        if not cleaned or source_language == "en":
            return TranslationResult(
                original_text=text,
                translated_text=cleaned,
                source_language=source_language or "en",
                target_language="en",
                was_translated=False,
                provider="identity",
            )

        model_id = self.get_model_for_pair(source_language, "en")

        # 1. Hugging Face Inference API (OPUS-MT)
        if model_id and model_registry.is_hf_api_configured():
            api_res = model_registry.post_inference_api(model_id, {"inputs": cleaned[:1500]})
            translated = self._extract_hf_translation(api_res)
            if translated:
                return TranslationResult(
                    original_text=text,
                    translated_text=translated,
                    source_language=source_language,
                    target_language="en",
                    was_translated=True,
                    provider="hf_inference_api",
                    model_id=model_id,
                    fallback_used=False,
                )

        # 2. Optional local transformers MarianMT pipeline if HF_MODE == 'local'
        settings = get_settings()
        if model_id and settings.HF_MODE == "local":
            local_pipe = model_registry.get_local_pipeline(
                f"translation:{model_id}",
                lambda: self._load_local_translator(model_id),
            )
            if local_pipe is not None:
                try:
                    out = local_pipe(cleaned[:1000])
                    if isinstance(out, list) and out and "translation_text" in out[0]:
                        return TranslationResult(
                            original_text=text,
                            translated_text=str(out[0]["translation_text"]).strip(),
                            source_language=source_language,
                            target_language="en",
                            was_translated=True,
                            provider="hf_local",
                            model_id=model_id,
                            fallback_used=False,
                        )
                except Exception as exc:
                    logger.warning("Local translation error for %s: %s", model_id, exc)

        # 3. Optional Gemini translation fallback if configured
        if settings.GEMINI_API_KEY and not settings.GEMINI_API_KEY.startswith("your-"):
            gemini_text = self._translate_via_gemini(cleaned, source_language)
            if gemini_text:
                return TranslationResult(
                    original_text=text,
                    translated_text=gemini_text,
                    source_language=source_language,
                    target_language="en",
                    was_translated=True,
                    provider="gemini_fallback",
                    model_id=settings.GEMINI_MODEL,
                    fallback_used=True,
                )

        # 4. Offline civic-glossary fallback so non-English complaints remain searchable/classifiable
        glossary_text = self._glossary_fallback(cleaned, source_language)
        return TranslationResult(
            original_text=text,
            translated_text=glossary_text,
            source_language=source_language,
            target_language="en",
            was_translated=glossary_text != cleaned,
            provider="glossary_fallback",
            model_id=model_id,
            fallback_used=True,
            error="Remote translation provider unavailable; used civic glossary fallback."
            if model_id
            else None,
        )

    @staticmethod
    def _extract_hf_translation(raw: object) -> str | None:
        if isinstance(raw, list) and raw and isinstance(raw[0], dict):
            text = raw[0].get("translation_text") or raw[0].get("generated_text")
            if isinstance(text, str) and text.strip():
                return text.strip()
        return None

    @staticmethod
    def _load_local_translator(model_id: str):
        from transformers import pipeline

        return pipeline("translation", model=model_id)

    @staticmethod
    def _translate_via_gemini(text: str, source_language: str) -> str | None:
        settings = get_settings()
        try:
            prompt = (
                f"Translate this civic complaint from '{source_language}' to clear administrative English. "
                f'Return ONLY JSON: {{"translation": "<english text>"}}. Text: {text[:1200]}'
            )
            resp = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent",
                params={"key": settings.GEMINI_API_KEY},
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=settings.HF_TIMEOUT_SECONDS,
            )
            if resp.status_code == 200:
                raw = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                raw = raw.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
                translated = str(json.loads(raw).get("translation", "")).strip()
                return translated or None
        except Exception as exc:
            logger.debug("Gemini translation fallback failed: %s", exc)
        return None

    @staticmethod
    def _glossary_fallback(text: str, source_language: str) -> str:
        glossary = _DOMAIN_GLOSSARY_BN if source_language == "bn" else _DOMAIN_GLOSSARY_HI
        hints = [en_word for src_word, en_word in glossary.items() if src_word in text.lower()]
        if not hints:
            return text
        unique_hints = list(dict.fromkeys(hints))
        return f"{text} [keywords: {', '.join(unique_hints)}]"
