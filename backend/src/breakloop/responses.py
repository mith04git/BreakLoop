"""API Gateway HTTP response and request-parsing helpers."""

import json
import os
from collections.abc import Mapping
from typing import Any

from pydantic import ValidationError


def _cors_headers() -> dict[str, str]:
    return {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": os.getenv("CORS_ALLOW_ORIGIN", "*"),
        "Access-Control-Allow-Headers": "Authorization,Content-Type",
        "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    }


def json_response(
    status_code: int,
    payload: Mapping[str, Any],
    extra_headers: Mapping[str, str] | None = None,
) -> dict[str, Any]:
    """Build a consistent AWS Lambda Proxy / API Gateway HTTP API response."""
    headers = _cors_headers()
    if extra_headers:
        headers.update(extra_headers)

    return {
        "statusCode": status_code,
        "headers": headers,
        "body": json.dumps(payload, default=str),
    }


def error_response(
    status_code: int,
    code: str,
    message: str,
    details: Any | None = None,
) -> dict[str, Any]:
    """Build a structured error response without leaking internal stack traces."""
    body: dict[str, Any] = {
        "error": {
            "code": code,
            "message": message,
        }
    }
    if details is not None:
        body["error"]["details"] = details
    return json_response(status_code, body)


def validation_error_response(exc: ValidationError) -> dict[str, Any]:
    """Convert a Pydantic ValidationError into a clean 422 response."""
    details = [
        {
            "field": ".".join(str(part) for part in err["loc"]),
            "message": err["msg"],
        }
        for err in exc.errors()
    ]
    return error_response(
        422,
        "validation_error",
        "Request payload failed validation.",
        details=details,
    )


def parse_json_body(event: Mapping[str, Any]) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """Safely parse JSON body from an API Gateway Lambda event."""
    raw_body = event.get("body")
    if raw_body is None or raw_body == "":
        return None, error_response(400, "empty_body", "Request body is required.")

    if isinstance(raw_body, dict):
        return raw_body, None

    try:
        parsed = json.loads(raw_body)
    except json.JSONDecodeError:
        return None, error_response(400, "invalid_json", "Request body must be valid JSON.")

    if not isinstance(parsed, dict):
        return None, error_response(
            400, "invalid_json_object", "Request body must be a JSON object."
        )
    return parsed, None


def get_http_method(event: Mapping[str, Any]) -> str:
    """Extract HTTP method across API Gateway HTTP API v2 and REST v1 events."""
    request_ctx = event.get("requestContext") or {}
    http_ctx = request_ctx.get("http") or {}
    method = http_ctx.get("method") or event.get("httpMethod") or "GET"
    return str(method).upper()
