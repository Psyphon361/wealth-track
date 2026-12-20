"""Email settings, the configured check, SMTP and console sending, and the reset bodies."""

import logging
import smtplib
import ssl

import pytest
from pydantic import ValidationError

from app.config import Settings, settings
from app.schemas.password_reset import ForgotPasswordIn, ResetPasswordIn
from app.services import email

BODY = "Reset here: https://app.example/reset-password#token=secret-token"
SECRET = "smtp-secret-password"
ENV_VARS = (
    "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD",
    "EMAIL_FROM", "WEB_BASE_URL", "EMAIL_BACKEND", "VERCEL",
)  # fmt: skip


class FakeSMTP:
    calls: list[tuple] = []
    fail_at: str | None = None

    def __init__(self, host, port, timeout=None, context=None):
        self._step("connect", type(self).__name__, host, port, timeout, context)

    def _step(self, name, *args):
        FakeSMTP.calls.append((name, *args))
        if FakeSMTP.fail_at == name:
            raise smtplib.SMTPException(f"boom {BODY} {SECRET}")

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def starttls(self, context=None):
        self._step("starttls", context)

    def login(self, user, password):
        self._step("login", user, password)

    def send_message(self, message):
        self._step("send", message)


class FakeSMTPSSL(FakeSMTP):
    pass


@pytest.fixture(autouse=True)
def configured(monkeypatch):
    for name in ENV_VARS:
        monkeypatch.delenv(name, raising=False)
    values = {
        "email_backend": "smtp",
        "smtp_host": "smtp.example.com",
        "smtp_port": 587,
        "smtp_user": "mailer",
        "smtp_password": SECRET,
        "email_from": "Wealth <no-reply@example.com>",
        "web_base_url": "https://app.example",
    }
    for name, value in values.items():
        monkeypatch.setattr(settings, name, value)
    FakeSMTP.calls = []
    FakeSMTP.fail_at = None
    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(smtplib, "SMTP_SSL", FakeSMTPSSL)


def steps() -> list[str]:
    return [call[0] for call in FakeSMTP.calls]


def send() -> bool:
    return email.send("probe@example.com", "Subject line", BODY)


# --- settings -------------------------------------------------------------------------------------


def test_empty_env_values_are_unset_and_do_not_crash(monkeypatch):
    for name in ENV_VARS:
        monkeypatch.setenv(name, "")
    loaded = Settings(_env_file=None)
    assert loaded.smtp_port == 587
    assert loaded.email_backend == "smtp"
    assert [loaded.smtp_host, loaded.smtp_user, loaded.smtp_password] == [None, None, None]
    assert [loaded.email_from, loaded.web_base_url] == [None, None]


def test_settings_read_the_env(monkeypatch):
    monkeypatch.setenv("SMTP_PORT", "465")
    monkeypatch.setenv("EMAIL_BACKEND", " Console ")
    loaded = Settings(_env_file=None)
    assert (loaded.smtp_port, loaded.email_backend) == (465, "console")


# --- configured -----------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("changes", "vercel", "expected"),
    [
        ({}, False, True),
        ({}, True, True),
        ({"web_base_url": None}, False, False),
        ({"smtp_host": None}, False, False),
        ({"email_from": None}, False, False),
        ({"smtp_user": None, "smtp_password": None}, False, True),
        ({"web_base_url": "http://localhost:3000"}, False, True),
        ({"web_base_url": "http://app.example"}, True, False),
        ({"email_backend": "console", "smtp_host": None, "email_from": None}, False, True),
        ({"email_backend": "console", "web_base_url": None}, False, False),
        ({"email_backend": "console"}, True, False),
        ({"email_backend": "carrier-pigeon"}, False, False),
    ],
)
def test_is_configured(monkeypatch, changes, vercel, expected):
    for name, value in changes.items():
        monkeypatch.setattr(settings, name, value)
    if vercel:
        monkeypatch.setenv("VERCEL", "1")
    assert email.is_configured() is expected


# --- sending --------------------------------------------------------------------------------------


def assert_verifying(context):
    assert context.check_hostname is True
    assert context.verify_mode == ssl.CERT_REQUIRED


def test_port_587_uses_starttls_then_login():
    assert send() is True
    assert steps() == ["connect", "starttls", "login", "send"]
    _, kind, host, port, timeout, _ = FakeSMTP.calls[0]
    assert (kind, host, port, timeout) == ("FakeSMTP", "smtp.example.com", 587, 10)
    assert_verifying(FakeSMTP.calls[1][1])
    assert FakeSMTP.calls[2][1:] == ("mailer", SECRET)
    message = FakeSMTP.calls[3][1]
    assert message["To"] == "probe@example.com"
    assert message["From"] == "Wealth <no-reply@example.com>"
    assert message["Subject"] == "Subject line"
    assert message.get_content().strip() == BODY


def test_port_465_uses_ssl_without_starttls(monkeypatch):
    monkeypatch.setattr(settings, "smtp_port", 465)
    assert send() is True
    assert steps() == ["connect", "login", "send"]
    _, kind, _, port, timeout, context = FakeSMTP.calls[0]
    assert (kind, port, timeout) == ("FakeSMTPSSL", 465, 10)
    assert_verifying(context)


@pytest.mark.parametrize("missing", ["smtp_user", "smtp_password"])
def test_no_login_without_both_credentials(monkeypatch, missing):
    monkeypatch.setattr(settings, missing, None)
    assert send() is True
    assert steps() == ["connect", "starttls", "send"]


@pytest.mark.parametrize("stage", ["connect", "starttls", "login", "send"])
def test_smtp_errors_are_swallowed_and_not_leaked(caplog, stage):
    FakeSMTP.fail_at = stage
    assert send() is False
    assert "SMTPException" in caplog.text
    assert "secret-token" not in caplog.text
    assert SECRET not in caplog.text


def test_bad_header_is_swallowed():
    assert email.send("probe@example.com\nBcc: other@example.com", "Subject", BODY) is False
    assert FakeSMTP.calls == []


def test_console_prints_the_mail(monkeypatch, capsys):
    monkeypatch.setattr(settings, "email_backend", "console")
    assert send() is True
    out = capsys.readouterr().out
    assert "probe@example.com" in out and "Subject line" in out and BODY in out
    assert FakeSMTP.calls == []


def test_console_on_vercel_prints_nothing(monkeypatch, capsys, caplog):
    monkeypatch.setattr(settings, "email_backend", "console")
    monkeypatch.setenv("VERCEL", "1")
    with caplog.at_level(logging.DEBUG):
        assert send() is False
    assert "secret-token" not in capsys.readouterr().out + caplog.text


# --- request bodies -------------------------------------------------------------------------------


def error_of(model, **data) -> str:
    with pytest.raises(ValidationError) as caught:
        model(**data)
    return caught.value.errors()[0]["msg"]


def test_bodies_normalise_and_accept():
    assert ForgotPasswordIn(email=" Probe@Example.com ").email == "probe@example.com"
    assert ResetPasswordIn(token="t", password="x" * 10).password == "x" * 10


def test_bodies_use_the_signup_wording():
    assert error_of(ForgotPasswordIn, email="nope") == "Enter a valid email address"
    assert error_of(ResetPasswordIn, token="t", password="x" * 9) == (
        "Password must be at least 10 characters"
    )
    assert error_of(ResetPasswordIn, token="t", password="x" * 129) == (
        "Password must be at most 128 characters"
    )
    assert error_of(ResetPasswordIn, token="", password="x" * 10) == "Required"
