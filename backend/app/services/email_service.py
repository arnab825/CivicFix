import logging
import smtplib
from email.message import EmailMessage

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_NON_DELIVERABLE_TLDS = (".demo", ".test", ".example", ".local", ".invalid", ".localhost")
_NON_DELIVERABLE_DOMAINS = {"example.com", "example.org", "example.net"}


def send_email_notification(to_email: str, subject: str, body: str) -> bool:
    """Send an email notification via SMTP when configured. Fails gracefully."""
    if not to_email or "@" not in to_email:
        return False
    domain = to_email.rsplit("@", 1)[-1].strip().lower()
    if domain in _NON_DELIVERABLE_DOMAINS or domain.endswith(_NON_DELIVERABLE_TLDS):
        logger.debug("Skipping email to non-deliverable domain: %s", to_email)
        return False

    settings = get_settings()
    if not settings.SMTP_HOST or not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        logger.debug("SMTP not configured; skipping email to %s", to_email)
        return False

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = settings.SMTP_FROM or settings.SMTP_USER
    msg["To"] = to_email
    msg.set_content(body)

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
            server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return True
    except Exception as exc:
        logger.warning("Failed to send email to %s: %s", to_email, exc)
        return False
