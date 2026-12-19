"""Modular integration contracts connecting Vulnerability, Craving Rescue, and Support Circle."""

import uuid
from datetime import UTC, datetime
from typing import Any, Protocol

from pydantic import BaseModel, Field

from breakloop.config import Settings
from breakloop.interventions import rank_interventions
from breakloop.repository import BreakLoopRepository
from breakloop.schemas import (
    DataProvenance,
    SignalQualityStatus,
    SupportRequestCreateRequest,
)
from breakloop.support_workflow import create_support_request


class WearableCheckInSuggestion(BaseModel):
    """Contract for optional wearable signal prompting a user craving check-in."""

    suggestion_id: str
    user_id: str
    provenance: DataProvenance
    signal_quality: SignalQualityStatus
    prompt_reason: str
    suggested_at: datetime


class FestiveShieldEventContext(BaseModel):
    """Contract for Festive Shield event metadata attached to craving rescue."""

    event_id: str
    event_label: str
    social_risk_level: str = "elevated"
    active_until: datetime | None = None


class VulnerabilityInterventionRequest(BaseModel):
    """Contract for vulnerability engine requesting coping recommendations."""

    user_id: str
    trigger: str
    estimated_intensity: int = Field(ge=1, le=10)
    mood: str = "steady"
    event_context: str | None = None


class SupportCircleHandoffStatus(BaseModel):
    """Actual Support Circle handoff outcome after explicit user authorization."""

    user_id: str
    session_id: str | None = None
    request_id: str | None = None
    delivered: bool
    is_simulated: bool
    backend_implemented: bool = Field(default=True, frozen=True)
    status: str
    message: str
    request: dict[str, Any] | None = None
    evaluated_at: datetime


class SupportNotifierPort(Protocol):
    """Protocol for user-authorized Support Circle outreach."""

    def prepare_support_handoff(
        self,
        user_id: str,
        session_id: str | None = None,
        *,
        user_name: str = "BreakLoop user",
        trigger_summary: str = "",
        user_note: str = "",
        idempotency_key: str | None = None,
    ) -> SupportCircleHandoffStatus: ...


class SupportCircleNotifier:
    """Functional Support Circle notifier wired into consent & reliability workflow."""

    def __init__(
        self,
        *,
        repo: BreakLoopRepository,
        settings: Settings,
    ) -> None:
        self._repo = repo
        self._settings = settings

    def prepare_support_handoff(
        self,
        user_id: str,
        session_id: str | None = None,
        *,
        user_name: str = "BreakLoop user",
        trigger_summary: str = "",
        user_note: str = "",
        idempotency_key: str | None = None,
    ) -> SupportCircleHandoffStatus:
        result = create_support_request(
            repo=self._repo,
            settings=self._settings,
            user_id=user_id,
            user_name=user_name,
            req=SupportRequestCreateRequest(
                idempotency_key=idempotency_key or f"handoff-{session_id or uuid.uuid4().hex[:10]}",
                craving_session_id=session_id,
                trigger_summary=trigger_summary,
                user_note=user_note,
            ),
        )
        req_doc = result.get("request")
        last_delivery = (req_doc or {}).get("last_delivery") or {}
        delivery_status = str(last_delivery.get("delivery_status", ""))
        is_simulated = bool(last_delivery.get("is_simulated", False))
        delivered = delivery_status in ("accepted_by_ses", "simulated_outbox")

        status = (
            str(req_doc.get("status"))
            if req_doc
            else str(result.get("blocked_reason") or "not_dispatched")
        )
        return SupportCircleHandoffStatus(
            user_id=user_id,
            session_id=session_id,
            request_id=req_doc.get("request_id") if req_doc else None,
            delivered=delivered,
            is_simulated=is_simulated,
            status=status,
            message=str(result.get("message", "")),
            request=req_doc,
            evaluated_at=datetime.now(UTC),
        )


def recommend_for_vulnerability_context(
    request: VulnerabilityInterventionRequest,
    *,
    preferred_categories: list[str] | None = None,
    motivations: list[str] | None = None,
    history: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Modular entry point allowing vulnerability scoring to fetch ranked activities."""
    return rank_interventions(
        trigger=request.trigger,
        intensity=request.estimated_intensity,
        mood=request.mood,
        preferred_categories=preferred_categories,
        motivations=motivations,
        history=history,
        event_context=request.event_context,
    )
