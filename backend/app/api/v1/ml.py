import json
import math
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.naive_bayes import MultinomialNB
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import require_roles
from app.models.issue import Issue, IssueSeverity
from app.models.operations import Assignment, AssignmentStatus
from app.models.user import Department, Profile, UserRole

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


class AssignmentRecommendRequest(BaseModel):
    issue_id: UUID


class AssignmentRecommendResponse(BaseModel):
    department_id: UUID | None = None
    department_name: str | None = None
    worker_id: UUID | None = None
    worker_name: str | None = None
    active_tasks_for_worker: int = 0
    reason: str


_SLUG_TO_DEPT_KEYWORDS = {
    "road-damage": ["road", "public works"],
    "garbage-and-waste": ["sanitation", "waste"],
    "sanitation": ["sanitation", "waste"],
    "streetlight-problems": ["electrical", "lighting"],
    "water-leakage": ["water", "drainage"],
    "drainage-problems": ["water", "drainage"],
    "public-infrastructure": ["parks", "facilities", "public works"],
}


@router.post("/recommend-assignment", response_model=AssignmentRecommendResponse)
def recommend_assignment(
    payload: AssignmentRecommendRequest,
    _admin: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> AssignmentRecommendResponse:
    """Recommend the best department and lowest-workload field worker for an issue."""
    issue = (
        db.query(Issue)
        .options(joinedload(Issue.category))
        .filter(Issue.id == payload.issue_id)
        .first()
    )
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")

    departments = db.query(Department).filter(Department.is_active.is_(True)).all()
    workers = (
        db.query(Profile)
        .filter(Profile.role == UserRole.FIELD_WORKER.value, Profile.is_active.is_(True))
        .all()
    )

    # Match department using Gemini when configured, else category/keyword matching
    chosen_dept: Department | None = None
    reason_parts: list[str] = []
    settings = get_settings()

    if settings.GEMINI_API_KEY and departments:
        try:
            dept_names = [d.name for d in departments]
            prompt = (
                f"Pick the single best municipal department from {dept_names} for this issue. "
                f'Return ONLY JSON: {{"department": "<exact name>"}}. '
                f"Category: {issue.category.name if issue.category else 'General'}. "
                f"Title: {issue.title}. Description: {issue.description[:300]}"
            )
            resp = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent",
                params={"key": settings.GEMINI_API_KEY},
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=8.0,
            )
            if resp.status_code == 200:
                raw = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                raw = raw.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
                picked = str(json.loads(raw).get("department", "")).strip().lower()
                chosen_dept = next((d for d in departments if d.name.lower() == picked), None)
        except Exception:
            pass

    if chosen_dept is None and departments:
        slug = issue.category.slug if issue.category else ""
        keywords = _SLUG_TO_DEPT_KEYWORDS.get(slug, [])
        for kw in keywords:
            chosen_dept = next((d for d in departments if kw in d.name.lower()), None)
            if chosen_dept:
                break
        if chosen_dept is None:
            text_lower = f"{issue.title} {issue.description}".lower()
            chosen_dept = next(
                (d for d in departments if any(w in text_lower for w in d.name.lower().split() if len(w) > 3)),
                departments[0],
            )

    if chosen_dept:
        cat_label = issue.category.name if issue.category else "issue details"
        reason_parts.append(f"Matched '{cat_label}' to {chosen_dept.name}")

    # Pick active field worker with matching department (if any) and lowest open workload
    chosen_worker: Profile | None = None
    chosen_load = 0
    if workers:
        open_assignments = (
            db.query(Assignment)
            .filter(Assignment.status.in_([AssignmentStatus.PENDING.value, AssignmentStatus.ACCEPTED.value]))
            .all()
        )
        load_map: dict[UUID, int] = {}
        for a in open_assignments:
            load_map[a.worker_id] = load_map.get(a.worker_id, 0) + 1

        def _worker_rank(w: Profile) -> tuple[int, int]:
            dept_mismatch = 0 if (chosen_dept and w.department_id == chosen_dept.id) else 1
            return (dept_mismatch, load_map.get(w.id, 0))

        chosen_worker = min(workers, key=_worker_rank)
        chosen_load = load_map.get(chosen_worker.id, 0)
        reason_parts.append(
            f"selected {chosen_worker.full_name} ({chosen_load} active task{'s' if chosen_load != 1 else ''})"
        )

    return AssignmentRecommendResponse(
        department_id=chosen_dept.id if chosen_dept else None,
        department_name=chosen_dept.name if chosen_dept else None,
        worker_id=chosen_worker.id if chosen_worker else None,
        worker_name=chosen_worker.full_name if chosen_worker else None,
        active_tasks_for_worker=chosen_load,
        reason="; ".join(reason_parts) if reason_parts else "No active departments or workers available.",
    )
