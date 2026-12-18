import re

from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.services.nlp.model_registry import model_registry


class AbuseScreeningResult(BaseModel):
    is_abusive: bool = False
    confidence: float = Field(default=0.1, ge=0.0, le=1.0)
    flags: list[str] = Field(default_factory=list)
    reason: str | None = None
    model_id: str = "civicfix-abuse-multilingual-v1"


# Explicit personal threats, severe profanity, or harassment across EN/BN/HI
# (Excludes normal civic criticism like "useless department", "worst road", "corrupt", etc.)
_THREAT_AND_ABUSE_PATTERNS = re.compile(
    r"("
    r"\b(kill you|shoot you|bomb|murder|burn down|die bastard|fuck you|motherfucker|bitch|asshole|slut)\b"
    r"|মেরে ফেলব|জ্বালিয়ে দেব|খুন করব|হারামজাদা|কুত্তার বাচ্চা|বালের|মাগি"
    r"|जान से मार|गोली मार|बम से उड़ा|मादरचोद|बहनचोद|हरामजादा|कुत्ते|कमीने"
    r")",
    re.IGNORECASE,
)


class AbuseDetectionService:
    """Screens EN/BN/HI complaints for personal threats or severe abuse while protecting civic criticism."""

    def screen(self, title: str, description: str, translated_text: str | None = None) -> AbuseScreeningResult:
        combined = f"{title} {description}".strip()
        flags: list[str] = []
        max_conf = 0.1
        model_id = "civicfix-abuse-multilingual-v1"

        if _THREAT_AND_ABUSE_PATTERNS.search(combined):
            flags.append("abusive_or_threatening_language")
            max_conf = 0.93

        # Optional Hugging Face multilingual NLI confirmation on translated/original text
        if not flags and model_registry.is_hf_api_configured():
            settings = get_settings()
            query = (translated_text or combined)[:1000]
            api_res = model_registry.post_inference_api(
                settings.HF_CLASSIFICATION_MODEL,
                {
                    "inputs": query,
                    "parameters": {
                        "candidate_labels": [
                            "civic complaint or legitimate criticism of municipal service",
                            "violent threat, hate speech, or severe personal abuse",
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
                    if "violent threat" in top_label and top_score >= 0.78:
                        flags.append("hf_abusive_or_threatening")
                        max_conf = round(top_score, 3)

        return AbuseScreeningResult(
            is_abusive=len(flags) > 0,
            confidence=round(max_conf, 3),
            flags=flags,
            reason=", ".join(f.replace("_", " ") for f in flags) if flags else None,
            model_id=model_id,
        )
