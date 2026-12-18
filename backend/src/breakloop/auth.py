"""Authentication and request authorization helpers for BreakLoop."""

import base64
import binascii
import hashlib
import hmac
import json
import os
import time
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from breakloop.config import Settings
from breakloop.responses import error_response


@dataclass(frozen=True)
class AuthUser:
    """Verified authenticated caller identity."""

    user_id: str
    email: str


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def hash_password(password: str, salt: bytes | None = None) -> str:
    """Hash a user password with PBKDF2-HMAC-SHA256 and a random salt."""
    salt_bytes = salt or os.urandom(16)
    derived = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_bytes, 120_000)
    return f"{_b64url_encode(salt_bytes)}.{_b64url_encode(derived)}"


def verify_password(password: str, encoded_hash: str) -> bool:
    """Verify password against stored salt.hash string in constant time."""
    try:
        salt_b64, digest_b64 = encoded_hash.split(".", 1)
        salt_bytes = _b64url_decode(salt_b64)
        expected = _b64url_decode(digest_b64)
    except (ValueError, binascii.Error):
        return False

    actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_bytes, 120_000)
    return hmac.compare_digest(actual, expected)


def create_local_dev_token(
    user_id: str,
    email: str,
    secret: str,
    ttl_seconds: int = 86400,
) -> str:
    """Issue a signed HS256-like dev session token for local development only."""
    if not secret:
        raise ValueError("LOCAL_AUTH_SECRET must be set to issue local dev tokens.")
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode("utf-8"))
    payload = _b64url_encode(
        json.dumps(
            {
                "sub": user_id,
                "email": email,
                "iat": int(time.time()),
                "exp": int(time.time()) + ttl_seconds,
            }
        ).encode("utf-8")
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64url_encode(sig)}"


def verify_local_dev_token(token: str, secret: str) -> AuthUser | None:
    """Validate a local dev token signature and expiry."""
    if not secret:
        return None
    parts = token.split(".")
    if len(parts) != 3:
        return None
    header_b64, payload_b64, sig_b64 = parts
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = hmac.new(
        secret.encode("utf-8"), signing_input, hashlib.sha256
    ).digest()
    try:
        actual_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(actual_sig, expected_sig):
            return None
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except (ValueError, binascii.Error, json.JSONDecodeError, UnicodeDecodeError):
        return None

    exp = payload.get("exp")
    sub = payload.get("sub")
    if not isinstance(sub, str) or not sub:
        return None
    if not isinstance(exp, int) or exp < int(time.time()):
        return None

    return AuthUser(user_id=sub, email=str(payload.get("email", "")))


def authenticate_event(
    event: Mapping[str, Any],
    settings: Settings,
) -> tuple[AuthUser | None, dict[str, Any] | None]:
    """Extract authenticated user from API Gateway JWT claims or local dev token."""
    request_ctx = event.get("requestContext") or {}
    authorizer = request_ctx.get("authorizer") or {}
    jwt_ctx = authorizer.get("jwt") or {}
    claims = jwt_ctx.get("claims") or authorizer.get("claims") or {}

    sub = claims.get("sub")
    if isinstance(sub, str) and sub.strip():
        return (
            AuthUser(user_id=sub.strip(), email=str(claims.get("email", ""))),
            None,
        )

    if settings.environment == "dev" and settings.local_dev_auth_enabled:
        headers = {
            str(k).lower(): str(v) for k, v in (event.get("headers") or {}).items()
        }
        auth_header = headers.get("authorization", "")
        if auth_header.lower().startswith("bearer "):
            token = auth_header[7:].strip()
            user = verify_local_dev_token(token, settings.local_auth_secret)
            if user is not None:
                return user, None

    return None, error_response(
        401,
        "unauthorized",
        "Authentication is required to access this resource.",
    )
