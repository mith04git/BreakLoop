"""Unit tests for the Phase 1 BreakLoop health-check handler and guardrails."""

import json

from breakloop.health_safety import SAFETY_GUARDRAILS
from breakloop.schemas import DataProvenance
from handlers.health import lambda_handler


def test_health_handler_returns_ok() -> None:
    response = lambda_handler({}, None)
    assert response["statusCode"] == 200

    body = json.loads(response["body"])
    assert body["service"] == "breakloop-api"
    assert body["status"] == "ok"
    assert "does not diagnose" in body["notice"].lower()


def test_data_provenance_separates_real_manual_and_simulated() -> None:
    assert DataProvenance.REAL_HEALTH_CONNECT.value == "real_health_connect"
    assert DataProvenance.MANUAL_ENTRY.value == "manual_entry"
    assert DataProvenance.SIMULATED_DEV.value == "simulated_dev"


def test_safety_guardrails_enforced() -> None:
    assert SAFETY_GUARDRAILS["no_clinical_diagnosis"] is True
    assert SAFETY_GUARDRAILS["explicit_consent_required_for_support"] is True
