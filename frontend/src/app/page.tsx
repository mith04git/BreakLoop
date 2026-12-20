import Link from "next/link";
import {
  ArrowRight,
  CalendarHeart,
  CheckCircle2,
  Compass,
  LifeBuoy,
  Lock,
  Sparkles,
  Users,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Reveal } from "@/components/landing-motion";
import { LandingPreview } from "@/components/landing-preview";
import { SafetyNotice } from "@/components/safety-notice";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

const FEATURE_CARDS = [
  {
    icon: Compass,
    title: "Personalized Quit Plan",
    description:
      "Shape your own timeline—quit cold turkey or taper steadily—around your triggers and savings goals.",
    href: "/quit-plan",
  },
  {
    icon: LifeBuoy,
    title: "Immediate Craving Rescue",
    description:
      "Ride out intense 3-minute waves with paced breathing, delay timers, and coping picks tuned by your feedback.",
    href: "/craving-rescue",
  },
  {
    icon: Users,
    title: "Trusted Support Circle",
    description:
      "Invite a friend or loved one who agrees to help. Reach out with one tap whenever you want human company.",
    href: "/support-circle",
  },
  {
    icon: Sparkles,
    title: "Clear Trigger Insights",
    description:
      "Notice when stress, fatigue, or evening habits peak—explained simply, with zero medical guesswork.",
    href: "/insights",
  },
];

const JOURNEY_STEPS = [
  {
    step: "01",
    title: "Map your daily rhythm",
    description:
      "Share your smoking habits, personal reasons for quitting, and moments that usually spark urges.",
  },
  {
    step: "02",
    title: "Navigate cravings in real time",
    description:
      "Open Craving Rescue for a 2-minute breathing pause, grounding prompt, or coping switch whenever an urge hits.",
  },
  {
    step: "03",
    title: "Celebrate nights without stepping outside",
    description:
      "Use Festive Shield and consent-based Support Circle nudges to enjoy gatherings while staying smoke-free.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* 1. Clean Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-8">
          <BrandLogo href="/" />

          <nav
            aria-label="Landing navigation"
            className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex"
          >
            <a
              href="#features"
              className="transition-colors hover:text-foreground"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="transition-colors hover:text-foreground"
            >
              How it works
            </a>
            <a
              href="#festive-shield"
              className="transition-colors hover:text-foreground"
            >
              Festive Shield
            </a>
            <Link
              href="/resources"
              prefetch={false}
              className="transition-colors hover:text-foreground"
            >
              Resources
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="hidden sm:inline-flex"
            >
              <Link href="/login" prefetch={false}>Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/register" prefetch={false}>Start your journey</Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* 2-6. Editorial Wellness Hero + Lifestyle Dashboard Visual */}
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-8 sm:px-8 sm:pb-16 sm:pt-14">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <Reveal className="space-y-5 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full bg-secondary px-3.5 py-1.5 text-xs font-medium text-forest dark:text-mint">
                <span className="h-2 w-2 rounded-full bg-amber" aria-hidden="true" />
                Calm, evidence-informed smoking cessation
              </div>

              <div className="space-y-3.5">
                <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-[3.15rem] lg:leading-[1.08]">
                  Break the habit.{" "}
                  <span className="text-teal dark:text-mint">
                    Reclaim your life.
                  </span>
                </h1>
                <p className="max-w-md text-base leading-relaxed text-muted-foreground">
                  Calm urge relief, personalized quit plans, and trusted friend
                  support—so you can quit without stepping away from life.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3.5">
                <Button asChild size="lg">
                  <Link href="/register" prefetch={false}>
                    Start your journey
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <a href="#how-it-works">See how it works</a>
                </Button>
              </div>

              <p className="text-xs text-muted-foreground">
                No smartwatch required · Private by design · Never shames setbacks
              </p>
            </Reveal>

            <Reveal delay={0.08} className="lg:col-span-6">
              <LandingPreview />
            </Reveal>
          </div>
        </section>

        {/* 8. Key Features Grid */}
        <section
          id="features"
          className="border-t border-border/70 bg-card/55 py-20 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-8">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-teal">
                Designed around real life
              </p>
              <h2 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                Support that fits into calm mornings and busy nights
              </h2>
            </div>

            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURE_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.title}
                    href={card.href}
                    prefetch={false}
                    className="group flex flex-col justify-between rounded-3xl border border-border/80 bg-card p-6 transition-all duration-150 hover:-translate-y-0.5 hover:border-teal/40"
                  >
                    <div className="space-y-4">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-forest dark:text-mint">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <h3 className="text-base font-semibold text-foreground">
                        {card.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {card.description}
                      </p>
                    </div>
                    <span className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-forest group-hover:text-teal dark:text-mint">
                      Open
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* 9. Visual Three-Step User Journey */}
        <section id="how-it-works" className="border-t border-border/70 py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-8">
            <div className="max-w-xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-teal">
                How it works
              </p>
              <h2 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                Three gentle steps, zero pressure
              </h2>
            </div>

            <div className="mt-12 grid gap-8 md:grid-cols-3">
              {JOURNEY_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-3xl bg-secondary/60 p-7"
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-forest text-xs font-semibold text-cream dark:bg-teal dark:text-ink">
                    {item.step}
                  </span>
                  <h3 className="mt-5 text-lg font-semibold text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 10. Distinctive Festive Shield Spotlight */}
        <section id="festive-shield" className="border-t border-border/70 py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-8">
            <div className="grid items-center gap-10 rounded-[2rem] bg-forest p-8 text-cream sm:p-14 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-8">
                <div className="inline-flex items-center gap-2 rounded-full bg-cream/10 px-3.5 py-1 text-xs font-medium text-amber">
                  <CalendarHeart className="h-3.5 w-3.5" aria-hidden="true" />
                  Festive Shield · Social Gatherings
                </div>
                <h2 className="text-2xl font-semibold tracking-tight sm:text-4xl">
                  Stay present at Christmas parties, New Year celebrations, and
                  winter weddings.
                </h2>
                <p className="max-w-2xl text-sm leading-relaxed text-cream/85 sm:text-base">
                  Celebrations bring late hours, toasts, and friends stepping
                  outside for a smoke. Festive Shield creates a personalized
                  if-then game plan ahead of time, sends calm check-ins during
                  the night, and keeps a trusted friend one tap away.
                </p>
              </div>
              <div className="flex flex-col gap-3 lg:col-span-4 lg:items-end">
                <Button
                  asChild
                  size="lg"
                  className="bg-amber-soft text-forest hover:bg-cream"
                >
                  <Link href="/festive-shield" prefetch={false}>
                    Explore Festive Shield
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <span className="text-xs text-cream/75">
                  Includes an interactive New Year&apos;s Eve walkthrough
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 11. Compact Privacy & Trust Section */}
        <section
          id="trust"
          className="border-t border-border/70 bg-card/55 py-20 sm:py-24"
        >
          <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-8">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
              <div className="space-y-3 lg:col-span-5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-teal">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Privacy &amp; honesty first
                </div>
                <h2 className="text-3xl font-semibold tracking-tight text-foreground">
                  Built on consent, not surveillance
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  You decide what you log, who is in your Support Circle, and
                  when your data is deleted.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
                {[
                  "Trusted friends only join after accepting an invitation and can be revoked anytime.",
                  "All core cessation tools work without a smartwatch—wearables and synthetic streams are optional context.",
                  "No automatic messages are ever sent to other people behind your back.",
                  "Unverified hardware integration: live boAt Storm hardware sync is unavailable and not claimed.",
                ].map((item) => (
                  <div
                    key={item}
                    className="flex items-start gap-3 rounded-2xl border border-border/80 bg-card p-4"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-teal"
                      aria-hidden="true"
                    />
                    <p className="text-xs leading-relaxed text-foreground">
                      {item}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <SafetyNotice />
          </div>
        </section>
      </main>

      {/* 12. Minimal Footer */}
      <footer className="border-t border-border/70 py-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <BrandLogo href="/" showTagline />

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-muted-foreground">
            <Link href="/dashboard" prefetch={false} className="hover:text-foreground">
              Dashboard
            </Link>
            <Link href="/craving-rescue" prefetch={false} className="hover:text-foreground">
              Craving Rescue
            </Link>
            <Link href="/resources" prefetch={false} className="hover:text-foreground">
              Quitlines &amp; Resources
            </Link>
            <Link href="/support-partner" prefetch={false} className="hover:text-foreground">
              Support Partner
            </Link>
            <Link href="/login" prefetch={false} className="hover:text-foreground">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
