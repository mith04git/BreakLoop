"""API Gateway HTTP response helpers."""

import json
from typing import Any, Mapping, Optional


DEFAULT_HEADERS = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
}


def json_response(
    status_code: int,
    payload: Mapping[str, Any],
    extra_headers: Optional[Mapping[str, str]] = None,
) -> dict[str, Any]:
    """Build a consistent AWS Lambda Proxy / API Gateway HTTP API response."""
    headers = dict(DEFAULT_HEADERS)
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
    details: Optional[Any] = None,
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
