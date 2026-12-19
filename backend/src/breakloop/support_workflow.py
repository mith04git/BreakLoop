"""Reliable, consent-gated Support Circle workflow, tokens, retries, and escalation."""

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from breakloop.baseline import parse_iso_utc
from breakloop.config import Settings
from breakloop.notifications import (
    NotificationDeliveryResult,
    NotificationProvider,
    build_cancellation_email,
    build_invitation_email,
    build_support_request_email,
    get_notification_provider,
)
from breakloop.repository import BreakLoopRepository, ConcurrentStateConflictError
from breakloop.schemas import (
    ContactInvitationStatus,
    ContactRole,
    PartnerInviteAction,
    PartnerRequestActionType,
    SupportRequestCreateRequest,
    SupportRequestStatus,
    TrustedContactCreateRequest,
    TrustedContactUpdateRequest,
)

MAX_DELIVERY_RETRIES = 2
INVITE_EXPIRY_HOURS = 72


def hash_token(raw_token: str) -> str:
    """Hash opaque single-use tokens with SHA-256 before persistence."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def default_privacy_settings(user_id: str) -> dict[str, Any]:
    """Default privacy and Support Circle consent controls."""
    return {
        "owner_user_id": user_id,
        "wearable_sync_enabled": True,
        "support_circle_enabled": True,
        "allow_backup_escalation": True,
        "share_trigger_context_default": False,
        "share_user_phone_default": False,
        "user_phone": None,
        "support_cooldown_minutes": 30,
        "request_expiry_minutes": 60,
        "escalation_timeout_minutes": 10,
        "updated_at": None,
    }


def _record_event(
    repo: BreakLoopRepository,
    *,
    user_id: str,
    request_id: str | None,
    event_type: str,
    detail: str,
    metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    now_iso = datetime.now(UTC).isoformat()
    event_id = uuid.uuid4().hex[:12]
    event_doc = {
        "user_id": user_id,
        "event_id": event_id,
        "event_key": f"{now_iso}#{event_id}",
        "request_id": request_id,
        "event_type": event_type,
        "detail": detail,
        "metadata": metadata or {},
        "created_at": now_iso,
    }
    return repo.append_support_event(event_doc)


def sanitize_contact_for_user(contact: dict[str, Any]) -> dict[str, Any]:
    """Strip token hashes before returning contact metadata to the user."""
    cleaned = {k: v for k, v in contact.items() if k != "invite_token_hash"}
    return cleaned


def sanitize_request_for_user(req: dict[str, Any]) -> dict[str, Any]:
    """Strip partner action token hashes before returning request status."""
    cleaned = {k: v for k, v in req.items() if k != "active_token_hash"}
    return cleaned


def invite_trusted_contact(
    *,
    repo: BreakLoopRepository,
    settings: Settings,
    user_id: str,
    user_name: str,
    req: TrustedContactCreateRequest,
    notifier: NotificationProvider | None = None,
) -> dict[str, Any]:
    """Create a pending trusted contact and send a single-use invitation link."""
    now = datetime.now(UTC)
    now_iso = now.isoformat()
    contact_id = f"cnt-{uuid.uuid4().hex[:10]}"
    raw_token = secrets.token_urlsafe(32)
    token_hash = hash_token(raw_token)
    expires_at = (now + timedelta(hours=INVITE_EXPIRY_HOURS)).isoformat()

    partner_url = f"{settings.support_link_base_url.rstrip('/')}?invite={raw_token}"
    provider = notifier or get_notification_provider(settings, repo)
    subject, body = build_invitation_email(
        inviter_name=user_name,
        contact_name=req.name,
        relationship=req.relationship,
        partner_url=partner_url,
    )
    delivery = provider.send_email(
        user_id=user_id,
        recipient_email=req.email,
        recipient_name=req.name,
        subject=subject,
        body_text=body,
        category="contact_invitation",
        action_url=partner_url,
        metadata={"contact_id": contact_id},
    )

    contact_doc = {
        "user_id": user_id,
        "contact_id": contact_id,
        "inviter_name": user_name,
        "name": req.name,
        "relationship": req.relationship,
        "email": req.email,
        "role": req.role.value,
        "invitation_status": ContactInvitationStatus.PENDING.value,
        "notify_on_explicit_request": req.notify_on_explicit_request,
        "share_trigger_context": req.share_trigger_context,
        "share_user_phone": req.share_user_phone,
        "user_phone": req.user_phone.strip() if req.user_phone else None,
        "invite_token_hash": token_hash,
        "invite_expires_at": expires_at,
        "invite_token_consumed": False,
        "last_delivery": {
            "provider": delivery.provider,
            "delivery_status": delivery.delivery_status,
            "is_simulated": delivery.is_simulated,
            "message_id": delivery.message_id,
            "error_message": delivery.error_message,
            "sent_at": delivery.sent_at,
        },
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    repo.put_trusted_contact(contact_doc)
    _record_event(
        repo,
        user_id=user_id,
        request_id=None,
        event_type="contact_invited",
        detail=f"Invited {req.name} ({req.role.value}); delivery={delivery.delivery_status}.",
        metadata={"contact_id": contact_id, "provider": delivery.provider},
    )
    return {
        "contact": sanitize_contact_for_user(contact_doc),
        "delivery": contact_doc["last_delivery"],
    }


def update_trusted_contact(
    *,
    repo: BreakLoopRepository,
    user_id: str,
    contact_id: str,
    req: TrustedContactUpdateRequest,
) -> dict[str, Any] | None:
    """Edit contact details, priority tier, or consent flags."""
    existing = repo.get_trusted_contact(user_id, contact_id)
    if not existing:
        return None

    updated = dict(existing)
    if req.name is not None:
        updated["name"] = req.name.strip()
    if req.relationship is not None:
        updated["relationship"] = req.relationship.strip()
    if req.role is not None:
        updated["role"] = req.role.value
    if req.notify_on_explicit_request is not None:
        updated["notify_on_explicit_request"] = req.notify_on_explicit_request
    if req.share_trigger_context is not None:
        updated["share_trigger_context"] = req.share_trigger_context
    if req.share_user_phone is not None:
        updated["share_user_phone"] = req.share_user_phone
    if req.user_phone is not None:
        updated["user_phone"] = req.user_phone.strip() or None
    updated["updated_at"] = datetime.now(UTC).isoformat()
    repo.put_trusted_contact(updated)
    return sanitize_contact_for_user(updated)


def revoke_trusted_contact(
    *,
    repo: BreakLoopRepository,
    user_id: str,
    contact_id: str,
) -> dict[str, Any] | None:
    """Immediately revoke a contact's access and invalidate any pending invite token."""
    existing = repo.get_trusted_contact(user_id, contact_id)
    if not existing:
        return None

    now_iso = datetime.now(UTC).isoformat()
    updated = dict(existing)
    updated["invitation_status"] = ContactInvitationStatus.REVOKED.value
    updated["invite_token_consumed"] = True
    updated["invite_token_hash"] = f"revoked-{uuid.uuid4().hex}"
    updated["notify_on_explicit_request"] = False
    updated["updated_at"] = now_iso
    repo.put_trusted_contact(updated)

    _record_event(
        repo,
        user_id=user_id,
        request_id=None,
        event_type="contact_revoked",
        detail=f"Revoked Support Circle access for {existing['name']}.",
        metadata={"contact_id": contact_id},
    )
    return sanitize_contact_for_user(updated)


def inspect_invitation_token(
    *,
    repo: BreakLoopRepository,
    raw_token: str,
    now: datetime | None = None,
) -> tuple[dict[str, Any] | None, str | None]:
    """Validate an invitation token without exposing sensitive recovery history."""
    current_time = now or datetime.now(UTC)
    contact = repo.get_trusted_contact_by_invite_token_hash(hash_token(raw_token))
    if not contact:
        return None, "Invitation token is invalid or no longer active."

    if contact.get("invitation_status") == ContactInvitationStatus.REVOKED.value:
        return None, "This invitation has been revoked."

    if contact.get("invite_token_consumed") or contact.get("invitation_status") in (
        ContactInvitationStatus.ACCEPTED.value,
        ContactInvitationStatus.DECLINED.value,
    ):
        return None, "This single-use invitation link has already been used."

    expires_dt = parse_iso_utc(str(contact.get("invite_expires_at", "")))
    if not expires_dt or current_time > expires_dt:
        return None, "This invitation link has expired."

    return {
        "contact_id": contact["contact_id"],
        "inviter_name": contact.get("inviter_name", "A BreakLoop user"),
        "contact_name": contact["name"],
        "relationship": contact["relationship"],
        "role": contact["role"],
        "expires_at": contact["invite_expires_at"],
    }, None


def decide_invitation(
    *,
    repo: BreakLoopRepository,
    raw_token: str,
    decision: PartnerInviteAction,
    now: datetime | None = None,
) -> tuple[dict[str, Any] | None, str | None, int]:
    """Consume a single-use invitation token to accept or decline."""
    current_time = now or datetime.now(UTC)
    contact = repo.get_trusted_contact_by_invite_token_hash(hash_token(raw_token))
    if not contact:
        return None, "Invitation token is invalid or no longer active.", 404

    if contact.get("invitation_status") == ContactInvitationStatus.REVOKED.value:
        return None, "This invitation was revoked by the user.", 403

    if contact.get("invite_token_consumed") or contact.get("invitation_status") in (
        ContactInvitationStatus.ACCEPTED.value,
        ContactInvitationStatus.DECLINED.value,
    ):
        return None, "This single-use invitation link has already been used.", 409

    expires_dt = parse_iso_utc(str(contact.get("invite_expires_at", "")))
    if not expires_dt or current_time > expires_dt:
        return None, "This invitation link has expired.", 410

    now_iso = current_time.isoformat()
    new_status = (
        ContactInvitationStatus.ACCEPTED.value
        if decision == PartnerInviteAction.ACCEPT
        else ContactInvitationStatus.DECLINED.value
    )
    updated = dict(contact)
    updated["invitation_status"] = new_status
    updated["invite_token_consumed"] = True
    updated["responded_at"] = now_iso
    updated["updated_at"] = now_iso
    repo.put_trusted_contact(updated)

    _record_event(
        repo,
        user_id=contact["user_id"],
        request_id=None,
        event_type=f"invitation_{new_status}",
        detail=f"{contact['name']} {new_status} the Support Circle invitation.",
        metadata={"contact_id": contact["contact_id"]},
    )

    return {
        "invitation_status": new_status,
        "contact_name": contact["name"],
        "inviter_name": contact.get("inviter_name", "BreakLoop user"),
    }, None, 200


def _eligible_contacts(
    contacts: list[dict[str, Any]],
    *,
    exclude_contact_ids: set[str] | None = None,
) -> list[dict[str, Any]]:
    excluded = exclude_contact_ids or set()
    accepted = [
        c
        for c in contacts
        if c.get("invitation_status") == ContactInvitationStatus.ACCEPTED.value
        and bool(c.get("notify_on_explicit_request", True))
        and c.get("contact_id") not in excluded
    ]
    # Primary contacts strictly ordered before backup contacts
    accepted.sort(
        key=lambda c: (0 if c.get("role") == ContactRole.PRIMARY.value else 1, str(c.get("created_at", "")))
    )
    return accepted


def _dispatch_to_contact(
    *,
    repo: BreakLoopRepository,
    settings: Settings,
    provider: NotificationProvider,
    req_doc: dict[str, Any],
    contact: dict[str, Any],
    user_name: str,
    privacy: dict[str, Any],
    now: datetime,
) -> tuple[dict[str, Any], NotificationDeliveryResult]:
    raw_token = secrets.token_urlsafe(32)
    token_hash = hash_token(raw_token)
    partner_url = f"{settings.support_link_base_url.rstrip('/')}?token={raw_token}"

    allow_trigger = bool(contact.get("share_trigger_context")) or bool(
        privacy.get("share_trigger_context_default")
    )
    trigger_text = req_doc.get("trigger_summary") if allow_trigger else None
    note_text = req_doc.get("user_note") or None

    subject, body = build_support_request_email(
        user_name=user_name,
        contact_name=contact["name"],
        partner_url=partner_url,
        trigger_summary=trigger_text,
        user_note=note_text,
    )
    delivery = provider.send_email(
        user_id=req_doc["user_id"],
        recipient_email=contact["email"],
        recipient_name=contact["name"],
        subject=subject,
        body_text=body,
        category="support_request",
        action_url=partner_url,
        metadata={"request_id": req_doc["request_id"], "contact_id": contact["contact_id"]},
    )

    updated = dict(req_doc)
    updated["active_contact_id"] = contact["contact_id"]
    updated["active_contact_name"] = contact["name"]
    updated["active_contact_role"] = contact["role"]
    updated["active_token_hash"] = token_hash
    updated["active_token_type"] = "response"
    updated["notified_contact_ids"] = list(
        dict.fromkeys([*req_doc.get("notified_contact_ids", []), contact["contact_id"]])
    )
    updated["notification_attempts"] = int(req_doc.get("notification_attempts", 0)) + 1
    updated["last_delivery"] = {
        "provider": delivery.provider,
        "delivery_status": delivery.delivery_status,
        "is_simulated": delivery.is_simulated,
        "message_id": delivery.message_id,
        "error_message": delivery.error_message,
        "sent_at": delivery.sent_at,
        "ambiguous_failure": delivery.ambiguous_failure,
    }
    updated["updated_at"] = now.isoformat()

    if delivery.delivery_status == "failed":
        updated["status"] = SupportRequestStatus.FAILED.value
        updated["retry_eligible"] = not delivery.ambiguous_failure and (
            int(updated.get("retry_count", 0)) < MAX_DELIVERY_RETRIES
        )
    else:
        updated["status"] = SupportRequestStatus.SENT.value
        updated["retry_eligible"] = False
        escalation_mins = int(privacy.get("escalation_timeout_minutes", 10))
        updated["escalation_due_at"] = (
            now + timedelta(minutes=escalation_mins)
        ).isoformat()

    return updated, delivery


def create_support_request(
    *,
    repo: BreakLoopRepository,
    settings: Settings,
    user_id: str,
    user_name: str,
    req: SupportRequestCreateRequest,
    notifier: NotificationProvider | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Create and dispatch an explicit user-authorized craving support request."""
    current_time = now or datetime.now(UTC)
    privacy = repo.get_privacy_settings(user_id) or default_privacy_settings(user_id)

    if not privacy.get("support_circle_enabled", True):
        return {
            "created": False,
            "blocked_reason": "support_circle_disabled",
            "message": "Support Circle outreach is currently paused in your Privacy & Settings.",
            "request": None,
        }

    existing_requests = repo.list_support_requests(user_id, limit=50)

    # 1. Exact idempotency replay protection
    if req.idempotency_key:
        replay = next(
            (r for r in existing_requests if r.get("idempotency_key") == req.idempotency_key),
            None,
        )
        if replay:
            return {
                "created": False,
                "idempotent_replay": True,
                "duplicate_prevented": True,
                "message": "Support request already processed for this idempotency key.",
                "request": sanitize_request_for_user(replay),
            }

    # 2. Active request / cooldown duplicate prevention
    cooldown_mins = int(privacy.get("support_cooldown_minutes", 30))
    for item in existing_requests:
        status = item.get("status")
        if status in (
            SupportRequestStatus.REQUESTED.value,
            SupportRequestStatus.QUEUED.value,
            SupportRequestStatus.SENT.value,
            SupportRequestStatus.ACKNOWLEDGED.value,
        ):
            return {
                "created": False,
                "idempotent_replay": False,
                "duplicate_prevented": True,
                "message": "An active support request is already in progress. Duplicate notifications were prevented.",
                "request": sanitize_request_for_user(item),
            }
        created_dt = parse_iso_utc(str(item.get("created_at", "")))
        if (
            status not in (SupportRequestStatus.CANCELLED.value, SupportRequestStatus.FAILED.value)
            and created_dt is not None
            and (current_time - created_dt) < timedelta(minutes=cooldown_mins)
        ):
            return {
                "created": False,
                "idempotent_replay": False,
                "duplicate_prevented": True,
                "message": f"Support cooldown ({cooldown_mins} min) is active to avoid duplicate alerts.",
                "request": sanitize_request_for_user(item),
            }

    contacts = repo.list_trusted_contacts(user_id)
    eligible = _eligible_contacts(contacts)
    if not eligible:
        return {
            "created": False,
            "blocked_reason": "no_accepted_contacts",
            "message": "No accepted Support Circle contacts are available yet. Invite a trusted contact and wait for them to accept.",
            "request": None,
        }

    target_contact = eligible[0]
    expiry_mins = int(privacy.get("request_expiry_minutes", 60))
    now_iso = current_time.isoformat()
    request_id = f"sup-{uuid.uuid4().hex[:12]}"

    share_phone = bool(req.share_contact_phone) or (
        bool(target_contact.get("share_user_phone"))
        and bool(privacy.get("share_user_phone_default"))
    )
    shared_phone = (
        (target_contact.get("user_phone") or privacy.get("user_phone"))
        if share_phone
        else None
    )

    # Initial Requested -> Queued state record
    req_doc: dict[str, Any] = {
        "user_id": user_id,
        "request_id": request_id,
        "intervention_id": request_id,
        "idempotency_key": req.idempotency_key or f"idem-{request_id}",
        "craving_session_id": req.craving_session_id,
        "user_name": user_name,
        "trigger_summary": req.trigger_summary.strip(),
        "user_note": req.user_note.strip(),
        "shared_user_phone": shared_phone,
        "status": SupportRequestStatus.QUEUED.value,
        "version": 1,
        "retry_count": 0,
        "escalated_to_backup": False,
        "notified_contact_ids": [],
        "declined_contact_ids": [],
        "expires_at": (current_time + timedelta(minutes=expiry_mins)).isoformat(),
        "created_at": now_iso,
        "updated_at": now_iso,
        "interaction_feedback": None,
    }
    repo.put_support_request(req_doc)
    _record_event(
        repo,
        user_id=user_id,
        request_id=request_id,
        event_type="request_created",
        detail=f"User-authorized support request queued for {target_contact['name']} ({target_contact['role']}).",
        metadata={"contact_id": target_contact["contact_id"]},
    )

    provider = notifier or get_notification_provider(settings, repo)
    updated_req, delivery = _dispatch_to_contact(
        repo=repo,
        settings=settings,
        provider=provider,
        req_doc=req_doc,
        contact=target_contact,
        user_name=user_name,
        privacy=privacy,
        now=current_time,
    )
    updated_req["version"] = 2
    repo.put_support_request(updated_req)

    _record_event(
        repo,
        user_id=user_id,
        request_id=request_id,
        event_type=(
            "notification_failed"
            if delivery.delivery_status == "failed"
            else f"notification_{delivery.delivery_status}"
        ),
        detail=(
            delivery.error_message
            if delivery.delivery_status == "failed"
            else f"Notification dispatched via {delivery.provider} ({delivery.delivery_status})."
        ),
        metadata={
            "provider": delivery.provider,
            "delivery_status": delivery.delivery_status,
            "ambiguous_failure": delivery.ambiguous_failure,
        },
    )

    return {
        "created": True,
        "idempotent_replay": False,
        "duplicate_prevented": False,
        "message": (
            "Notification attempt failed cleanly; no duplicate messages were sent."
            if delivery.delivery_status == "failed"
            else (
                "Simulated notification recorded in local dev outbox (not a real email)."
                if delivery.is_simulated
                else "Support request handed off to Amazon SES."
            )
        ),
        "request": sanitize_request_for_user(updated_req),
    }


def retry_failed_request(
    *,
    repo: BreakLoopRepository,
    settings: Settings,
    user_id: str,
    request_id: str,
    notifier: NotificationProvider | None = None,
    now: datetime | None = None,
) -> tuple[dict[str, Any] | None, str | None, int]:
    """Bounded retry for a non-ambiguous failed support notification."""
    current_time = now or datetime.now(UTC)
    req_doc = repo.get_support_request(user_id, request_id)
    if not req_doc:
        return None, "Support request not found.", 404

    if req_doc.get("status") != SupportRequestStatus.FAILED.value:
        return None, "Only failed support requests can be retried.", 409

    last_delivery = req_doc.get("last_delivery") or {}
    if last_delivery.get("ambiguous_failure"):
        return (
            None,
            "Automatic/blind retry blocked after an ambiguous provider failure to prevent duplicate outreach.",
            409,
        )

    retries = int(req_doc.get("retry_count", 0))
    if retries >= MAX_DELIVERY_RETRIES:
        return None, "Maximum bounded retries reached for this support request.", 409

    contact = repo.get_trusted_contact(
        user_id, str(req_doc.get("active_contact_id", ""))
    )
    if not contact or contact.get("invitation_status") != ContactInvitationStatus.ACCEPTED.value:
        return None, "Target contact is no longer active.", 409

    privacy = repo.get_privacy_settings(user_id) or default_privacy_settings(user_id)
    provider = notifier or get_notification_provider(settings, repo)
    next_doc, delivery = _dispatch_to_contact(
        repo=repo,
        settings=settings,
        provider=provider,
        req_doc=req_doc,
        contact=contact,
        user_name=str(req_doc.get("user_name", "BreakLoop user")),
        privacy=privacy,
        now=current_time,
    )
    next_doc["retry_count"] = retries + 1
    next_doc["version"] = int(req_doc.get("version", 1)) + 1

    try:
        repo.transition_support_request(
            next_doc,
            expected_status=SupportRequestStatus.FAILED.value,
            expected_version=int(req_doc.get("version", 1)),
        )
    except ConcurrentStateConflictError as exc:
        return None, str(exc), 409

    _record_event(
        repo,
        user_id=user_id,
        request_id=request_id,
        event_type="request_retried",
        detail=f"Retry #{retries + 1} finished with status={delivery.delivery_status}.",
    )
    return sanitize_request_for_user(next_doc), None, 200


def cancel_support_request(
    *,
    repo: BreakLoopRepository,
    settings: Settings,
    user_id: str,
    request_id: str,
    notifier: NotificationProvider | None = None,
    now: datetime | None = None,
) -> tuple[dict[str, Any] | None, str | None, int]:
    """Cancel an active support request and optionally notify the contacted partner."""
    current_time = now or datetime.now(UTC)
    req_doc = repo.get_support_request(user_id, request_id)
    if not req_doc:
        return None, "Support request not found.", 404

    current_status = str(req_doc.get("status"))
    if current_status in (
        SupportRequestStatus.CANCELLED.value,
        SupportRequestStatus.RESOLVED.value,
        SupportRequestStatus.EXPIRED.value,
    ):
        return None, f"Cannot cancel a request already in '{current_status}' state.", 409

    updated = dict(req_doc)
    updated["status"] = SupportRequestStatus.CANCELLED.value
    updated["active_token_hash"] = f"cancelled-{uuid.uuid4().hex}"
    updated["cancelled_at"] = current_time.isoformat()
    updated["updated_at"] = current_time.isoformat()
    updated["version"] = int(req_doc.get("version", 1)) + 1

    try:
        repo.transition_support_request(
            updated,
            expected_status=current_status,
            expected_version=int(req_doc.get("version", 1)),
        )
    except ConcurrentStateConflictError as exc:
        return None, str(exc), 409

    # Send polite cancellation update if a contact had been notified
    if current_status in (
        SupportRequestStatus.SENT.value,
        SupportRequestStatus.ACKNOWLEDGED.value,
    ):
        contact = repo.get_trusted_contact(
            user_id, str(req_doc.get("active_contact_id", ""))
        )
        if contact and contact.get("invitation_status") == ContactInvitationStatus.ACCEPTED.value:
            provider = notifier or get_notification_provider(settings, repo)
            subject, body = build_cancellation_email(
                user_name=str(req_doc.get("user_name", "BreakLoop user")),
                contact_name=contact["name"],
            )
            provider.send_email(
                user_id=user_id,
                recipient_email=contact["email"],
                recipient_name=contact["name"],
                subject=subject,
                body_text=body,
                category="support_cancellation",
                metadata={"request_id": request_id},
            )

    _record_event(
        repo,
        user_id=user_id,
        request_id=request_id,
        event_type="request_cancelled",
        detail="User cancelled the support request.",
    )
    return sanitize_request_for_user(updated), None, 200


def evaluate_request_timeouts_and_escalation(
    *,
    repo: BreakLoopRepository,
    settings: Settings,
    user_id: str,
    request_id: str,
    notifier: NotificationProvider | None = None,
    now: datetime | None = None,
) -> dict[str, Any] | None:
    """Process expiration or pre-authorized backup escalation on an active request."""
    current_time = now or datetime.now(UTC)
    req_doc = repo.get_support_request(user_id, request_id)
    if not req_doc:
        return None

    status = str(req_doc.get("status"))
    if status not in (
        SupportRequestStatus.SENT.value,
        SupportRequestStatus.QUEUED.value,
        SupportRequestStatus.ACKNOWLEDGED.value,
    ):
        return sanitize_request_for_user(req_doc)

    # Check overall expiry
    expires_dt = parse_iso_utc(str(req_doc.get("expires_at", "")))
    if expires_dt and current_time > expires_dt and status != SupportRequestStatus.RESOLVED.value:
        expired = dict(req_doc)
        expired["status"] = SupportRequestStatus.EXPIRED.value
        expired["active_token_hash"] = f"expired-{uuid.uuid4().hex}"
        expired["updated_at"] = current_time.isoformat()
        expired["version"] = int(req_doc.get("version", 1)) + 1
        try:
            repo.transition_support_request(
                expired,
                expected_status=status,
                expected_version=int(req_doc.get("version", 1)),
            )
            _record_event(
                repo,
                user_id=user_id,
                request_id=request_id,
                event_type="request_expired",
                detail="Support request expired after reaching timeout window.",
            )
            return sanitize_request_for_user(expired)
        except ConcurrentStateConflictError:
            fresh = repo.get_support_request(user_id, request_id)
            return sanitize_request_for_user(fresh) if fresh else None

    # Check backup escalation when primary has not acknowledged by escalation_due_at
    privacy = repo.get_privacy_settings(user_id) or default_privacy_settings(user_id)
    esc_due = parse_iso_utc(str(req_doc.get("escalation_due_at", "")))
    if (
        status == SupportRequestStatus.SENT.value
        and bool(privacy.get("allow_backup_escalation", True))
        and not bool(req_doc.get("escalated_to_backup", False))
        and esc_due is not None
        and current_time >= esc_due
    ):
        contacts = repo.list_trusted_contacts(user_id)
        excluded = set(req_doc.get("notified_contact_ids", []))
        backups = _eligible_contacts(contacts, exclude_contact_ids=excluded)
        if backups:
            backup_contact = backups[0]
            provider = notifier or get_notification_provider(settings, repo)
            next_doc, delivery = _dispatch_to_contact(
                repo=repo,
                settings=settings,
                provider=provider,
                req_doc=req_doc,
                contact=backup_contact,
                user_name=str(req_doc.get("user_name", "BreakLoop user")),
                privacy=privacy,
                now=current_time,
            )
            next_doc["escalated_to_backup"] = True
            next_doc["version"] = int(req_doc.get("version", 1)) + 1
            try:
                repo.transition_support_request(
                    next_doc,
                    expected_status=SupportRequestStatus.SENT.value,
                    expected_version=int(req_doc.get("version", 1)),
                )
                _record_event(
                    repo,
                    user_id=user_id,
                    request_id=request_id,
                    event_type="escalated_to_backup",
                    detail=f"Escalated to backup contact {backup_contact['name']} (delivery={delivery.delivery_status}).",
                    metadata={"contact_id": backup_contact["contact_id"]},
                )
                return sanitize_request_for_user(next_doc)
            except ConcurrentStateConflictError:
                fresh = repo.get_support_request(user_id, request_id)
                return sanitize_request_for_user(fresh) if fresh else None

    return sanitize_request_for_user(req_doc)


def inspect_partner_request_token(
    *,
    repo: BreakLoopRepository,
    raw_token: str,
    now: datetime | None = None,
) -> tuple[dict[str, Any] | None, str | None, int]:
    """Minimal-disclosure view of a support request for an authenticated partner token."""
    current_time = now or datetime.now(UTC)
    req_doc = repo.get_support_request_by_token_hash(hash_token(raw_token))
    if not req_doc:
        return None, "Support link is invalid, expired, or already used.", 404

    contact = repo.get_trusted_contact(
        req_doc["user_id"], str(req_doc.get("active_contact_id", ""))
    )
    if not contact or contact.get("invitation_status") != ContactInvitationStatus.ACCEPTED.value:
        return None, "Your contact access has been revoked or is no longer active.", 403

    expires_dt = parse_iso_utc(str(req_doc.get("expires_at", "")))
    if expires_dt and current_time > expires_dt:
        return None, "This support request has expired.", 410

    status = str(req_doc.get("status"))
    if status in (
        SupportRequestStatus.CANCELLED.value,
        SupportRequestStatus.RESOLVED.value,
        SupportRequestStatus.EXPIRED.value,
    ):
        return None, f"This support request is already {status}.", 410

    privacy = repo.get_privacy_settings(req_doc["user_id"]) or default_privacy_settings(
        req_doc["user_id"]
    )
    allow_trigger = bool(contact.get("share_trigger_context")) or bool(
        privacy.get("share_trigger_context_default")
    )

    return {
        "request_id": req_doc["request_id"],
        "user_name": req_doc.get("user_name", "BreakLoop user"),
        "contact_name": contact["name"],
        "status": status,
        "token_type": req_doc.get("active_token_type", "response"),
        "trigger_summary": req_doc.get("trigger_summary") if allow_trigger else None,
        "user_note": req_doc.get("user_note") or None,
        "shared_user_phone": req_doc.get("shared_user_phone"),
        "expires_at": req_doc.get("expires_at"),
    }, None, 200


def handle_partner_support_action(
    *,
    repo: BreakLoopRepository,
    settings: Settings,
    raw_token: str,
    action: PartnerRequestActionType,
    note: str = "",
    notifier: NotificationProvider | None = None,
    now: datetime | None = None,
) -> tuple[dict[str, Any] | None, str | None, int]:
    """Process single-use partner response with optimistic concurrency control."""
    current_time = now or datetime.now(UTC)
    req_doc = repo.get_support_request_by_token_hash(hash_token(raw_token))
    if not req_doc:
        return None, "Support link is invalid, expired, or already used.", 404

    user_id = req_doc["user_id"]
    contact = repo.get_trusted_contact(
        user_id, str(req_doc.get("active_contact_id", ""))
    )
    if not contact or contact.get("invitation_status") != ContactInvitationStatus.ACCEPTED.value:
        return None, "Your contact access has been revoked.", 403

    expires_dt = parse_iso_utc(str(req_doc.get("expires_at", "")))
    if expires_dt and current_time > expires_dt:
        return None, "This support request has expired.", 410

    current_status = str(req_doc.get("status"))
    current_version = int(req_doc.get("version", 1))
    now_iso = current_time.isoformat()

    if action == PartnerRequestActionType.ACKNOWLEDGE_AVAILABLE:
        if current_status != SupportRequestStatus.SENT.value:
            return None, f"Cannot acknowledge request in '{current_status}' state.", 409

        completion_raw_token = secrets.token_urlsafe(32)
        updated = dict(req_doc)
        updated["status"] = SupportRequestStatus.ACKNOWLEDGED.value
        updated["acknowledged_at"] = now_iso
        updated["acknowledged_by_contact_id"] = contact["contact_id"]
        updated["partner_note"] = note.strip()
        updated["active_token_hash"] = hash_token(completion_raw_token)
        updated["active_token_type"] = "completion"
        updated["updated_at"] = now_iso
        updated["version"] = current_version + 1

        try:
            repo.transition_support_request(
                updated,
                expected_status=SupportRequestStatus.SENT.value,
                expected_version=current_version,
            )
        except ConcurrentStateConflictError as exc:
            return None, str(exc), 409

        _record_event(
            repo,
            user_id=user_id,
            request_id=req_doc["request_id"],
            event_type="request_acknowledged",
            detail=f"{contact['name']} acknowledged availability.",
            metadata={"contact_id": contact["contact_id"]},
        )
        return {
            "status": SupportRequestStatus.ACKNOWLEDGED.value,
            "completion_token": completion_raw_token,
            "shared_user_phone": req_doc.get("shared_user_phone"),
            "message": f"Thank you, {contact['name']}. {req_doc.get('user_name', 'The user')} can see you are available.",
        }, None, 200

    if action == PartnerRequestActionType.UNAVAILABLE:
        if current_status != SupportRequestStatus.SENT.value:
            return None, f"Cannot mark unavailable in '{current_status}' state.", 409

        privacy = repo.get_privacy_settings(user_id) or default_privacy_settings(user_id)
        contacts = repo.list_trusted_contacts(user_id)
        declined_ids = list(
            dict.fromkeys([*req_doc.get("declined_contact_ids", []), contact["contact_id"]])
        )
        excluded = set(req_doc.get("notified_contact_ids", [])) | set(declined_ids)
        backups = (
            _eligible_contacts(contacts, exclude_contact_ids=excluded)
            if bool(privacy.get("allow_backup_escalation", True))
            else []
        )

        updated = dict(req_doc)
        updated["declined_contact_ids"] = declined_ids
        updated["partner_note"] = note.strip()

        if backups:
            backup_contact = backups[0]
            provider = notifier or get_notification_provider(settings, repo)
            updated, delivery = _dispatch_to_contact(
                repo=repo,
                settings=settings,
                provider=provider,
                req_doc=updated,
                contact=backup_contact,
                user_name=str(req_doc.get("user_name", "BreakLoop user")),
                privacy=privacy,
                now=current_time,
            )
            updated["escalated_to_backup"] = True
            updated["version"] = current_version + 1
            try:
                repo.transition_support_request(
                    updated,
                    expected_status=SupportRequestStatus.SENT.value,
                    expected_version=current_version,
                )
            except ConcurrentStateConflictError as exc:
                return None, str(exc), 409

            _record_event(
                repo,
                user_id=user_id,
                request_id=req_doc["request_id"],
                event_type="escalated_after_unavailable",
                detail=f"{contact['name']} was unavailable; escalated to backup {backup_contact['name']} (delivery={delivery.delivery_status}).",
                metadata={"backup_contact_id": backup_contact["contact_id"]},
            )
            return {
                "status": updated["status"],
                "escalated_to_backup": True,
                "message": "Thanks for letting us know quickly. We reached out to a pre-authorized backup contact.",
            }, None, 200

        updated["status"] = SupportRequestStatus.EXPIRED.value
        updated["active_token_hash"] = f"unavailable-{uuid.uuid4().hex}"
        updated["updated_at"] = now_iso
        updated["version"] = current_version + 1
        try:
            repo.transition_support_request(
                updated,
                expected_status=SupportRequestStatus.SENT.value,
                expected_version=current_version,
            )
        except ConcurrentStateConflictError as exc:
            return None, str(exc), 409

        _record_event(
            repo,
            user_id=user_id,
            request_id=req_doc["request_id"],
            event_type="contact_unavailable_no_backup",
            detail=f"{contact['name']} was unavailable and no backup contact was available.",
        )
        return {
            "status": SupportRequestStatus.EXPIRED.value,
            "escalated_to_backup": False,
            "message": "Thank you for responding. No backup contact was available, and the user has been updated.",
        }, None, 200

    # COMPLETE
    if current_status != SupportRequestStatus.ACKNOWLEDGED.value:
        return None, "Request must be acknowledged before marking completed.", 409

    updated = dict(req_doc)
    updated["status"] = SupportRequestStatus.RESOLVED.value
    updated["resolved_at"] = now_iso
    updated["active_token_hash"] = f"resolved-{uuid.uuid4().hex}"
    updated["updated_at"] = now_iso
    updated["version"] = current_version + 1

    try:
        repo.transition_support_request(
            updated,
            expected_status=SupportRequestStatus.ACKNOWLEDGED.value,
            expected_version=current_version,
        )
    except ConcurrentStateConflictError as exc:
        return None, str(exc), 409

    _record_event(
        repo,
        user_id=user_id,
        request_id=req_doc["request_id"],
        event_type="request_resolved",
        detail=f"{contact['name']} marked the support conversation as completed.",
    )
    return {
        "status": SupportRequestStatus.RESOLVED.value,
        "message": "Support conversation marked as completed. Thank you for showing up.",
    }, None, 200
