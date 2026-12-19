import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CalendarHeart,
  CheckCircle2,
  Compass,
  HeartHandshake,
  LifeBuoy,
  Lock,
  ShieldCheck,
  Users,
  Watch,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Reveal } from "@/components/landing-motion";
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

const CORE_PILLARS = [
  {
    icon: Compass,
    title: "Personalized Quit Plan",
    description:
      "Map your smoking history, personal triggers, and daily routines into a practical, non-judgmental cessation plan built at your pace.",
    href: "/quit-plan",
  },
  {
    icon: Watch,
    title: "Optional Wearable Context, Never Required",
    description:
      "All core cessation tools work without a smartwatch. Optionally log manual readings, run the isolated synthetic stream demo, or import Android Health Connect JSON (boAt Storm hardware sync remains unverified).",
    href: "/wearable",
  },
  {
    icon: Activity,
    title: "Explainable Signal Awareness",
    description:
      "Transparent statistical baselines account for exercise, missing windows, and stale syncs—never treating heart rate alone as proof of a craving.",
    href: "/insights",
  },
  {
    icon: Users,
    title: "Consent-First Support Circle",
    description:
      "Invite trusted friends or family who explicitly opt in. Reach out when you choose, with instant cancellation, retry control, and zero spam.",
    href: "/support-circle",
  },
];

const GUARDRAILS = [
  "Never claims to diagnose addiction, cure dependence, or clinically predict relapse.",
  "Smartwatch metrics are contextual wellness signals—never direct evidence of cravings.",
  "Trusted contacts must accept invitations, and you can pause or revoke access anytime.",
  "No shaming copy for slips or setbacks—only calm adjustments and supportive next steps.",
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandLogo href="/" />

          <nav
            aria-label="Landing navigation"
            className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex"
          >
            <a href="#pillars" className="transition-colors hover:text-foreground">
              Approach
            </a>
            <a
              href="#festive-shield"
              className="transition-colors hover:text-foreground"
            >
              Festive Shield
            </a>
            <a href="#trust" className="transition-colors hover:text-foreground">
              Trust & Safety
            </a>
            <Link
              href="/resources"
              className="transition-colors hover:text-foreground"
            >
              Resources
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/dashboard">
                Open App Shell
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <Reveal className="space-y-7 lg:col-span-7">
              <Badge variant="mint" className="px-3 py-1 text-xs">
                AWS Winter Hacks 2026 · Evidence-Informed Smoking Cessation
              </Badge>

              <div className="space-y-4">
                <h1 className="font-serif text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
                  Break the habit.{" "}
                  <span className="text-teal dark:text-mint">
                    Not the connection.
                  </span>
                </h1>
                <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                  BreakLoop pairs calm behavioral coping tools, personalized
                  quit plans, and consent-based support from people you
                  trust—with optional wearable context when available—so you can
                  quit smoking without isolating yourself from life.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button asChild size="lg">
                  <Link href="/register">
                    Start your quit plan
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href="/dashboard">Preview workspace</Link>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-teal" aria-hidden="true" />
                  Consent-gated Support Circle
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck
                    className="h-3.5 w-3.5 text-teal"
                    aria-hidden="true"
                  />
                  Explainable non-clinical scoring
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <LifeBuoy className="h-3.5 w-3.5 text-teal" aria-hidden="true" />
                  Craving Rescue always 1 tap away
                </span>
              </div>
            </Reveal>

            {/* Editorial System Preview Card (no fabricated metrics) */}
            <Reveal delay={0.1} className="lg:col-span-5">
              <Card className="overflow-hidden border-border bg-card">
                <CardHeader className="border-b border-border bg-secondary/45 pb-4">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-semibold">
                      How BreakLoop coordinates care
                    </CardTitle>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      Architecture Preview
                    </Badge>
                  </div>
                  <CardDescription className="text-xs">
                    Four connected layers designed for privacy, clarity, and
                    real-world social moments.
                  </CardDescription>
                </CardHeader>
                <CardContent className="divide-y divide-border p-0">
                  <div className="flex items-start gap-3.5 p-5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mint/45 text-forest dark:bg-mint/15 dark:text-mint">
                      <LifeBuoy className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        1. Immediate Craving Rescue
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        Paced breathing, urge surfing, and 4Ds coping routines
                        adapted by what actually helped you before.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 p-5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mint/45 text-forest dark:bg-mint/15 dark:text-mint">
                      <Watch className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        2. Optional Signal &amp; Demo Context
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        Core recovery works with zero hardware. Optional manual
                        logs, isolated stream demos, and unverified Health
                        Connect import paths keep exercise and stale readings
                        separated.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 p-5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mint/45 text-forest dark:bg-mint/15 dark:text-mint">
                      <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        3. Idempotent Human Outreach
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        Notify an opted-in friend with duplicate protection,
                        acknowledgment, and instant user cancellation.
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Reveal>
          </div>
        </section>

        {/* Core Pillars */}
        <section
          id="pillars"
          className="border-t border-border bg-card/45 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-teal dark:text-mint">
                Integrated cessation workflow
              </p>
              <h2 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
                Built for everyday cravings and high-trigger nights alike
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Every module serves one focus—helping people quit smoking with
                transparent signals and steady human support.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2">
              {CORE_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <Card
                    key={pillar.title}
                    className="flex flex-col justify-between transition-colors hover:border-teal/40"
                  >
                    <CardHeader className="space-y-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-forest dark:text-mint">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <CardTitle>{pillar.title}</CardTitle>
                      <CardDescription>{pillar.description}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Link
                        href={pillar.href}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-forest hover:text-teal dark:text-mint dark:hover:text-teal"
                      >
                        View module route
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Festive Shield Spotlight */}
        <section id="festive-shield" className="border-t border-border py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid items-center gap-8 rounded-3xl border border-border bg-forest p-8 text-cream sm:p-12 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-8">
                <div className="inline-flex items-center gap-2 rounded-full bg-cream/10 px-3 py-1 text-xs font-medium text-mint">
                  <CalendarHeart className="h-3.5 w-3.5" aria-hidden="true" />
                  Festive Shield · Winter Social Contexts
                </div>
                <h2 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
                  Stay present at Christmas parties, New Year celebrations, and
                  winter weddings.
                </h2>
                <p className="max-w-2xl text-sm leading-relaxed text-cream/85 sm:text-base">
                  Social celebrations often pair late nights, cold air, and
                  friends stepping outside to smoke. Festive Shield lets you set
                  a pre-event boundary, schedule discreet check-in prompts, and
                  prepare a one-tap Support Partner nudge before stepping into
                  the evening.
                </p>
              </div>
              <div className="flex flex-col gap-3 lg:col-span-4 lg:items-end">
                <Button
                  asChild
                  size="lg"
                  className="bg-mint text-forest hover:bg-mint/90 dark:bg-mint dark:text-forest"
                >
                  <Link href="/festive-shield">
                    Explore Festive Shield
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <span className="text-xs text-cream/75">
                  EventBridge-ready scheduling &amp; isolated NYE demo active
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Responsible Health & AI */}
        <section
          id="trust"
          className="border-t border-border bg-card/45 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-teal dark:text-mint">
                Responsible health & AI boundaries
              </p>
              <h2 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
                Honest technology with human dignity at the center
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {GUARDRAILS.map((rule) => (
                <div
                  key={rule}
                  className="flex items-start gap-3 rounded-2xl border border-border bg-card p-5"
                >
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-teal dark:text-mint"
                    aria-hidden="true"
                  />
                  <p className="text-sm leading-relaxed text-foreground">
                    {rule}
                  </p>
                </div>
              ))}
            </div>

            <SafetyNotice />

            <div className="rounded-2xl border border-border bg-card p-5 text-xs leading-relaxed text-muted-foreground">
              <p className="font-semibold text-foreground">
                Prototype implementation &amp; hardware transparency
              </p>
              <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                <li>
                  • <strong>Implemented &amp; tested locally:</strong> Auth,
                  onboarding, quit plan, dashboard, Craving Rescue, explainable
                  insights, Support Circle, Partner Portal, Resources, and
                  Settings.
                </li>
                <li>
                  • <strong>Optional wearable integration:</strong> Manual
                  readings and Android Health Connect JSON/API import; all core
                  cessation flows work without wearable hardware.
                </li>
                <li>
                  • <strong>Demonstration simulation:</strong> Real-time
                  synthetic heart-rate stream on <code>/wearable</code>{" "}
                  isolated from real user baselines.
                </li>
                <li>
                  • <strong>Unverified hardware integration:</strong> Live
                  boAt Storm heart-rate sync is unavailable on the tested phone
                  and is not claimed as verified live hardware connectivity.
                </li>
              </ul>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border py-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <BrandLogo href="/" showTagline />

          <div className="flex flex-wrap items-center gap-5 text-xs text-muted-foreground">
            <Link href="/dashboard" className="hover:text-foreground">
              App Shell
            </Link>
            <Link href="/resources" className="hover:text-foreground">
              Quitlines & Resources
            </Link>
            <Link href="/support-partner" className="hover:text-foreground">
              Support Partner Portal
            </Link>
            <Link href="/login" className="hover:text-foreground">
              Sign in
            </Link>
            <Link href="/register" className="hover:text-foreground">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
