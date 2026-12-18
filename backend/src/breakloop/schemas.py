"""Core domain schemas and enums shared across BreakLoop services."""

from datetime import date, datetime
from enum import Enum

from pydantic import BaseModel, Field, field_validator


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


class CurrencyCode(str, Enum):
    """Supported currencies for quit-plan cost and savings tracking."""

    INR = "INR"
    USD = "USD"
    EUR = "EUR"
    GBP = "GBP"


class QuitStrategy(str, Enum):
    """User-selected cessation approach."""

    COLD_TURKEY = "cold_turkey"
    GRADUAL_TAPER = "gradual_taper"


class CheckInType(str, Enum):
    """Logged recovery check-in types."""

    CRAVING_RESISTED = "craving_resisted"
    SMOKED = "smoked"


class TimeToFirstCigarette(str, Enum):
    """FTND-informed item: time from waking to first cigarette."""

    WITHIN_5 = "within_5"
    MIN_6_TO_30 = "6_to_30"
    MIN_31_TO_60 = "31_to_60"
    AFTER_60 = "after_60"


class MostDifficultCigarette(str, Enum):
    """FTND-informed item: which cigarette feels hardest to give up."""

    FIRST_MORNING = "first_morning"
    ANY_OTHER = "any_other"


class FagerstromResponses(BaseModel):
    """Six Fagerstrom-informed educational reflection responses (non-diagnostic)."""

    time_to_first_cigarette: TimeToFirstCigarette
    difficult_in_forbidden_places: bool
    most_difficult_cigarette: MostDifficultCigarette
    more_in_first_hours: bool
    smoke_when_ill_in_bed: bool


class DependenceBand(str, Enum):
    """Educational dependence intensity bands."""

    LOW = "low"
    LOW_TO_MODERATE = "low_to_moderate"
    MODERATE = "moderate"
    HIGH = "high"


class DependenceReflectionResult(BaseModel):
    """Educational score breakdown returned after onboarding assessment."""

    is_clinical_diagnosis: bool = Field(default=False, frozen=True)
    score: int = Field(ge=0, le=10)
    max_score: int = Field(default=10, frozen=True)
    band: DependenceBand
    summary: str
    notice: str


class IfThenRule(BaseModel):
    """Personal coping rule pairing a trigger with an action."""

    trigger: str = Field(min_length=1, max_length=80)
    action: str = Field(min_length=1, max_length=160)


class OnboardingRequest(BaseModel):
    """Smoking history, Fagerstrom-informed reflection, and initial quit plan setup."""

    display_name: str = Field(min_length=1, max_length=80)
    years_smoked: int = Field(ge=0, le=80)
    cigarettes_per_day: int = Field(ge=1, le=100)
    pack_size: int = Field(ge=1, le=50, default=20)
    pack_cost: float = Field(gt=0, le=10000)
    currency: CurrencyCode = CurrencyCode.INR
    past_quit_attempts: int = Field(ge=0, le=100, default=0)
    fagerstrom: FagerstromResponses
    primary_triggers: list[str] = Field(min_length=1, max_length=10)
    motivations: list[str] = Field(min_length=1, max_length=10)
    quit_strategy: QuitStrategy = QuitStrategy.COLD_TURKEY
    quit_date: date
    target_cpd: int | None = Field(default=0, ge=0, le=100)

    @field_validator("display_name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Display name cannot be blank.")
        return cleaned

    @field_validator("primary_triggers", "motivations")
    @classmethod
    def clean_string_list(cls, items: list[str]) -> list[str]:
        cleaned = [item.strip() for item in items if item.strip()]
        if not cleaned:
            raise ValueError("At least one non-empty item is required.")
        return list(dict.fromkeys(cleaned))


class QuitPlanUpdateRequest(BaseModel):
    """Update request for personalized quit plan configuration."""

    quit_strategy: QuitStrategy
    quit_date: date
    baseline_cpd: int = Field(ge=1, le=100)
    pack_size: int = Field(ge=1, le=50, default=20)
    pack_cost: float = Field(gt=0, le=10000)
    currency: CurrencyCode = CurrencyCode.INR
    target_cpd: int = Field(ge=0, le=100, default=0)
    primary_triggers: list[str] = Field(min_length=1, max_length=10)
    motivations: list[str] = Field(min_length=1, max_length=10)
    if_then_rules: list[IfThenRule] = Field(default_factory=list, max_length=10)

    @field_validator("primary_triggers", "motivations")
    @classmethod
    def clean_list(cls, items: list[str]) -> list[str]:
        cleaned = [item.strip() for item in items if item.strip()]
        if not cleaned:
            raise ValueError("At least one non-empty item is required.")
        return list(dict.fromkeys(cleaned))


class SetbackResetRequest(BaseModel):
    """Compassionate setback logging and optional streak/target adjustment."""

    occurred_at: datetime | None = None
    trigger: str = Field(min_length=1, max_length=80)
    reflection_note: str = Field(default="", max_length=400)
    reset_streak_timer: bool = True
    adjusted_target_cpd: int | None = Field(default=None, ge=0, le=100)


class CheckInCreateRequest(BaseModel):
    """Manual check-in for a resisted craving or slip event."""

    checkin_type: CheckInType
    intensity: int = Field(ge=1, le=10)
    trigger: str = Field(min_length=1, max_length=80)
    mood: str = Field(default="steady", min_length=1, max_length=40)
    note: str = Field(default="", max_length=400)
    occurred_at: datetime | None = None
    provenance: DataProvenance = Field(default=DataProvenance.MANUAL_ENTRY)

    @field_validator("provenance")
    @classmethod
    def disallow_real_wearable_on_manual_checkin(
        cls, value: DataProvenance
    ) -> DataProvenance:
        if value == DataProvenance.REAL_HEALTH_CONNECT:
            raise ValueError(
                "Manual check-ins cannot be tagged as real_health_connect."
            )
        return value


class CravingSessionStatus(str, Enum):
    """Lifecycle states for an interactive craving rescue session."""

    ACTIVE = "active"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class InterventionAttemptStatus(str, Enum):
    """Lifecycle states for an attempted coping intervention."""

    STARTED = "started"
    COMPLETED = "completed"
    SKIPPED = "skipped"
    CANCELLED = "cancelled"


class HelpfulnessRating(str, Enum):
    """User-reported helpfulness rating after completing or trying an activity."""

    HELPED = "helped"
    SOMEWHAT = "somewhat"
    DID_NOT_HELP = "did_not_help"


class SessionContextInput(BaseModel):
    """Optional contextual metadata connecting Phase 3 with future modules."""

    source_module: str = Field(default="craving_rescue", min_length=1, max_length=60)
    event_context: str | None = Field(default=None, max_length=120)
    wearable_suggestion_id: str | None = Field(default=None, max_length=80)
    preferred_categories: list[str] = Field(default_factory=list, max_length=6)


class CravingSessionCreateRequest(BaseModel):
    """Payload to start a craving rescue session and receive recommendations."""

    intensity: int = Field(ge=1, le=10)
    trigger: str = Field(min_length=1, max_length=80)
    mood: str = Field(min_length=1, max_length=40)
    notes: str = Field(default="", max_length=500)
    occurred_at: datetime | None = None
    session_context: SessionContextInput = Field(default_factory=SessionContextInput)

    @field_validator("trigger", "mood")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class CravingSessionUpdateRequest(BaseModel):
    """Partial update for an existing craving session."""

    intensity: int | None = Field(default=None, ge=1, le=10)
    current_intensity: int | None = Field(default=None, ge=1, le=10)
    trigger: str | None = Field(default=None, min_length=1, max_length=80)
    mood: str | None = Field(default=None, min_length=1, max_length=40)
    notes: str | None = Field(default=None, max_length=500)
    status: CravingSessionStatus | None = None
    smoked: bool | None = None


class RecommendationQueryRequest(BaseModel):
    """Input for generating ranked intervention recommendations."""

    intensity: int = Field(ge=1, le=10)
    trigger: str = Field(min_length=1, max_length=80)
    mood: str = Field(default="steady", min_length=1, max_length=40)
    session_id: str | None = Field(default=None, max_length=64)
    preferred_categories: list[str] = Field(default_factory=list, max_length=6)
    event_context: str | None = Field(default=None, max_length=120)


class InterventionAttemptCreateRequest(BaseModel):
    """Start or record an intervention activity attempt within a session."""

    session_id: str = Field(min_length=1, max_length=64)
    intervention_id: str = Field(min_length=1, max_length=64)
    status: InterventionAttemptStatus = InterventionAttemptStatus.STARTED
    duration_seconds: int = Field(default=0, ge=0, le=3600)


class InterventionAttemptUpdateRequest(BaseModel):
    """Update status/duration of an active intervention attempt."""

    status: InterventionAttemptStatus
    duration_seconds: int = Field(default=0, ge=0, le=3600)


class InterventionFeedbackRequest(BaseModel):
    """Idempotent post-intervention feedback submission."""

    attempt_id: str = Field(min_length=1, max_length=64)
    idempotency_key: str = Field(min_length=4, max_length=120)
    post_intensity: int = Field(ge=1, le=10)
    helped: HelpfulnessRating
    smoked: bool
    would_use_again: bool
    needs_additional_support: bool = False
    duration_seconds: int = Field(default=0, ge=0, le=3600)


class HealthDisclaimerResponse(BaseModel):
    """Standard non-clinical disclaimer metadata returned by wellness endpoints."""

    is_clinical_diagnosis: bool = Field(default=False, frozen=True)
    message: str
    provenance: DataProvenance | None = None
    evaluated_at: datetime
