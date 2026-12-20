"use client";

import * as React from "react";
import Link from "next/link";
import {
  BellRing,
  CalendarHeart,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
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
  FestiveCheckInSlot,
  FestiveEventRecord,
  FestiveEventType,
  NYEDemoResponse,
} from "@/lib/types";

const EVENT_TYPE_OPTIONS: Array<{ value: FestiveEventType; label: string }> = [
  { value: "christmas_party", label: "Christmas party" },
  { value: "new_year_celebration", label: "New Year celebration" },
  { value: "winter_wedding", label: "Winter wedding" },
  { value: "custom", label: "Custom event" },
];

const COMMON_FESTIVE_TRIGGERS = [
  "Social gathering",
  "Alcohol / toasts",
  "Friends smoking outside",
  "Late-night fatigue",
  "Old smoking routines",
  "Stressful conversation",
];

const COPING_CATEGORY_OPTIONS = [
  { id: "breathing", label: "Guided breathing" },
  { id: "delay_timer", label: "Delay timer" },
  { id: "grounding", label: "Grounding reset" },
  { id: "distraction", label: "Quick distraction" },
  { id: "habit_replacement", label: "Habit replacement" },
];

const COMMON_TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "America/New_York",
  "Europe/London",
  "Asia/Singapore",
  "Australia/Sydney",
];

interface AcceptedPartnerSummary {
  contact_id: string;
  name: string;
  relationship: string;
  role: string;
}

function defaultStartLocalInput(): string {
  const dt = new Date(Date.now() + 2 * 3600 * 1000);
  dt.setMinutes(0, 0, 0);
  return new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function defaultEndLocalInput(): string {
  const dt = new Date(Date.now() + 6 * 3600 * 1000);
  dt.setMinutes(0, 0, 0);
  return new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function FestiveShieldInner() {
  const [activeTab, setActiveTab] = React.useState<"events" | "demo">("events");
  const [events, setEvents] = React.useState<FestiveEventRecord[]>([]);
  const [acceptedContacts, setAcceptedContacts] = React.useState<
    AcceptedPartnerSummary[]
  >([]);
  const [selectedEventId, setSelectedEventId] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  // Create / Edit event form state
  const [showForm, setShowForm] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [eventType, setEventType] =
    React.useState<FestiveEventType>("christmas_party");
  const [timezoneName, setTimezoneName] = React.useState("Asia/Kolkata");
  const [startsAtInput, setStartsAtInput] = React.useState(defaultStartLocalInput);
  const [endsAtInput, setEndsAtInput] = React.useState(defaultEndLocalInput);
  const [locationLabel, setLocationLabel] = React.useState("");
  const [expectedTriggers, setExpectedTriggers] = React.useState<string[]>([
    "Social gathering",
    "Alcohol / toasts",
  ]);
  const [customTriggerInput, setCustomTriggerInput] = React.useState("");
  const [preferredCategories, setPreferredCategories] = React.useState<string[]>([
    "breathing",
    "delay_timer",
  ]);
  const [supportContactId, setSupportContactId] = React.useState<string>("");
  const [frequencyMinutes, setFrequencyMinutes] = React.useState(90);
  const [notifyViaEmail, setNotifyViaEmail] = React.useState(false);
  const [eventNotes, setEventNotes] = React.useState("");

  // Check-in response & local scheduler test state
  const [ackCheckinId, setAckCheckinId] = React.useState<string | null>(null);
  const [ackMood, setAckMood] = React.useState("social");
  const [ackStress, setAckStress] = React.useState(5);
  const [ackCraving, setAckCraving] = React.useState(false);
  const [ackOutcomeText, setAckOutcomeText] = React.useState<string | null>(null);
  const [ackPrefillHref, setAckPrefillHref] = React.useState<string | null>(null);

  // Reflection state
  const [reflCravingsCount, setReflCravingsCount] = React.useState(1);
  const [reflSmoked, setReflSmoked] = React.useState(false);
  const [reflPartnerHelped, setReflPartnerHelped] = React.useState(true);
  const [reflNewTrigger, setReflNewTrigger] = React.useState("");
  const [reflIncorporatePlan, setReflIncorporatePlan] = React.useState(true);
  const [reflNotes, setReflNotes] = React.useState("");

  // NYE Hackathon Demo state
  const [demoLoading, setDemoLoading] = React.useState(false);
  const [demoResult, setDemoResult] = React.useState<NYEDemoResponse | null>(null);

  const loadEvents = React.useCallback(async (preferredId?: string | null) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        events: FestiveEventRecord[];
        accepted_contacts: AcceptedPartnerSummary[];
      }>("/festive-shield/events");
      setEvents(res.events);
      setAcceptedContacts(res.accepted_contacts);
      const nextSelection =
        preferredId && res.events.some((e) => e.event_id === preferredId)
          ? preferredId
          : res.events[0]?.event_id ?? null;
      setSelectedEventId(nextSelection);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not load Festive Shield events."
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
          events: FestiveEventRecord[];
          accepted_contacts: AcceptedPartnerSummary[];
        }>("/festive-shield/events");
        if (!active) return;
        setEvents(res.events);
        setAcceptedContacts(res.accepted_contacts);
        setSelectedEventId(res.events[0]?.event_id ?? null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Could not load Festive Shield events."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  const selectedEvent = React.useMemo(
    () => events.find((ev) => ev.event_id === selectedEventId) ?? null,
    [events, selectedEventId]
  );

  function resetFormForCreate() {
    setEditingId(null);
    setTitle("");
    setEventType("christmas_party");
    setTimezoneName("Asia/Kolkata");
    setStartsAtInput(defaultStartLocalInput());
    setEndsAtInput(defaultEndLocalInput());
    setLocationLabel("");
    setExpectedTriggers(["Social gathering", "Alcohol / toasts"]);
    setPreferredCategories(["breathing", "delay_timer"]);
    setSupportContactId("");
    setFrequencyMinutes(90);
    setNotifyViaEmail(false);
    setEventNotes("");
    setShowForm(true);
  }

  function startEditEvent(ev: FestiveEventRecord) {
    setEditingId(ev.event_id);
    setTitle(ev.title);
    setEventType(ev.event_type);
    setTimezoneName(ev.timezone);
    setStartsAtInput(ev.starts_at_local.slice(0, 16));
    setEndsAtInput(ev.ends_at_local.slice(0, 16));
    setLocationLabel(ev.location_label || "");
    setExpectedTriggers(ev.expected_triggers);
    setPreferredCategories(ev.preferred_categories);
    setSupportContactId(ev.support_contact_id || "");
    setFrequencyMinutes(ev.checkin_frequency_minutes);
    setNotifyViaEmail(ev.notify_via_email);
    setEventNotes(ev.notes || "");
    setShowForm(true);
  }

  function toggleTrigger(trig: string) {
    setExpectedTriggers((prev) =>
      prev.includes(trig) ? prev.filter((item) => item !== trig) : [...prev, trig]
    );
  }

  function addCustomTrigger() {
    const cleaned = customTriggerInput.trim();
    if (!cleaned) return;
    if (!expectedTriggers.includes(cleaned)) {
      setExpectedTriggers((prev) => [...prev, cleaned]);
    }
    setCustomTriggerInput("");
  }

  function toggleCategory(cat: string) {
    setPreferredCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  }

  async function handleSaveEvent(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!title.trim() || expectedTriggers.length === 0) {
      setError("Please add an event title and select at least one trigger.");
      return;
    }
    const startsIso = new Date(startsAtInput).toISOString();
    const endsIso = new Date(endsAtInput).toISOString();
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      const payload = {
        title: title.trim(),
        event_type: eventType,
        timezone: timezoneName,
        starts_at: startsIso,
        ends_at: endsIso,
        location_label: locationLabel.trim(),
        expected_triggers: expectedTriggers,
        preferred_categories: preferredCategories,
        support_contact_id: supportContactId || null,
        checkin_frequency_minutes: Number(frequencyMinutes),
        notify_via_email: notifyViaEmail,
        notes: eventNotes.trim(),
      };
      const path = editingId
        ? `/festive-shield/events/${encodeURIComponent(editingId)}`
        : "/festive-shield/events";
      const method = editingId ? "PUT" : "POST";
      const res = await apiFetch<{ event: FestiveEventRecord }>(path, {
        method,
        body: JSON.stringify(payload),
      });
      setShowForm(false);
      setStatusMessage(
        editingId
          ? `Updated Festive Shield plan for "${res.event.title}".`
          : `Festive Shield protection activated for "${res.event.title}".`
      );
      await loadEvents(res.event.event_id);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not save Festive Shield event."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleCancelEvent(eventId: string) {
    setSaving(true);
    setError(null);
    try {
      await apiFetch<{ event: FestiveEventRecord }>(
        `/festive-shield/events/${encodeURIComponent(eventId)}/cancel`,
        { method: "POST" }
      );
      setStatusMessage("Event protection and pending check-ins cancelled.");
      await loadEvents(eventId);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Could not cancel event."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteEvent(eventId: string) {
    setSaving(true);
    setError(null);
    try {
      await apiFetch<{ deleted: boolean }>(
        `/festive-shield/events/${encodeURIComponent(eventId)}`,
        { method: "DELETE" }
      );
      setStatusMessage("Festive Shield event deleted.");
      await loadEvents(null);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Could not delete event."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRunLocalScheduler(
    ev: FestiveEventRecord,
    simulatedOffsetMinutes?: number
  ) {
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      const targetTime =
        simulatedOffsetMinutes !== undefined
          ? new Date(
              new Date(ev.starts_at).getTime() + simulatedOffsetMinutes * 60000
            ).toISOString()
          : undefined;
      const res = await apiFetch<{
        event: FestiveEventRecord;
        scheduler_summary: {
          processed_slots: Array<{ slot_key: string; notification_status: string }>;
          missed_slots: string[];
          cooldown_skipped_slots: string[];
          skipped_reason?: string;
        };
      }>(`/festive-shield/events/${encodeURIComponent(ev.event_id)}/process-checkins`, {
        method: "POST",
        body: JSON.stringify(targetTime ? { simulated_now: targetTime } : {}),
      });
      const processedCount = res.scheduler_summary.processed_slots.length;
      const missedCount = res.scheduler_summary.missed_slots.length;
      const cooldownCount = res.scheduler_summary.cooldown_skipped_slots.length;
      setStatusMessage(
        res.scheduler_summary.skipped_reason
          ? `Scheduler skipped: ${res.scheduler_summary.skipped_reason}.`
          : `Scheduler evaluated check-ins: ${processedCount} processed, ${missedCount} marked missed, ${cooldownCount} held by cooldown.`
      );
      await loadEvents(ev.event_id);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not process scheduled check-ins."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitCheckinAck(eventId: string, checkinId: string) {
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch<{
        event: FestiveEventRecord;
        checkin_outcome: {
          assessment: {
            experimental_score: number;
            human_explanation: string;
          };
          top_recommendation: {
            intervention_id: string;
            title: string;
          } | null;
          craving_rescue_prefill: {
            trigger: string;
            mood: string;
            intensity: number;
            event_context: string;
          };
        };
      }>(`/festive-shield/events/${encodeURIComponent(eventId)}/checkin-ack`, {
        method: "POST",
        body: JSON.stringify({
          checkin_id: checkinId,
          experiencing_craving: ackCraving,
          mood: ackMood,
          stress_level: ackStress,
        }),
      });
      const out = res.checkin_outcome;
      const params = new URLSearchParams({
        trigger: out.craving_rescue_prefill.trigger,
        mood: out.craving_rescue_prefill.mood,
        intensity: String(out.craving_rescue_prefill.intensity),
        event_context: out.craving_rescue_prefill.event_context,
      });
      setAckPrefillHref(`/craving-rescue?${params.toString()}`);
      setAckOutcomeText(
        `${out.assessment.human_explanation} Recommended activity: ${
          out.top_recommendation?.title || "Box Breathing"
        }.`
      );
      setAckCheckinId(null);
      await loadEvents(eventId);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not record check-in response."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitReflection(
    e: React.FormEvent<HTMLFormElement>,
    eventId: string
  ) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const newTriggers = reflNewTrigger
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiFetch<{
        quit_plan_updated: boolean;
        reflection: { compassionate_summary: string };
      }>(`/festive-shield/events/${encodeURIComponent(eventId)}/reflection`, {
        method: "POST",
        body: JSON.stringify({
          cravings_experienced_count: Number(reflCravingsCount),
          smoked_during_event: reflSmoked,
          helpful_interventions: selectedEvent?.preparation_plan?.recommended_activities
            .slice(0, 1)
            .map((r) => r.intervention_id) ?? [],
          support_partner_helped: selectedEvent?.support_contact_id
            ? reflPartnerHelped
            : null,
          newly_identified_triggers: newTriggers,
          incorporate_triggers_into_plan: reflIncorporatePlan,
          reflection_notes: reflNotes.trim(),
        }),
      });
      setStatusMessage(
        `${res.reflection.compassionate_summary}${
          res.quit_plan_updated
            ? " New triggers were added to your Quit Plan."
            : ""
        }`
      );
      setReflNewTrigger("");
      setReflNotes("");
      await loadEvents(eventId);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not save reflection."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRunNyeDemo() {
    setDemoLoading(true);
    setError(null);
    try {
      const res = await apiFetch<NYEDemoResponse>("/festive-shield/demo-nye", {
        method: "POST",
        body: JSON.stringify({ timezone: timezoneName }),
      });
      setDemoResult(res);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not run NYE hackathon demonstration."
      );
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge variant="mint" className="mb-2">
            Social Event Protection
          </Badge>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Festive Shield
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Plan ahead for Christmas parties, New Year celebrations, and winter
            weddings with timezone-safe check-ins, Quit Plan prep, and optional
            human support. Works completely with or without wearable data.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={activeTab === "events" ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveTab("events")}
          >
            <CalendarHeart className="h-4 w-4" aria-hidden="true" />
            My Events ({events.length})
          </Button>
          <Button
            type="button"
            variant={activeTab === "demo" ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveTab("demo")}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            NYE Walkthrough Demo
          </Button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
        >
          {error}
        </div>
      ) : null}

      {statusMessage ? (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
          {statusMessage}
        </div>
      ) : null}

      {ackOutcomeText ? (
        <Card className="border-teal/40 bg-teal/5">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-semibold">Check-in recorded</p>
              <p className="text-xs text-muted-foreground">{ackOutcomeText}</p>
            </div>
            {ackPrefillHref ? (
              <Button asChild size="sm">
                <Link href={ackPrefillHref} prefetch={false}>Open Craving Rescue</Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === "events" ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-muted-foreground">
              Gentle check-ins arrive automatically on schedule during your
              event, and you can preview a check-in tick below anytime.
            </div>
            <Button type="button" size="sm" onClick={resetFormForCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Schedule Festive Shield
            </Button>
          </div>

          {showForm ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {editingId
                    ? "Edit Festive Shield event"
                    : "Schedule a Festive Shield event"}
                </CardTitle>
                <CardDescription>
                  Supports overnight events across midnight and explicit
                  accepted Support Circle partner linking.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveEvent} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="fsv-title">Event name</Label>
                      <Input
                        id="fsv-title"
                        required
                        placeholder="e.g. New Year's Eve House Party"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fsv-type">Event type</Label>
                      <select
                        id="fsv-type"
                        value={eventType}
                        onChange={(e) =>
                          setEventType(e.target.value as FestiveEventType)
                        }
                        className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                      >
                        {EVENT_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fsv-start">Starts at</Label>
                      <Input
                        id="fsv-start"
                        type="datetime-local"
                        required
                        value={startsAtInput}
                        onChange={(e) => setStartsAtInput(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fsv-end">
                        Ends at (supports overnight)
                      </Label>
                      <Input
                        id="fsv-end"
                        type="datetime-local"
                        required
                        value={endsAtInput}
                        onChange={(e) => setEndsAtInput(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fsv-tz">Event timezone (IANA)</Label>
                      <select
                        id="fsv-tz"
                        value={timezoneName}
                        onChange={(e) => setTimezoneName(e.target.value)}
                        className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                      >
                        {COMMON_TIMEZONES.map((tz) => (
                          <option key={tz} value={tz}>
                            {tz}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fsv-freq">Check-in frequency</Label>
                      <select
                        id="fsv-freq"
                        value={frequencyMinutes}
                        onChange={(e) =>
                          setFrequencyMinutes(Number(e.target.value))
                        }
                        className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                      >
                        <option value={60}>Every 60 minutes</option>
                        <option value={90}>Every 90 minutes</option>
                        <option value={120}>Every 120 minutes</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fsv-partner">
                        Optional accepted support partner
                      </Label>
                      <select
                        id="fsv-partner"
                        value={supportContactId}
                        onChange={(e) => setSupportContactId(e.target.value)}
                        className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                      >
                        <option value="">None linked (self-guided)</option>
                        {acceptedContacts.map((c) => (
                          <option key={c.contact_id} value={c.contact_id}>
                            {c.name} ({c.relationship} · {c.role})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fsv-loc">Location label (optional)</Label>
                      <Input
                        id="fsv-loc"
                        placeholder="e.g. Rooftop terrace / Family home"
                        value={locationLabel}
                        onChange={(e) => setLocationLabel(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Expected triggers</Label>
                    <div className="flex flex-wrap gap-2">
                      {COMMON_FESTIVE_TRIGGERS.map((trig) => (
                        <button
                          key={trig}
                          type="button"
                          onClick={() => toggleTrigger(trig)}
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                            expectedTriggers.includes(trig)
                              ? "border-teal bg-teal/15 text-foreground"
                              : "border-border text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          {trig}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        placeholder="Add custom trigger..."
                        value={customTriggerInput}
                        onChange={(e) => setCustomTriggerInput(e.target.value)}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={addCustomTrigger}
                      >
                        Add
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Preferred coping strategies</Label>
                    <div className="flex flex-wrap gap-2">
                      {COPING_CATEGORY_OPTIONS.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategory(cat.id)}
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                            preferredCategories.includes(cat.id)
                              ? "border-forest bg-forest text-cream"
                              : "border-border text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={notifyViaEmail}
                      onChange={(e) => setNotifyViaEmail(e.target.checked)}
                      className="h-4 w-4 accent-teal"
                    />
                    Send gentle reminder emails to my own address during due
                    check-ins (never auto-notifies contacts)
                  </label>

                  <div className="space-y-1.5">
                    <Label htmlFor="fsv-notes">Personal notes (optional)</Label>
                    <Textarea
                      id="fsv-notes"
                      rows={2}
                      placeholder="Who you're sitting near, exit plan, or drink choice..."
                      value={eventNotes}
                      onChange={(e) => setEventNotes(e.target.value)}
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" disabled={saving}>
                      {saving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      )}
                      {editingId ? "Save Changes" : "Activate Festive Shield"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setShowForm(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {loading ? (
            <Card>
              <CardContent className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading Festive Shield plans...
              </CardContent>
            </Card>
          ) : events.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  No Festive Shield events scheduled yet
                </CardTitle>
                <CardDescription>
                  Create a tailored plan for an upcoming gathering or run the NYE
                  Hackathon Demo tab to preview an end-to-end walkthrough.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-3">
                <Button type="button" onClick={resetFormForCreate}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create First Event Plan
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setActiveTab("demo")}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Try NYE Walkthrough Demo
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-6 lg:grid-cols-3">
              {/* Event List */}
              <div className="space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Protected gatherings
                </h2>
                {events.map((ev) => (
                  <button
                    key={ev.event_id}
                    type="button"
                    onClick={() => setSelectedEventId(ev.event_id)}
                    className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                      selectedEvent?.event_id === ev.event_id
                        ? "border-teal bg-teal/5"
                        : "border-border bg-card hover:bg-muted/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold">{ev.title}</span>
                      <Badge variant="outline" className="capitalize">
                        {ev.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatShortTimestamp(ev.starts_at)} ({ev.timezone})
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {ev.expected_triggers.slice(0, 2).map((t) => (
                        <Badge key={t} variant="outline" className="text-[11px]">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  </button>
                ))}
              </div>

              {/* Event Detail + Prep Plan + Scheduler + Reflection */}
              {selectedEvent ? (
                <div className="space-y-5 lg:col-span-2">
                  <Card>
                    <CardHeader>
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <CardTitle className="text-lg">
                              {selectedEvent.title}
                            </CardTitle>
                            <Badge variant="mint" className="capitalize">
                              {selectedEvent.runtime_phase.replace("_", " ")}
                            </Badge>
                          </div>
                          <CardDescription className="mt-1">
                            Local window: {selectedEvent.starts_at_local.slice(0, 16)}{" "}
                            to {selectedEvent.ends_at_local.slice(0, 16)} (
                            {selectedEvent.timezone})
                            {selectedEvent.location_label
                              ? ` · ${selectedEvent.location_label}`
                              : ""}
                          </CardDescription>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {selectedEvent.status !== "cancelled" ? (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => startEditEvent(selectedEvent)}
                              >
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={saving}
                                onClick={() =>
                                  handleCancelEvent(selectedEvent.event_id)
                                }
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Cancel
                              </Button>
                            </>
                          ) : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={saving}
                            onClick={() =>
                              handleDeleteEvent(selectedEvent.event_id)
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex flex-wrap gap-2">
                        <Button asChild size="sm">
                          <Link
                            href={`/craving-rescue?trigger=${encodeURIComponent(
                              selectedEvent.expected_triggers[0] ||
                                "Social gathering"
                            )}&mood=social&event_context=${encodeURIComponent(
                              selectedEvent.title
                            )}`}
                            prefetch={false}
                          >
                            Open Craving Rescue with Event Context
                          </Link>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                          <Link href="/support-circle" prefetch={false}>
                            <HeartHandshake className="h-3.5 w-3.5" />
                            Request Human Support
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Personalized Preparation Plan */}
                  {selectedEvent.preparation_plan ? (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base">
                          Personalized preparation plan
                        </CardTitle>
                        <CardDescription>
                          {selectedEvent.preparation_plan.history_summary}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4 text-sm">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="rounded-xl border border-border bg-muted/30 p-3.5">
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                              If-then coping rules
                            </p>
                            <ul className="mt-2 space-y-2 text-xs">
                              {selectedEvent.preparation_plan.if_then_strategies.map(
                                (rule, idx) => (
                                  <li key={idx}>
                                    <span className="font-medium">
                                      If {rule.if_trigger}:
                                    </span>{" "}
                                    {rule.then_action}
                                  </li>
                                )
                              )}
                            </ul>
                          </div>

                          <div className="rounded-xl border border-border bg-muted/30 p-3.5">
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                              Social pressure scripts
                            </p>
                            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-muted-foreground">
                              {selectedEvent.preparation_plan.social_pressure_scripts.map(
                                (script, idx) => (
                                  <li key={idx}>{script}</li>
                                )
                              )}
                            </ul>
                          </div>
                        </div>

                        <div className="rounded-xl border border-border bg-background/60 p-3.5">
                          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Recommended interventions
                          </p>
                          <div className="mt-2 grid gap-2 sm:grid-cols-3">
                            {selectedEvent.preparation_plan.recommended_activities.map(
                              (act) => (
                                <div
                                  key={act.intervention_id}
                                  className="rounded-xl border border-border p-3"
                                >
                                  <p className="text-xs font-semibold">
                                    {act.title}
                                  </p>
                                  <p className="mt-1 text-[11px] text-muted-foreground">
                                    {act.reasons[0] || act.short_description}
                                  </p>
                                </div>
                              )
                            )}
                          </div>
                        </div>

                        <div className="rounded-xl border border-border bg-muted/20 p-3 text-xs">
                          <p className="font-medium">
                            Support Partner readiness:{" "}
                            {selectedEvent.preparation_plan.support_partner_prep
                              .partner_configured
                              ? selectedEvent.preparation_plan
                                  .support_partner_prep.contact_name
                              : "Self-guided"}
                          </p>
                          <p className="mt-0.5 text-muted-foreground">
                            {
                              selectedEvent.preparation_plan
                                .support_partner_prep.guidance
                            }{" "}
                            {
                              selectedEvent.preparation_plan
                                .support_partner_prep.consent_rule
                            }
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  ) : null}

                  {/* Scheduled Check-ins + Local Scheduler Controls */}
                  <Card>
                    <CardHeader>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <CardTitle className="text-base">
                            Scheduled pre, during & post-event check-ins
                          </CardTitle>
                          <CardDescription>
                            Idempotent slots prevent duplicates and respect
                            45-minute notification cooldowns.
                          </CardDescription>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={saving}
                            onClick={() =>
                              handleRunLocalScheduler(selectedEvent)
                            }
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Run Scheduler Now
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={saving}
                            onClick={() =>
                              handleRunLocalScheduler(selectedEvent, 35)
                            }
                          >
                            <Clock className="h-3.5 w-3.5" />
                            Simulate Mid-Event Tick
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {selectedEvent.checkins.map((slot: FestiveCheckInSlot) => (
                        <div
                          key={slot.checkin_id}
                          className="rounded-xl border border-border p-3.5"
                        >
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="outline" className="capitalize">
                                  {slot.phase.replace("_", " ")}
                                </Badge>
                                <span className="text-xs font-medium">
                                  {slot.scheduled_for_local.slice(0, 16)} (
                                  {selectedEvent.timezone})
                                </span>
                                <Badge
                                  variant={
                                    slot.status === "acknowledged"
                                      ? "mint"
                                      : "outline"
                                  }
                                  className="capitalize"
                                >
                                  {slot.status.replace("_", " ")}
                                </Badge>
                              </div>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {slot.prompt}
                              </p>
                              {slot.notification_status ? (
                                <p className="mt-1 text-[11px] text-muted-foreground">
                                  Dispatch status: {slot.notification_status}
                                  {typeof slot.vulnerability_score === "number"
                                    ? ` · Experimental score ${slot.vulnerability_score}/100`
                                    : ""}
                                </p>
                              ) : null}
                            </div>

                            {selectedEvent.status !== "cancelled" &&
                            slot.status !== "acknowledged" &&
                            slot.status !== "cancelled" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setAckCheckinId(slot.checkin_id)}
                              >
                                <BellRing className="h-3.5 w-3.5" />
                                Check In
                              </Button>
                            ) : null}
                          </div>

                          {ackCheckinId === slot.checkin_id ? (
                            <div className="mt-3 space-y-3 rounded-xl border border-teal/30 bg-teal/5 p-3">
                              <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1">
                                  <Label htmlFor="ack-mood" className="text-xs">
                                    Current mood
                                  </Label>
                                  <select
                                    id="ack-mood"
                                    value={ackMood}
                                    onChange={(e) => setAckMood(e.target.value)}
                                    className="flex h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs"
                                  >
                                    <option value="steady">Steady</option>
                                    <option value="social">Social</option>
                                    <option value="restless">Restless</option>
                                    <option value="stressed">Stressed</option>
                                    <option value="anxious">Anxious</option>
                                  </select>
                                </div>
                                <div className="space-y-1">
                                  <Label htmlFor="ack-stress" className="text-xs">
                                    Stress level ({ackStress}/10)
                                  </Label>
                                  <Input
                                    id="ack-stress"
                                    type="range"
                                    min={1}
                                    max={10}
                                    value={ackStress}
                                    onChange={(e) =>
                                      setAckStress(Number(e.target.value))
                                    }
                                  />
                                </div>
                              </div>
                              <label className="flex cursor-pointer items-center gap-2 text-xs">
                                <input
                                  type="checkbox"
                                  checked={ackCraving}
                                  onChange={(e) =>
                                    setAckCraving(e.target.checked)
                                  }
                                  className="h-4 w-4 accent-teal"
                                />
                                I am noticing an active craving right now
                              </label>
                              <div className="flex gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={saving}
                                  onClick={() =>
                                    handleSubmitCheckinAck(
                                      selectedEvent.event_id,
                                      slot.checkin_id
                                    )
                                  }
                                >
                                  Save Check-in
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setAckCheckinId(null)}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  {/* Post-Event Reflection */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">
                        Post-event reflection
                      </CardTitle>
                      <CardDescription>
                        Reflect honestly without judgment—newly spotted triggers
                        can be incorporated directly into your Quit Plan.
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      {selectedEvent.reflection ? (
                        <div className="space-y-2 rounded-xl border border-emerald-300/60 bg-emerald-50/60 p-4 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/20">
                          <div className="flex items-center gap-2 font-semibold text-emerald-900 dark:text-emerald-200">
                            <CheckCircle2 className="h-4 w-4" />
                            Reflection saved
                          </div>
                          <p>{selectedEvent.reflection.compassionate_summary}</p>
                          <p className="text-muted-foreground">
                            Cravings reported:{" "}
                            {selectedEvent.reflection.cravings_experienced_count}{" "}
                            · Smoked:{" "}
                            {selectedEvent.reflection.smoked_during_event
                              ? "Yes"
                              : "No"}
                            {selectedEvent.reflection.newly_identified_triggers
                              .length > 0
                              ? ` · New triggers: ${selectedEvent.reflection.newly_identified_triggers.join(
                                  ", "
                                )}`
                              : ""}
                          </p>
                        </div>
                      ) : (
                        <form
                          onSubmit={(e) =>
                            handleSubmitReflection(e, selectedEvent.event_id)
                          }
                          className="space-y-4"
                        >
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                              <Label htmlFor="refl-count">
                                Cravings experienced
                              </Label>
                              <Input
                                id="refl-count"
                                type="number"
                                min={0}
                                max={50}
                                value={reflCravingsCount}
                                onChange={(e) =>
                                  setReflCravingsCount(Number(e.target.value))
                                }
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor="refl-triggers">
                                Newly identified triggers (comma-separated)
                              </Label>
                              <Input
                                id="refl-triggers"
                                placeholder="e.g. Champagne toast, Balconies"
                                value={reflNewTrigger}
                                onChange={(e) =>
                                  setReflNewTrigger(e.target.value)
                                }
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-4 text-xs">
                            <label className="flex cursor-pointer items-center gap-2">
                              <input
                                type="checkbox"
                                checked={reflSmoked}
                                onChange={(e) => setReflSmoked(e.target.checked)}
                                className="h-4 w-4 accent-teal"
                              />
                              I smoked during this gathering
                            </label>
                            <label className="flex cursor-pointer items-center gap-2">
                              <input
                                type="checkbox"
                                checked={reflIncorporatePlan}
                                onChange={(e) =>
                                  setReflIncorporatePlan(e.target.checked)
                                }
                                className="h-4 w-4 accent-teal"
                              />
                              Add new triggers to my Quit Plan
                            </label>
                            {selectedEvent.support_contact_id ? (
                              <label className="flex cursor-pointer items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={reflPartnerHelped}
                                  onChange={(e) =>
                                    setReflPartnerHelped(e.target.checked)
                                  }
                                  className="h-4 w-4 accent-teal"
                                />
                                My support partner check-in helped
                              </label>
                            ) : null}
                          </div>

                          <Textarea
                            rows={2}
                            placeholder="What helped you navigate the evening?"
                            value={reflNotes}
                            onChange={(e) => setReflNotes(e.target.value)}
                          />

                          <Button type="submit" size="sm" disabled={saving}>
                            Save Reflection
                          </Button>
                        </form>
                      )}
                    </CardContent>
                  </Card>
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : (
        /* NYE Hackathon Walkthrough Demo Tab */
        <div className="space-y-5">
          <Card className="border-amber-300/60 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20">
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <Badge variant="outline" className="mb-1.5">
                    Isolated Synthetic Walkthrough · Does Not Touch Real Records
                  </Badge>
                  <CardTitle className="text-base">
                    New Year&apos;s Eve 9-Step Hackathon Demonstration
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Executes real backend algorithms (timezone schedule,
                    physiological baseline, explainable vulnerability score,
                    adaptive intervention ranking, consent-gated Support Circle
                    request, single-use token partner acknowledgment, and
                    post-intervention feedback) inside an isolated temporary
                    sandbox.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  disabled={demoLoading}
                  onClick={handleRunNyeDemo}
                >
                  {demoLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4" aria-hidden="true" />
                  )}
                  Run 9-Step NYE Demo
                </Button>
              </div>
            </CardHeader>
            {demoResult ? (
              <CardContent className="space-y-4">
                <p className="rounded-xl border border-amber-300 bg-background/80 p-3 text-xs text-muted-foreground">
                  {demoResult.synthetic_sensor_notice}
                </p>
                <div className="grid gap-3 md:grid-cols-3">
                  {demoResult.steps.map((st) => (
                    <div
                      key={st.step}
                      className="rounded-xl border border-border bg-card p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-teal">
                          Step {st.step}
                        </span>
                        <Badge variant="mint">{st.status}</Badge>
                      </div>
                      <p className="mt-1 font-medium text-foreground">
                        {st.title}
                      </p>
                      <pre className="mt-2 max-h-36 overflow-auto rounded-lg bg-muted/50 p-2 text-[11px] leading-relaxed text-muted-foreground">
                        {JSON.stringify(st.detail, null, 2)}
                      </pre>
                    </div>
                  ))}
                </div>
              </CardContent>
            ) : null}
          </Card>
        </div>
      )}

      <SafetyNotice />
    </div>
  );
}

export function FestiveShieldDashboard() {
  return (
    <AuthGuard moduleName="Festive Shield">
      {() => <FestiveShieldInner />}
    </AuthGuard>
  );
}
