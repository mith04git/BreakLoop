"use client";

import * as React from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  CheckCircle2,
  Clock,
  Loader2,
  Moon,
  PlusCircle,
  RefreshCw,
  Trash2,
  Upload,
  Watch,
} from "lucide-react";
import { AuthGuard } from "@/components/auth-guard";
import { LiveSensorSimulator } from "@/components/live-sensor-simulator";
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
  DataProvenance,
  PhysiologicalBaseline,
  SensorRecord,
  SignalQualityStatus,
  WearablePreferences,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const PROVENANCE_LABELS: Record<DataProvenance, string> = {
  real_health_connect: "Health Connect",
  manual_entry: "Manual entry",
  simulated_dev: "Simulated demo",
};

const QUALITY_BADGES: Record<
  SignalQualityStatus,
  { label: string; variant: "mint" | "outline" | "teal" }
> = {
  valid: { label: "Fresh resting signal", variant: "mint" },
  stale: { label: "Stale reading", variant: "outline" },
  missing: { label: "No recent HR", variant: "outline" },
  exercise_confounded: { label: "Active exercise (HR excluded)", variant: "teal" },
};

function WearableInner() {
  const [baseline, setBaseline] = React.useState<PhysiologicalBaseline | null>(
    null
  );
  const [preferences, setPreferences] =
    React.useState<WearablePreferences | null>(null);
  const [records, setRecords] = React.useState<SensorRecord[]>([]);
  const [provenanceFilter, setProvenanceFilter] = React.useState<
    "all" | DataProvenance
  >("all");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = React.useState<string | null>(
    null
  );

  // Manual entry form
  const [manualHr, setManualHr] = React.useState("74");
  const [manualSteps, setManualSteps] = React.useState("");
  const [manualSleep, setManualSleep] = React.useState("");
  const [manualInExercise, setManualInExercise] = React.useState(false);
  const [manualTimestamp, setManualTimestamp] = React.useState(() =>
    new Date().toISOString().slice(0, 16)
  );
  const [submittingManual, setSubmittingManual] = React.useState(false);

  // Health Connect JSON import
  const [importJsonText, setImportJsonText] = React.useState("");
  const [importingJson, setImportingJson] = React.useState(false);

  // Preferences form
  const [prefSource, setPrefSource] =
    React.useState<DataProvenance>("manual_entry");
  const [prefDeviceLabel, setPrefDeviceLabel] = React.useState(
    "Android Health Connect (optional device)"
  );
  const [prefStaleMinutes, setPrefStaleMinutes] = React.useState(120);
  const [prefCooldownMinutes, setPrefCooldownMinutes] = React.useState(90);
  const [prefAutoPrompt, setPrefAutoPrompt] = React.useState(true);
  const [savingPrefs, setSavingPrefs] = React.useState(false);

  const loadWearableState = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [baseRes, recRes] = await Promise.all([
        apiFetch<{
          baseline: PhysiologicalBaseline;
          preferences: WearablePreferences;
        }>("/wearables/baseline"),
        apiFetch<{ records: SensorRecord[] }>("/wearables/records"),
      ]);
      setBaseline(baseRes.baseline);
      setPreferences(baseRes.preferences);
      setRecords(recRes.records || []);
      setPrefSource(baseRes.preferences.preferred_source);
      setPrefDeviceLabel(baseRes.preferences.device_label);
      setPrefStaleMinutes(baseRes.preferences.stale_threshold_minutes);
      setPrefCooldownMinutes(baseRes.preferences.cooldown_minutes);
      setPrefAutoPrompt(baseRes.preferences.auto_checkin_prompts_enabled);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not load wearable data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [baseRes, recRes] = await Promise.all([
          apiFetch<{
            baseline: PhysiologicalBaseline;
            preferences: WearablePreferences;
          }>("/wearables/baseline"),
          apiFetch<{ records: SensorRecord[] }>("/wearables/records"),
        ]);
        if (!active) return;
        setBaseline(baseRes.baseline);
        setPreferences(baseRes.preferences);
        setRecords(recRes.records || []);
        setPrefSource(baseRes.preferences.preferred_source);
        setPrefDeviceLabel(baseRes.preferences.device_label);
        setPrefStaleMinutes(baseRes.preferences.stale_threshold_minutes);
        setPrefCooldownMinutes(baseRes.preferences.cooldown_minutes);
        setPrefAutoPrompt(baseRes.preferences.auto_checkin_prompts_enabled);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Could not load wearable data."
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

  async function handleManualSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmittingManual(true);
    setError(null);
    setFeedbackBanner(null);

    try {
      const recordedIso = new Date(manualTimestamp).toISOString();
      const record: Record<string, unknown> = {
        recorded_at: recordedIso,
        in_exercise: manualInExercise,
        source_app: "manual_web",
        provenance: "manual_entry",
      };
      if (manualHr.trim()) record.heart_rate_bpm = Number(manualHr);
      if (manualSteps.trim()) record.steps = Number(manualSteps);
      if (manualSleep.trim()) record.sleep_minutes = Number(manualSleep);

      const res = await apiFetch<{
        ingested_count: number;
        deduplicated_count: number;
      }>("/wearables/ingest", {
        method: "POST",
        body: JSON.stringify({
          provenance: "manual_entry",
          device_label: "Manual Web Entry",
          records: [record],
        }),
      });
      setFeedbackBanner(
        `Saved ${res.ingested_count} manual observation (${res.deduplicated_count} duplicate skipped).`
      );
      await loadWearableState();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not save manual sensor reading."
      );
    } finally {
      setSubmittingManual(false);
    }
  }

  async function handleJsonImport(rawText: string) {
    setImportingJson(true);
    setError(null);
    setFeedbackBanner(null);
    try {
      const parsed = JSON.parse(rawText) as {
        records?: unknown[];
        device_label?: string;
        provenance?: DataProvenance;
      };
      if (!parsed.records || !Array.isArray(parsed.records)) {
        throw new Error("JSON must contain a 'records' array.");
      }
      const res = await apiFetch<{
        ingested_count: number;
        deduplicated_count: number;
      }>("/wearables/ingest", {
        method: "POST",
        body: JSON.stringify({
          provenance: parsed.provenance || "real_health_connect",
          device_label: parsed.device_label || "Android Health Connect Export",
          records: parsed.records,
        }),
      });
      setImportJsonText("");
      setFeedbackBanner(
        `Imported ${res.ingested_count} Health Connect record(s) (${res.deduplicated_count} duplicates skipped).`
      );
      await loadWearableState();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Invalid Health Connect JSON file."
      );
    } finally {
      setImportingJson(false);
    }
  }

  async function handleFileUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportJsonText(text);
    await handleJsonImport(text);
    event.target.value = "";
  }

  async function handleSavePreferences(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingPrefs(true);
    setError(null);
    setFeedbackBanner(null);
    try {
      await apiFetch("/wearables/preferences", {
        method: "PUT",
        body: JSON.stringify({
          preferred_source: prefSource,
          device_label: prefDeviceLabel.trim() || "boAt Storm / Health Connect",
          stale_threshold_minutes: Number(prefStaleMinutes),
          cooldown_minutes: Number(prefCooldownMinutes),
          auto_checkin_prompts_enabled: prefAutoPrompt,
        }),
      });
      setFeedbackBanner("Wearable data-source preferences updated.");
      await loadWearableState();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not save preferences."
      );
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleDeleteRecord(recordId: string) {
    try {
      await apiFetch(`/wearables/records/${recordId}`, { method: "DELETE" });
      await loadWearableState();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not delete sensor record."
      );
    }
  }

  async function handleClearByProvenance(prov?: DataProvenance) {
    const query = prov ? `?provenance=${prov}` : "";
    try {
      const res = await apiFetch<{ deleted_count: number }>(
        `/wearables/records${query}`,
        { method: "DELETE" }
      );
      setFeedbackBanner(
        `Deleted ${res.deleted_count} ${prov ? PROVENANCE_LABELS[prov] : "all"} sensor record(s).`
      );
      await loadWearableState();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not clear sensor records."
      );
    }
  }

  const visibleRecords =
    provenanceFilter === "all"
      ? records
      : records.filter((r) => r.provenance === provenanceFilter);

  const hrChartData = records
    .filter((r) => r.heart_rate_bpm !== null && r.provenance !== "simulated_dev")
    .slice(0, 20)
    .reverse()
    .map((r) => ({
      time: formatShortTimestamp(r.recorded_at),
      hr: r.heart_rate_bpm,
      exercise: r.in_exercise,
    }));

  const qualityInfo = baseline
    ? QUALITY_BADGES[baseline.signal_quality]
    : QUALITY_BADGES.missing;

  if (loading && !baseline) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="h-9 w-64 animate-pulse rounded-xl bg-muted" />
        <div className="h-56 w-full animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-card text-teal dark:text-mint">
            <Watch className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
              Wearable & Health Connect Sync
            </h1>
            <p className="text-sm text-muted-foreground">
              Manage Health Connect imports, manual readings, personal MAD
              baselines, and provenance isolation.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={qualityInfo.variant}>{qualityInfo.label}</Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadWearableState}
          >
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

      {feedbackBanner ? (
        <div className="flex items-center gap-2 rounded-2xl border border-teal/40 bg-mint/25 px-4 py-3 text-xs font-medium text-forest dark:bg-mint/15 dark:text-mint">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {feedbackBanner}
        </div>
      ) : null}

      {/* Baseline & Sync Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">
              Personal resting baseline
            </CardDescription>
            <CardTitle className="font-mono text-2xl">
              {baseline?.baseline_ready && baseline.rolling_median_hr !== null
                ? `${baseline.rolling_median_hr} bpm`
                : "Cold start"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {baseline?.baseline_ready
              ? `MAD ±${baseline.mad_hr} bpm (${baseline.resting_sample_count} resting samples)`
              : `${baseline?.resting_sample_count ?? 0}/${baseline?.min_samples_required ?? 5} resting HR samples`}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">
              Latest non-simulated HR
            </CardDescription>
            <CardTitle className="font-mono text-2xl">
              {baseline?.latest_hr_bpm !== null &&
              baseline?.latest_hr_bpm !== undefined
                ? `${baseline.latest_hr_bpm} bpm`
                : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {baseline?.minutes_since_last_hr !== null &&
            baseline?.minutes_since_last_hr !== undefined
              ? `${baseline.minutes_since_last_hr} min ago`
              : "No recent HR recorded"}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              Activity & sleep
              <Moon className="h-3.5 w-3.5 text-teal" aria-hidden="true" />
            </CardDescription>
            <CardTitle className="font-mono text-2xl">
              {baseline?.steps_last_24h ?? 0} steps
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {baseline?.latest_sleep_minutes
              ? `Latest sleep: ${(baseline.latest_sleep_minutes / 60).toFixed(1)}h`
              : "Sleep optional · none logged"}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              Last synchronization
              <Clock className="h-3.5 w-3.5 text-teal" aria-hidden="true" />
            </CardDescription>
            <CardTitle className="text-sm font-semibold">
              {preferences?.last_sync_at
                ? formatShortTimestamp(preferences.last_sync_at)
                : "Not synced yet"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {preferences?.last_sync_status || "Awaiting first import or entry"}
          </CardContent>
        </Card>
      </div>

      {/* Heart Rate & Baseline Chart */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="h-4 w-4 text-teal" aria-hidden="true" />
                Heart rate trend & personal resting median
              </CardTitle>
              <CardDescription>
                Excludes simulated data. Exercise readings are flagged so
                workouts are not treated as stress spikes.
              </CardDescription>
            </div>
            {baseline && baseline.simulated_excluded_count > 0 ? (
              <Badge variant="outline" className="text-[11px]">
                {baseline.simulated_excluded_count} simulated record(s)
                isolated from baseline
              </Badge>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="h-72 w-full">
          {hrChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={hrChartData}
                margin={{ top: 10, right: 12, left: -14, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11 }} />
                <Tooltip />
                {baseline?.rolling_median_hr ? (
                  <ReferenceLine
                    y={baseline.rolling_median_hr}
                    stroke="#0D9488"
                    strokeDasharray="4 4"
                    label={{
                      value: `Median ${baseline.rolling_median_hr}`,
                      position: "insideTopLeft",
                      fontSize: 11,
                    }}
                  />
                ) : null}
                <Line
                  type="monotone"
                  dataKey="hr"
                  name="Heart rate (bpm)"
                  stroke="#103B32"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-border bg-background/50 p-6 text-center text-xs text-muted-foreground">
              Import Health Connect JSON or log manual heart rate readings below
              to build your real physiological baseline chart.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Import, Manual Entry & Configuration */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Health Connect Import */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Upload className="h-4 w-4 text-teal" aria-hidden="true" />
              Import Android Health Connect JSON
            </CardTitle>
            <CardDescription>
              Upload or paste JSON exported from the BreakLoop Android companion
              (`mobile/`). Tagged strictly as `real_health_connect`.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="hc-file">Select exported JSON file</Label>
              <Input
                id="hc-file"
                type="file"
                accept=".json,application/json"
                onChange={handleFileUpload}
                disabled={importingJson}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hc-paste">Or paste Health Connect JSON</Label>
              <Textarea
                id="hc-paste"
                placeholder='{"provenance":"real_health_connect","records":[{"recorded_at":"2026-12-19T01:00:00Z","heart_rate_bpm":72,"in_exercise":false,"source_app":"com.google.android.apps.healthdata"}]}'
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
              />
            </div>

            <Button
              type="button"
              disabled={importingJson || !importJsonText.trim()}
              onClick={() => handleJsonImport(importJsonText)}
            >
              {importingJson ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Importing...
                </>
              ) : (
                "Import Health Connect batch"
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Manual Sensor Entry */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PlusCircle className="h-4 w-4 text-teal" aria-hidden="true" />
              Manual sensor observation
            </CardTitle>
            <CardDescription>
              Log a manual watch reading (tagged `manual_entry`, never labeled
              as a medical device). BP, HRV, and SpO2 are never required.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleManualSubmit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="man-hr">Heart rate (bpm)</Label>
                  <Input
                    id="man-hr"
                    type="number"
                    min={30}
                    max={220}
                    value={manualHr}
                    onChange={(e) => setManualHr(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="man-steps">Steps (optional)</Label>
                  <Input
                    id="man-steps"
                    type="number"
                    min={0}
                    max={100000}
                    placeholder="e.g., 1200"
                    value={manualSteps}
                    onChange={(e) => setManualSteps(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="man-sleep">Sleep minutes (optional)</Label>
                  <Input
                    id="man-sleep"
                    type="number"
                    min={1}
                    max={1440}
                    placeholder="e.g., 420"
                    value={manualSleep}
                    onChange={(e) => setManualSleep(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="man-time">Observed at</Label>
                  <Input
                    id="man-time"
                    type="datetime-local"
                    value={manualTimestamp}
                    onChange={(e) => setManualTimestamp(e.target.value)}
                    required
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-background/60 p-3 text-xs">
                <input
                  type="checkbox"
                  checked={manualInExercise}
                  onChange={(e) => setManualInExercise(e.target.checked)}
                  className="h-4 w-4 accent-teal"
                />
                <span>
                  Reading taken during or right after physical exercise
                </span>
              </label>

              <Button type="submit" disabled={submittingManual}>
                {submittingManual ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save manual observation"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Live Synthetic Sensor Stream Simulator (Isolated from real user data) */}
      <LiveSensorSimulator />

      {/* Data Source Preferences */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Data source & freshness settings
          </CardTitle>
          <CardDescription>
            Configure your preferred source (e.g., boAt Storm via Health
            Connect if supported) and prompt cooldown rules.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSavePreferences} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="pref-src">Preferred data source</Label>
                <select
                  id="pref-src"
                  value={prefSource}
                  onChange={(e) =>
                    setPrefSource(e.target.value as DataProvenance)
                  }
                  className="flex h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                >
                  <option value="real_health_connect">
                    Android Health Connect
                  </option>
                  <option value="manual_entry">Manual entry</option>
                  <option value="simulated_dev">
                    Simulated demo (isolated)
                  </option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pref-device">Device label</Label>
                <Input
                  id="pref-device"
                  value={prefDeviceLabel}
                  onChange={(e) => setPrefDeviceLabel(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pref-stale">Stale threshold (minutes)</Label>
                <Input
                  id="pref-stale"
                  type="number"
                  min={30}
                  max={1440}
                  value={prefStaleMinutes}
                  onChange={(e) =>
                    setPrefStaleMinutes(Number(e.target.value))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pref-cool">
                  Check-in prompt cooldown (min)
                </Label>
                <Input
                  id="pref-cool"
                  type="number"
                  min={15}
                  max={720}
                  value={prefCooldownMinutes}
                  onChange={(e) =>
                    setPrefCooldownMinutes(Number(e.target.value))
                  }
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-background/60 p-3 text-xs">
              <input
                type="checkbox"
                checked={prefAutoPrompt}
                onChange={(e) => setPrefAutoPrompt(e.target.checked)}
                className="h-4 w-4 accent-teal"
              />
              <span>
                Allow gentle craving check-in suggestions when context is
                elevated
              </span>
            </label>

            <Button type="submit" variant="outline" disabled={savingPrefs}>
              {savingPrefs ? "Saving..." : "Save wearable preferences"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Sensor History & Deletion Controls */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">
              Sensor history ({visibleRecords.length})
            </CardTitle>
            <CardDescription>
              Inspect provenance and delete individual readings or clear by
              source.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { value: "all", label: "All" },
                { value: "real_health_connect", label: "Health Connect" },
                { value: "manual_entry", label: "Manual" },
                { value: "simulated_dev", label: "Simulated" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setProvenanceFilter(tab.value)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium cursor-pointer",
                  provenanceFilter === tab.value
                    ? "border-forest bg-forest text-cream dark:border-teal dark:bg-teal dark:text-ink"
                    : "border-border bg-background text-muted-foreground"
                )}
              >
                {tab.label}
              </button>
            ))}
            {records.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleClearByProvenance()}
              >
                Delete all records
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          {visibleRecords.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No sensor records stored for this filter.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {visibleRecords.slice(0, 25).map((rec) => (
                <li
                  key={rec.record_id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge
                      variant={
                        rec.provenance === "real_health_connect"
                          ? "mint"
                          : rec.provenance === "simulated_dev"
                            ? "teal"
                            : "outline"
                      }
                    >
                      {PROVENANCE_LABELS[rec.provenance]}
                    </Badge>
                    {rec.heart_rate_bpm !== null ? (
                      <span className="font-mono font-semibold text-foreground">
                        {rec.heart_rate_bpm} bpm
                      </span>
                    ) : null}
                    {rec.steps !== null ? (
                      <span className="font-mono text-muted-foreground">
                        {rec.steps} steps
                      </span>
                    ) : null}
                    {rec.sleep_minutes !== null ? (
                      <span className="font-mono text-muted-foreground">
                        {(rec.sleep_minutes / 60).toFixed(1)}h sleep
                      </span>
                    ) : null}
                    {rec.in_exercise ? (
                      <Badge variant="outline">Exercise</Badge>
                    ) : null}
                    <span className="text-muted-foreground">
                      · {rec.source_app}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground">
                      {formatShortTimestamp(rec.recorded_at)}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete sensor record ${rec.record_id}`}
                      onClick={() => handleDeleteRecord(rec.record_id)}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <SafetyNotice
        title="Wearable & non-medical device notice"
        message="BreakLoop is a smoking cessation support prototype, not a medical monitoring or diagnostic device. Smartwatch readings reflect general activity or arousal and never detect cravings directly."
      />
    </div>
  );
}

export function WearableDashboard() {
  return (
    <AuthGuard moduleName="Wearable Sync">
      {() => <WearableInner />}
    </AuthGuard>
  );
}
