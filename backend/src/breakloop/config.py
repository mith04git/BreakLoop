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
    support_requests_table: str
    dynamodb_endpoint_url: str
    bedrock_enabled: bool
    local_dev_auth_enabled: bool
    local_auth_secret: str
    local_store_path: str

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
            support_requests_table=os.getenv(
                "DYNAMODB_SUPPORT_REQUESTS_TABLE", "breakloop-dev-support-requests"
            ),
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
        )
