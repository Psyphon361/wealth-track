"""Outgoing email over stdlib SMTP, or printed to the server log (console backend, local only)."""

import logging
import os
import smtplib
import ssl
from email.message import EmailMessage

from app.config import settings

logger = logging.getLogger(__name__)

SMTP_TIMEOUT = 10
SMTP_SSL_PORT = 465


def is_configured() -> bool:
    """Whether mail (with a link into the web app) can be sent with the current settings."""
    on_vercel = bool(os.environ.get("VERCEL"))
    if not settings.web_base_url:
        return False
    if on_vercel and not settings.web_base_url.startswith("https://"):
        return False
    if settings.email_backend == "console":
        # On Vercel this would write live reset links to the platform logs.
        return not on_vercel
    if settings.email_backend == "smtp":
        return bool(settings.smtp_host and settings.email_from)
    return False


def send(to: str, subject: str, text: str) -> bool:
    """Send a plain-text mail. Never raises; False means nothing was sent."""
    if not is_configured():
        logger.warning("Email not sent: email sending is not configured")
        return False
    try:
        if settings.email_backend == "console":
            # print, not logger.info: no INFO handler is configured, so it would be dropped.
            print(f"--- email ---\nTo: {to}\nSubject: {subject}\n\n{text}\n--- end ---", flush=True)
        else:
            _send_smtp(to, subject, text)
    except Exception as exc:  # a mail failure must not break the request
        # The class name only: SMTP error text can carry the address or message content.
        logger.error("Email sending failed: %s", type(exc).__name__)
        return False
    return True


def _send_smtp(to: str, subject: str, text: str) -> None:
    message = EmailMessage()
    message["From"] = settings.email_from
    message["To"] = to
    message["Subject"] = subject
    message.set_content(text)

    context = ssl.create_default_context()
    host, port = settings.smtp_host, settings.smtp_port
    if port == SMTP_SSL_PORT:
        connection = smtplib.SMTP_SSL(host, port, timeout=SMTP_TIMEOUT, context=context)
    else:
        connection = smtplib.SMTP(host, port, timeout=SMTP_TIMEOUT)
    with connection as smtp:
        if port != SMTP_SSL_PORT:
            smtp.starttls(context=context)
        if settings.smtp_user and settings.smtp_password:
            smtp.login(settings.smtp_user, settings.smtp_password)
        smtp.send_message(message)
