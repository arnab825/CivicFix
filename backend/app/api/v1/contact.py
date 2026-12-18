from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.services.email_service import send_email_notification

router = APIRouter(prefix="/contact", tags=["Contact"])


class ContactRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=254)
    topic: str = Field(default="general", min_length=2, max_length=64)
    message: str = Field(..., min_length=10, max_length=3000)


class ContactResponse(BaseModel):
    delivered: bool
    detail: str


@router.post("", response_model=ContactResponse)
def submit_contact_message(payload: ContactRequest) -> ContactResponse:
    """Send a Contact Us inquiry via configured SMTP credentials."""
    settings = get_settings()
    recipient = settings.SMTP_USER or "support@civicfix.demo"
    subject = f"[CivicFix Contact: {payload.topic}] Message from {payload.name}"
    body = (
        f"Name: {payload.name}\n"
        f"Reply-To Email: {payload.email}\n"
        f"Topic: {payload.topic}\n\n"
        f"Message:\n{payload.message}"
    )
    sent = send_email_notification(to_email=recipient, subject=subject, body=body)
    return ContactResponse(
        delivered=sent,
        detail=(
            "Message sent to CivicFix support."
            if sent
            else "Message received (SMTP not configured on this server)."
        ),
    )
