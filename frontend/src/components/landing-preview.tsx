"use client";

import * as React from "react";
import { CalendarHeart, HeartHandshake, Sparkles, Wind } from "lucide-react";
import { ProgressRing } from "@/components/ui/progress-ring";

export function LandingPreview() {
  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none">
      {/* Soft sage ambient halo behind card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 rounded-[2.25rem] bg-secondary/80 blur-2xl"
      />

      <div className="relative overflow-hidden rounded-[2rem] border border-border/80 bg-card p-5 shadow-[0_20px_50px_-24px_rgba(18,60,50,0.16)] sm:p-6">
        <div className="flex items-center justify-between border-b border-border/70 pb-3.5">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Daily Calm Preview · Sample Day
            </p>
            <p className="mt-0.5 text-base font-semibold text-foreground">
              Steady evening momentum
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-soft px-3 py-1 text-xs font-medium text-amber">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Protected night
          </span>
        </div>

        {/* Center Ring + Key Daily Calm Signals */}
        <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row">
          <ProgressRing
            value={78}
            max={100}
            size={112}
            strokeWidth={9}
            label="Day 12"
            sublabel="Smoke-free"
            tone="forest"
          />

          <div className="grid w-full flex-1 grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-secondary/65 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Cravings overcome
              </p>
              <p className="mt-0.5 text-xl font-semibold text-foreground">14</p>
            </div>
            <div className="rounded-2xl bg-secondary/65 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Money saved
              </p>
              <p className="mt-0.5 text-xl font-semibold text-forest dark:text-mint">
                ₹2,100
              </p>
            </div>
            <div className="col-span-2 flex items-center justify-between rounded-2xl bg-amber-soft/75 px-3.5 py-2 text-xs">
              <span className="flex items-center gap-2 font-medium text-foreground">
                <CalendarHeart
                  className="h-4 w-4 text-amber"
                  aria-hidden="true"
                />
                New Year dinner plan ready
              </span>
              <span className="font-medium text-amber">9:00 PM</span>
            </div>
          </div>
        </div>

        {/* Gentle Wave + Support Nudge Preview */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between rounded-2xl border border-border/80 bg-background/70 px-4 py-3 text-xs">
            <span className="flex items-center gap-2.5 font-medium text-foreground">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-teal">
                <Wind className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              4-4-6 Breathing reset · 2 min
            </span>
            <span className="text-muted-foreground">One tap</span>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-border/80 bg-background/70 px-4 py-3 text-xs">
            <span className="flex items-center gap-2.5 font-medium text-foreground">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-teal">
                <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              Friend check-in available on request
            </span>
            <span className="text-teal font-medium">You decide</span>
          </div>
        </div>
      </div>
    </div>
  );
}
