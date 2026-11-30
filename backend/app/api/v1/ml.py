import json
import math
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.naive_bayes import MultinomialNB
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.models.issue import Issue, IssueSeverity

router = APIRouter(prefix="/ml", tags=["AI/ML (Optional)"])

# Lightweight baseline training corpus for civic issue classification
_TRAINING_SAMPLES = [
    ("Large pothole on main road damaging tires and cars", "road-damage"),
    ("Cracked asphalt and broken pavement on highway", "road-damage"),
    ("Overflowing garbage bin and uncollected trash pile", "garbage-and-waste"),
    ("Illegal waste dumping near residential street", "garbage-and-waste"),
    ("Streetlight not working dark street at night", "streetlight-problems"),
    ("Broken lamp post flickering bulb on avenue", "streetlight-problems"),
    ("Burst water pipe leaking clean water onto road", "water-leakage"),
    ("Water main leak flooding sidewalk", "water-leakage"),
    ("Blocked storm drain causing street flooding", "drainage-problems"),
    ("Clogged sewer and drainage overflow after rain", "drainage-problems"),
    ("Damaged park bench and broken public railing", "public-infrastructure"),
    ("Broken bus shelter glass and sidewalk railing", "public-infrastructure"),
    ("Public toilet unsanitary condition and bad odor", "sanitation"),
    ("Stagnant dirty water and sanitation hazard", "sanitation"),
]

_vectorizer = TfidfVectorizer(stop_words="english")
_X_train = _vectorizer.fit_transform([t for t, _ in _TRAINING_SAMPLES])
_y_train = [label for _, label in _TRAINING_SAMPLES]
_classifier = MultinomialNB().fit(_X_train, _y_train)


class ClassifyRequest(BaseModel):
    text: str = Field(..., min_length=5, max_length=2000)


class ClassifyResponse(BaseModel):
    predicted_slug: str
    confidence: float


class DuplicateCheckRequest(BaseModel):
    text: str = Field(..., min_length=5, max_length=2000)
    latitude: float
    longitude: float


class DuplicateCandidate(BaseModel):
    issue_id: UUID
    report_code: str
    title: str
    similarity_score: float
    distance_km: float


class PriorityRequest(BaseModel):
    severity: IssueSeverity
    related_reports_count: int = Field(default=0, ge=0)
    age_hours: float = Field(default=0.0, ge=0.0)
    near_school_or_hospital: bool = False


class PriorityResponse(BaseModel):
    score: int
    recommended_priority: str
    reasons: list[str]


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


@router.post("/classify", response_model=ClassifyResponse)
def classify_issue(payload: ClassifyRequest) -> ClassifyResponse:
    """Predict issue category slug using Gemini (when configured) with Scikit-learn fallback."""
    settings = get_settings()
    valid_slugs = {
        "road-damage",
        "garbage-and-waste",
        "streetlight-problems",
        "water-leakage",
        "drainage-problems",
        "public-infrastructure",
        "sanitation",
        "other",
    }
    if settings.GEMINI_API_KEY:
        try:
            prompt = (
                "Classify this civic issue into exactly one slug from: "
                + ", ".join(sorted(valid_slugs))
                + '. Return ONLY JSON: {"slug": "<slug>", "confidence": 0.95}. '
                + f"Issue: {payload.text}"
            )
            resp = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent",
                params={"key": settings.GEMINI_API_KEY},
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=10.0,
            )
            if resp.status_code == 200:
                raw = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                raw = raw.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
                parsed = json.loads(raw)
                slug = str(parsed.get("slug", "")).strip()
                if slug in valid_slugs:
                    return ClassifyResponse(
                        predicted_slug=slug,
                        confidence=round(float(parsed.get("confidence", 0.9)), 3),
                    )
        except Exception:
            pass

    vec = _vectorizer.transform([payload.text])
    probs = _classifier.predict_proba(vec)[0]
    best_idx = int(probs.argmax())
    return ClassifyResponse(
        predicted_slug=str(_classifier.classes_[best_idx]),
        confidence=round(float(probs[best_idx]), 3),
    )


@router.post("/duplicates", response_model=list[DuplicateCandidate])
def detect_duplicates(
    payload: DuplicateCheckRequest, db: Session = Depends(get_db)
) -> list[DuplicateCandidate]:
    """Identify potential duplicate issues using TF-IDF cosine similarity and geographic distance."""
    recent_issues = db.query(Issue).order_by(Issue.created_at.desc()).limit(100).all()
    if not recent_issues:
        return []

    corpus = [f"{i.title} {i.description}" for i in recent_issues]
    vec = TfidfVectorizer(stop_words="english")
    matrix = vec.fit_transform(corpus + [payload.text])
    sims = cosine_similarity(matrix[-1:], matrix[:-1])[0]

    candidates: list[DuplicateCandidate] = []
    for issue, sim in zip(recent_issues, sims):
        dist = _haversine_km(payload.latitude, payload.longitude, issue.latitude, issue.longitude)
        if sim >= 0.25 and dist <= 2.0:
            candidates.append(
                DuplicateCandidate(
                    issue_id=issue.id,
                    report_code=issue.report_code,
                    title=issue.title,
                    similarity_score=round(float(sim), 3),
                    distance_km=round(dist, 3),
                )
            )
    candidates.sort(key=lambda c: c.similarity_score, reverse=True)
    return candidates[:5]


@router.post("/priority-score", response_model=PriorityResponse)
def recommend_priority(payload: PriorityRequest) -> PriorityResponse:
    """Transparent rule-based priority scoring with explainable reasons."""
    score = 0
    reasons: list[str] = []

    sev_points = {
        IssueSeverity.LOW: 15,
        IssueSeverity.MEDIUM: 35,
        IssueSeverity.HIGH: 60,
        IssueSeverity.CRITICAL: 85,
    }[payload.severity]
    score += sev_points
    reasons.append(f"Base severity ({payload.severity.value}): +{sev_points} pts")

    if payload.related_reports_count > 0:
        pts = min(payload.related_reports_count * 5, 20)
        score += pts
        reasons.append(f"{payload.related_reports_count} nearby related reports: +{pts} pts")

    if payload.age_hours > 24:
        pts = min(int(payload.age_hours // 24) * 3, 15)
        score += pts
        reasons.append(f"Issue age ({int(payload.age_hours)}h): +{pts} pts")

    if payload.near_school_or_hospital:
        score += 15
        reasons.append("Public safety proximity (school/hospital): +15 pts")

    score = min(score, 100)
    if score >= 80:
        rec = "critical"
    elif score >= 60:
        rec = "high"
    elif score >= 35:
        rec = "medium"
    else:
        rec = "low"

    return PriorityResponse(score=score, recommended_priority=rec, reasons=reasons)
