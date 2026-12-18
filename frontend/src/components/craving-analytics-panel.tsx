"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, Info, Loader2, RefreshCw } from "lucide-react";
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
import { ApiClientError, apiFetch } from "@/lib/auth-client";
import type { CravingAnalytics } from "@/lib/types";

interface CravingAnalyticsPanelProps {
  refreshToken?: number;
}

export function CravingAnalyticsPanel({
  refreshToken = 0,
}: CravingAnalyticsPanelProps) {
  const [analytics, setAnalytics] = React.useState<CravingAnalytics | null>(
    null
  );
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadAnalytics = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<CravingAnalytics>("/craving-analytics");
      setAnalytics(data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not load craving intelligence analytics."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    async function initialLoad() {
      try {
        const data = await apiFetch<CravingAnalytics>("/craving-analytics");
        if (!active) return;
        setAnalytics(data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Could not load craving intelligence analytics."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    initialLoad();
    return () => {
      active = false;
    };
  }, [refreshToken]);

  if (loading && !analytics) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Loading craving intelligence...
      </div>
    );
  }

  if (error && !analytics) {
    return (
      <div className="space-y-3">
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          {error}
        </div>
        <Button type="button" variant="outline" size="sm" onClick={loadAnalytics}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </Button>
      </div>
    );
  }

  if (!analytics) return null;

  return (
    <div className="space-y-6">
      {/* Data sufficiency banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-border bg-card/70 px-4 py-3 text-xs text-muted-foreground">
        <Info
          className="mt-0.5 h-4 w-4 shrink-0 text-teal dark:text-mint"
          aria-hidden="true"
        />
        <div>
          <span className="font-semibold text-foreground">
            {analytics.data_sufficiency.has_sufficient_sessions
              ? "Personal data active: "
              : "Insufficient data notice: "}
          </span>
          <span>{analytics.data_sufficiency.message}</span>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">
              Managed without smoking
            </CardDescription>
            <CardTitle className="font-mono text-2xl text-forest dark:text-mint">
              {analytics.cravings_managed_without_smoking}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Out of {analytics.total_sessions} rescue session(s)
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">
              Avg initial intensity
            </CardDescription>
            <CardTitle className="font-mono text-2xl">
              {analytics.avg_craving_intensity !== null
                ? `${analytics.avg_craving_intensity}/10`
                : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Across logged craving sessions
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">
              Before → After intensity
            </CardDescription>
            <CardTitle className="font-mono text-2xl">
              {analytics.before_after_intensity.avg_before !== null &&
              analytics.before_after_intensity.avg_after !== null
                ? `${analytics.before_after_intensity.avg_before} → ${analytics.before_after_intensity.avg_after}`
                : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {analytics.before_after_intensity.avg_delta !== null
              ? `Avg change: ${analytics.before_after_intensity.avg_delta > 0 ? "-" : "+"}${Math.abs(analytics.before_after_intensity.avg_delta)} pts (${analytics.before_after_intensity.sample_count} ratings)`
              : "Submit post-activity feedback to measure"}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">
              Activity completion rate
            </CardDescription>
            <CardTitle className="font-mono text-2xl">
              {analytics.intervention_completion_rate !== null
                ? `${analytics.intervention_completion_rate}%`
                : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {analytics.completed_attempts} of {analytics.total_attempts}{" "}
            attempts completed
          </CardContent>
        </Card>
      </div>

      {/* Charts & Breakdown */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-teal" aria-hidden="true" />
              Cravings by time of day
            </CardTitle>
            <CardDescription>
              Session frequency across morning, afternoon, evening, and night.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64 w-full">
            {analytics.total_sessions > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.cravings_by_time_of_day}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar
                    dataKey="count"
                    name="Sessions"
                    fill="#0D9488"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-border bg-background/50 p-6 text-center text-xs text-muted-foreground">
                No craving sessions recorded yet.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base">Most frequent triggers</CardTitle>
            <CardDescription>
              Triggers reported when starting a rescue session.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {analytics.top_triggers.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Insufficient data — log a craving session to see your trigger
                ranking.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {analytics.top_triggers.map((item) => (
                  <li
                    key={item.trigger}
                    className="flex items-center justify-between rounded-xl border border-border bg-background/60 px-3.5 py-2.5 text-sm"
                  >
                    <span className="font-medium text-foreground">
                      {item.trigger}
                    </span>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-mono">{item.count}x</span>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        avg {item.avg_intensity}/10
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Most helpful interventions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Your intervention feedback history
          </CardTitle>
          <CardDescription>
            Observed helpfulness from your completed activities (never
            fabricated clinical metrics).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {analytics.most_helpful_interventions.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No intervention attempts recorded yet. Try an activity during a
              craving session to build personal insights.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {analytics.most_helpful_interventions.map((row) => (
                <div
                  key={row.intervention_id}
                  className="rounded-xl border border-border bg-background/60 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {row.title}
                    </p>
                    {row.helpful_rate !== null ? (
                      <Badge variant="mint" className="font-mono text-[11px]">
                        {row.helpful_rate}% helped
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[11px]">
                        No rating yet
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1.5 font-mono text-xs text-muted-foreground">
                    {row.completed}/{row.attempts} completed
                    {row.avg_intensity_delta !== null
                      ? ` · avg change ${row.avg_intensity_delta > 0 ? "-" : "+"}${Math.abs(row.avg_intensity_delta)} pts`
                      : ""}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <SafetyNotice message={analytics.notice} />
    </div>
  );
}
