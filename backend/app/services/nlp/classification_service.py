import json
import logging
from pathlib import Path

import httpx
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.naive_bayes import MultinomialNB

from app.core.config import get_settings
from app.services.nlp.model_registry import model_registry
from app.services.nlp.schemas import ClassificationResult

logger = logging.getLogger("civicfix.nlp.classification")

# Maps existing CivicFix category slugs to human-readable NLI hypothesis labels
CATEGORY_SLUG_LABELS: dict[str, str] = {
    "road-damage": "road damage, potholes, or broken asphalt",
    "garbage-and-waste": "garbage accumulation, overflowing trash, or waste dumping",
    "streetlight-problems": "broken streetlight or dark street lighting",
    "water-leakage": "water pipe leak or burst water supply line",
    "drainage-problems": "blocked storm drain, clogged sewer, or waterlogging",
    "public-infrastructure": "damaged park bench, broken bus shelter, or public facility",
    "sanitation": "unsanitary public toilet, stagnant dirty water, or hygiene hazard",
    "other": "other general municipal complaint",
}

_LABEL_TO_SLUG = {label: slug for slug, label in CATEGORY_SLUG_LABELS.items()}

# Multilingual baseline training corpus (English + Bengali + Hindi + Romanized)
_MULTILINGUAL_SAMPLES: list[tuple[str, str]] = [
    ("Large pothole on main road damaging tires and cars", "road-damage"),
    ("Cracked asphalt and broken pavement on highway", "road-damage"),
    ("রাস্তায় বড় গর্ত হয়েছে গাড়ি চলতে পারছে না", "road-damage"),
    ("সড়ক ভেঙে গেছে এবং পিচ উঠে গেছে", "road-damage"),
    ("सड़क पर बड़ा गड्ढा है और डामर टूट गया है", "road-damage"),
    ("sadak par bada gaddha hai rasta bhanga", "road-damage"),
    ("Overflowing garbage bin and uncollected trash pile", "garbage-and-waste"),
    ("Illegal waste dumping near residential street", "garbage-and-waste"),
    ("রাস্তার পাশে ময়লা আবর্জনা জমে আছে ডাস্টবিন উপচে পড়ছে", "garbage-and-waste"),
    ("घर के पास कचरा और कूड़ा फैला हुआ है", "garbage-and-waste"),
    ("kachra aur kooda moyla abojona", "garbage-and-waste"),
    ("Streetlight not working dark street at night", "streetlight-problems"),
    ("Broken lamp post flickering bulb on avenue", "streetlight-problems"),
    ("রাস্তার বাতি জ্বলছে না রাতে পুরো অন্ধকার", "streetlight-problems"),
    ("गली की स्ट्रीटलाइट खराब है रात में अंधेरा रहता है", "streetlight-problems"),
    ("batti nahi jal rahi alo nei dark", "streetlight-problems"),
    ("Burst water pipe leaking clean water onto road", "water-leakage"),
    ("Water main leak flooding sidewalk", "water-leakage"),
    ("জলের পাইপ ফেটে রাস্তায় জল বয়ে যাচ্ছে", "water-leakage"),
    ("पानी की पाइप लाइन फट गई है और पानी बह रहा है", "water-leakage"),
    ("Broken tap and drinking water pipe leakage", "water-leakage"),
    ("Blocked storm drain causing street flooding", "drainage-problems"),
    ("Clogged sewer and drainage overflow after rain", "drainage-problems"),
    ("নর্দমা বন্ধ হয়ে রাস্তায় জল জমেছে", "drainage-problems"),
    ("नाली जाम होने से सड़क पर जलभराव हो गया है", "drainage-problems"),
    ("Damaged park bench and broken public railing", "public-infrastructure"),
    ("Broken bus shelter glass and sidewalk railing", "public-infrastructure"),
    ("পার্কের বেঞ্চ এবং ফুটপাথের রেলিং ভেঙে গেছে", "public-infrastructure"),
    ("पार्क की बेंच और बस स्टॉप का शेड टूट गया है", "public-infrastructure"),
    ("Public toilet unsanitary condition and bad odor", "sanitation"),
    ("Stagnant dirty water and sanitation hazard", "sanitation"),
    ("পাবলিক টয়লেট নোংরা এবং দুর্গন্ধ ছড়াচ্ছে", "sanitation"),
    ("सार्वजनिक शौचालय गंदा है और बदबू आ रही है", "sanitation"),
]

_MULTILINGUAL_KEYWORDS: dict[str, tuple[str, ...]] = {
    "road-damage": ("pothole", "road", "asphalt", "pavement", "cracked", "গর্ত", "রাস্তা", "সড়ক", "ভাঙা", "গড্ডা", "सड़क", "गड्ढा", "टूटी", "sadak", "gaddha", "rasta", "bhanga"),
    "garbage-and-waste": ("garbage", "trash", "waste", "dumping", "bin", "litter", "ময়লা", "আবর্জনা", "বর্জ্য", "ডাস্টবিন", "कचरा", "कूड़ा", "गंदगी", "kachra", "kooda", "moyla"),
    "streetlight-problems": ("streetlight", "lamp", "bulb", "dark", "lighting", "বাতি", "লাইট", "অন্ধকার", "स्ट्रीटलाइट", "लाइट", "अंधेरा", "बिजली", "batti", "alo"),
    "water-leakage": ("pipe", "water leak", "burst", "tap", "water main", "পাইপ", "জল", "পানি", "ফেটে", "पाइप", "पानी", "टंकी", "pani", "jol"),
    "drainage-problems": ("drain", "sewer", "clogged", "waterlogging", "flooding", "নর্দমা", "ড্রেন", "জল জমে", "नाली", "नाला", "सीवर", "जलभराव", "nala", "naali"),
    "public-infrastructure": ("bench", "railing", "bus shelter", "footpath", "sidewalk", "পার্ক", "বেঞ্চ", "ফুটপাথ", "রেলিং", "बेंच", "फुटपाथ", "शेड"),
    "sanitation": ("toilet", "odor", "unsanitary", "stagnant", "hygiene", "টয়লেট", "দুর্গন্ধ", "নোংরা", "শৌচ", "शौचालय", "बदबू", "गंदा"),
}


class IssueClassificationService:
    """Classifies civic complaints into existing CivicFix category slugs across en/bn/hi."""

    def __init__(self) -> None:
        self._vectorizer = TfidfVectorizer(ngram_range=(1, 2), analyzer="char_wb", min_df=1)
        X = self._vectorizer.fit_transform([t.lower() for t, _ in _MULTILINGUAL_SAMPLES])
        y = [slug for _, slug in _MULTILINGUAL_SAMPLES]
        self._nb = MultinomialNB().fit(X, y)

    def classify(
        self,
        text: str,
        translated_text: str | None = None,
        valid_slugs: set[str] | None = None,
    ) -> ClassificationResult:
        allowed = valid_slugs or set(CATEGORY_SLUG_LABELS.keys())
        query_text = (translated_text or text or "").strip()
        raw_text = (text or "").strip()
        if not query_text and not raw_text:
            return ClassificationResult(predicted_slug="other", confidence=0.2, provider="empty_fallback", fallback_used=True)

        settings = get_settings()

        # 0. Local fine-tuned CivicFix Hugging Face classifier (if a local directory exists)
        if settings.HF_MODE == "local" and Path(settings.HF_CLASSIFICATION_MODEL).exists():
            local_cls = model_registry.get_local_pipeline(
                f"cls:{settings.HF_CLASSIFICATION_MODEL}",
                lambda: self._load_local_classifier(settings.HF_CLASSIFICATION_MODEL),
            )
            if local_cls is not None:
                try:
                    out = local_cls((raw_text or query_text)[:512])
                    if isinstance(out, list) and out:
                        slug = str(out[0].get("label", "")).strip()
                        if slug in allowed:
                            return ClassificationResult(
                                predicted_slug=slug,
                                confidence=round(float(out[0].get("score", 0.7)), 3),
                                provider="hf_local_finetuned",
                                model_id=settings.HF_CLASSIFICATION_MODEL,
                                fallback_used=False,
                            )
                except Exception as exc:
                    logger.warning("Local fine-tuned classifier failed: %s", exc)

        # 0.5 Remote Hugging Face Gradio Space classifier (used when Render Free has no PyTorch)
        gradio_url = (settings.HF_GRADIO_CLASSIFIER_URL or "").strip().rstrip("/")
        if gradio_url:
            gradio_res = self._classify_via_gradio_space(
                raw_text or query_text, allowed, gradio_url, settings.HF_TIMEOUT_SECONDS
            )
            if gradio_res is not None:
                return gradio_res

        # 1. Hugging Face Zero-Shot Multilingual NLI (mDeBERTa-v3-base-mnli-xnli)
        if model_registry.is_hf_api_configured():
            candidate_labels = [
                label for slug, label in CATEGORY_SLUG_LABELS.items() if slug in allowed
            ]
            api_res = model_registry.post_inference_api(
                settings.HF_CLASSIFICATION_MODEL,
                {
                    "inputs": (query_text or raw_text)[:1200],
                    "parameters": {"candidate_labels": candidate_labels, "multi_label": False},
                },
            )
            parsed = self._parse_zero_shot_response(api_res, allowed)
            if parsed is not None:
                return parsed

        # 2. Optional Gemini fallback if configured
        if settings.GEMINI_API_KEY and not settings.GEMINI_API_KEY.startswith("your-"):
            gem_res = self._classify_via_gemini(query_text or raw_text, allowed)
            if gem_res is not None:
                return gem_res

        # 3. In-process multilingual keyword + char-ngram Naive Bayes fallback
        return self._local_fallback(raw_text, query_text, allowed)

    @staticmethod
    def _load_local_classifier(model_path: str):
        from transformers import pipeline

        return pipeline("text-classification", model=model_path)

    def _parse_zero_shot_response(
        self, raw: object, allowed: set[str]
    ) -> ClassificationResult | None:
        if not isinstance(raw, dict):
            return None
        labels = raw.get("labels")
        scores = raw.get("scores")
        if not isinstance(labels, list) or not isinstance(scores, list) or not labels:
            return None
        candidate_scores: dict[str, float] = {}
        for lbl, sc in zip(labels, scores):
            slug = _LABEL_TO_SLUG.get(str(lbl))
            if slug and slug in allowed:
                candidate_scores[slug] = round(float(sc), 3)
        if not candidate_scores:
            return None
        best_slug = max(candidate_scores, key=lambda k: candidate_scores[k])
        return ClassificationResult(
            predicted_slug=best_slug,
            confidence=candidate_scores[best_slug],
            provider="hf_inference_api",
            model_id=get_settings().HF_CLASSIFICATION_MODEL,
            fallback_used=False,
            candidate_scores=candidate_scores,
        )

    @staticmethod
    def _classify_via_gradio_space(
        text: str, allowed: set[str], base_url: str, timeout: float
    ) -> ClassificationResult | None:
        """Call a remote Hugging Face Gradio Space classifier via Gradio HTTP API."""
        try:
            call_resp = httpx.post(
                f"{base_url}/gradio_api/call/classify",
                json={"data": [text[:512]]},
                timeout=timeout,
            )
            if call_resp.status_code != 200:
                return None
            event_id = call_resp.json().get("event_id")
            if not event_id:
                return None

            stream_resp = httpx.get(
                f"{base_url}/gradio_api/call/classify/{event_id}",
                timeout=timeout,
            )
            if stream_resp.status_code != 200:
                return None

            for line in stream_resp.text.splitlines():
                if not line.startswith("data:"):
                    continue
                payload = json.loads(line[5:].strip())
                if isinstance(payload, list) and payload and isinstance(payload[0], dict):
                    res = payload[0]
                    slug = str(res.get("label", "")).strip()
                    if slug in allowed:
                        candidates = res.get("candidates")
                        return ClassificationResult(
                            predicted_slug=slug,
                            confidence=round(float(res.get("score", 0.7)), 3),
                            provider="hf_gradio_space",
                            model_id=base_url,
                            fallback_used=False,
                            candidate_scores=candidates if isinstance(candidates, dict) else {},
                        )
        except Exception as exc:
            logger.debug("HF Gradio Space classification failed: %s", exc)
        return None

    @staticmethod
    def _classify_via_gemini(text: str, allowed: set[str]) -> ClassificationResult | None:
        settings = get_settings()
        try:
            prompt = (
                "Classify this civic issue into exactly one slug from: "
                + ", ".join(sorted(allowed))
                + '. Return ONLY JSON: {"slug": "<slug>", "confidence": 0.92}. '
                + f"Issue: {text[:1000]}"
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
                parsed = json.loads(raw)
                slug = str(parsed.get("slug", "")).strip()
                if slug in allowed:
                    return ClassificationResult(
                        predicted_slug=slug,
                        confidence=round(float(parsed.get("confidence", 0.88)), 3),
                        provider="gemini_fallback",
                        model_id=settings.GEMINI_MODEL,
                        fallback_used=True,
                    )
        except Exception as exc:
            logger.debug("Gemini classification fallback failed: %s", exc)
        return None

    def _local_fallback(
        self, raw_text: str, query_text: str, allowed: set[str]
    ) -> ClassificationResult:
        combined = f"{raw_text} {query_text}".lower()
        kw_scores: dict[str, int] = {}
        for slug, words in _MULTILINGUAL_KEYWORDS.items():
            if slug in allowed:
                hits = sum(1 for w in words if w in combined)
                if hits > 0:
                    kw_scores[slug] = hits

        if kw_scores:
            best_kw = max(kw_scores, key=lambda k: kw_scores[k])
            total_hits = sum(kw_scores.values())
            conf = round(min(0.92, 0.55 + (kw_scores[best_kw] / max(total_hits, 1)) * 0.35), 3)
            return ClassificationResult(
                predicted_slug=best_kw,
                confidence=conf,
                provider="multilingual_keyword_fallback",
                model_id="civicfix-multilingual-kw-v1",
                fallback_used=True,
            )

        vec = self._vectorizer.transform([combined])
        probs = self._nb.predict_proba(vec)[0]
        ranked = sorted(
            zip(self._nb.classes_, probs),
            key=lambda pair: float(pair[1]),
            reverse=True,
        )
        for slug, prob in ranked:
            if slug in allowed:
                return ClassificationResult(
                    predicted_slug=str(slug),
                    confidence=round(float(prob), 3),
                    provider="sklearn_char_nb_fallback",
                    model_id="civicfix-char-nb-v1",
                    fallback_used=True,
                )
        return ClassificationResult(
            predicted_slug="other",
            confidence=0.25,
            provider="default_fallback",
            fallback_used=True,
        )
