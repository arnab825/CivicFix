import json
import logging
import re
from typing import Literal

import httpx
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.models.issue import Issue, IssueCategory
from app.models.user import Profile
from app.services.nlp.classification_service import IssueClassificationService
from app.services.nlp.embedding_service import MultilingualEmbeddingService
from app.services.nlp.language_detection_service import LanguageDetectionService

logger = logging.getLogger("civicfix.nlp.chatbot")

_REPORT_CODE_RE = re.compile(r"\bCF-\d{4}-[A-Z0-9]{4,8}\b", re.IGNORECASE)

# Multilingual intent prototypes for Hugging Face semantic matching
_INTENT_PROTOTYPES: dict[str, list[str]] = {
    "how_to_report": [
        "How do I submit or file a new civic complaint and upload photos?",
        "নতুন নাগরিক সমস্যা বা রাস্তার গর্ত কীভাবে রিপোর্ট করব এবং কী কী লাগবে?",
        "नई नागरिक शिकायत कैसे दर्ज करें और फोटो कैसे अपलोड करें?",
    ],
    "check_status": [
        "Check the current progress and status of my submitted report",
        "আমার জমা দেওয়া রিপোর্টের বর্তমান অবস্থা ও স্ট্যাটাস দেখুন",
        "मेरी दर्ज की गई रिपोर्ट की वर्तमान स्थिति और अपडेट बताएं",
    ],
    "categories": [
        "What types of civic problems and issue categories does CivicFix support?",
        "CivicFix-এ কী কী ধরনের সমস্যা বা বিভাগ রিপোর্ট করা যায়?",
        "CivicFix में कौन-कौन सी समस्या श्रेणियां उपलब्ध हैं?",
    ],
    "draft_report": [
        "There is a pothole or broken streetlight or garbage pile near my street and I want to report it",
        "আমাদের এলাকায় রাস্তায় গর্ত বা লাইট নষ্ট বা ময়লা জমে আছে রিপোর্ট করতে চাই",
        "मेरे इलाके में सड़क टूटी है या स्ट्रीटलाइट खराब है मुझे शिकायत दर्ज करनी है",
    ],
}


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=2000)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    preferred_language: Literal["auto", "en", "bn", "hi"] = "auto"
    history: list[ChatTurn] = Field(default_factory=list, max_length=12)


class ChatActionLink(BaseModel):
    label: str
    path: str


class VerifiedReportSnapshot(BaseModel):
    report_code: str
    title: str
    status: str
    severity: str
    category_name: str | None = None
    updated_at: str


class ReportDraft(BaseModel):
    title: str
    description: str
    suggested_category_slug: str
    suggested_category_name: str
    clarification_question: str | None = None


class ChatResponse(BaseModel):
    reply: str
    detected_language: str
    language_name: str
    is_code_switched: bool = False
    intent: str
    intent_source: str = "keyword"
    provider: str
    model_id: str | None = None
    links: list[ChatActionLink] = Field(default_factory=list)
    verified_reports: list[VerifiedReportSnapshot] = Field(default_factory=list)
    report_draft: ReportDraft | None = None
    disclaimer: str


_DISCLAIMERS = {
    "en": "AI-generated civic guidance. Report statuses shown in cards are verified from CivicFix records.",
    "bn": "এটি AI-ভিত্তিক সহায়তা। রিপোর্ট কার্ডে দেখানো স্ট্যাটাস CivicFix ডেটাবেস থেকে যাচাইকৃত।",
    "hi": "यह AI-आधारित सहायता है। रिपोर्ट कार्ड में दिखाया गया स्टेटस CivicFix रिकॉर्ड से सत्यापित है।",
}

_FALLBACK_REPLIES: dict[str, dict[str, str]] = {
    "en": {
        "how_to_report": (
            "To report a civic issue on CivicFix: 1) Open Report Issue, 2) Enter a clear title and description "
            "(in English, Bengali, or Hindi) and pick a category, 3) Pin the exact location on the map, and "
            "4) Attach optional photos and submit."
        ),
        "categories": "CivicFix currently supports these active issue categories: {categories}.",
        "check_status_unauth": (
            "Please sign in first so I can securely look up your submitted reports. "
            "You can also track a report using the Track Report page."
        ),
        "check_status_found": "I found {count} verified report(s) belonging to your account:",
        "check_status_none": (
            "I could not find any matching report belonging to your account. "
            "For privacy, I can only access reports that you submitted."
        ),
        "draft_report": (
            "I prepared a draft report under '{category}' from your description. "
            "Please review the draft below and open the Report Issue page to pin the exact location and submit."
        ),
        "general": (
            "I can help you report civic issues, explain CivicFix categories, guide you through map pinning, "
            "or check the verified status of your own submitted reports."
        ),
    },
    "bn": {
        "how_to_report": (
            "CivicFix-এ সমস্যা জানাতে: ১) Report Issue পেজে যান, ২) বাংলা, ইংরেজি বা হিন্দিতে শিরোনাম ও বিবরণ লিখুন "
            "এবং বিভাগ নির্বাচন করুন, ৩) ম্যাপে সঠিক স্থান পিন করুন, এবং ৪) প্রয়োজনে ছবি যুক্ত করে সাবমিট করুন।"
        ),
        "categories": "CivicFix-এ বর্তমানে এই বিভাগগুলো রয়েছে: {categories}।",
        "check_status_unauth": (
            "আপনার রিপোর্টের স্ট্যাটাস দেখতে অনুগ্রহ করে আগে সাইন ইন করুন। নিরাপত্তার জন্য লগইন ছাড়া রিপোর্ট দেখা যায় না।"
        ),
        "check_status_found": "আপনার অ্যাকাউন্টের {count}টি যাচাইকৃত রিপোর্ট পাওয়া গেছে:",
        "check_status_none": (
            "আপনার অ্যাকাউন্টে এই কোড বা বিবরণের কোনো রিপোর্ট পাওয়া যায়নি। গোপনীয়তার কারণে কেবল আপনার নিজের রিপোর্টই দেখা যায়।"
        ),
        "draft_report": (
            "আপনার বিবরণ অনুযায়ী '{category}' বিভাগে একটি খসড়া রিপোর্ট তৈরি করা হয়েছে। "
            "অনুগ্রহ করে নিচের খসড়াটি যাচাই করে Report Issue পেজে গিয়ে সঠিক স্থান পিন করুন এবং সাবমিট করুন।"
        ),
        "general": (
            "আমি আপনাকে নতুন নাগরিক সমস্যা রিপোর্ট করতে, বিভাগ বুঝতে, ম্যাপে অবস্থান নির্বাচন করতে এবং আপনার নিজের রিপোর্টের স্ট্যাটাস জানতে সাহায্য করতে পারি।"
        ),
    },
    "hi": {
        "how_to_report": (
            "CivicFix पर समस्या दर्ज करने के लिए: 1) Report Issue पेज खोलें, 2) हिंदी, अंग्रेजी या बंगाली में शीर्षक और विवरण लिखें "
            "तथा श्रेणी चुनें, 3) मानचित्र पर सटीक स्थान पिन करें, और 4) फोटो जोड़कर सबमिट करें।"
        ),
        "categories": "CivicFix में वर्तमान में ये श्रेणियां उपलब्ध हैं: {categories}।",
        "check_status_unauth": (
            "अपनी रिपोर्ट का स्टेटस देखने के लिए कृपया पहले साइन इन करें। सुरक्षा के लिए केवल लॉग-इन उपयोगकर्ता ही अपनी रिपोर्ट देख सकते हैं।"
        ),
        "check_status_found": "आपके खाते की {count} सत्यापित रिपोर्ट मिलीं:",
        "check_status_none": (
            "आपके खाते में इस कोड से जुड़ी कोई रिपोर्ट नहीं मिली। गोपनीयता के कारण मैं केवल आपकी अपनी रिपोर्ट ही देख सकता हूँ।"
        ),
        "draft_report": (
            "आपके विवरण के आधार पर '{category}' श्रेणी में एक ड्राफ्ट रिपोर्ट तैयार की गई है। "
            "कृपया नीचे दिए गए ड्राफ्ट की समीक्षा करें और Report Issue पेज पर जाकर सटीक लोकेशन पिन करके सबमिट करें।"
        ),
        "general": (
            "मैं आपको नागरिक समस्या की रिपोर्ट दर्ज करने, श्रेणियां समझने, लोकेशन पिन करने और आपकी अपनी रिपोर्ट का सत्यापित स्टेटस देखने में मदद कर सकता हूँ।"
        ),
    },
}


class CivicChatbotService:
    """Multilingual CivicFix citizen assistant with HF semantic intent matching and strict ownership checks."""

    _prototype_cache: dict[str, list[list[float]]] | None = None

    def __init__(
        self,
        lang_service: LanguageDetectionService | None = None,
        embedding_service: MultilingualEmbeddingService | None = None,
        classification_service: IssueClassificationService | None = None,
    ) -> None:
        self.lang_service = lang_service or LanguageDetectionService()
        self.embedding_service = embedding_service or MultilingualEmbeddingService()
        self.classification_service = classification_service or IssueClassificationService()

    def respond(
        self,
        db: Session,
        payload: ChatRequest,
        current_user: Profile | None,
    ) -> ChatResponse:
        lang_res = self.lang_service.detect(
            payload.message,
            preferred_language=payload.preferred_language,
        )
        lang = lang_res.detected_language if lang_res.detected_language in {"en", "bn", "hi"} else "en"

        intent, intent_source = self._detect_intent(payload.message, payload.history)
        links: list[ChatActionLink] = []
        verified_reports: list[VerifiedReportSnapshot] = []
        report_draft: ReportDraft | None = None
        factual_context = ""

        if intent == "check_status":
            if current_user is None:
                reply = _FALLBACK_REPLIES[lang]["check_status_unauth"]
                links = [ChatActionLink(label="Sign In", path="/login")]
                return ChatResponse(
                    reply=reply,
                    detected_language=lang,
                    language_name=lang_res.language_name,
                    is_code_switched=lang_res.is_code_switched,
                    intent=intent,
                    provider="deterministic_auth_guard",
                    links=links,
                    verified_reports=[],
                    disclaimer=_DISCLAIMERS[lang],
                )

            code_match = _REPORT_CODE_RE.search(payload.message)
            q = (
                db.query(Issue)
                .options(joinedload(Issue.category))
                .filter(Issue.reporter_id == current_user.id)
            )
            if code_match:
                q = q.filter(Issue.report_code == code_match.group(0).upper())
            own_issues = q.order_by(Issue.created_at.desc()).limit(3).all()

            verified_reports = [
                VerifiedReportSnapshot(
                    report_code=i.report_code,
                    title=i.title,
                    status=i.status,
                    severity=i.severity,
                    category_name=i.category.name if i.category else None,
                    updated_at=i.updated_at.isoformat(),
                )
                for i in own_issues
            ]
            links = [
                ChatActionLink(label="Track My Reports", path="/track"),
                ChatActionLink(label="Citizen Dashboard", path="/dashboard"),
            ]
            if not verified_reports:
                reply = _FALLBACK_REPLIES[lang]["check_status_none"]
                return ChatResponse(
                    reply=reply,
                    detected_language=lang,
                    language_name=lang_res.language_name,
                    is_code_switched=lang_res.is_code_switched,
                    intent=intent,
                    provider="deterministic_db",
                    links=links,
                    verified_reports=[],
                    disclaimer=_DISCLAIMERS[lang],
                )
            factual_context = json.dumps([r.model_dump() for r in verified_reports])

        elif intent == "how_to_report":
            links = [
                ChatActionLink(label="Report an Issue", path="/report"),
                ChatActionLink(label="Explore Map", path="/explore"),
            ]
        elif intent == "categories":
            cats = [
                c.name
                for c in db.query(IssueCategory).filter(IssueCategory.is_active.is_(True)).all()
            ]
            factual_context = ", ".join(cats)
            links = [ChatActionLink(label="Report an Issue", path="/report")]
        elif intent == "draft_report":
            active_cats = db.query(IssueCategory).filter(IssueCategory.is_active.is_(True)).all()
            slug_to_name = {c.slug: c.name for c in active_cats}
            valid_slugs = set(slug_to_name.keys()) or None
            cls_res = self.classification_service.classify(payload.message, valid_slugs=valid_slugs)
            cat_slug = cls_res.predicted_slug
            cat_name = slug_to_name.get(cat_slug, cat_slug.replace("-", " ").title())
            cleaned_desc = payload.message.strip()
            draft_title = (
                cleaned_desc[:77].rstrip() + "..."
                if len(cleaned_desc) > 80
                else cleaned_desc
            )
            clarification = {
                "en": "Please confirm the exact street/landmark on the map before submitting.",
                "bn": "সাবমিট করার আগে অনুগ্রহ করে ম্যাপে সঠিক রাস্তা বা ল্যান্ডমার্ক নিশ্চিত করুন।",
                "hi": "सबमिट करने से पहले कृपया मानचित्र पर सटीक सड़क या लैंडमार्क की पुष्टि करें।",
            }[lang]
            report_draft = ReportDraft(
                title=draft_title,
                description=cleaned_desc,
                suggested_category_slug=cat_slug,
                suggested_category_name=cat_name,
                clarification_question=clarification,
            )
            factual_context = json.dumps(report_draft.model_dump())
            links = [ChatActionLink(label="Open Draft in Report Form", path="/report")]
        else:
            links = [
                ChatActionLink(label="Report an Issue", path="/report"),
                ChatActionLink(label="Track Reports", path="/track"),
                ChatActionLink(label="Explore Issues", path="/explore"),
            ]

        # Try Gemini conversational synthesis when configured (grounded in factual_context only)
        llm_reply = self._generate_llm_reply(
            message=payload.message,
            history=payload.history,
            target_lang=lang,
            intent=intent,
            factual_context=factual_context,
        )
        if llm_reply:
            return ChatResponse(
                reply=llm_reply,
                detected_language=lang,
                language_name=lang_res.language_name,
                is_code_switched=lang_res.is_code_switched,
                intent=intent,
                intent_source=intent_source,
                provider="gemini_multilingual",
                model_id=get_settings().GEMINI_MODEL,
                links=links,
                verified_reports=verified_reports,
                report_draft=report_draft,
                disclaimer=_DISCLAIMERS[lang],
            )

        # Deterministic multilingual fallback
        if intent == "check_status":
            reply = _FALLBACK_REPLIES[lang]["check_status_found"].format(count=len(verified_reports))
        elif intent == "categories":
            reply = _FALLBACK_REPLIES[lang]["categories"].format(
                categories=factual_context or "Road Damage, Garbage, Streetlight, Water Leakage, Drainage"
            )
        elif intent == "draft_report" and report_draft is not None:
            reply = _FALLBACK_REPLIES[lang]["draft_report"].format(
                category=report_draft.suggested_category_name
            )
        elif intent == "how_to_report":
            reply = _FALLBACK_REPLIES[lang]["how_to_report"]
        else:
            reply = _FALLBACK_REPLIES[lang]["general"]

        return ChatResponse(
            reply=reply,
            detected_language=lang,
            language_name=lang_res.language_name,
            is_code_switched=lang_res.is_code_switched,
            intent=intent,
            intent_source=intent_source,
            provider=(
                "hf_semantic_intent"
                if intent_source == "hf_semantic"
                else "deterministic_fallback"
            ),
            model_id=(
                get_settings().HF_EMBEDDING_MODEL
                if intent_source == "hf_semantic" or CivicChatbotService._prototype_cache is not None
                else None
            ),
            links=links,
            verified_reports=verified_reports,
            report_draft=report_draft,
            disclaimer=_DISCLAIMERS[lang],
        )

    def _detect_intent(self, message: str, history: list[ChatTurn]) -> tuple[str, str]:
        text = message.lower()
        is_how_to_question = any(
            k in text
            for k in (
                "how to report", "how do i report", "how can i report", "what is needed",
                "required to report", "pin location", "upload photo",
                "কীভাবে", "ki ki lagbe", "ki ki laagbe", "ki lagbe",
                "कैसे", "kya chahiye",
            )
        )
        if is_how_to_question:
            return "how_to_report", "keyword"

        if _REPORT_CODE_RE.search(message) or any(
            k in text
            for k in (
                "status", "track", "my report", "my issue", "update", "progress",
                "স্ট্যাটাস", "অবস্থা", "খবর", "রিপোর্টের",
                "स्टेटस", "स्थिति", "मेरी रिपोर्ट", "कहां तक",
            )
        ):
            return "check_status", "keyword"

        if any(
            k in text
            for k in (
                "category", "categories", "types of issue", "what can i report",
                "বিভাগ", "ধরন", "ক্যাটাগরি",
                "श्रेणी", "श्रेणियां", "किस तरह",
            )
        ):
            return "categories", "keyword"

        if any(
            k in text
            for k in (
                "want to report", "need to report", "report a ", "pothole", "streetlight",
                "garbage", "trash", "water leak", "pipe burst", "drain", "sewer", "waterlogging",
                "গর্ত", "বাতি", "ময়লা", "আবর্জনা", "পাইপ", "নর্দমা", "রিপোর্ট করতে চাই",
                "गड्ढा", "स्ट्रीटलाइट", "कचरा", "पानी", "नाली", "शिकायत करनी है", "सड़क टूटी",
            )
        ):
            return "draft_report", "keyword"

        if any(
            k in text
            for k in (
                "file a complaint", "submit", "জানাতে", "সাবমিট", "রিপোর্ট করব", "दर्ज", "सबमिट",
            )
        ):
            return "how_to_report", "keyword"

        # Follow-up context inheritance
        if history and len(text.split()) <= 5:
            last_user = next((h.content.lower() for h in reversed(history) if h.role == "user"), "")
            if "status" in last_user or "cf-" in last_user:
                return "check_status", "context"

        # Hugging Face multilingual semantic intent matching (paraphrase-multilingual-MiniLM-L12-v2)
        if CivicChatbotService._prototype_cache is None:
            CivicChatbotService._prototype_cache = {
                intent_key: [self.embedding_service.embed(p).vector for p in prompts]
                for intent_key, prompts in _INTENT_PROTOTYPES.items()
            }
        query_vec = self.embedding_service.embed(message).vector
        best_intent = "general"
        best_sim = 0.0
        for intent_key, proto_vecs in CivicChatbotService._prototype_cache.items():
            for pvec in proto_vecs:
                sim = self.embedding_service.cosine_similarity(query_vec, pvec)
                if sim > best_sim:
                    best_sim = sim
                    best_intent = intent_key
        if best_sim >= 0.48:
            return best_intent, "hf_semantic"

        return "general", "keyword"

    @staticmethod
    def _generate_llm_reply(
        message: str,
        history: list[ChatTurn],
        target_lang: str,
        intent: str,
        factual_context: str,
    ) -> str | None:
        settings = get_settings()
        if not settings.GEMINI_API_KEY or settings.GEMINI_API_KEY.startswith("your-"):
            return None

        lang_label = {"en": "English", "bn": "Bengali", "hi": "Hindi"}.get(target_lang, "English")
        recent_history = "\n".join(f"{t.role}: {t.content}" for t in history[-4:])
        prompt = (
            f"You are CivicFix's helpful citizen assistant. Respond concisely in {lang_label}.\n"
            f"Rules: Never invent report statuses or IDs. You cannot modify issues or admin records. "
            f"Only state report facts present in VERIFIED_DATA.\n"
            f"Intent: {intent}\n"
            f"VERIFIED_DATA: {factual_context or 'None'}\n"
            f"Recent conversation:\n{recent_history}\n"
            f"Citizen message: {message[:800]}"
        )
        try:
            resp = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent",
                params={"key": settings.GEMINI_API_KEY},
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=settings.HF_TIMEOUT_SECONDS,
            )
            if resp.status_code == 200:
                text = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                return text or None
            print(
                f"  \033[33m[AI Gemini]\033[0m model={settings.GEMINI_MODEL} status={resp.status_code} -> using fallback",
                flush=True,
            )
        except Exception as exc:
            logger.debug("Chatbot Gemini call failed, using deterministic fallback: %s", exc)
        return None
