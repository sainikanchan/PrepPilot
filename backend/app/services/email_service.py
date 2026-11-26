"""Outbound email: password-reset delivery via SMTP.

When SMTP_HOST is empty the sender logs that mail is disabled and returns
False (development only — validate_config() requires SMTP in production).
The reset token itself is never logged.
"""

import logging
import smtplib
from email.message import EmailMessage

from ..config import FRONTEND_BASE_URL, SMTP_FROM, SMTP_HOST, SMTP_PORT, SMTP_PASSWORD, SMTP_USER

logger = logging.getLogger(__name__)


def send_password_reset(to_email: str, raw_token: str) -> bool:
    """Send a password-reset link. Returns True when the mail was handed to SMTP."""
    if not SMTP_HOST:
        logger.warning("Password reset requested but SMTP_HOST is not configured; mail not sent")
        return False
    link = f"{FRONTEND_BASE_URL}/reset-password?token={raw_token}"
    msg = EmailMessage()
    msg["From"] = SMTP_FROM
    msg["To"] = to_email
    msg["Subject"] = "Reset your PrepPilot password"
    msg.set_content(
        "Hello,\n\n"
        "Someone requested a password reset for your PrepPilot account.\n"
        "Open the link below to choose a new password (it expires in 30 minutes):\n\n"
        f"{link}\n\n"
        "If you did not request this, you can safely ignore this email.\n\n"
        "- The PrepPilot team\n"
    )
    try:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=10) as server:
            server.ehlo()
            try:
                server.starttls()
                server.ehlo()
            except smtplib.SMTPNotSupportedError:
                pass  # plain SMTP (e.g. local mailhog) does not support STARTTLS
            if SMTP_USER:
                server.login(SMTP_USER, SMTP_PASSWORD)
            server.send_message(msg)
        logger.info("Password reset mail sent to recipient domain only")
        return True
    except Exception:
        # Log the failure category only — never the message body or credentials.
        logger.exception("Failed to send password reset mail")
        return False
