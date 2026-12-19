"""Notification providers (Amazon SES via boto3 and Local Dev Simulated Outbox)."""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Protocol

import boto3
from botocore.exceptions import BotoCoreError, ClientError

from breakloop.config import Settings
from breakloop.repository import BreakLoopRepository


@dataclass(frozen=True)
class NotificationDeliveryResult:
    """Honest status returned by a notification provider (never claims inbox delivery)."""

    provider: str
    delivery_status: str  # "accepted_by_ses" | "simulated_outbox" | "failed"
    is_simulated: bool
    message_id: str | None
    error_message: str | None
    sent_at: str
    ambiguous_failure: bool = False


class NotificationProvider(Protocol):
    """Port for sending minimal-information Support Circle emails."""

    def send_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        subject: str,
        body_text: str,
        category: str,
        action_url: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> NotificationDeliveryResult: ...


class AwsSesNotificationProvider:
    """Production email provider backed by Amazon SES (`boto3`)."""

    def __init__(
        self,
        *,
        sender_email: str,
        aws_region: str,
        ses_client: Any = None,
    ) -> None:
        self._sender_email = sender_email.strip()
        self._client = ses_client or boto3.client("ses", region_name=aws_region)

    def send_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        subject: str,
        body_text: str,
        category: str,
        action_url: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> NotificationDeliveryResult:
        now_iso = datetime.now(UTC).isoformat()
        if not self._sender_email:
            return NotificationDeliveryResult(
                provider="aws_ses",
                delivery_status="failed",
                is_simulated=False,
                message_id=None,
                error_message="SES_SENDER_EMAIL is not configured.",
                sent_at=now_iso,
                ambiguous_failure=False,
            )

        try:
            response = self._client.send_email(
                Source=self._sender_email,
                Destination={"ToAddresses": [recipient_email]},
                Message={
                    "Subject": {"Data": subject, "Charset": "UTF-8"},
                    "Body": {"Text": {"Data": body_text, "Charset": "UTF-8"}},
                },
            )
            return NotificationDeliveryResult(
                provider="aws_ses",
                delivery_status="accepted_by_ses",
                is_simulated=False,
                message_id=str(response.get("MessageId", "")),
                error_message=None,
                sent_at=now_iso,
                ambiguous_failure=False,
            )
        except ClientError as exc:
            code = str(exc.response.get("Error", {}).get("Code", "ClientError"))
            # Network/5xx style errors may leave delivery uncertain; treat safely without blind retry
            ambiguous = code in ("Throttling", "ServiceUnavailable", "InternalFailure")
            return NotificationDeliveryResult(
                provider="aws_ses",
                delivery_status="failed",
                is_simulated=False,
                message_id=None,
                error_message=f"Amazon SES error ({code}): {exc.response.get('Error', {}).get('Message', '')}",
                sent_at=now_iso,
                ambiguous_failure=ambiguous,
            )
        except BotoCoreError as exc:
            return NotificationDeliveryResult(
                provider="aws_ses",
                delivery_status="failed",
                is_simulated=False,
                message_id=None,
                error_message=f"Amazon SES transport error: {exc}",
                sent_at=now_iso,
                ambiguous_failure=True,
            )


class LocalOutboxNotificationProvider:
    """Local development simulated outbox (explicitly tagged simulated_outbox)."""

    def __init__(self, repo: BreakLoopRepository) -> None:
        self._repo = repo

    def send_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        subject: str,
        body_text: str,
        category: str,
        action_url: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> NotificationDeliveryResult:
        now_iso = datetime.now(UTC).isoformat()
        msg_id = f"sim-outbox-{uuid.uuid4().hex[:10]}"
        self._repo.append_outbox_email(
            {
                "message_id": msg_id,
                "user_id": user_id,
                "recipient_email": recipient_email,
                "recipient_name": recipient_name,
                "subject": subject,
                "body_text": body_text,
                "category": category,
                "action_url": action_url,
                "provider": "local_outbox_simulated",
                "delivery_status": "simulated_outbox",
                "is_simulated": True,
                "metadata": metadata or {},
                "created_at": now_iso,
            }
        )
        return NotificationDeliveryResult(
            provider="local_outbox_simulated",
            delivery_status="simulated_outbox",
            is_simulated=True,
            message_id=msg_id,
            error_message=None,
            sent_at=now_iso,
            ambiguous_failure=False,
        )


def get_notification_provider(
    settings: Settings,
    repo: BreakLoopRepository,
) -> NotificationProvider:
    """Select AWS SES in production or when explicitly configured, else local simulated outbox."""
    if settings.environment != "dev" or settings.notification_provider == "aws_ses":
        return AwsSesNotificationProvider(
            sender_email=settings.ses_sender_email,
            aws_region=settings.aws_region,
        )
    return LocalOutboxNotificationProvider(repo)


def build_invitation_email(
    *,
    inviter_name: str,
    contact_name: str,
    relationship: str,
    partner_url: str,
) -> tuple[str, str]:
    """Build minimal-information Support Circle invitation email."""
    subject = f"{inviter_name} invited you to be a trusted contact on BreakLoop"
    body = (
        f"Hi {contact_name},\n\n"
        f"{inviter_name} is working on quitting smoking with BreakLoop and listed you "
        f"as a trusted {relationship}.\n\n"
        "You will only receive supportive check-in messages if you accept this invitation "
        "AND when they explicitly ask for human support. BreakLoop never shares smartwatch "
        "or medical metrics.\n\n"
        f"Accept or decline this invitation here:\n{partner_url}\n\n"
        "This single-use link expires in 72 hours.\n"
    )
    return subject, body


def build_support_request_email(
    *,
    user_name: str,
    contact_name: str,
    partner_url: str,
    trigger_summary: str | None = None,
    user_note: str | None = None,
) -> tuple[str, str]:
    """Build compassionate, minimal-disclosure support request email."""
    subject = f"{user_name} asked for a quick supportive check-in"
    lines = [
        f"Hi {contact_name},",
        "",
        f"{user_name} explicitly asked BreakLoop to reach out because they are navigating a tough craving moment and would appreciate a friendly, non-judgmental conversation.",
    ]
    if trigger_summary:
        lines.append(f"Context they chose to share: {trigger_summary}")
    if user_note:
        lines.append(f"Personal note: {user_note}")
    lines.extend(
        [
            "",
            f"Respond (available or unavailable) here:\n{partner_url}",
            "",
            "Thank you for supporting their quit journey without pressure or judgment.",
        ]
    )
    return subject, "\n".join(lines)


def build_cancellation_email(
    *,
    user_name: str,
    contact_name: str,
) -> tuple[str, str]:
    """Build polite cancellation notice when a user cancels an active request."""
    subject = f"Update from {user_name}: support check-in no longer needed"
    body = (
        f"Hi {contact_name},\n\n"
        f"{user_name} let BreakLoop know they are doing okay and cancelled their recent "
        "support request. No action is needed right now—thank you for being in their corner.\n"
    )
    return subject, body
