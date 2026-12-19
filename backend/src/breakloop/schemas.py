"""Core domain schemas and enums shared across BreakLoop services."""

from datetime import date, datetime
from enum import Enum

from pydantic import BaseModel, Field, field_validator, model_validator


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

    REQUESTED = "requested"
    QUEUED = "queued"
    SENT = "sent"
    ACKNOWLEDGED = "acknowledged"
    RESOLVED = "resolved"
    CANCELLED = "cancelled"
    EXPIRED = "expired"
    FAILED = "failed"


class ContactRole(str, Enum):
    """Priority tier of a trusted contact."""

    PRIMARY = "primary"
    BACKUP = "backup"


class ContactInvitationStatus(str, Enum):
    """Consent and invitation states for trusted contacts."""

    PENDING = "pending"
    ACCEPTED = "accepted"
    DECLINED = "declined"
    REVOKED = "revoked"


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


class SensorRecordInput(BaseModel):
    """Single wearable or manual physiological observation (BP/HRV/SpO2 never required)."""

    source_record_id: str | None = Field(default=None, max_length=120)
    recorded_at: datetime
    heart_rate_bpm: int | None = Field(default=None, ge=30, le=220)
    steps: int | None = Field(default=None, ge=0, le=100000)
    sleep_minutes: int | None = Field(default=None, ge=1, le=1440)
    in_exercise: bool = False
    exercise_label: str | None = Field(default=None, max_length=80)
    source_app: str = Field(default="manual_web", min_length=1, max_length=120)
    provenance: DataProvenance = DataProvenance.MANUAL_ENTRY

    @model_validator(mode="after")
    def require_at_least_one_metric(self) -> "SensorRecordInput":
        if (
            self.heart_rate_bpm is None
            and self.steps is None
            and self.sleep_minutes is None
        ):
            raise ValueError(
                "At least one of heart_rate_bpm, steps, or sleep_minutes is required."
            )
        return self


class SensorIngestBatchRequest(BaseModel):
    """Batch ingestion request for Health Connect imports, manual logs, or isolated demo data."""

    provenance: DataProvenance | None = None
    device_label: str = Field(default="BreakLoop Web", min_length=1, max_length=120)
    records: list[SensorRecordInput] = Field(min_length=1, max_length=250)


class WearablePreferencesUpdateRequest(BaseModel):
    """User-controlled wearable data source and check-in prompt preferences."""

    preferred_source: DataProvenance = DataProvenance.MANUAL_ENTRY
    auto_checkin_prompts_enabled: bool = True
    cooldown_minutes: int = Field(default=90, ge=15, le=720)
    stale_threshold_minutes: int = Field(default=120, ge=30, le=1440)
    device_label: str = Field(
        default="Android Health Connect (optional device)", max_length=120
    )


class VulnerabilityAssessRequest(BaseModel):
    """Inputs for explainable vulnerability assessment."""

    mood: str | None = Field(default=None, max_length=40)
    stress_level: int | None = Field(default=None, ge=1, le=10)
    current_trigger: str | None = Field(default=None, max_length=80)
    event_context: str | None = Field(default=None, max_length=120)
    include_simulated: bool = False


class CheckInPromptOutcome(str, Enum):
    """User response to an adaptive vulnerability check-in prompt."""

    CONFIRMED = "confirmed"
    DISMISSED = "dismissed"


class CheckInPromptFeedbackRequest(BaseModel):
    """Record user confirmation or dismissal of a vulnerability check-in prompt."""

    assessment_id: str = Field(min_length=1, max_length=64)
    outcome: CheckInPromptOutcome
    dismiss_reason: str = Field(default="", max_length=200)


class SimulationScenarioId(str, Enum):
    """Six labelled interactive engineering demonstration scenarios."""

    NORMAL_ROUTINE = "normal_routine"
    EXERCISE_ELEVATION = "exercise_elevation"
    FESTIVE_TRIGGER = "festive_trigger"
    STALE_OR_MISSING = "stale_or_missing"
    ELEVATED_CONFIRMED_CRAVING = "elevated_confirmed_craving"
    DISMISSED_COOLDOWN = "dismissed_cooldown"


class SimulationRunRequest(BaseModel):
    """Run an isolated engineering simulation without contaminating real records."""

    scenario_id: SimulationScenarioId


class StreamPromptHistoryItem(BaseModel):
    """In-memory prompt history entry passed during an isolated stream simulation."""

    prompt_outcome: CheckInPromptOutcome
    prompt_feedback_at: datetime


class StreamVulnerabilityAssessRequest(BaseModel):
    """Evaluate a live synthetic sensor stream through the real baseline & vulnerability engines."""

    records: list[SensorRecordInput] = Field(min_length=1, max_length=200)
    mood: str | None = Field(default=None, max_length=40)
    stress_level: int | None = Field(default=None, ge=1, le=10)
    current_trigger: str | None = Field(default=None, max_length=80)
    event_context: str | None = Field(default=None, max_length=120)
    prompt_history: list[StreamPromptHistoryItem] = Field(default_factory=list, max_length=20)
    confirm_craving: bool = False
    authorize_support_circle: bool = False


class TrustedContactCreateRequest(BaseModel):
    """Add a trusted friend or family member to Support Circle."""

    name: str = Field(min_length=1, max_length=80)
    relationship: str = Field(min_length=1, max_length=60)
    email: str = Field(min_length=5, max_length=120)
    role: ContactRole = ContactRole.PRIMARY
    notify_on_explicit_request: bool = True
    share_trigger_context: bool = False
    share_user_phone: bool = False
    user_phone: str | None = Field(default=None, max_length=32)

    @field_validator("name", "relationship")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("email")
    @classmethod
    def validate_contact_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@", 1)[-1]:
            raise ValueError("Please enter a valid contact email address.")
        return cleaned


class TrustedContactUpdateRequest(BaseModel):
    """Edit contact details, role, or information-sharing consent controls."""

    name: str | None = Field(default=None, min_length=1, max_length=80)
    relationship: str | None = Field(default=None, min_length=1, max_length=60)
    role: ContactRole | None = None
    notify_on_explicit_request: bool | None = None
    share_trigger_context: bool | None = None
    share_user_phone: bool | None = None
    user_phone: str | None = Field(default=None, max_length=32)


class SupportRequestCreateRequest(BaseModel):
    """Explicit user-authorized craving support request."""

    idempotency_key: str | None = Field(default=None, min_length=4, max_length=120)
    craving_session_id: str | None = Field(default=None, max_length=64)
    trigger_summary: str = Field(default="", max_length=80)
    user_note: str = Field(default="", max_length=300)
    share_contact_phone: bool = False


class PartnerInviteAction(str, Enum):
    """Actions a contact can take on a pending invitation."""

    ACCEPT = "accept"
    DECLINE = "decline"


class PartnerInviteDecisionRequest(BaseModel):
    """Single-use token decision to accept or decline a Support Circle invitation."""

    token: str = Field(min_length=16, max_length=256)
    decision: PartnerInviteAction


class PartnerRequestActionType(str, Enum):
    """Actions an accepted contact can take on an active support request."""

    ACKNOWLEDGE_AVAILABLE = "acknowledge_available"
    UNAVAILABLE = "unavailable"
    COMPLETE = "complete"


class PartnerSupportActionRequest(BaseModel):
    """Token-authenticated response from a Support Partner."""

    token: str = Field(min_length=16, max_length=256)
    action: PartnerRequestActionType
    note: str = Field(default="", max_length=300)


class SupportInteractionFeedbackRequest(BaseModel):
    """Post-support interaction feedback from the user."""

    helped: bool
    conversation_quality: int = Field(ge=1, le=5)
    note: str = Field(default="", max_length=300)


class PrivacySettingsUpdateRequest(BaseModel):
    """Privacy, wearable consent, and Support Circle notification preferences."""

    wearable_sync_enabled: bool = True
    support_circle_enabled: bool = True
    allow_backup_escalation: bool = True
    share_trigger_context_default: bool = False
    share_user_phone_default: bool = False
    user_phone: str | None = Field(default=None, max_length=32)
    support_cooldown_minutes: int = Field(default=30, ge=5, le=240)
    request_expiry_minutes: int = Field(default=60, ge=15, le=360)
    escalation_timeout_minutes: int = Field(default=10, ge=1, le=60)


class RecoveryHistoryDeleteScope(str, Enum):
    """Scoped deletion choices on /settings."""

    SENSOR_RECORDS = "sensor_records"
    CRAVING_SESSIONS = "craving_sessions"
    VULNERABILITY_HISTORY = "vulnerability_history"
    SUPPORT_HISTORY = "support_history"
    FESTIVE_EVENTS = "festive_events"
    ALL_RECOVERY_DATA = "all_recovery_data"


class FestiveEventType(str, Enum):
    """Supported social event archetypes for Festive Shield."""

    CHRISTMAS_PARTY = "christmas_party"
    NEW_YEAR_CELEBRATION = "new_year_celebration"
    WINTER_WEDDING = "winter_wedding"
    CUSTOM = "custom"


class FestiveEventStatus(str, Enum):
    """Lifecycle states for a Festive Shield event."""

    SCHEDULED = "scheduled"
    ACTIVE = "active"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class FestiveCheckInPhase(str, Enum):
    """Timed intervention check-in slots around an event."""

    PRE_EVENT = "pre_event"
    DURING_EVENT = "during_event"
    POST_EVENT = "post_event"


class FestiveCheckInStatus(str, Enum):
    """Execution states for a scheduled Festive Shield check-in."""

    PENDING = "pending"
    SUGGESTED = "suggested"
    ACKNOWLEDGED = "acknowledged"
    MISSED = "missed"
    CANCELLED = "cancelled"
    SKIPPED_COOLDOWN = "skipped_cooldown"


class FestiveEventCreateRequest(BaseModel):
    """Payload to schedule a Festive Shield social protection plan."""

    title: str = Field(min_length=2, max_length=120)
    event_type: FestiveEventType = FestiveEventType.CUSTOM
    timezone: str = Field(default="UTC", min_length=2, max_length=64)
    starts_at: datetime
    ends_at: datetime
    location_label: str = Field(default="", max_length=120)
    expected_triggers: list[str] = Field(min_length=1, max_length=8)
    preferred_categories: list[str] = Field(default_factory=list, max_length=6)
    support_contact_id: str | None = Field(default=None, max_length=64)
    checkin_frequency_minutes: int = Field(default=90, ge=30, le=240)
    pre_event_lead_minutes: int = Field(default=60, ge=15, le=180)
    post_event_delay_minutes: int = Field(default=60, ge=15, le=240)
    notify_via_email: bool = False
    notes: str = Field(default="", max_length=400)

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Event title must contain at least 2 characters.")
        return cleaned

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value: str) -> str:
        from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

        cleaned = value.strip()
        try:
            ZoneInfo(cleaned)
        except (ZoneInfoNotFoundError, KeyError, ValueError) as exc:
            raise ValueError(f"Unsupported IANA timezone '{cleaned}'.") from exc
        return cleaned

    @field_validator("expected_triggers")
    @classmethod
    def clean_triggers(cls, items: list[str]) -> list[str]:
        cleaned = [item.strip() for item in items if item.strip()]
        if not cleaned:
            raise ValueError("Select at least one expected trigger.")
        return list(dict.fromkeys(cleaned))

    @model_validator(mode="after")
    def validate_window(self) -> "FestiveEventCreateRequest":
        if self.ends_at <= self.starts_at:
            raise ValueError("Event end time must be after start time.")
        duration_hours = (self.ends_at - self.starts_at).total_seconds() / 3600.0
        if duration_hours > 72:
            raise ValueError("Festive Shield event duration cannot exceed 72 hours.")
        return self


class FestiveEventUpdateRequest(FestiveEventCreateRequest):
    """Update request for an existing Festive Shield event."""


class FestiveCheckInAckRequest(BaseModel):
    """User response to a scheduled Festive Shield check-in."""

    checkin_id: str = Field(min_length=4, max_length=80)
    experiencing_craving: bool = False
    mood: str = Field(default="steady", min_length=1, max_length=40)
    stress_level: int | None = Field(default=None, ge=1, le=10)
    note: str = Field(default="", max_length=300)


class FestiveReflectionRequest(BaseModel):
    """Post-event reflection feeding back into Quit Plan and recommendations."""

    cravings_experienced_count: int = Field(ge=0, le=50)
    smoked_during_event: bool = False
    cigarettes_smoked: int = Field(default=0, ge=0, le=50)
    helpful_interventions: list[str] = Field(default_factory=list, max_length=8)
    support_partner_helped: bool | None = None
    newly_identified_triggers: list[str] = Field(default_factory=list, max_length=8)
    incorporate_triggers_into_plan: bool = True
    reflection_notes: str = Field(default="", max_length=500)


class HealthDisclaimerResponse(BaseModel):
    """Standard non-clinical disclaimer metadata returned by wellness endpoints."""

    is_clinical_diagnosis: bool = Field(default=False, frozen=True)
    message: str
    provenance: DataProvenance | None = None
    evaluated_at: datetime
