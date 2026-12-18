import json
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.models.issue import Issue
from app.models.user import Profile
from app.services.issue_service import log_audit
from app.services.nlp.abuse_detection_service import AbuseDetectionService
from app.services.nlp.spam_detection_service import SpamDetectionService


class ModerationScreeningResult(BaseModel):
    moderation_status: str = "clean"  # clean | flagged
    reason: str | None = None
    confidence: float = Field(default=0.1, ge=0.0, le=1.0)
    flags: list[str] = Field(default_factory=list)
    model_version: str = "civicfix-moderation-v1"


class ModerationReviewService:
    """Combines spam and abuse screening with human-admin moderation decisions."""

    def __init__(
        self,
        spam_service: SpamDetectionService | None = None,
        abuse_service: AbuseDetectionService | None = None,
    ) -> None:
        self.spam_service = spam_service or SpamDetectionService()
        self.abuse_service = abuse_service or AbuseDetectionService()

    def screen_issue(
        self,
        title: str,
        description: str,
        translated_text: str | None = None,
        db: Session | None = None,
        reporter_id: UUID | None = None,
        exclude_issue_id: UUID | None = None,
    ) -> ModerationScreeningResult:
        spam_res = self.spam_service.screen(
            title=title,
            description=description,
            db=db,
            reporter_id=reporter_id,
            exclude_issue_id=exclude_issue_id,
        )
        abuse_res = self.abuse_service.screen(
            title=title,
            description=description,
            translated_text=translated_text,
        )

        all_flags = list(dict.fromkeys([*spam_res.flags, *abuse_res.flags]))
        if not all_flags:
            return ModerationScreeningResult(
                moderation_status="clean",
                reason=None,
                confidence=max(spam_res.confidence, abuse_res.confidence),
                flags=[],
                model_version=f"{spam_res.model_id} | {abuse_res.model_id}"[:128],
            )

        reasons = [r for r in (spam_res.reason, abuse_res.reason) if r]
        return ModerationScreeningResult(
            moderation_status="flagged",
            reason="; ".join(reasons)[:300],
            confidence=round(max(spam_res.confidence, abuse_res.confidence), 3),
            flags=all_flags,
            model_version=f"{spam_res.model_id} | {abuse_res.model_id}"[:128],
        )

    @staticmethod
    def apply_admin_decision(
        db: Session,
        issue: Issue,
        admin: Profile,
        action: str,
        notes: str | None = None,
    ) -> Issue:
        action_map = {
            "mark_legitimate": "approved",
            "confirm_spam": "confirmed_spam",
            "dismiss_flag": "dismissed",
        }
        target_state = action_map.get(action)
        if not target_state:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid moderation action. Expected mark_legitimate, confirm_spam, or dismiss_flag.",
            )

        prev_state = issue.moderation_status
        issue.moderation_status = target_state
        issue.moderation_reviewed_by = admin.id
        issue.moderation_reviewed_at = datetime.now(timezone.utc)
        if notes is not None:
            issue.moderation_notes = notes.strip() or None

        log_audit(
            db,
            admin.id,
            f"issue.moderation_{action}",
            "issue",
            issue.id,
            {
                "from": prev_state,
                "to": target_state,
                "notes": issue.moderation_notes,
                "flags": json.loads(issue.moderation_flags) if issue.moderation_flags else [],
            },
        )
        db.commit()
        db.refresh(issue)
        return issue
