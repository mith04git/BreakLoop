# BreakLoop Implementation Plan

## Phase 1 — Monorepo Foundation, Design System & Shell (Current)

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

## Phase 4 — Explainable Vulnerability, Adaptive Interventions & Festive Shield

**Objectives:**
- Implement explainable statistical/heuristic vulnerability score combining physiological baseline deltas, check-in patterns, time-of-day, and context on `/insights`.
- Implement adaptive intervention ranking using past user feedback weights.
- Implement `/festive-shield` for high-risk winter social contexts (Christmas parties, New Year celebrations, winter weddings): pre-event plan, discreet pocket coping cards, scheduled EventBridge check-ins, and safe-exit cues.

**Acceptance Criteria:**
- Every vulnerability insight lists contributing signals, weights, confidence/data-completeness, and limitations.
- Integration tests verify Festive Shield schedule creation and cleanup.

---

## Phase 5 — Trusted Support Circle, Partner Flow & Cessation Resources

**Objectives:**
- Implement `/support-circle` invitation management, explicit contact consent workflow, and instant revocation.
- Implement `/support-partner` lightweight token-verified partner response portal (`acknowledge`, `on_my_way`, `call_now`).
- Implement idempotent support request workflow (retry, user cancellation, escalation ladder via EventBridge + SNS/SES, duplicate suppression).
- Implement `/resources` with verified national/regional quitline directories, NRT educational guidance (non-prescriptive), and emergency support links.
- Implement `/settings` for privacy controls, data export, and account/data deletion.

**Acceptance Criteria:**
- Duplicate support trigger calls within cooldown window return existing active request ID without sending duplicate SNS/SES notifications.
- Revoked contacts immediately lose access to `/support-partner` tokens.

---

## Phase 6 — Hardening, Accessibility, Observability & Demo Readiness

**Objectives:**
- Full WCAG 2.1 AA keyboard/screen-reader audit across light and dark themes.
- CloudWatch structured dashboards, alarms, and SAM deployment verification.
- End-to-end integration test suite and AWS Winter Hacks 2026 presentation walkthrough.
