import logging

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.naive_bayes import MultinomialNB

from app.core.config import get_settings
from app.services.nlp.model_registry import model_registry
from app.services.nlp.schemas import LanguageDetectionResult

logger = logging.getLogger("civicfix.nlp.lang")

# Extensible Indian language registry: add new languages by registering Unicode ranges
LANGUAGE_CATALOG: dict[str, dict[str, object]] = {
    "en": {"name": "English", "script_range": None},
    "bn": {"name": "Bengali", "script_range": (0x0980, 0x09FF)},
    "hi": {"name": "Hindi", "script_range": (0x0900, 0x097F)},
}

# Compact phonetic/morphological training sentences for Latin-script statistical n-gram classification
# (Character 2-4 grams generalize to unseen Banglish / Hinglish / English words without manual keyword lists)
_LATIN_TRAINING_CORPUS: list[tuple[str, str]] = [
    ("How do I report a pothole near my street?", "en"),
    ("The streetlight is broken and the road is dark at night.", "en"),
    ("Water pipe has burst beside the school building.", "en"),
    ("Please check the current status of my complaint.", "en"),
    ("Overflowing garbage bin and drainage blockage on the avenue.", "en"),
    ("What categories and services are available on this platform?", "en"),
    ("ki ki laagbe report korte gele?", "bn"),
    ("kivabe notun somossa janabo ar chobi upload korbo?", "bn"),
    ("amar barir samner rasta khub bhanga ar jol jome geche.", "bn"),
    ("ekhane moyla abojona porishkar hochhe na onek din dhore.", "bn"),
    ("rashtar batti jolche na rate khub ondhokar thake.", "bn"),
    ("amar report er obostha ba status kothay dekhbo?", "bn"),
    ("sadak par bada gaddha hai aur pani bhar gaya hai.", "hi"),
    ("yahan bahut kachra aur gandagi faili hui hai.", "hi"),
    ("gali ki bijli aur streetlight kharab hai raat mein andhera rehta hai.", "hi"),
    ("meri shikayat ka status aur update kahan dikhega?", "hi"),
    ("nayi samasya darj karne ke liye kya chahiye aur kaise bheje?", "hi"),
    ("paani ki pipe line toot gayi hai aur sadak par beh rahi hai.", "hi"),
]


class LanguageDetectionService:
    """Detects English, Bengali, Hindi, and romanized/code-switched text using Unicode scripts + char n-gram ML."""

    def __init__(self) -> None:
        self._latin_vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), lowercase=True)
        X = self._latin_vec.fit_transform([text for text, _ in _LATIN_TRAINING_CORPUS])
        y = [lang for _, lang in _LATIN_TRAINING_CORPUS]
        self._latin_clf = MultinomialNB(alpha=0.5).fit(X, y)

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

        # 1. Native script detection (100% coverage for Bengali & Devanagari Unicode blocks)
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

        # 2. Statistical character n-gram ML classifier for Latin-script / romanized EN vs BN vs HI
        if latin_count >= 3:
            vec = self._latin_vec.transform([cleaned])
            probs = self._latin_clf.predict_proba(vec)[0]
            best_idx = int(probs.argmax())
            pred_lang = str(self._latin_clf.classes_[best_idx])
            pred_conf = round(float(probs[best_idx]), 3)
            if pred_lang in {"bn", "hi"} and pred_conf >= 0.45:
                return LanguageDetectionResult(
                    detected_language=pred_lang,
                    language_name=str(LANGUAGE_CATALOG[pred_lang]["name"]),
                    confidence=pred_conf,
                    is_code_switched=True,
                    method="char_ngram_ml",
                )
            if pred_lang == "en" and pred_conf >= 0.55:
                return LanguageDetectionResult(
                    detected_language="en",
                    language_name="English",
                    confidence=pred_conf,
                    is_code_switched=False,
                    method="char_ngram_ml",
                )

        # 3. Optional Hugging Face XLM-R confirmation when remote API is active
        settings = get_settings()
        if model_registry.is_hf_api_configured():
            api_res = model_registry.post_inference_api(
                settings.HF_LANG_DETECT_MODEL,
                {"inputs": cleaned[:500]},
            )
            parsed = self._parse_hf_lang_response(api_res)
            if parsed is not None:
                return parsed

        # 4. Safe default (never reject)
        return LanguageDetectionResult(
            detected_language="en",
            language_name="English",
            confidence=0.55 if latin_count < 5 else 0.78,
            is_code_switched=False,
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
