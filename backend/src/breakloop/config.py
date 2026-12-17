"""Runtime configuration loaded from environment variables."""

from dataclasses import dataclass
import os


@dataclass(frozen=True)
class Settings:
    """Immutable configuration for BreakLoop Lambda handlers."""

    environment: str
    aws_region: str
    log_level: str
    users_table: str
    wearable_signals_table: str
    support_requests_table: str
    bedrock_enabled: bool

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            environment=os.getenv("ENVIRONMENT", "dev"),
            aws_region=os.getenv("AWS_REGION", "ap-south-1"),
            log_level=os.getenv("LOG_LEVEL", "INFO"),
            users_table=os.getenv("DYNAMODB_USERS_TABLE", "breakloop-dev-users"),
            wearable_signals_table=os.getenv(
                "DYNAMODB_WEARABLE_SIGNALS_TABLE", "breakloop-dev-wearable-signals"
            ),
            support_requests_table=os.getenv(
                "DYNAMODB_SUPPORT_REQUESTS_TABLE", "breakloop-dev-support-requests"
            ),
            bedrock_enabled=os.getenv("BEDROCK_ENABLED", "false").lower() == "true",
        )
