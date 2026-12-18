"""Dev-only local authentication handler (used only when Cognito is not deployed)."""

import re
import uuid
from datetime import UTC, datetime
from typing import Any

from breakloop.auth import create_local_dev_token, hash_password, verify_password
from breakloop.config import Settings
from breakloop.repository import LocalJsonRepository
from breakloop.responses import (
    error_response,
    json_response,
    parse_json_body,
    validation_error_response,
)
from pydantic import BaseModel, Field, ValidationError, field_validator

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class LocalAuthRequest(BaseModel):
    """Email and password payload for local dev registration/login."""

    email: str = Field(min_length=5, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(default="", max_length=80)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not EMAIL_PATTERN.match(cleaned):
            raise ValueError("Please enter a valid email address.")
        return cleaned


def handle_local_auth(
    action: str,
    event: dict[str, Any],
    settings: Settings,
    repo: LocalJsonRepository,
) -> dict[str, Any]:
    """Handle local dev /auth/register and /auth/login strictly in dev mode."""
    if settings.environment != "dev" or not settings.local_dev_auth_enabled:
        return error_response(
            403,
            "local_auth_disabled",
            "Local dev auth is disabled outside development mode.",
        )

    payload, parse_err = parse_json_body(event)
    if parse_err or payload is None:
        return parse_err  # type: ignore[return-value]

    try:
        req = LocalAuthRequest.model_validate(payload)
    except ValidationError as exc:
        return validation_error_response(exc)

    if action == "register":
        existing = repo.get_auth_account_by_email(req.email)
        if existing:
            return error_response(
                409,
                "email_already_registered",
                "An account with this email already exists.",
            )
        user_id = f"local-{uuid.uuid4().hex[:12]}"
        account = {
            "user_id": user_id,
            "email": req.email,
            "display_name": req.display_name.strip() or req.email.split("@")[0],
            "password_hash": hash_password(req.password),
            "created_at": datetime.now(UTC).isoformat(),
        }
        repo.put_auth_account(account)
        token = create_local_dev_token(user_id, req.email, settings.local_auth_secret)
        return json_response(
            201,
            {
                "access_token": token,
                "token_type": "Bearer",
                "auth_provider": "local_dev",
                "user": {
                    "user_id": user_id,
                    "email": req.email,
                    "display_name": account["display_name"],
                },
            },
        )

    if action == "login":
        account = repo.get_auth_account_by_email(req.email)
        if not account or not verify_password(req.password, account["password_hash"]):
            return error_response(
                401,
                "invalid_credentials",
                "Invalid email or password.",
            )
        token = create_local_dev_token(
            account["user_id"], account["email"], settings.local_auth_secret
        )
        profile = repo.get_user_profile(account["user_id"])
        return json_response(
            200,
            {
                "access_token": token,
                "token_type": "Bearer",
                "auth_provider": "local_dev",
                "onboarded": bool(profile and profile.get("onboarding_completed")),
                "user": {
                    "user_id": account["user_id"],
                    "email": account["email"],
                    "display_name": account.get("display_name", ""),
                },
            },
        )

    return error_response(404, "not_found", "Unknown auth action.")
