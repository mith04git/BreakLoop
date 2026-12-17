"""Health-check Lambda handler for BreakLoop API Gateway."""

from datetime import datetime, timezone
from typing import Any

from breakloop import __version__
from breakloop.config import Settings
from breakloop.health_safety import NON_CLINICAL_NOTICE
from breakloop.responses import json_response


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Return service readiness metadata without accessing external AWS state."""
    settings = Settings.from_env()
    return json_response(
        200,
        {
            "service": "breakloop-api",
            "status": "ok",
            "version": __version__,
            "environment": settings.environment,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "notice": NON_CLINICAL_NOTICE,
        },
    )
