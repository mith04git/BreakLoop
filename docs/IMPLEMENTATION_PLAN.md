# BreakLoop Implementation Plan

## Phase 1 — Monorepo Foundation, Design System & Shell (Completed)

**Objectives:**
- Initialize monorepo structure (`frontend`, `backend`, `mobile`, `infrastructure`, `docs`).
- Bootstrap Next.js App Router with TypeScript, Tailwind CSS, shadcn/ui conventions, Lucide React, Recharts, and Framer Motion.
- Establish BreakLoop brand palette, light/dark theme tokens, typography, and reusable UI primitives.
- Build responsive landing page (`/`) and authenticated app shell (desktop sidebar + mobile bottom/drawer navigation).
- Create non-fabricated route placeholders for all 14 application routes.
- Create preliminary Python Lambda backend structure, safety guardrails, SAM template skeleton, and unit test setup.

**Acceptance Criteria:**
- [x] All directories and baseline docs (`README.md`, `.gitignore`, `.env.example`, `docs/ARCHITECTURE.md`, `docs/IMPLEMENTATION_PLAN.md`) exist.
- [x] `npm run lint`, TypeScript `tsc --noEmit`, and `npm run build` pass cleanly in `frontend/`.
- [x] Python backend `pytest` passes health-check & guardrail tests.
- [x] Zero hardcoded secrets, zero deployed AWS resources, zero fabricated metrics.

---

## Phase 2 — Auth, Onboarding, Dependence Assessment & Quit Plan (Completed)

**Objectives:**
- Provision Cognito User Pool & DynamoDB tables (`Users`, `QuitPlans`, `CheckIns`) in `infrastructure/template.yaml`.
- Implement `/login`, `/register`, `/onboarding` with smoking history and Fagerström-informed educational dependence reflection (explicitly labeled non-diagnostic).
- Implement `/quit-plan` (quit date, taper vs. cold-turkey goal, financial cost calculator, personal triggers, and compassionate setback reset flow).
- Implement `/dashboard` real API-backed streak, cigarettes avoided, money saved, and craving check-in logging.
- Add Vitest unit tests and Pytest API tests.

**Acceptance Criteria:**
- [x] End-to-end authenticated user flow persists quit plan and check-ins in DynamoDB (verified via `moto` + Lambda handler tests and local dev store).
- [x] Server-side Pydantic validation rejects malformed payloads with structured 4xx errors.

---

## Phase 3 — Craving Rescue, Adaptive Intervention Engine & Cessation Resources (Completed)

**Objectives:**
- Build `/craving-rescue` with rapid craving check-in, interactive coping activities (delay countdown, 4-4-6 breathing, 5-4-3-2-1 grounding, pattern distraction, habit swap, personal why, trusted support prep, craving science), and Craving Intelligence analytics.
- Implement interpretable weighted Python recommendation engine (`interventions.py`) with cold-start handling, feedback personalization, recency adjustment, and restrained exploration.
- Implement idempotent feedback loop and synchronized `CravingSessions` + `InterventionHistory` DynamoDB tables alongside Phase 2 `CheckIns`.
- Implement `/resources` with WHO Tobacco Cessation Guidelines, Smokefree.gov, verified regional quitlines, and non-prescriptive support information.
- Add modular interfaces (`integrations.py`) for future Wearable, Vulnerability, Festive Shield, and Support Circle phases.

**Acceptance Criteria:**
- [x] Cold-start, trigger-based, and feedback-personalized recommendations verified via Pytest without LLM reliance.
- [x] Idempotent feedback submission prevents duplicate analytics/check-ins; ownership access control enforced across all routes.
- [x] All frontend and backend lint, typecheck, unit/integration tests, and production build pass cleanly.

---

## Phase 4 — Wearable Integration, Personalized Baselines & Explainable Vulnerability Engine (Completed)

**Objectives:**
- Build lightweight Kotlin Android companion app in `mobile/` using Android Health Connect (`HeartRateRecord`, `StepsRecord`, `SleepSessionRecord`, `ExerciseSessionRecord`) with explicit permissions, JSON export, and authenticated ingest client.
- Implement robust personalized baseline engine (`baseline.py`) using rolling median, MAD, zero-MAD floor, minimum sample gating, activity-aware filtering, stale/missing detection, and strict simulated-data exclusion.
- Implement explainable vulnerability engine (`vulnerability.py`) combining physiological baseline deviation, mood/stress, sleep, craving history, personal triggers, time-of-day, physical activity, and event context with cooldown-gated check-in suggestions connected to Craving Rescue.
- Build `/wearable` and `/insights` dashboards plus an isolated 6-scenario engineering demonstration simulator and synthetic benchmark.

**Acceptance Criteria:**
- [x] Every vulnerability insight lists contributing signals, weights, data completeness, signal freshness, excluded signals, and non-clinical limitations.
- [x] Simulated data and demonstration scenarios never contaminate real user records or baseline calculations.
- [x] All backend and frontend tests, lint, typecheck, and production build pass cleanly.

---

## Phase 5 — Intelligent Trusted Support Circle, Partner Portal & Privacy Settings (Completed)

**Objectives:**
- Implement `/support-circle` contact invitations, primary/backup roles, editing/removal, consent controls, request lifecycle (`requested` → `queued` → `sent` → `acknowledged` → `resolved` / `cancelled` / `expired` / `failed`), idempotency, cooldown, bounded retries, backup escalation, audit history, and local simulated outbox.
- Implement `/support-partner` single-use short-lived token portal for invitation acceptance/decline, request acknowledgment, unavailable escalation, optional phone call/text links, and conversation completion.
- Implement Amazon SES notification provider (`boto3`) with minimal-disclosure email templates and honest delivery status reporting.
- Replace `Phase3StubSupportNotifier` with `SupportCircleNotifier` across Craving Rescue and vulnerability confirmation flows.
- Implement `/settings` for wearable permissions, Support Circle consent/sharing defaults, contact revocation, and scoped recovery history deletion.
- Add `TrustedContactsTable` (with `invite_token_hash-index`), `SupportRequestsTable` (with `active_token_hash-index` and conditional optimistic locking), `SupportEventsTable`, and EventBridge timeout/escalation schedule in `infrastructure/template.yaml`.
- Make wearable integration optional across the platform and clarify unverified boAt Storm hardware status.

**Acceptance Criteria:**
- [x] Duplicate support trigger calls within cooldown window or matching idempotency keys return existing active request ID without sending duplicate notifications.
- [x] Concurrent acknowledgments / cancellations are guarded by DynamoDB conditional writes (`ConcurrentStateConflictError`).
- [x] Revoked contacts, expired tokens, and reused single-use tokens are rejected.

---

## Phase 6 — Festive Shield, Full-App Audit & Cloud Deployment Readiness (Completed Locally)

**Objectives:**
- Implement `/festive-shield` social event protection for Christmas parties, New Year celebrations, winter weddings, and custom events with IANA timezone/overnight support, Quit Plan + Craving Rescue prep plans, optional accepted partner linking, and post-event reflections feeding new triggers back into the Quit Plan.
- Integrate active Festive Shield context into the explainable vulnerability engine (`vulnerability.py`) with wearable data strictly optional and zero automatic contact notifications.
- Separate EventBridge scheduled sweeps (`handlers.scheduler_sweep.lambda_handler` / `SchedulerSweepFunction`) from HTTP JWT-authenticated Lambdas so both Support Circle escalations and Festive Shield pre/during/post check-ins process idempotently with cooldowns and missed-slot handling.
- Implement an isolated, reproducible 9-step New Year's Eve walkthrough (`/api/v1/festive-shield/demo-nye`) exercising real backend engines in an ephemeral sandbox without touching real user records.
- Complete a full repository audit (zero remaining route placeholders, parameterized `CORS_ALLOW_ORIGIN`, updated navigation/landing/settings labels, and documented SAM/SES deployment prerequisites).

**Acceptance Criteria:**
- [x] All 14 application routes implemented (obsolete `module-placeholder.tsx` removed).
- [x] Timezone/overnight scheduling, idempotent check-in processing, cooldown enforcement, cancellation, reflection trigger feedback, and isolated 9-step NYE demo verified via Pytest and Vitest.
- [x] `sam validate --template-file infrastructure/template.yaml --lint` passes cleanly.
- [ ] Live AWS SAM deployment & Android physical-device Gradle build (blocked on explicit user deploy approval, Docker + scoped IAM deployer credentials instead of root, SES identity verification, and `gradle` CLI installation).
