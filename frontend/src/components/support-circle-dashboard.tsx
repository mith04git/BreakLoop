"use client";

import * as React from "react";
import Link from "next/link";
import {
  Ban,
  CheckCircle2,
  Clock,
  ExternalLink,
  HeartHandshake,
  Loader2,
  Mail,
  Pencil,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { AuthGuard } from "@/components/auth-guard";
import { SafetyNotice } from "@/components/safety-notice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiClientError, apiFetch } from "@/lib/auth-client";
import { formatShortTimestamp } from "@/lib/format";
import type {
  ContactInvitationStatus,
  ContactRole,
  SimulatedOutboxEmail,
  SupportEventRecord,
  SupportRequestRecord,
  SupportRequestStatus,
  TrustedContact,
} from "@/lib/types";

const INVITE_STATUS_BADGE: Record<
  ContactInvitationStatus,
  { label: string; variant: "mint" | "outline" | "teal" }
> = {
  accepted: { label: "Accepted", variant: "mint" },
  pending: { label: "Pending acceptance", variant: "teal" },
  declined: { label: "Declined", variant: "outline" },
  revoked: { label: "Revoked", variant: "outline" },
};

const REQUEST_STATUS_BADGE: Record<
  SupportRequestStatus,
  { label: string; variant: "mint" | "outline" | "teal" }
> = {
  requested: { label: "Requested", variant: "outline" },
  queued: { label: "Queued", variant: "outline" },
  sent: { label: "Sent", variant: "teal" },
  acknowledged: { label: "Acknowledged", variant: "mint" },
  resolved: { label: "Resolved", variant: "mint" },
  cancelled: { label: "Cancelled", variant: "outline" },
  expired: { label: "Expired", variant: "outline" },
  failed: { label: "Failed", variant: "outline" },
};

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `sup-${crypto.randomUUID()}`;
  }
  return `sup-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function SupportCircleInner() {
  const [contacts, setContacts] = React.useState<TrustedContact[]>([]);
  const [requests, setRequests] = React.useState<SupportRequestRecord[]>([]);
  const [events, setEvents] = React.useState<SupportEventRecord[]>([]);
  const [outbox, setOutbox] = React.useState<SimulatedOutboxEmail[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [banner, setBanner] = React.useState<string | null>(null);

  // Add contact form
  const [name, setName] = React.useState("");
  const [relationship, setRelationship] = React.useState("Close friend");
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<ContactRole>("primary");
  const [shareTrigger, setShareTrigger] = React.useState(false);
  const [sharePhone, setSharePhone] = React.useState(false);
  const [userPhone, setUserPhone] = React.useState("");
  const [inviting, setInviting] = React.useState(false);

  // Inline edit contact
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editRole, setEditRole] = React.useState<ContactRole>("primary");
  const [editNotify, setEditNotify] = React.useState(true);
  const [editShareTrigger, setEditShareTrigger] = React.useState(false);

  // Request human support form
  const [triggerSummary, setTriggerSummary] = React.useState("");
  const [userNote, setUserNote] = React.useState("");
  const [sharePhoneOnReq, setSharePhoneOnReq] = React.useState(false);
  const [requesting, setRequesting] = React.useState(false);

  // Feedback form per request
  const [feedbackReqId, setFeedbackReqId] = React.useState<string | null>(null);
  const [fbHelped, setFbHelped] = React.useState(true);
  const [fbQuality, setFbQuality] = React.useState(5);
  const [fbNote, setFbNote] = React.useState("");

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [contactsRes, reqsRes] = await Promise.all([
        apiFetch<{
          contacts: TrustedContact[];
          simulated_outbox?: SimulatedOutboxEmail[];
        }>("/support-circle/contacts"),
        apiFetch<{
          requests: SupportRequestRecord[];
          events: SupportEventRecord[];
          simulated_outbox?: SimulatedOutboxEmail[];
        }>("/support-circle/requests"),
      ]);
      setContacts(contactsRes.contacts || []);
      setRequests(reqsRes.requests || []);
      setEvents(reqsRes.events || []);
      setOutbox(
        reqsRes.simulated_outbox?.length
          ? reqsRes.simulated_outbox
          : contactsRes.simulated_outbox || []
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not load Support Circle."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [contactsRes, reqsRes] = await Promise.all([
          apiFetch<{
            contacts: TrustedContact[];
            simulated_outbox?: SimulatedOutboxEmail[];
          }>("/support-circle/contacts"),
          apiFetch<{
            requests: SupportRequestRecord[];
            events: SupportEventRecord[];
            simulated_outbox?: SimulatedOutboxEmail[];
          }>("/support-circle/requests"),
        ]);
        if (!active) return;
        setContacts(contactsRes.contacts || []);
        setRequests(reqsRes.requests || []);
        setEvents(reqsRes.events || []);
        setOutbox(
          reqsRes.simulated_outbox?.length
            ? reqsRes.simulated_outbox
            : contactsRes.simulated_outbox || []
        );
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Could not load Support Circle."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  async function handleInviteContact(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviting(true);
    setError(null);
    setBanner(null);

    try {
      const res = await apiFetch<{
        contact: TrustedContact;
        delivery: {
          delivery_status: string;
          is_simulated: boolean;
          error_message?: string | null;
        };
      }>("/support-circle/contacts", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          relationship: relationship.trim(),
          email: email.trim(),
          role,
          notify_on_explicit_request: true,
          share_trigger_context: shareTrigger,
          share_user_phone: sharePhone,
          user_phone: userPhone.trim() || null,
        }),
      });
      setName("");
      setEmail("");
      setBanner(
        res.delivery.delivery_status === "failed"
          ? `Contact saved as pending, but invitation delivery failed: ${res.delivery.error_message || "check SES configuration"}.`
          : res.delivery.is_simulated
            ? `Invitation created for ${res.contact.name} (simulated local dev outbox — check the Outbox panel below to open the accept link).`
            : `Invitation handed off to Amazon SES for ${res.contact.name}. They must accept before receiving support requests.`
      );
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not invite trusted contact."
      );
    } finally {
      setInviting(false);
    }
  }

  function beginEdit(contact: TrustedContact) {
    setEditingId(contact.contact_id);
    setEditRole(contact.role);
    setEditNotify(contact.notify_on_explicit_request);
    setEditShareTrigger(contact.share_trigger_context);
  }

  async function saveEdit(contactId: string) {
    setError(null);
    try {
      await apiFetch(`/support-circle/contacts/${contactId}`, {
        method: "PATCH",
        body: JSON.stringify({
          role: editRole,
          notify_on_explicit_request: editNotify,
          share_trigger_context: editShareTrigger,
        }),
      });
      setEditingId(null);
      setBanner("Trusted contact preferences updated.");
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not update contact."
      );
    }
  }

  async function handleRevoke(contactId: string) {
    setError(null);
    try {
      await apiFetch(`/support-circle/contacts/${contactId}/revoke`, {
        method: "POST",
      });
      setBanner("Contact access revoked immediately.");
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not revoke contact."
      );
    }
  }

  async function handleDelete(contactId: string) {
    setError(null);
    try {
      await apiFetch(`/support-circle/contacts/${contactId}`, {
        method: "DELETE",
      });
      setBanner("Contact removed from your Support Circle.");
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not remove contact."
      );
    }
  }

  async function handleCreateSupportRequest(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setRequesting(true);
    setError(null);
    setBanner(null);

    try {
      const res = await apiFetch<{
        created: boolean;
        message: string;
        request: SupportRequestRecord | null;
      }>("/support-circle/requests", {
        method: "POST",
        body: JSON.stringify({
          idempotency_key: makeIdempotencyKey(),
          trigger_summary: triggerSummary.trim(),
          user_note: userNote.trim(),
          share_contact_phone: sharePhoneOnReq,
        }),
      });
      setUserNote("");
      setBanner(res.message);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not submit support request."
      );
    } finally {
      setRequesting(false);
    }
  }

  async function handleRequestAction(
    requestId: string,
    action: "cancel" | "retry" | "escalate"
  ) {
    setError(null);
    setBanner(null);
    try {
      await apiFetch(`/support-circle/requests/${requestId}/${action}`, {
        method: "POST",
      });
      setBanner(
        action === "cancel"
          ? "Support request cancelled."
          : action === "retry"
            ? "Bounded retry executed."
            : "Evaluated timeout & backup escalation rules."
      );
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : `Could not ${action} support request.`
      );
    }
  }

  async function handleSubmitInteractionFeedback(
    event: React.FormEvent<HTMLFormElement>,
    requestId: string
  ) {
    event.preventDefault();
    setError(null);
    try {
      await apiFetch(`/support-circle/requests/${requestId}/feedback`, {
        method: "POST",
        body: JSON.stringify({
          helped: fbHelped,
          conversation_quality: Number(fbQuality),
          note: fbNote.trim(),
        }),
      });
      setFeedbackReqId(null);
      setFbNote("");
      setBanner("Thank you for sharing feedback about this support conversation.");
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not save interaction feedback."
      );
    }
  }

  const acceptedCount = contacts.filter(
    (c) => c.invitation_status === "accepted" && c.notify_on_explicit_request
  ).length;

  if (loading && contacts.length === 0 && requests.length === 0) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="h-9 w-64 animate-pulse rounded-xl bg-muted" />
        <div className="h-56 w-full animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-card text-teal dark:text-mint">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
              Trusted Support Circle
            </h1>
            <p className="text-sm text-muted-foreground">
              Consent-gated human support: contacts accept before receiving any
              outreach, and nothing is ever sent automatically.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={acceptedCount > 0 ? "mint" : "outline"}>
            {acceptedCount} accepted contact{acceptedCount === 1 ? "" : "s"}
          </Badge>
          <Button asChild variant="outline" size="sm">
            <Link href="/settings">Consent & Privacy Settings</Link>
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={loadAll}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          {error}
        </div>
      ) : null}

      {banner ? (
        <div className="flex items-center gap-2 rounded-2xl border border-teal/40 bg-mint/25 px-4 py-3 text-xs font-medium text-forest dark:bg-mint/15 dark:text-mint">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {banner}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Add & Invite Trusted Contact */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="h-4 w-4 text-teal" aria-hidden="true" />
              Invite a trusted contact
            </CardTitle>
            <CardDescription>
              Sends a single-use invitation link. They must explicitly accept
              before receiving support requests.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleInviteContact} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="sc-name">Name</Label>
                  <Input
                    id="sc-name"
                    placeholder="e.g., Riya"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sc-rel">Relationship</Label>
                  <Input
                    id="sc-rel"
                    placeholder="e.g., Sister, Close friend"
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="sc-email">Email address</Label>
                  <Input
                    id="sc-email"
                    type="email"
                    placeholder="friend@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sc-role">Priority role</Label>
                  <select
                    id="sc-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as ContactRole)}
                    className="flex h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                  >
                    <option value="primary">Primary contact</option>
                    <option value="backup">Backup escalation contact</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-border bg-background/60 p-3.5 text-xs">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={shareTrigger}
                    onChange={(e) => setShareTrigger(e.target.checked)}
                    className="h-4 w-4 accent-teal"
                  />
                  <span>
                    Permit sharing optional trigger summary (never wearable or
                    medical stats)
                  </span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={sharePhone}
                    onChange={(e) => setSharePhone(e.target.checked)}
                    className="h-4 w-4 accent-teal"
                  />
                  <span>
                    Permit sharing my phone number so they can call/text when
                    needed
                  </span>
                </label>
                {sharePhone ? (
                  <Input
                    placeholder="Your phone number (optional)"
                    value={userPhone}
                    onChange={(e) => setUserPhone(e.target.value)}
                    className="mt-2 h-9"
                  />
                ) : null}
              </div>

              <Button type="submit" className="w-full" disabled={inviting}>
                {inviting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending invitation...
                  </>
                ) : (
                  <>
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    Send Support Circle invitation
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* User-Authorized Support Request Trigger */}
        <Card className="border-teal/35 lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <HeartHandshake className="h-4 w-4 text-teal" aria-hidden="true" />
              Request human support now
            </CardTitle>
            <CardDescription>
              Explicitly sends a compassionate check-in request to your accepted
              primary contact (with cooldown, idempotency, and backup escalation).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateSupportRequest} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="sr-trigger">
                  Optional context (shared only if permitted)
                </Label>
                <Input
                  id="sr-trigger"
                  placeholder="e.g., Festive party or tough afternoon"
                  value={triggerSummary}
                  onChange={(e) => setTriggerSummary(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sr-note">Personal note for your contact</Label>
                <Textarea
                  id="sr-note"
                  placeholder="e.g., Hey, navigating a strong urge — could you chat for 5 minutes?"
                  value={userNote}
                  onChange={(e) => setUserNote(e.target.value)}
                  className="min-h-16"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={sharePhoneOnReq}
                  onChange={(e) => setSharePhoneOnReq(e.target.checked)}
                  className="h-4 w-4 accent-teal"
                />
                <span>
                  Allow this contact to see my phone number on this request
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">
                  {acceptedCount === 0
                    ? "Invite and confirm at least 1 accepted contact first."
                    : "Never triggered automatically from smartwatch signals."}
                </span>
                <Button
                  type="submit"
                  disabled={requesting || acceptedCount === 0}
                >
                  {requesting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" aria-hidden="true" />
                      Send support request
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Contacts List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Your Support Circle contacts ({contacts.length})
          </CardTitle>
          <CardDescription>
            Manage consent, priority tier, or revoke access at any time.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {contacts.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No trusted contacts added yet. Invite a friend or family member
              above.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {contacts.map((contact) => {
                const statusBadge =
                  INVITE_STATUS_BADGE[contact.invitation_status];
                const isEditing = editingId === contact.contact_id;
                return (
                  <li key={contact.contact_id} className="space-y-3 py-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-foreground">
                            {contact.name}
                          </span>
                          <Badge variant="outline" className="capitalize">
                            {contact.role}
                          </Badge>
                          <Badge variant={statusBadge.variant}>
                            {statusBadge.label}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            · {contact.relationship}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {contact.email} · Trigger context:{" "}
                          {contact.share_trigger_context ? "Shared" : "Hidden"}{" "}
                          · Phone:{" "}
                          {contact.share_user_phone ? "Permitted" : "Hidden"}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            isEditing ? setEditingId(null) : beginEdit(contact)
                          }
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </Button>
                        {contact.invitation_status !== "revoked" ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleRevoke(contact.contact_id)}
                          >
                            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                            Revoke
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${contact.name}`}
                          onClick={() => handleDelete(contact.contact_id)}
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="grid gap-3 rounded-xl border border-border bg-background/60 p-3.5 text-xs sm:grid-cols-4">
                        <select
                          aria-label="Edit role"
                          value={editRole}
                          onChange={(e) =>
                            setEditRole(e.target.value as ContactRole)
                          }
                          className="h-9 rounded-lg border border-border bg-card px-2.5"
                        >
                          <option value="primary">Primary</option>
                          <option value="backup">Backup</option>
                        </select>
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={editNotify}
                            onChange={(e) => setEditNotify(e.target.checked)}
                            className="accent-teal"
                          />
                          Notify on request
                        </label>
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={editShareTrigger}
                            onChange={(e) =>
                              setEditShareTrigger(e.target.checked)
                            }
                            className="accent-teal"
                          />
                          Share trigger
                        </label>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => saveEdit(contact.contact_id)}
                        >
                          Save changes
                        </Button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Support Request Status, Escalation, Retry, Cancel & Feedback */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Support requests & lifecycle status ({requests.length})
          </CardTitle>
          <CardDescription>
            Tracks actual delivery status, idempotency, retries, backup
            escalation, and conversation feedback.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No support requests sent yet.
            </p>
          ) : (
            <ul className="space-y-3">
              {requests.map((req) => {
                const badge = REQUEST_STATUS_BADGE[req.status];
                const isActive = [
                  "requested",
                  "queued",
                  "sent",
                  "acknowledged",
                ].includes(req.status);
                return (
                  <li
                    key={req.request_id}
                    className="space-y-3 rounded-2xl border border-border bg-background/60 p-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                          <span className="font-mono text-xs text-muted-foreground">
                            {req.intervention_id}
                          </span>
                          {req.active_contact_name ? (
                            <span className="text-sm font-medium">
                              → {req.active_contact_name} (
                              {req.active_contact_role})
                            </span>
                          ) : null}
                          {req.escalated_to_backup ? (
                            <Badge variant="teal">Escalated to backup</Badge>
                          ) : null}
                          {req.last_delivery?.is_simulated ? (
                            <Badge variant="outline">Simulated outbox</Badge>
                          ) : req.last_delivery?.delivery_status ===
                            "accepted_by_ses" ? (
                            <Badge variant="outline">Accepted by SES</Badge>
                          ) : null}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Created {formatShortTimestamp(req.created_at)}
                          {req.last_delivery?.error_message
                            ? ` · Error: ${req.last_delivery.error_message}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {isActive ? (
                          <>
                            {req.status === "sent" ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  handleRequestAction(
                                    req.request_id,
                                    "escalate"
                                  )
                                }
                              >
                                <Clock className="h-3.5 w-3.5" />
                                Check timeout
                              </Button>
                            ) : null}
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                handleRequestAction(req.request_id, "cancel")
                              }
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Cancel
                            </Button>
                          </>
                        ) : null}

                        {req.status === "failed" && req.retry_eligible ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              handleRequestAction(req.request_id, "retry")
                            }
                          >
                            Retry delivery
                          </Button>
                        ) : null}

                        {["acknowledged", "resolved"].includes(req.status) &&
                        !req.interaction_feedback ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => setFeedbackReqId(req.request_id)}
                          >
                            Add feedback
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    {feedbackReqId === req.request_id ? (
                      <form
                        onSubmit={(e) =>
                          handleSubmitInteractionFeedback(e, req.request_id)
                        }
                        className="space-y-3 rounded-xl border border-border bg-card p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-4">
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={fbHelped}
                              onChange={(e) => setFbHelped(e.target.checked)}
                              className="accent-teal"
                            />
                            Did talking help?
                          </label>
                          <label className="flex items-center gap-2">
                            Quality (1–5):
                            <input
                              type="number"
                              min={1}
                              max={5}
                              value={fbQuality}
                              onChange={(e) =>
                                setFbQuality(Number(e.target.value))
                              }
                              className="w-14 rounded-lg border border-border bg-background px-2 py-1"
                            />
                          </label>
                        </div>
                        <Input
                          placeholder="Optional note about this support conversation"
                          value={fbNote}
                          onChange={(e) => setFbNote(e.target.value)}
                        />
                        <div className="flex gap-2">
                          <Button type="submit" size="sm">
                            Save feedback
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setFeedbackReqId(null)}
                          >
                            Close
                          </Button>
                        </div>
                      </form>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Local Dev Simulated Outbox & Audit Log */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">
                Local dev simulated outbox
              </CardTitle>
              <Badge variant="outline">Simulated delivery only</Badge>
            </div>
            <CardDescription>
              Explicitly simulated emails for local testing without AWS SES.
              Open links directly to test the `/support-partner` portal.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {outbox.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No simulated outbox messages yet (production uses Amazon SES).
              </p>
            ) : (
              <ul className="space-y-3">
                {outbox.slice(0, 6).map((mail) => (
                  <li
                    key={mail.message_id}
                    className="rounded-xl border border-border bg-background/60 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        To: {mail.recipient_email}
                      </span>
                      <Badge variant="outline">{mail.delivery_status}</Badge>
                    </div>
                    <p className="mt-1 font-medium">{mail.subject}</p>
                    <p className="mt-1 whitespace-pre-line text-muted-foreground">
                      {mail.body_text}
                    </p>
                    {mail.action_url ? (
                      <div className="mt-2">
                        <Button asChild variant="secondary" size="sm">
                          <a href={mail.action_url}>
                            Open Partner Link
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-teal" aria-hidden="true" />
              Support Circle audit log
            </CardTitle>
            <CardDescription>
              Immutable record of invitations, revocations, requests, and
              escalations.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {events.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No audit events recorded yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {events.slice(0, 12).map((ev) => (
                  <li
                    key={ev.event_id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-border/70 bg-background/60 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-foreground">
                        {ev.event_type}
                      </span>
                      <p className="text-muted-foreground">{ev.detail}</p>
                    </div>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {formatShortTimestamp(ev.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <SafetyNotice
        title="Compassionate human support boundary"
        message="BreakLoop never contacts another person automatically from wearable signals, never shames users, and keeps email content minimal without disclosing sensitive health records."
      />
    </div>
  );
}

export function SupportCircleDashboard() {
  return (
    <AuthGuard moduleName="Support Circle">
      {() => <SupportCircleInner />}
    </AuthGuard>
  );
}
