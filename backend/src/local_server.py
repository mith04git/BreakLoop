"""Lightweight local HTTP dev server routing /api/v1/* to BreakLoop Lambda handlers."""

import os
import secrets
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

SRC_DIR = Path(__file__).resolve().parent
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

# Configure explicit local dev environment before importing handler settings.
os.environ.setdefault("ENVIRONMENT", "dev")
os.environ.setdefault("LOCAL_DEV_AUTH_ENABLED", "true")
os.environ.setdefault("USE_LOCAL_JSON_STORE", "true")
os.environ.setdefault(
    "LOCAL_AUTH_SECRET",
    os.getenv("LOCAL_AUTH_SECRET") or secrets.token_hex(32),
)
os.environ.setdefault(
    "LOCAL_STORE_PATH",
    str(SRC_DIR.parent / ".local_data" / "breakloop_dev.json"),
)

from breakloop.config import Settings
from breakloop.repository import LocalJsonRepository
from breakloop.responses import error_response, json_response
from handlers.checkins import lambda_handler as checkins_handler
from handlers.craving_analytics import lambda_handler as craving_analytics_handler
from handlers.craving_sessions import lambda_handler as craving_sessions_handler
from handlers.dashboard import lambda_handler as dashboard_handler
from handlers.festive_shield import lambda_handler as festive_shield_handler
from handlers.health import lambda_handler as health_handler
from handlers.intervention_attempts import (
    lambda_handler as intervention_attempts_handler,
)
from handlers.local_auth import handle_local_auth
from handlers.onboarding import lambda_handler as onboarding_handler
from handlers.quit_plan import lambda_handler as quit_plan_handler
from handlers.recommendations import lambda_handler as recommendations_handler
from handlers.settings import lambda_handler as settings_handler
from handlers.support_circle import lambda_handler as support_circle_handler
from handlers.support_partner import lambda_handler as support_partner_handler
from handlers.vulnerability import lambda_handler as vulnerability_handler
from handlers.wearables import lambda_handler as wearables_handler


class LocalApiHandler(BaseHTTPRequestHandler):
    """Translate HTTP requests into API Gateway Lambda Proxy v2 events."""

    def _dispatch(self, method: str) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        if method == "OPTIONS":
            resp = json_response(204, {})
            self._send_lambda_response(resp)
            return

        content_length = int(self.headers.get("Content-Length", "0") or 0)
        body = (
            self.rfile.read(content_length).decode("utf-8")
            if content_length > 0
            else None
        )
        query_params = {k: v[0] for k, v in parse_qs(parsed.query).items() if v}
        event: dict[str, Any] = {
            "rawPath": path,
            "headers": dict(self.headers.items()),
            "queryStringParameters": query_params,
            "requestContext": {"http": {"method": method, "path": path}},
            "body": body,
        }

        settings = Settings.from_env()
        repo = LocalJsonRepository(settings.local_store_path)

        if path == "/api/v1/health" and method == "GET":
            resp = health_handler(event, None)
        elif path == "/api/v1/auth/register" and method == "POST":
            resp = handle_local_auth("register", event, settings, repo)
        elif path == "/api/v1/auth/login" and method == "POST":
            resp = handle_local_auth("login", event, settings, repo)
        elif path == "/api/v1/onboarding":
            resp = onboarding_handler(event, None, repo=repo)
        elif path in ("/api/v1/quit-plan", "/api/v1/quit-plan/setback-reset"):
            resp = quit_plan_handler(event, None, repo=repo)
        elif path == "/api/v1/check-ins" or path.startswith("/api/v1/check-ins/"):
            resp = checkins_handler(event, None, repo=repo)
        elif path == "/api/v1/dashboard":
            resp = dashboard_handler(event, None, repo=repo)
        elif path == "/api/v1/craving-sessions" or path.startswith("/api/v1/craving-sessions/"):
            resp = craving_sessions_handler(event, None, repo=repo)
        elif path in ("/api/v1/interventions/catalog", "/api/v1/interventions/recommend"):
            resp = recommendations_handler(event, None, repo=repo)
        elif path == "/api/v1/interventions/attempts" or path.startswith(
            "/api/v1/interventions/attempts/"
        ):
            resp = intervention_attempts_handler(event, None, repo=repo)
        elif path == "/api/v1/craving-analytics":
            resp = craving_analytics_handler(event, None, repo=repo)
        elif path.startswith("/api/v1/wearables/"):
            resp = wearables_handler(event, None, repo=repo)
        elif path.startswith("/api/v1/vulnerability/"):
            resp = vulnerability_handler(event, None, repo=repo)
        elif path.startswith("/api/v1/support-circle/"):
            resp = support_circle_handler(event, None, repo=repo)
        elif path.startswith("/api/v1/support-partner/"):
            resp = support_partner_handler(event, None, repo=repo)
        elif path.startswith("/api/v1/festive-shield/"):
            resp = festive_shield_handler(event, None, repo=repo)
        elif path.startswith("/api/v1/settings/"):
            resp = settings_handler(event, None, repo=repo)
        else:
            resp = error_response(404, "not_found", f"Route {method} {path} not found.")

        self._send_lambda_response(resp)

    def _send_lambda_response(self, resp: dict[str, Any]) -> None:
        status = int(resp.get("statusCode", 500))
        self.send_response(status)
        for key, value in (resp.get("headers") or {}).items():
            self.send_header(key, value)
        self.end_headers()
        if status != 204 and resp.get("body") is not None:
            self.wfile.write(str(resp["body"]).encode("utf-8"))

    def do_OPTIONS(self) -> None:
        self._dispatch("OPTIONS")

    def do_GET(self) -> None:
        self._dispatch("GET")

    def do_POST(self) -> None:
        self._dispatch("POST")

    def do_PUT(self) -> None:
        self._dispatch("PUT")

    def do_PATCH(self) -> None:
        self._dispatch("PATCH")

    def do_DELETE(self) -> None:
        self._dispatch("DELETE")


def main() -> None:
    port = int(os.getenv("PORT", "8000"))
    server = ThreadingHTTPServer(("127.0.0.1", port), LocalApiHandler)
    print(f"BreakLoop local dev API listening on http://127.0.0.1:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()


if __name__ == "__main__":
    main()
