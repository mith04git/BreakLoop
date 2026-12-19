"use client";

import * as React from "react";
import {
  Ban,
  CheckCircle2,
  Loader2,
  Settings,
  ShieldAlert,
  Trash2,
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
import { ApiClientError, apiFetch } from "@/lib/auth-client";
import type {
  PrivacySettings,
  RecoveryHistoryDeleteScope,
  TrustedContact,
} from "@/lib/types";

function SettingsInner() {
  const [privacy, setPrivacy] = React.useState<PrivacySettings | null>(null);
  const [contacts, setContacts] = React.useState<TrustedContact[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [deletingScope, setDeletingScope] =
    React.useState<RecoveryHistoryDeleteScope | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [banner, setBanner] = React.useState<string | null>(null);

  const loadSettings = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        privacy: PrivacySettings;
        contacts: TrustedContact[];
      }>("/settings/privacy");
      setPrivacy(res.privacy);
      setContacts(res.contacts || []);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not load privacy settings."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await apiFetch<{
          privacy: PrivacySettings;
          contacts: TrustedContact[];
        }>("/settings/privacy");
        if (!active) return;
        setPrivacy(res.privacy);
        setContacts(res.contacts || []);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Could not load privacy settings."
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

  async function handleSavePrivacy(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!privacy) return;
    setSaving(true);
    setError(null);
    setBanner(null);

    try {
      const res = await apiFetch<{ privacy: PrivacySettings }>(
        "/settings/privacy",
        {
          method: "PUT",
          body: JSON.stringify({
            wearable_sync_enabled: privacy.wearable_sync_enabled,
            support_circle_enabled: privacy.support_circle_enabled,
            allow_backup_escalation: privacy.allow_backup_escalation,
            share_trigger_context_default:
              privacy.share_trigger_context_default,
            share_user_phone_default: privacy.share_user_phone_default,
            user_phone: privacy.user_phone?.trim() || null,
            support_cooldown_minutes: Number(privacy.support_cooldown_minutes),
            request_expiry_minutes: Number(privacy.request_expiry_minutes),
            escalation_timeout_minutes: Number(
              privacy.escalation_timeout_minutes
            ),
          }),
        }
      );
      setPrivacy(res.privacy);
      setBanner("Privacy, consent, and notification preferences saved.");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not save privacy settings."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRevokeContact(contactId: string) {
    setError(null);
    setBanner(null);
    try {
      await apiFetch(`/support-circle/contacts/${contactId}/revoke`, {
        method: "POST",
      });
      setBanner("Contact access revoked immediately.");
      await loadSettings();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not revoke contact access."
      );
    }
  }

  async function handleDeleteHistory(scope: RecoveryHistoryDeleteScope) {
    setDeletingScope(scope);
    setError(null);
    setBanner(null);
    try {
      const res = await apiFetch<{
        scope: string;
        deleted_counts: Record<string, number>;
      }>(`/settings/recovery-history?scope=${scope}`, { method: "DELETE" });
      const total = Object.values(res.deleted_counts).reduce(
        (acc, v) => acc + v,
        0
      );
      setBanner(
        `Deleted ${total} record(s) under scope '${scope.replaceAll("_", " ")}'.`
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not delete recovery history."
      );
    } finally {
      setDeletingScope(null);
    }
  }

  if (loading && !privacy) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="h-9 w-64 animate-pulse rounded-xl bg-muted" />
        <div className="h-56 w-full animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  if (!privacy) return null;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-card text-teal dark:text-mint">
          <Settings className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h1 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
            Privacy, Consent & Data Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Control optional wearable permissions, Support Circle consent, minimal
            data sharing, and recovery history deletion.
          </p>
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

      <form onSubmit={handleSavePrivacy} className="space-y-6">
        <div className="grid gap-6 md:grid-cols-2">
          {/* Wearable Data Permissions */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Optional wearable data permissions
              </CardTitle>
              <CardDescription>
                All core cessation tools work fully without a smartwatch or
                Health Connect synchronization.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-background/60 p-3.5">
                <input
                  type="checkbox"
                  checked={privacy.wearable_sync_enabled}
                  onChange={(e) =>
                    setPrivacy({
                      ...privacy,
                      wearable_sync_enabled: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-4 w-4 accent-teal"
                />
                <span>
                  Allow optional Android Health Connect import and manual
                  physiological logging on `/wearable`
                </span>
              </label>
            </CardContent>
          </Card>

          {/* Support Circle Consent & Data Sharing */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Support Circle consent & sharing defaults
              </CardTitle>
              <CardDescription>
                Emails stay minimal and never disclose wearable metrics or
                recovery history.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-background/60 p-3">
                <input
                  type="checkbox"
                  checked={privacy.support_circle_enabled}
                  onChange={(e) =>
                    setPrivacy({
                      ...privacy,
                      support_circle_enabled: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-4 w-4 accent-teal"
                />
                <span>
                  Enable user-authorized Support Circle outreach (never
                  auto-triggered from vulnerability scores)
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-background/60 p-3">
                <input
                  type="checkbox"
                  checked={privacy.allow_backup_escalation}
                  onChange={(e) =>
                    setPrivacy({
                      ...privacy,
                      allow_backup_escalation: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-4 w-4 accent-teal"
                />
                <span>
                  Allow pre-authorized backup contact escalation if primary is
                  unavailable or times out
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-background/60 p-3">
                <input
                  type="checkbox"
                  checked={privacy.share_trigger_context_default}
                  onChange={(e) =>
                    setPrivacy({
                      ...privacy,
                      share_trigger_context_default: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-4 w-4 accent-teal"
                />
                <span>
                  Share optional trigger context by default on support requests
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-background/60 p-3">
                <input
                  type="checkbox"
                  checked={privacy.share_user_phone_default}
                  onChange={(e) =>
                    setPrivacy({
                      ...privacy,
                      share_user_phone_default: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-4 w-4 accent-teal"
                />
                <span>
                  Permit sharing my phone number with accepted contacts when I
                  request support
                </span>
              </label>

              <div className="space-y-1.5 pt-1">
                <Label htmlFor="set-phone">Your phone number (optional)</Label>
                <Input
                  id="set-phone"
                  placeholder="+91-..."
                  value={privacy.user_phone || ""}
                  onChange={(e) =>
                    setPrivacy({ ...privacy, user_phone: e.target.value })
                  }
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Reliability & Cooldown Windows */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Notification reliability & cooldown windows
            </CardTitle>
            <CardDescription>
              Prevents duplicate outreach and controls when unacknowledged
              requests escalate or expire.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="set-cool">Support cooldown (min)</Label>
              <Input
                id="set-cool"
                type="number"
                min={5}
                max={240}
                value={privacy.support_cooldown_minutes}
                onChange={(e) =>
                  setPrivacy({
                    ...privacy,
                    support_cooldown_minutes: Number(e.target.value),
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="set-esc">Backup escalation delay (min)</Label>
              <Input
                id="set-esc"
                type="number"
                min={1}
                max={60}
                value={privacy.escalation_timeout_minutes}
                onChange={(e) =>
                  setPrivacy({
                    ...privacy,
                    escalation_timeout_minutes: Number(e.target.value),
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="set-exp">Request expiration (min)</Label>
              <Input
                id="set-exp"
                type="number"
                min={15}
                max={360}
                value={privacy.request_expiry_minutes}
                onChange={(e) =>
                  setPrivacy({
                    ...privacy,
                    request_expiry_minutes: Number(e.target.value),
                  })
                }
              />
            </div>
          </CardContent>
        </Card>

        <Button type="submit" disabled={saving}>
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving settings...
            </>
          ) : (
            "Save privacy & notification settings"
          )}
        </Button>
      </form>

      {/* Contact Access Revocation */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Contact access revocation</CardTitle>
          <CardDescription>
            Immediately revoke any contact&apos;s invitation or active Support
            Circle access.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {contacts.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No Support Circle contacts configured.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {contacts.map((c) => (
                <li
                  key={c.contact_id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <span className="font-medium">{c.name}</span>{" "}
                    <span className="text-xs text-muted-foreground">
                      ({c.email})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="capitalize">
                      {c.invitation_status}
                    </Badge>
                    {c.invitation_status !== "revoked" ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleRevokeContact(c.contact_id)}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Revoke access
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Scoped Recovery History Deletion */}
      <Card className="border-red-300/60 dark:border-red-900/50">
        <CardHeader>
          <div className="flex items-center gap-2 text-red-700 dark:text-red-300">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            <CardTitle className="text-base">
              Recovery history deletion
            </CardTitle>
          </div>
          <CardDescription>
            Permanently remove specific categories of your recovery data at any
            time.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2.5">
          {(
            [
              { scope: "sensor_records", label: "Delete sensor records" },
              { scope: "craving_sessions", label: "Delete craving sessions" },
              {
                scope: "vulnerability_history",
                label: "Delete insights history",
              },
              { scope: "support_history", label: "Delete support history" },
              { scope: "festive_events", label: "Delete Festive Shield events" },
              { scope: "all_recovery_data", label: "Delete all recovery data" },
            ] as const
          ).map((item) => (
            <Button
              key={item.scope}
              type="button"
              variant={
                item.scope === "all_recovery_data" ? "secondary" : "outline"
              }
              size="sm"
              disabled={deletingScope !== null}
              onClick={() => handleDeleteHistory(item.scope)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {deletingScope === item.scope ? "Deleting..." : item.label}
            </Button>
          ))}
        </CardContent>
      </Card>

      <SafetyNotice />
    </div>
  );
}

export function SettingsDashboard() {
  return (
    <AuthGuard moduleName="Privacy & Settings">
      {() => <SettingsInner />}
    </AuthGuard>
  );
}
