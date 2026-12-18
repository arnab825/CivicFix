import re
from datetime import datetime, timedelta, timezone
from uuid import UUID

from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.issue import Issue
from app.services.nlp.model_registry import model_registry


class SpamScreeningResult(BaseModel):
    is_spam: bool = False
    confidence: float = Field(default=0.1, ge=0.0, le=1.0)
    flags: list[str] = Field(default_factory=list)
    reason: str | None = None
    model_id: str = "civicfix-spam-hybrid-v1"


_XSS_PATTERNS = re.compile(
    r"(<\s*script|</\s*script|javascript:|onerror\s*=|onload\s*=|<\s*iframe|document\.cookie)",
    re.IGNORECASE,
)
_URL_PATTERN = re.compile(r"(https?://\S+|www\.\S+|bit\.ly/\S+|wa\.me/\S+)", re.IGNORECASE)
_PROMO_KEYWORDS = (
    "buy now", "click here", "free money", "earn fast", "crypto", "bitcoin",
    "casino", "betting", "jackpot", "loan offer", "work from home", "dm on whatsapp",
    "subscribe my", "promo code", "discount offer", "lottery", "win prize",
    "ফ্রি টাকা", "লটারি", "ऑफर", "फ्री पैसे", "लॉटरी", "क्लिक करें",
)
_CIVIC_ANCHORS = (
    "road", "pothole", "water", "pipe", "drain", "garbage", "trash", "streetlight",
    "light", "sewer", "sanitation", "bench", "park", "traffic", "footpath", "toilet",
    "রাস্তা", "গর্ত", "জল", "পানি", "ময়লা", "আবর্জনা", "নর্দমা", "বাতি",
    "सड़क", "गड्ढा", "पानी", "कचरा", "नाली", "स्ट्रीटलाइट", "शौचालय",
    "sadak", "gaddha", "pani", "kachra", "nala", "rasta", "moyla",
)


class SpamDetectionService:
    """Screens submissions for XSS/HTML injection, promotional spam, gibberish, and repeated identical posts."""

    def screen(
        self,
        title: str,
        description: str,
        db: Session | None = None,
        reporter_id: UUID | None = None,
        exclude_issue_id: UUID | None = None,
    ) -> SpamScreeningResult:
        combined = f"{title} {description}".strip()
        lowered = combined.lower()
        flags: list[str] = []
        max_conf = 0.1

        # 1. Deterministic HTML/script injection check
        if _XSS_PATTERNS.search(combined):
            flags.append("malicious_html_or_script")
            max_conf = max(max_conf, 0.98)

        # 2. Suspicious URLs / promotional links
        urls = _URL_PATTERN.findall(combined)
        promo_hits = [kw for kw in _PROMO_KEYWORDS if kw in lowered]
        if urls:
            flags.append("external_links_detected")
            max_conf = max(max_conf, 0.78 if not promo_hits else 0.94)
        if promo_hits:
            flags.append("promotional_spam_keywords")
            max_conf = max(max_conf, 0.9)

        # 3. Gibberish / repeated character spam check (for Latin script inputs)
        if self._is_gibberish(description):
            flags.append("gibberish_or_meaningless_text")
            max_conf = max(max_conf, 0.82)

        # 4. Repeated identical submission check for the same reporter in last 24h
        if db is not None and reporter_id is not None:
            cutoff = datetime.now(timezone.utc) - timedelta(hours=24)
            q = db.query(Issue).filter(
                Issue.reporter_id == reporter_id,
                Issue.created_at >= cutoff,
            )
            if exclude_issue_id is not None:
                q = q.filter(Issue.id != exclude_issue_id)
            recent = q.order_by(Issue.created_at.desc()).limit(10).all()
            norm_current = re.sub(r"\s+", " ", lowered)
            for prev in recent:
                prev_norm = re.sub(r"\s+", " ", f"{prev.title} {prev.description}".strip().lower())
                if prev_norm == norm_current:
                    flags.append("repeated_identical_submission")
                    max_conf = max(max_conf, 0.92)
                    break

        # 5. Optional Hugging Face Zero-Shot NLI check when no deterministic flag triggered yet
        model_id = "civicfix-spam-deterministic-v1"
        if not flags and model_registry.is_hf_api_configured():
            settings = get_settings()
            api_res = model_registry.post_inference_api(
                settings.HF_CLASSIFICATION_MODEL,
                {
                    "inputs": combined[:1000],
                    "parameters": {
                        "candidate_labels": [
                            "genuine civic infrastructure complaint or government criticism",
                            "commercial spam, advertisement, or promotional link",
                            "random meaningless gibberish",
                        ],
                        "multi_label": False,
                    },
                },
            )
            if isinstance(api_res, dict) and isinstance(api_res.get("labels"), list):
                labels = api_res["labels"]
                scores = api_res.get("scores", [])
                if labels and scores:
                    top_label = str(labels[0]).lower()
                    top_score = float(scores[0])
                    model_id = settings.HF_CLASSIFICATION_MODEL
                    if "spam" in top_label and top_score >= 0.72:
                        flags.append("hf_promotional_spam")
                        max_conf = max(max_conf, round(top_score, 3))
                    elif "gibberish" in top_label and top_score >= 0.75:
                        flags.append("hf_gibberish")
                        max_conf = max(max_conf, round(top_score, 3))

        is_spam = len(flags) > 0
        reason = ", ".join(f.replace("_", " ") for f in flags) if flags else None
        return SpamScreeningResult(
            is_spam=is_spam,
            confidence=round(max_conf, 3),
            flags=flags,
            reason=reason,
            model_id=model_id,
        )

    @staticmethod
    def _is_gibberish(text: str) -> bool:
        cleaned = (text or "").strip()
        if len(cleaned) < 8:
            return False
        # Excessive repeated single character (e.g. "aaaaaaaaaa")
        if re.search(r"(.)\1{6,}", cleaned):
            return True
        # Only analyze Latin-only text for keyboard mash / vowel scarcity
        latin_chars = re.findall(r"[a-zA-Z]", cleaned)
        if len(latin_chars) >= 12 and len(latin_chars) / max(len(cleaned.replace(" ", "")), 1) > 0.8:
            if any(anchor in cleaned.lower() for anchor in _CIVIC_ANCHORS):
                return False
            vowels = sum(1 for c in latin_chars if c.lower() in "aeiou")
            vowel_ratio = vowels / len(latin_chars)
            unique_ratio = len(set(c.lower() for c in latin_chars)) / len(latin_chars)
            if vowel_ratio < 0.12 or (len(latin_chars) >= 20 and unique_ratio < 0.18):
                return True
        return False
