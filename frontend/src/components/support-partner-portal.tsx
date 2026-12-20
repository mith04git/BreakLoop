"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  HeartHandshake,
  Loader2,
  MessageSquare,
  PhoneCall,
  XCircle,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { SafetyNotice } from "@/components/safety-notice";
import { ThemeToggle } from "@/components/theme-toggle";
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
import type { PartnerInviteView, PartnerRequestView } from "@/lib/types";

export function SupportPartnerPortal() {
  const searchParams = useSearchParams();
  const inviteTokenParam = searchParams.get("invite") || "";
  const requestTokenParam = searchParams.get("token") || "";

  const [manualToken, setManualToken] = React.useState("");
  const [activeInviteToken, setActiveInviteToken] =
    React.useState(inviteTokenParam);
  const [activeRequestToken, setActiveRequestToken] =
    React.useState(requestTokenParam);

  const [loading, setLoading] = React.useState(
    Boolean(inviteTokenParam || requestTokenParam)
  );
  const [error, setError] = React.useState<string | null>(null);
  const [inviteView, setInviteView] = React.useState<PartnerInviteView | null>(
    null
  );
  const [requestView, setRequestView] =
    React.useState<PartnerRequestView | null>(null);
  const [completionToken, setCompletionToken] = React.useState<string | null>(
    null
  );
  const [partnerNote, setPartnerNote] = React.useState("");
  const [actionResult, setActionResult] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const loadTokenDetails = React.useCallback(
    async (inviteTok: string, reqTok: string) => {
      if (!inviteTok && !reqTok) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      setInviteView(null);
      setRequestView(null);

      try {
        if (inviteTok) {
          const res = await apiFetch<{ invitation: PartnerInviteView }>(
            `/support-partner/invite?token=${encodeURIComponent(inviteTok)}`,
            { authenticated: false }
          );
          setInviteView(res.invitation);
        } else if (reqTok) {
          const res = await apiFetch<{ support_request: PartnerRequestView }>(
            `/support-partner/request?token=${encodeURIComponent(reqTok)}`,
            { authenticated: false }
          );
          setRequestView(res.support_request);
          if (res.support_request.token_type === "completion") {
            setCompletionToken(reqTok);
          }
        }
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Could not verify support link."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  React.useEffect(() => {
    if (!inviteTokenParam && !requestTokenParam) return;
    let active = true;
    async function verifyOnMount() {
      try {
        if (inviteTokenParam) {
          const res = await apiFetch<{ invitation: PartnerInviteView }>(
            `/support-partner/invite?token=${encodeURIComponent(inviteTokenParam)}`,
            { authenticated: false }
          );
          if (!active) return;
          setInviteView(res.invitation);
        } else if (requestTokenParam) {
          const res = await apiFetch<{ support_request: PartnerRequestView }>(
            `/support-partner/request?token=${encodeURIComponent(requestTokenParam)}`,
            { authenticated: false }
          );
          if (!active) return;
          setRequestView(res.support_request);
          if (res.support_request.token_type === "completion") {
            setCompletionToken(requestTokenParam);
          }
        }
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Could not verify support link."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void verifyOnMount();
    return () => {
      active = false;
    };
  }, [inviteTokenParam, requestTokenParam]);

  async function handleInviteDecision(decision: "accept" | "decline") {
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{
        invitation_status: string;
        contact_name: string;
        inviter_name: string;
      }>("/support-partner/invite", {
        method: "POST",
        authenticated: false,
        body: JSON.stringify({ token: activeInviteToken, decision }),
      });
      setInviteView(null);
      setActionResult(
        res.invitation_status === "accepted"
          ? `Thank you, ${res.contact_name}. You accepted ${res.inviter_name}'s Support Circle invitation.`
          : `You declined ${res.inviter_name}'s invitation. You will not receive support messages.`
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not record invitation decision."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSupportAction(
    action: "acknowledge_available" | "unavailable" | "complete"
  ) {
    const tokenToUse =
      action === "complete"
        ? completionToken || activeRequestToken
        : activeRequestToken;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{
        status: string;
        completion_token?: string;
        shared_user_phone?: string | null;
        message: string;
      }>("/support-partner/respond", {
        method: "POST",
        authenticated: false,
        body: JSON.stringify({
          token: tokenToUse,
          action,
          note: partnerNote.trim(),
        }),
      });
      setActionResult(res.message);
      if (res.completion_token) {
        setCompletionToken(res.completion_token);
        setRequestView((prev) =>
          prev
            ? {
                ...prev,
                status: "acknowledged",
                token_type: "completion",
                shared_user_phone:
                  res.shared_user_phone ?? prev.shared_user_phone,
              }
            : prev
        );
      } else {
        setRequestView(null);
        setCompletionToken(null);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not submit partner response."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleManualLookup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = manualToken.trim();
    if (!cleaned) return;
    setActionResult(null);

    if (cleaned.includes("invite=")) {
      try {
        const parsed = new URL(cleaned.startsWith("http") ? cleaned : `https://local${cleaned.startsWith("?") ? "" : "/"}${cleaned}`);
        const inviteTok = parsed.searchParams.get("invite")?.trim() ?? "";
        if (inviteTok) {
          setActiveRequestToken("");
          setActiveInviteToken(inviteTok);
          void loadTokenDetails(inviteTok, "");
          return;
        }
      } catch {
        // Fallback to request token lookup
      }
    }

    if (cleaned.includes("token=")) {
      try {
        const parsed = new URL(cleaned.startsWith("http") ? cleaned : `https://local${cleaned.startsWith("?") ? "" : "/"}${cleaned}`);
        const reqTok = parsed.searchParams.get("token")?.trim() ?? "";
        if (reqTok) {
          setActiveInviteToken("");
          setActiveRequestToken(reqTok);
          void loadTokenDetails("", reqTok);
          return;
        }
      } catch {
        // Fallback to raw token lookup
      }
    }

    setActiveInviteToken("");
    setActiveRequestToken(cleaned);
    void loadTokenDetails("", cleaned);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-16 items-center justify-between border-b border-border px-4 sm:px-6">
        <BrandLogo href="/" />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button asChild variant="ghost" size="sm">
            <Link href="/" prefetch={false}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Home
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-4 py-10">
        {loading ? (
          <Card>
            <CardContent className="flex items-center gap-3 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Verifying secure single-use support link...
            </CardContent>
          </Card>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
          >
            {error}
          </div>
        ) : null}

        {actionResult ? (
          <Card className="border-teal/40 bg-secondary/35">
            <CardHeader>
              <div className="flex items-center gap-2 text-forest dark:text-mint">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <CardTitle className="text-lg">Response recorded</CardTitle>
              </div>
              <CardDescription className="text-foreground/90">
                {actionResult}
              </CardDescription>
            </CardHeader>
            {completionToken && requestView?.status === "acknowledged" ? (
              <CardContent className="space-y-4">
                {requestView.shared_user_phone ? (
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm">
                      <a href={`tel:${requestView.shared_user_phone}`}>
                        <PhoneCall className="h-3.5 w-3.5" />
                        Call {requestView.user_name}
                      </a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={`sms:${requestView.shared_user_phone}`}>
                        <MessageSquare className="h-3.5 w-3.5" />
                        Message {requestView.user_name}
                      </a>
                    </Button>
                  </div>
                ) : null}
                <Button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSupportAction("complete")}
                >
                  Mark support conversation completed
                </Button>
              </CardContent>
            ) : null}
          </Card>
        ) : null}

        {/* Invitation View */}
        {inviteView ? (
          <Card>
            <CardHeader className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-teal dark:text-mint">
                  <HeartHandshake className="h-5 w-5" aria-hidden="true" />
                </div>
                <Badge variant="mint" className="capitalize">
                  {inviteView.role} contact
                </Badge>
              </div>
              <CardTitle className="font-serif text-2xl">
                Support Circle Invitation
              </CardTitle>
              <CardDescription>
                <strong>{inviteView.inviter_name}</strong> invited you (
                {inviteView.contact_name}, {inviteView.relationship}) to be part
                of their smoking cessation Support Circle.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ul className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                <li>
                  • You will only receive requests when {inviteView.inviter_name}{" "}
                  explicitly asks for support.
                </li>
                <li>
                  • BreakLoop never shares wearable heart rate or medical data.
                </li>
                <li>
                  • This single-use link expires{" "}
                  {formatShortTimestamp(inviteView.expires_at)}.
                </li>
              </ul>

              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleInviteDecision("accept")}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Accept invitation
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={submitting}
                  onClick={() => handleInviteDecision("decline")}
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  Decline
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* Incoming Support Request View */}
        {requestView && !actionResult ? (
          <Card>
            <CardHeader className="space-y-2">
              <div className="flex items-center justify-between">
                <Badge variant="teal">Support check-in request</Badge>
                <span className="text-xs text-muted-foreground">
                  Expires {formatShortTimestamp(requestView.expires_at)}
                </span>
              </div>
              <CardTitle className="font-serif text-2xl">
                {requestView.user_name} asked for a supportive check-in
              </CardTitle>
              <CardDescription>
                Hi {requestView.contact_name}, {requestView.user_name} is
                navigating a craving and would appreciate a calm, friendly
                conversation.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {requestView.trigger_summary ? (
                <div className="rounded-xl border border-border bg-background/60 px-3.5 py-2.5 text-xs">
                  <strong>Shared context:</strong>{" "}
                  {requestView.trigger_summary}
                </div>
              ) : null}
              {requestView.user_note ? (
                <div className="rounded-xl border border-border bg-background/60 px-3.5 py-2.5 text-xs">
                  <strong>Note from {requestView.user_name}:</strong> &ldquo;
                  {requestView.user_note}&rdquo;
                </div>
              ) : null}

              {requestView.shared_user_phone ? (
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm">
                    <a href={`tel:${requestView.shared_user_phone}`}>
                      <PhoneCall className="h-3.5 w-3.5" />
                      Call {requestView.user_name}
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <a href={`sms:${requestView.shared_user_phone}`}>
                      <MessageSquare className="h-3.5 w-3.5" />
                      Text {requestView.user_name}
                    </a>
                  </Button>
                </div>
              ) : null}

              {requestView.token_type === "response" ? (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="sp-note">Optional reply note</Label>
                    <Textarea
                      id="sp-note"
                      placeholder="e.g., Calling you in 2 minutes!"
                      value={partnerNote}
                      onChange={(e) => setPartnerNote(e.target.value)}
                      className="min-h-16"
                    />
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        handleSupportAction("acknowledge_available")
                      }
                    >
                      I&apos;m available — Acknowledge
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={submitting}
                      onClick={() => handleSupportAction("unavailable")}
                    >
                      I&apos;m unavailable right now
                    </Button>
                  </div>
                </>
              ) : (
                <Button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSupportAction("complete")}
                >
                  Mark support conversation completed
                </Button>
              )}
            </CardContent>
          </Card>
        ) : null}

        {/* Fallback when visited directly without URL token */}
        {!loading && !inviteView && !requestView && !actionResult ? (
          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-2xl">
                Trusted Support Partner Portal
              </CardTitle>
              <CardDescription>
                Open the single-use invitation or support link sent to your
                email, or paste a support token below.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleManualLookup} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sp-token">Support request token</Label>
                  <Input
                    id="sp-token"
                    placeholder="Paste token from support link..."
                    value={manualToken}
                    onChange={(e) => setManualToken(e.target.value)}
                  />
                </div>
                <Button type="submit" size="sm">
                  Verify link token
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : null}

        <SafetyNotice
          title="Privacy & non-clinical boundary"
          message="Support Partners only see minimal check-in details permitted by the user. Smartwatch readings and detailed recovery history are never disclosed."
        />
      </main>
    </div>
  );
}
