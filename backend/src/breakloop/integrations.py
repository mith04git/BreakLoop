"""Modular integration contracts preparing BreakLoop for Phases 4 and 5."""

from datetime import UTC, datetime
from typing import Any, Protocol

from pydantic import BaseModel, Field

from breakloop.interventions import rank_interventions
from breakloop.schemas import DataProvenance, SignalQualityStatus


class WearableCheckInSuggestion(BaseModel):
    """Contract for Phase 3/4 wearable signal prompting a user craving check-in."""

    suggestion_id: str
    user_id: str
    provenance: DataProvenance
    signal_quality: SignalQualityStatus
    prompt_reason: str
    suggested_at: datetime


class FestiveShieldEventContext(BaseModel):
    """Contract for Phase 4 Festive Shield event metadata attached to craving rescue."""

    event_id: str
    event_label: str
    social_risk_level: str = "elevated"
    active_until: datetime | None = None


class VulnerabilityInterventionRequest(BaseModel):
    """Contract for Phase 4 vulnerability engine requesting coping recommendations."""

    user_id: str
    trigger: str
    estimated_intensity: int = Field(ge=1, le=10)
    mood: str = "steady"
    event_context: str | None = None


class SupportCircleHandoffStatus(BaseModel):
    """Honest status returned when Support Circle notification backend is not active yet."""

    user_id: str
    session_id: str | None = None
    delivered: bool = Field(default=False, frozen=True)
    backend_implemented: bool = Field(default=False, frozen=True)
    status: str = "phase_5_pending_no_notification_sent"
    message: str = (
        "Support Circle automated notifications are scheduled for Phase 5. "
        "No message was sent. You can message a trusted friend directly or open Cessation Resources."
    )
    evaluated_at: datetime


class SupportNotifierPort(Protocol):
    """Protocol implemented in Phase 5 for consent-verified SNS/SES outreach."""

    def prepare_support_handoff(
        self, user_id: str, session_id: str | None = None
    ) -> SupportCircleHandoffStatus: ...


class Phase3StubSupportNotifier:
    """Explicit stub ensuring Phase 3 never fakes sending trusted-contact alerts."""

    def prepare_support_handoff(
        self, user_id: str, session_id: str | None = None
    ) -> SupportCircleHandoffStatus:
        return SupportCircleHandoffStatus(
            user_id=user_id,
            session_id=session_id,
            evaluated_at=datetime.now(UTC),
        )


def recommend_for_vulnerability_context(
    request: VulnerabilityInterventionRequest,
    *,
    preferred_categories: list[str] | None = None,
    motivations: list[str] | None = None,
    history: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Modular entry point allowing Phase 4 vulnerability scoring to fetch ranked activities."""
    return rank_interventions(
        trigger=request.trigger,
        intensity=request.estimated_intensity,
        mood=request.mood,
        preferred_categories=preferred_categories,
        motivations=motivations,
        history=history,
        event_context=request.event_context,
    )
