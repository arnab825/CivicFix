import json
import math
import re
from datetime import datetime, timezone
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel, Field
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.naive_bayes import MultinomialNB
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user, get_optional_user, require_roles
from app.models.government import AIDecisionLog, HumanDecisionStatus
from app.models.issue import Issue, IssueCategory, IssueSeverity, IssueStatus, IssueStatusHistory
from app.models.operations import Assignment, AssignmentStatus, AuditLog
from app.models.user import Department, Profile, UserRole
from app.services.email_service import send_email_notification
from app.services.issue_service import create_notification, log_audit
from app.services.nlp import ModerationReviewService, analyze_issue_text, duplicate_service, model_registry
from app.services.nlp.chatbot_service import ChatRequest, ChatResponse, CivicChatbotService
from app.services.nlp.moderation_service import ModerationScreeningResult
from app.services.nlp.schemas import NLPAnalysisResult
from app.services.voice import audio_processing_service, stt_service, tts_service, voice_language_service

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
_model_stats: dict[str, object] = {
    "total_samples": len(_TRAINING_SAMPLES),
    "db_samples": 0,
    "categories_learned": len(set(_y_train)),
    "trained_at": datetime.now(timezone.utc).isoformat(),
}


class ClassifyRequest(BaseModel):
    text: str = Field(..., min_length=5, max_length=2000)
    preferred_language: str | None = Field(default="auto", max_length=16)


class ClassifyResponse(BaseModel):
    predicted_slug: str
    confidence: float
    detected_language: str = "en"
    language_name: str = "English"
    is_code_switched: bool = False
    translated_text: str | None = None
    model_id: str | None = None
    fallback_used: bool = False


class DuplicateCheckRequest(BaseModel):
    text: str = Field(..., min_length=5, max_length=2000)
    latitude: float
    longitude: float
    category_slug: str | None = None


class DuplicateCandidate(BaseModel):
    issue_id: UUID
    report_code: str
    title: str
    translated_title: str | None = None
    detected_language: str | None = None
    category_slug: str | None = None
    category_name: str | None = None
    status: str | None = None
    similarity_score: float
    semantic_score: float = 0.0
    distance_km: float
    match_reason: str = ""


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


@router.post("/chat", response_model=ChatResponse)
def civic_chatbot(
    payload: ChatRequest,
    current_user: Profile | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> ChatResponse:
    """Multilingual civic assistant supporting EN/BN/HI with strict ownership checks."""
    res = CivicChatbotService().respond(db=db, payload=payload, current_user=current_user)
    mixed_tag = " [code-switched]" if res.is_code_switched else ""
    model_tag = f" model={res.model_id}" if res.model_id else ""
    print(
        f"  \033[35m[AI Chat]\033[0m language={res.language_name} ({res.detected_language}){mixed_tag} "
        f"intent={res.intent} ({res.intent_source}) provider={res.provider}{model_tag} reports={len(res.verified_reports)}",
        flush=True,
    )
    return res


@router.get("/nlp-health")
def nlp_health_check():
    """Return Hugging Face NLP configuration and model readiness metadata."""
    return model_registry.health_check()


class VoiceTranscribeResponse(BaseModel):
    transcript: str
    detected_language: str = "en"
    language_name: str = "English"
    is_code_switched: bool = False
    duration_seconds: float | None = None
    confidence: float = 0.0
    provider: str = "unavailable"
    model_id: str | None = None
    latency_ms: int = 0
    available: bool = False
    detail: str | None = None


@router.get("/voice/health")
def voice_health_check():
    """Return local Speech-to-Text / Text-to-Speech availability and upload limits."""
    settings = get_settings()
    return {
        "voice_enabled": settings.VOICE_ENABLED,
        "stt_provider": settings.STT_PROVIDER,
        "stt_model": (
            settings.STT_INDIC_CONFORMER_MODEL
            if settings.STT_PROVIDER == "indic_conformer"
            else f"faster-whisper-{settings.STT_WHISPER_MODEL}"
        ),
        "stt_available": stt_service.is_available(),
        "tts_provider": settings.TTS_PROVIDER,
        "tts_model": (
            settings.TTS_INDIC_PARLER_MODEL
            if settings.TTS_PROVIDER == "indic_parler"
            else settings.TTS_INDIC_F5_MODEL
        ),
        "tts_available": tts_service.is_available(),
        "max_audio_bytes": settings.VOICE_MAX_AUDIO_BYTES,
        "max_duration_seconds": settings.VOICE_MAX_DURATION_SECONDS,
    }


class TTSSynthesizeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1200)
    language: str = Field(default="auto", max_length=16)


class TTSSynthesizeResponse(BaseModel):
    available: bool = False
    audio_base64: str | None = None
    mime_type: str = "audio/wav"
    language: str = "en"
    provider: str = "text_only_fallback"
    model_id: str | None = None
    sample_rate: int = 16000
    chunks_synthesized: int = 0
    cache_hit: bool = False
    latency_ms: int = 0
    detail: str | None = None


@router.post("/voice/synthesize", response_model=TTSSynthesizeResponse)
async def synthesize_voice_speech(
    payload: TTSSynthesizeRequest,
    _current_user: Profile | None = Depends(get_optional_user),
) -> TTSSynthesizeResponse:
    """Synthesize chatbot speech locally using open-source HF TTS with caching and text-only fallback."""
    import base64

    import anyio

    lang = payload.language.strip().lower()
    if lang not in {"en", "bn", "hi"}:
        lang_res = voice_language_service.resolve_transcript_language(payload.text, preferred_language="auto")
        lang = lang_res.detected_language if lang_res.detected_language in {"en", "bn", "hi"} else "en"

    res = await anyio.to_thread.run_sync(tts_service.synthesize, payload.text, lang)
    encoded = base64.b64encode(res.audio_bytes).decode("ascii") if res.available and res.audio_bytes else None
    return TTSSynthesizeResponse(
        available=bool(res.available and encoded),
        audio_base64=encoded,
        mime_type=res.mime_type,
        language=res.language,
        provider=res.provider,
        model_id=res.model_id,
        sample_rate=res.sample_rate,
        chunks_synthesized=res.chunks_synthesized,
        cache_hit=res.cache_hit,
        latency_ms=res.latency_ms,
        detail=res.detail,
    )


@router.post("/voice/transcribe", response_model=VoiceTranscribeResponse)
async def transcribe_voice_audio(
    file: UploadFile = File(...),
    preferred_language: str = Form("auto"),
    _current_user: Profile | None = Depends(get_optional_user),
) -> VoiceTranscribeResponse:
    """Transcribe citizen voice audio locally without storing raw recordings."""
    import anyio

    prepared = await audio_processing_service.prepare_upload(file)
    try:
        stt_res = await anyio.to_thread.run_sync(
            stt_service.transcribe,
            prepared.path,
            preferred_language,
            prepared.duration_seconds,
        )
        if not stt_res.available or not stt_res.transcript:
            return VoiceTranscribeResponse(
                transcript=stt_res.transcript,
                detected_language=(
                    preferred_language if preferred_language in {"en", "bn", "hi"} else stt_res.detected_language
                ),
                language_name={"bn": "Bengali", "hi": "Hindi"}.get(
                    preferred_language if preferred_language in {"en", "bn", "hi"} else stt_res.detected_language,
                    "English",
                ),
                duration_seconds=stt_res.duration_seconds or prepared.duration_seconds,
                confidence=stt_res.language_probability,
                provider=stt_res.provider,
                model_id=stt_res.model_id,
                latency_ms=stt_res.latency_ms,
                available=stt_res.available,
                detail=stt_res.detail,
            )

        lang_res = voice_language_service.resolve_transcript_language(
            transcript=stt_res.transcript,
            preferred_language=preferred_language,
            asr_detected_language=stt_res.detected_language,
        )
        return VoiceTranscribeResponse(
            transcript=stt_res.transcript,
            detected_language=lang_res.detected_language,
            language_name=lang_res.language_name,
            is_code_switched=lang_res.is_code_switched,
            duration_seconds=stt_res.duration_seconds or prepared.duration_seconds,
            confidence=stt_res.language_probability,
            provider=stt_res.provider,
            model_id=stt_res.model_id,
            latency_ms=stt_res.latency_ms,
            available=True,
            detail=stt_res.detail,
        )
    finally:
        audio_processing_service.cleanup(prepared.path)


@router.post("/screen-moderation", response_model=ModerationScreeningResult)
def screen_moderation(
    payload: ClassifyRequest,
    _admin: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
) -> ModerationScreeningResult:
    """Screen text for spam, malicious links, gibberish, or abusive language (Admin preview)."""
    res = ModerationReviewService().screen_issue(title="", description=payload.text)
    print(
        f"  \033[35m[AI Moderation]\033[0m status={res.moderation_status} conf={res.confidence} flags={res.flags}",
        flush=True,
    )
    return res


@router.post("/analyze", response_model=NLPAnalysisResult)
def analyze_multilingual_text(
    payload: ClassifyRequest,
    db: Session = Depends(get_db),
) -> NLPAnalysisResult:
    """Detect language, translate to English, and classify a civic complaint without saving."""
    valid_slugs = {
        row[0] for row in db.query(IssueCategory.slug).filter(IssueCategory.is_active.is_(True)).all()
    }
    return analyze_issue_text(
        title="",
        description=payload.text,
        preferred_language=payload.preferred_language,
        valid_slugs=valid_slugs or None,
    )


@router.post("/classify", response_model=ClassifyResponse)
def classify_issue(
    payload: ClassifyRequest,
    db: Session = Depends(get_db),
) -> ClassifyResponse:
    """Predict issue category slug across English, Bengali, and Hindi using Hugging Face with fallbacks."""
    valid_slugs = {
        row[0] for row in db.query(IssueCategory.slug).filter(IssueCategory.is_active.is_(True)).all()
    }
    analysis = analyze_issue_text(
        title="",
        description=payload.text,
        preferred_language=payload.preferred_language,
        valid_slugs=valid_slugs or None,
    )
    res = ClassifyResponse(
        predicted_slug=analysis.classification.predicted_slug,
        confidence=analysis.classification.confidence,
        detected_language=analysis.language.detected_language,
        language_name=analysis.language.language_name,
        is_code_switched=analysis.language.is_code_switched,
        translated_text=(
            analysis.description_translation.translated_text
            if analysis.description_translation.was_translated
            else None
        ),
        model_id=analysis.classification.model_id,
        fallback_used=analysis.classification.fallback_used,
    )
    print(
        f"  \033[35m[AI Classify]\033[0m lang={res.detected_language} category={res.predicted_slug} "
        f"conf={res.confidence} model={res.model_id}",
        flush=True,
    )
    return res


@router.post("/duplicates", response_model=list[DuplicateCandidate])
def detect_duplicates(
    payload: DuplicateCheckRequest, db: Session = Depends(get_db)
) -> list[DuplicateCandidate]:
    """Identify cross-language semantic duplicate issues with geo-proximity and category weighting."""
    matches = duplicate_service.find_duplicates(
        db=db,
        text=payload.text,
        latitude=payload.latitude,
        longitude=payload.longitude,
        category_slug=payload.category_slug,
    )
    top_info = f" top={matches[0].report_code}({round(matches[0].similarity_score * 100)}%)" if matches else ""
    print(
        f"  \033[35m[AI Duplicates]\033[0m matches={len(matches)}{top_info}",
        flush=True,
    )
    return [
        DuplicateCandidate(
            issue_id=m.issue_id,
            report_code=m.report_code,
            title=m.title,
            translated_title=m.translated_title,
            detected_language=m.detected_language,
            category_slug=m.category_slug,
            category_name=m.category_name,
            status=m.status,
            similarity_score=m.similarity_score,
            semantic_score=m.semantic_score,
            distance_km=m.distance_km,
            match_reason=m.match_reason,
        )
        for m in matches
    ]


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


_SUSPICIOUS_PATTERNS = re.compile(
    r"(<script|javascript:|onerror=|onload=|drop\s+table|union\s+select|ransom|bitcoin|wallet|http[s]?://bit\.ly|tinyurl\.com|free\s+money|casino)",
    re.IGNORECASE,
)
_CRITICAL_KEYWORDS = re.compile(
    r"(live\s+wire|electrocution|collapse|fire|gas\s+leak|sinkhole|major\s+accident|hospital|school)",
    re.IGNORECASE,
)
_DISPOSABLE_DOMAINS = {
    "tempmail.com",
    "mailinator.com",
    "guerrillamail.com",
    "10minutemail.com",
    "yopmail.com",
    "trashmail.com",
}
_SEV_RANK = {
    IssueSeverity.CRITICAL.value: 0,
    IssueSeverity.HIGH.value: 1,
    IssueSeverity.MEDIUM.value: 2,
    IssueSeverity.LOW.value: 3,
}


class AutoTriageAction(BaseModel):
    issue_id: UUID
    report_code: str
    outcome: str
    department: str | None = None
    worker: str | None = None
    reason: str


class AutoTriageResponse(BaseModel):
    processed: int
    verified_and_assigned: int
    flagged_rejected: int
    actions: list[AutoTriageAction]


class UserRiskOut(BaseModel):
    user_id: UUID
    email: str
    full_name: str
    role: str
    risk_level: str
    score: int
    reasons: list[str]
    auto_action: str | None = None


class ScreenUsersRequest(BaseModel):
    auto_enforce: bool = False


class ScreenUsersResponse(BaseModel):
    scanned: int
    high_risk: int
    flagged_users: list[UserRiskOut]


def _is_suspicious_text(text: str) -> str | None:
    if _SUSPICIOUS_PATTERNS.search(text):
        return "Detected suspicious/malicious link or injection pattern"
    words = text.split()
    if len(words) < 2 or len(text.strip()) < 10:
        return "Insufficient or gibberish report content"
    if re.search(r"(.)\1{7,}", text):
        return "Repeated spam character sequence detected"
    return None


@router.post("/auto-triage", response_model=AutoTriageResponse)
def run_ai_auto_triage(
    _admin: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> AutoTriageResponse:
    """
    Autonomous AI Triage & Dispatch Agent:
    1. Processes pending reports in priority order (Critical -> High -> Medium -> Low).
    2. Screens for spam/malicious/ransomware content (auto-rejects, warns/bans repeat offenders, emails user).
    3. Verifies legitimate reports and auto-assigns to best matching department + lowest-workload worker.
    """
    pending_issues = (
        db.query(Issue)
        .options(joinedload(Issue.category), joinedload(Issue.reporter))
        .filter(Issue.status.in_([IssueStatus.SUBMITTED.value, IssueStatus.UNDER_REVIEW.value]))
        .all()
    )
    pending_issues.sort(key=lambda i: (_SEV_RANK.get(i.severity, 9), i.created_at))
    batch = pending_issues[:25]

    departments = db.query(Department).filter(Department.is_active.is_(True)).all()
    workers = (
        db.query(Profile)
        .filter(Profile.role == UserRole.FIELD_WORKER.value, Profile.is_active.is_(True))
        .all()
    )
    open_assignments = (
        db.query(Assignment)
        .filter(Assignment.status.in_([AssignmentStatus.PENDING.value, AssignmentStatus.ACCEPTED.value]))
        .all()
    )
    load_map: dict[UUID, int] = {}
    for a in open_assignments:
        load_map[a.worker_id] = load_map.get(a.worker_id, 0) + 1

    actions: list[AutoTriageAction] = []
    verified_and_assigned = 0
    flagged_rejected = 0

    for issue in batch:
        combined = f"{issue.title} {issue.description}"
        spam_reason = _is_suspicious_text(combined)
        if spam_reason:
            prev = issue.status
            issue.status = IssueStatus.REJECTED.value
            db.add(
                IssueStatusHistory(
                    issue_id=issue.id,
                    from_status=prev,
                    to_status=IssueStatus.REJECTED.value,
                    changed_by=_admin.id,
                    note=f"AI Agent auto-rejected: {spam_reason}",
                )
            )
            if issue.reporter:
                warn_count = (
                    db.query(AuditLog)
                    .filter(AuditLog.entity_id == issue.reporter.id, AuditLog.action == "user.warned")
                    .count()
                )
                if warn_count >= 2:
                    issue.reporter.is_active = False
                    log_audit(
                        db,
                        _admin.id,
                        "user.banned",
                        "profile",
                        issue.reporter.id,
                        {"reason": f"Auto-banned by AI Agent: {spam_reason}"},
                    )
                    send_email_notification(
                        issue.reporter.email,
                        "CivicFix: Account Suspended by Security Screening",
                        f"Your account was suspended after repeated suspicious submissions ({spam_reason}).",
                    )
                else:
                    create_notification(
                        db,
                        issue.reporter.id,
                        issue.id,
                        "moderation_warning",
                        "Report Flagged by AI Safety",
                        f"Report {issue.report_code} was rejected: {spam_reason}.",
                    )
                    log_audit(
                        db,
                        _admin.id,
                        "user.warned",
                        "profile",
                        issue.reporter.id,
                        {"reason": spam_reason},
                    )
                    send_email_notification(
                        issue.reporter.email,
                        "CivicFix: Report Flagged Warning",
                        f"Your report {issue.report_code} was flagged and rejected ({spam_reason}).",
                    )
            db.add(
                AIDecisionLog(
                    issue_id=issue.id,
                    organization_id=issue.organization_id,
                    action_type="suspicious_content_flag",
                    recommended_priority=issue.severity,
                    confidence=0.92,
                    model_version="civicfix-ml-v1",
                    human_decision=HumanDecisionStatus.PENDING.value,
                )
            )
            flagged_rejected += 1
            actions.append(
                AutoTriageAction(
                    issue_id=issue.id,
                    report_code=issue.report_code,
                    outcome="flagged_rejected",
                    reason=spam_reason,
                )
            )
            continue

        # Escalate severity if emergency hazard keywords are present
        if _CRITICAL_KEYWORDS.search(combined) and issue.severity != IssueSeverity.CRITICAL.value:
            issue.severity = IssueSeverity.CRITICAL.value

        # Step A: Verify
        prev_status = issue.status
        issue.status = IssueStatus.VERIFIED.value
        db.add(
            IssueStatusHistory(
                issue_id=issue.id,
                from_status=prev_status,
                to_status=IssueStatus.VERIFIED.value,
                changed_by=_admin.id,
                note="Verified automatically by AI Triage Agent.",
            )
        )

        # Step B: Match Department & Lowest-Load Worker
        slug = issue.category.slug if issue.category else ""
        chosen_dept: Department | None = None
        for kw in _SLUG_TO_DEPT_KEYWORDS.get(slug, []):
            chosen_dept = next((d for d in departments if kw in d.name.lower()), None)
            if chosen_dept:
                break
        if chosen_dept is None and departments:
            chosen_dept = departments[0]

        chosen_worker: Profile | None = None
        if chosen_dept and workers:
            chosen_worker = min(
                workers,
                key=lambda w: (0 if w.department_id == chosen_dept.id else 1, load_map.get(w.id, 0)),
            )
            load_map[chosen_worker.id] = load_map.get(chosen_worker.id, 0) + 1
            issue.department_id = chosen_dept.id
            issue.assigned_worker_id = chosen_worker.id
            issue.status = IssueStatus.ASSIGNED.value

            db.add(
                Assignment(
                    issue_id=issue.id,
                    worker_id=chosen_worker.id,
                    assigned_by=_admin.id,
                    status=AssignmentStatus.PENDING.value,
                    notes=f"Auto-dispatched by AI Agent ({chosen_dept.name}).",
                )
            )
            db.add(
                IssueStatusHistory(
                    issue_id=issue.id,
                    from_status=IssueStatus.VERIFIED.value,
                    to_status=IssueStatus.ASSIGNED.value,
                    changed_by=_admin.id,
                    note=f"AI Agent assigned to {chosen_worker.full_name} ({chosen_dept.name}).",
                )
            )
            create_notification(
                db,
                chosen_worker.id,
                issue.id,
                "assignment_created",
                "New AI-Dispatched Task",
                f"You were assigned {issue.report_code}: {issue.title}.",
            )
            create_notification(
                db,
                issue.reporter_id,
                issue.id,
                "issue_assigned",
                "Report Verified & Assigned",
                f"Your report {issue.report_code} was verified and assigned to {chosen_dept.name}.",
            )

        log_audit(
            db,
            _admin.id,
            "ai_agent.auto_dispatched",
            "issue",
            issue.id,
            {
                "department": chosen_dept.name if chosen_dept else None,
                "worker": chosen_worker.full_name if chosen_worker else None,
            },
        )
        db.add(
            AIDecisionLog(
                issue_id=issue.id,
                organization_id=issue.organization_id,
                action_type="auto_triage",
                recommended_category=slug or None,
                recommended_priority=issue.severity,
                recommended_department_id=chosen_dept.id if chosen_dept else None,
                recommended_worker_id=chosen_worker.id if chosen_worker else None,
                confidence=0.88,
                model_version="civicfix-ml-v1",
                human_decision=HumanDecisionStatus.PENDING.value,
            )
        )
        verified_and_assigned += 1
        actions.append(
            AutoTriageAction(
                issue_id=issue.id,
                report_code=issue.report_code,
                outcome="verified_and_assigned" if chosen_worker else "verified",
                department=chosen_dept.name if chosen_dept else None,
                worker=chosen_worker.full_name if chosen_worker else None,
                reason="Verified & dispatched by AI Agent",
            )
        )

    db.commit()
    return AutoTriageResponse(
        processed=len(batch),
        verified_and_assigned=verified_and_assigned,
        flagged_rejected=flagged_rejected,
        actions=actions,
    )


@router.post("/screen-users", response_model=ScreenUsersResponse)
def screen_users_with_ai(
    payload: ScreenUsersRequest,
    _admin: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> ScreenUsersResponse:
    """Scan citizen and field worker accounts for suspicious/spam/policy risk signals."""
    users = db.query(Profile).filter(Profile.role != UserRole.ADMINISTRATOR.value).all()
    logs = db.query(AuditLog).all()
    rejected_issues = db.query(Issue).filter(Issue.status == IssueStatus.REJECTED.value).all()

    warn_map: dict[UUID, int] = {}
    for l in logs:
        if l.entity_id and l.action == "user.warned":
            warn_map[l.entity_id] = warn_map.get(l.entity_id, 0) + 1

    rejected_map: dict[UUID, int] = {}
    for i in rejected_issues:
        rejected_map[i.reporter_id] = rejected_map.get(i.reporter_id, 0) + 1

    results: list[UserRiskOut] = []
    high_risk_count = 0

    for u in users:
        score = 0
        reasons: list[str] = []
        domain = u.email.split("@")[-1].lower() if "@" in u.email else ""

        if domain in _DISPOSABLE_DOMAINS:
            score += 50
            reasons.append(f"Disposable email domain ({domain})")
        if _SUSPICIOUS_PATTERNS.search(u.full_name):
            score += 60
            reasons.append("Suspicious characters/pattern in display name")
        warns = warn_map.get(u.id, 0)
        if warns > 0:
            score += min(warns * 25, 60)
            reasons.append(f"{warns} prior policy warning(s)")
        rej = rejected_map.get(u.id, 0)
        if rej > 0:
            score += min(rej * 20, 40)
            reasons.append(f"{rej} rejected/spam report(s)")
        if u.role == UserRole.FIELD_WORKER.value and not u.phone:
            score += 15
            reasons.append("Worker has no verified phone number")

        level = "high" if score >= 50 else "medium" if score >= 20 else "low"
        auto_action: str | None = None

        if level == "high":
            high_risk_count += 1
            if payload.auto_enforce and u.is_active:
                u.is_active = False
                auto_action = "auto_banned"
                log_audit(
                    db,
                    _admin.id,
                    "user.banned",
                    "profile",
                    u.id,
                    {"reason": f"AI Security Scan high-risk ({'; '.join(reasons)})"},
                )
                send_email_notification(
                    u.email,
                    "CivicFix: Account Suspended",
                    f"Your account was suspended by CivicFix AI security screening.\nReasons: {'; '.join(reasons)}",
                )

        results.append(
            UserRiskOut(
                user_id=u.id,
                email=u.email,
                full_name=u.full_name,
                role=u.role,
                risk_level=level,
                score=min(score, 100),
                reasons=reasons or ["No risk signals detected"],
                auto_action=auto_action,
            )
        )

    if payload.auto_enforce:
        db.commit()

    results.sort(key=lambda r: -r.score)
    return ScreenUsersResponse(
        scanned=len(users),
        high_risk=high_risk_count,
        flagged_users=results,
    )


class RetrainResponse(BaseModel):
    total_samples: int
    db_samples: int
    baseline_samples: int
    categories_learned: int
    trained_at: str


class AnalyticsInsightsResponse(BaseModel):
    predicted_next_month_reports: int
    top_hotspot_category: str | None = None
    bottleneck_summary: str
    recommendations: list[str]
    model_samples: int
    model_categories: int
    trained_at: str


@router.post("/retrain", response_model=RetrainResponse)
def retrain_classifier(
    _admin: Profile = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> RetrainResponse:
    """Retrain the TF-IDF + MultinomialNB issue classifier using real verified/resolved database reports."""
    global _vectorizer, _classifier

    db_issues = (
        db.query(Issue)
        .options(joinedload(Issue.category))
        .filter(Issue.status != IssueStatus.REJECTED.value)
        .all()
    )
    db_pairs = [
        (f"{i.title} {i.description}", i.category.slug)
        for i in db_issues
        if i.category and i.category.slug
    ]

    combined = list(_TRAINING_SAMPLES) + db_pairs
    texts = [t for t, _ in combined]
    labels = [lbl for _, lbl in combined]

    new_vec = TfidfVectorizer(stop_words="english")
    X = new_vec.fit_transform(texts)
    new_clf = MultinomialNB().fit(X, labels)

    _vectorizer = new_vec
    _classifier = new_clf
    trained_at = datetime.now(timezone.utc).isoformat()
    _model_stats.update(
        {
            "total_samples": len(combined),
            "db_samples": len(db_pairs),
            "categories_learned": len(set(labels)),
            "trained_at": trained_at,
        }
    )

    log_audit(
        db,
        _admin.id,
        "ml.model_retrained",
        "ml_model",
        None,
        {"total_samples": len(combined), "db_samples": len(db_pairs)},
    )
    db.commit()

    return RetrainResponse(
        total_samples=len(combined),
        db_samples=len(db_pairs),
        baseline_samples=len(_TRAINING_SAMPLES),
        categories_learned=len(set(labels)),
        trained_at=trained_at,
    )


@router.get("/analytics-insights", response_model=AnalyticsInsightsResponse)
def get_ai_analytics_insights(
    current_user: Profile = Depends(require_roles(UserRole.ADMINISTRATOR, UserRole.FIELD_WORKER)),
    db: Session = Depends(get_db),
) -> AnalyticsInsightsResponse:
    """Generate predictive monthly volume, hotspot category, and bottleneck insights for Analytics."""
    query = db.query(Issue).options(joinedload(Issue.category), joinedload(Issue.department))
    if current_user.role == UserRole.FIELD_WORKER.value:
        query = query.filter(Issue.assigned_worker_id == current_user.id)
    issues = query.order_by(Issue.created_at.asc()).all()

    month_counts: dict[str, int] = {}
    cat_counts: dict[str, int] = {}
    open_by_cat: dict[str, int] = {}
    for i in issues:
        m = i.created_at.strftime("%Y-%m")
        month_counts[m] = month_counts.get(m, 0) + 1
        cname = i.category.name if i.category else "Uncategorized"
        cat_counts[cname] = cat_counts.get(cname, 0) + 1
        if i.status not in {IssueStatus.RESOLVED.value, IssueStatus.CLOSED.value, IssueStatus.REJECTED.value}:
            open_by_cat[cname] = open_by_cat.get(cname, 0) + 1

    counts_series = [month_counts[m] for m in sorted(month_counts)]
    if len(counts_series) >= 2:
        delta = counts_series[-1] - counts_series[-2]
        predicted = max(0, round(counts_series[-1] + 0.5 * delta))
    elif counts_series:
        predicted = counts_series[-1]
    else:
        predicted = 0

    top_cat = max(cat_counts.items(), key=lambda x: x[1])[0] if cat_counts else None
    bottleneck_cat = max(open_by_cat.items(), key=lambda x: x[1]) if open_by_cat else None

    bottleneck_summary = (
        f"{bottleneck_cat[0]} has the highest open backlog ({bottleneck_cat[1]} active issue(s))."
        if bottleneck_cat
        else "No active backlog bottlenecks detected."
    )

    recommendations: list[str] = []
    if top_cat:
        recommendations.append(
            f"Prioritize crew readiness for {top_cat} — currently the #1 recurring category."
        )
    if predicted > (counts_series[-1] if counts_series else 0):
        recommendations.append(
            f"Forecast projects ~{predicted} reports next month (upward trend); pre-allocate field capacity."
        )
    else:
        recommendations.append(
            f"Forecast projects ~{predicted} reports next month based on historical reporting velocity."
        )
    if int(_model_stats["db_samples"]) == 0 and current_user.role == UserRole.ADMINISTRATOR.value:
        recommendations.append(
            "Click 'Retrain AI Model' to train the classifier on your live database reports."
        )

    return AnalyticsInsightsResponse(
        predicted_next_month_reports=predicted,
        top_hotspot_category=top_cat,
        bottleneck_summary=bottleneck_summary,
        recommendations=recommendations,
        model_samples=int(_model_stats["total_samples"]),
        model_categories=int(_model_stats["categories_learned"]),
        trained_at=str(_model_stats["trained_at"]),
    )


class DraftTextRequest(BaseModel):
    mode: str = Field(..., pattern="^(issue_report|coordination_task|field_note)$")
    title: str | None = None
    draft: str | None = None
    issue_id: UUID | None = None
    department_name: str | None = None


class DraftTextResponse(BaseModel):
    title: str | None = None
    text: str
    source: str


@router.post("/draft-text", response_model=DraftTextResponse)
def draft_text_with_ai(
    payload: DraftTextRequest,
    _user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DraftTextResponse:
    """Use Gemini (with deterministic fallback) to draft or polish civic descriptions and coordination tasks."""
    settings = get_settings()
    issue_ctx = ""
    issue_obj: Issue | None = None
    if payload.issue_id:
        issue_obj = db.query(Issue).filter(Issue.id == payload.issue_id).first()
        if issue_obj:
            issue_ctx = (
                f"Issue Code: {issue_obj.report_code}\n"
                f"Title: {issue_obj.title}\n"
                f"Description: {issue_obj.description}\n"
                f"Address: {issue_obj.address or 'Not specified'}\n"
            )

    draft = (payload.draft or "").strip()
    title_in = (payload.title or "").strip()
    dept_name = (payload.department_name or "Assigned Department").strip()

    if payload.mode == "issue_report":
        prompt = (
            "You are a helpful civic reporting assistant. Turn the citizen's rough notes into a clear, "
            "factual, polite public infrastructure complaint. Fix grammar/typos without inventing facts.\n"
            f"Rough Title: {title_in or 'Not provided'}\n"
            f"Rough Notes: {draft or title_in}\n"
            'Return ONLY valid JSON: {"title": "<concise 6-12 word title>", "text": "<2-3 clear sentences>"}'
        )
    elif payload.mode == "coordination_task":
        prompt = (
            "You are a municipal operations coordinator. Write a clear, concise, typo-free interdepartmental "
            f"work order (1-2 sentences) for the '{dept_name}' team based on the issue below.\n"
            f"{issue_ctx}"
            f"Admin Rough Note: {draft or 'None provided'}\n"
            'Return ONLY valid JSON: {"text": "<1-2 actionable sentences>"}'
        )
    else:
        prompt = (
            "You are a municipal field operations assistant. Rewrite this rough field note into a clear, "
            "professional status update (1-2 sentences).\n"
            f"{issue_ctx}"
            f"Field Note: {draft}\n"
            'Return ONLY valid JSON: {"text": "<1-2 professional sentences>"}'
        )

    if settings.GEMINI_API_KEY:
        try:
            resp = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent",
                params={"key": settings.GEMINI_API_KEY},
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.3, "maxOutputTokens": 250},
                },
                timeout=8.0,
            )
            if resp.status_code == 200:
                raw = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.IGNORECASE | re.DOTALL).strip()
                parsed = json.loads(cleaned)
                text_out = str(parsed.get("text", "")).strip()
                if text_out:
                    return DraftTextResponse(
                        title=str(parsed["title"]).strip() if parsed.get("title") else None,
                        text=text_out,
                        source="gemini",
                    )
        except Exception:
            pass

    # Deterministic fallback when Gemini is unavailable or rate-limited
    if payload.mode == "issue_report":
        base_title = title_in or (draft[:70] if draft else "Civic Infrastructure Issue")
        base_text = draft or title_in or "Public infrastructure issue requiring inspection and repair."
        polished = (
            f"{base_text.rstrip('.')}. This condition poses a safety and accessibility concern for local "
            "residents and commuters and requires municipal inspection and timely repair."
        )
        return DraftTextResponse(title=base_title[0].upper() + base_title[1:], text=polished, source="fallback")

    if payload.mode == "coordination_task":
        issue_ref = issue_obj.title if issue_obj else "the reported infrastructure issue"
        loc_part = f" at {issue_obj.address}" if (issue_obj and issue_obj.address) else ""
        note_part = f" Focus area: {draft}." if draft else ""
        return DraftTextResponse(
            text=f"Inspect and complete {dept_name} support work for {issue_ref}{loc_part} before final closure.{note_part}",
            source="fallback",
        )

    return DraftTextResponse(
        text=(draft.rstrip(".") + ".") if draft else "Site inspected and field work updated.",
        source="fallback",
    )
