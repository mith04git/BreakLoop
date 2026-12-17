"""Core domain schemas and enums shared across BreakLoop services."""

from datetime import datetime
from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field


class DataProvenance(str, Enum):
    """Explicit separation between real wearable, manual user, and simulated data."""

    REAL_HEALTH_CONNECT = "real_health_connect"
    MANUAL_ENTRY = "manual_entry"
    SIMULATED_DEV = "simulated_dev"


class SignalQualityStatus(str, Enum):
    """Physiological signal quality indicators used to prevent false interpretations."""

    VALID = "valid"
    STALE = "stale"
    MISSING = "missing"
    EXERCISE_CONFOUNDED = "exercise_confounded"


class SupportRequestStatus(str, Enum):
    """Lifecycle states for consent-based support outreach."""

    PENDING = "pending"
    SENT = "sent"
    ACKNOWLEDGED = "acknowledged"
    CANCELLED = "cancelled"
    ESCALATED = "escalated"
    EXPIRED = "expired"


class HealthDisclaimerResponse(BaseModel):
    """Standard non-clinical disclaimer metadata returned by wellness endpoints."""

    is_clinical_diagnosis: bool = Field(default=False, frozen=True)
    message: str
    provenance: Optional[DataProvenance] = None
    evaluated_at: datetime
