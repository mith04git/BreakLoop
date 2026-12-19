"""Runtime configuration loaded from environment variables."""

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    """Immutable configuration for BreakLoop Lambda handlers."""

    environment: str
    aws_region: str
    log_level: str
    users_table: str
    quit_plans_table: str
    checkins_table: str
    craving_sessions_table: str
    intervention_history_table: str
    wearable_signals_table: str
    vulnerability_history_table: str
    wearable_preferences_table: str
    trusted_contacts_table: str
    support_requests_table: str
    support_events_table: str
    festive_events_table: str
    cors_allow_origin: str
    dynamodb_endpoint_url: str
    bedrock_enabled: bool
    local_dev_auth_enabled: bool
    local_auth_secret: str
    local_store_path: str
    notification_provider: str
    ses_sender_email: str
    support_link_base_url: str
    eventbridge_bus_name: str

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            environment=os.getenv("ENVIRONMENT", "dev"),
            aws_region=os.getenv("AWS_REGION", "ap-south-1"),
            log_level=os.getenv("LOG_LEVEL", "INFO"),
            users_table=os.getenv("DYNAMODB_USERS_TABLE", "breakloop-dev-users"),
            quit_plans_table=os.getenv(
                "DYNAMODB_QUIT_PLANS_TABLE", "breakloop-dev-quit-plans"
            ),
            checkins_table=os.getenv(
                "DYNAMODB_CHECKINS_TABLE", "breakloop-dev-checkins"
            ),
            craving_sessions_table=os.getenv(
                "DYNAMODB_CRAVING_SESSIONS_TABLE",
                "breakloop-dev-craving-sessions",
            ),
            intervention_history_table=os.getenv(
                "DYNAMODB_INTERVENTION_HISTORY_TABLE",
                "breakloop-dev-intervention-history",
            ),
            wearable_signals_table=os.getenv(
                "DYNAMODB_WEARABLE_SIGNALS_TABLE", "breakloop-dev-wearable-signals"
            ),
            vulnerability_history_table=os.getenv(
                "DYNAMODB_VULNERABILITY_HISTORY_TABLE",
                "breakloop-dev-vulnerability-history",
            ),
            wearable_preferences_table=os.getenv(
                "DYNAMODB_WEARABLE_PREFERENCES_TABLE",
                "breakloop-dev-wearable-preferences",
            ),
            trusted_contacts_table=os.getenv(
                "DYNAMODB_TRUSTED_CONTACTS_TABLE",
                "breakloop-dev-trusted-contacts",
            ),
            support_requests_table=os.getenv(
                "DYNAMODB_SUPPORT_REQUESTS_TABLE", "breakloop-dev-support-requests"
            ),
            support_events_table=os.getenv(
                "DYNAMODB_SUPPORT_EVENTS_TABLE", "breakloop-dev-support-events"
            ),
            festive_events_table=os.getenv(
                "DYNAMODB_FESTIVE_EVENTS_TABLE", "breakloop-dev-festive-events"
            ),
            cors_allow_origin=os.getenv("CORS_ALLOW_ORIGIN", "*"),
            dynamodb_endpoint_url=os.getenv("DYNAMODB_ENDPOINT_URL", ""),
            bedrock_enabled=os.getenv("BEDROCK_ENABLED", "false").lower() == "true",
            local_dev_auth_enabled=os.getenv(
                "LOCAL_DEV_AUTH_ENABLED", "false"
            ).lower()
            == "true",
            local_auth_secret=os.getenv("LOCAL_AUTH_SECRET", ""),
            local_store_path=os.getenv(
                "LOCAL_STORE_PATH", "backend/.local_data/breakloop_dev.json"
            ),
            notification_provider=os.getenv(
                "NOTIFICATION_PROVIDER", "local_outbox"
            ),
            ses_sender_email=os.getenv("SES_SENDER_EMAIL", ""),
            support_link_base_url=os.getenv(
                "SUPPORT_LINK_BASE_URL", "http://localhost:3000/support-partner"
            ),
            eventbridge_bus_name=os.getenv(
                "EVENTBRIDGE_BUS_NAME", "breakloop-dev-events"
            ),
        )
