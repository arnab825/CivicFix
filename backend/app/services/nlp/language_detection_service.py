import logging
import re

from app.core.config import get_settings
from app.services.nlp.model_registry import model_registry
from app.services.nlp.schemas import LanguageDetectionResult

logger = logging.getLogger("civicfix.nlp.lang")

# Extensible Indian language registry: add new languages by registering Unicode ranges + romanized markers
LANGUAGE_CATALOG: dict[str, dict[str, object]] = {
    "en": {"name": "English", "script_range": None},
    "bn": {"name": "Bengali", "script_range": (0x0980, 0x09FF)},
    "hi": {"name": "Hindi", "script_range": (0x0900, 0x097F)},
}

# Romanized Indic tokens to detect code-switched Hinglish / Banglish gracefully
_ROMAN_HI_MARKERS = {
    "pani", "paani", "sadak", "gaddha", "kachra", "kooda", "batti", "nala", "naali",
    "nahi", "nahin", "hai", "hain", "bahut", "kharab", "toota", "tuta", "ganda",
    "paas", "mein", "aur", "yahan", "peene", "bijli", "sadak", "gali", "sewer",
}
_ROMAN_BN_MARKERS = {
    "rasta", "bhanga", "moyla", "abojona", "jol", "pani", "nala", "alo", "batti",
    "baje", "khub", "nei", "ache", "hochhe", "ekhane", "samne", "bhenge", "porishkar",
    "jome", "gache", "nodor", "durghondho",
}


class LanguageDetectionService:
    """Detects English, Bengali, Hindi, and mixed/code-switched text without rejecting low-confidence input."""

    def detect(self, text: str, preferred_language: str | None = None) -> LanguageDetectionResult:
        cleaned = (text or "").strip()
        if preferred_language and preferred_language in LANGUAGE_CATALOG and preferred_language != "auto":
            lang_name = str(LANGUAGE_CATALOG[preferred_language]["name"])
            return LanguageDetectionResult(
                detected_language=preferred_language,
                language_name=lang_name,
                confidence=0.99,
                is_code_switched=self._has_mixed_scripts(cleaned),
                method="user_selected",
            )

        if not cleaned:
            return LanguageDetectionResult(
                detected_language="en",
                language_name="English",
                confidence=0.3,
                is_code_switched=False,
                method="empty_default",
            )

        script_counts = self._count_scripts(cleaned)
        total_alpha = sum(script_counts.values())
        latin_count = script_counts.get("latin", 0)
        bn_count = script_counts.get("bn", 0)
        hi_count = script_counts.get("hi", 0)

        # Native script detection (high precision for Bengali & Devanagari)
        if bn_count > 0 and bn_count >= hi_count:
            ratio = bn_count / max(total_alpha, 1)
            is_mixed = latin_count >= 3 and ratio < 0.85
            return LanguageDetectionResult(
                detected_language="bn",
                language_name="Bengali",
                confidence=round(min(0.99, 0.72 + ratio * 0.27), 3),
                is_code_switched=is_mixed,
                method="unicode_script",
            )

        if hi_count > 0 and hi_count > bn_count:
            ratio = hi_count / max(total_alpha, 1)
            is_mixed = latin_count >= 3 and ratio < 0.85
            return LanguageDetectionResult(
                detected_language="hi",
                language_name="Hindi",
                confidence=round(min(0.99, 0.72 + ratio * 0.27), 3),
                is_code_switched=is_mixed,
                method="unicode_script",
            )

        # Romanized Indic / code-switching detection
        tokens = set(re.findall(r"[a-zA-Z]+", cleaned.lower()))
        hi_hits = len(tokens & _ROMAN_HI_MARKERS)
        bn_hits = len(tokens & _ROMAN_BN_MARKERS)
        if hi_hits >= 2 and hi_hits >= bn_hits:
            return LanguageDetectionResult(
                detected_language="hi",
                language_name="Hindi",
                confidence=round(min(0.88, 0.58 + hi_hits * 0.08), 3),
                is_code_switched=True,
                method="romanized_lexicon",
            )
        if bn_hits >= 2 and bn_hits > hi_hits:
            return LanguageDetectionResult(
                detected_language="bn",
                language_name="Bengali",
                confidence=round(min(0.88, 0.58 + bn_hits * 0.08), 3),
                is_code_switched=True,
                method="romanized_lexicon",
            )

        # Optional Hugging Face XLM-R confirmation for non-Bengali Latin/multilingual text
        settings = get_settings()
        if model_registry.is_hf_api_configured():
            api_res = model_registry.post_inference_api(
                settings.HF_LANG_DETECT_MODEL,
                {"inputs": cleaned[:500]},
            )
            parsed = self._parse_hf_lang_response(api_res)
            if parsed is not None:
                return parsed

        # Default safe English detection (never reject)
        conf = 0.88 if latin_count >= 5 else 0.55
        return LanguageDetectionResult(
            detected_language="en",
            language_name="English",
            confidence=conf,
            is_code_switched=(hi_hits == 1 or bn_hits == 1),
            method="latin_default",
        )

    @staticmethod
    def _count_scripts(text: str) -> dict[str, int]:
        counts: dict[str, int] = {"latin": 0}
        for ch in text:
            code = ord(ch)
            matched = False
            for lang_code, meta in LANGUAGE_CATALOG.items():
                bounds = meta.get("script_range")
                if isinstance(bounds, tuple) and bounds[0] <= code <= bounds[1]:
                    counts[lang_code] = counts.get(lang_code, 0) + 1
                    matched = True
                    break
            if not matched and (("a" <= ch <= "z") or ("A" <= ch <= "Z")):
                counts["latin"] += 1
        return counts

    def _has_mixed_scripts(self, text: str) -> bool:
        counts = self._count_scripts(text)
        active = sum(1 for v in counts.values() if v >= 3)
        return active > 1

    @staticmethod
    def _parse_hf_lang_response(raw: object) -> LanguageDetectionResult | None:
        if not isinstance(raw, list) or not raw:
            return None
        candidates = raw[0] if isinstance(raw[0], list) else raw
        if not candidates or not isinstance(candidates[0], dict):
            return None
        top = max(candidates, key=lambda item: float(item.get("score", 0.0)))
        code = str(top.get("label", "en")).lower()
        score = round(float(top.get("score", 0.6)), 3)
        if code in LANGUAGE_CATALOG:
            return LanguageDetectionResult(
                detected_language=code,
                language_name=str(LANGUAGE_CATALOG[code]["name"]),
                confidence=score,
                is_code_switched=False,
                method="hf_inference_api",
                model_id=get_settings().HF_LANG_DETECT_MODEL,
            )
        return None
