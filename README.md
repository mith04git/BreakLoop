# BreakLoop

**Break the habit. Not the connection.**

BreakLoop is an evidence-informed smoking cessation platform built for **AWS Winter Hacks 2026**. It combines personalized recovery planning, Craving Rescue with adaptive coping recommendations, explainable contextual insights, optional wearable support, and consent-based Trusted Support Circle outreach.

---

## Implementation & Hardware Transparency

- **Live Website**: [https://breakloop.amplify.app](https://breakloop.amplify.app) (Next.js 16.5.3 static export hosted on AWS Amplify Hosting with all 14 routes verified live at HTTP 200)
- **Verified Features End-to-End**: Cognito authentication (`USER_PASSWORD_AUTH`, `USER_SRP_AUTH`, `REFRESH_TOKEN_AUTH`), onboarding & Fagerström-informed educational dependence reflection, personalized quit plan & financial savings calculator, recovery dashboard with streak momentum ring & check-ins, Craving Rescue + adaptive Python ranking & Craving Intelligence analytics, explainable vulnerability engine (`simulated_dev` stream & benchmark), Festive Shield (timezone/overnight events, EventBridge sweep, post-event reflection, and 9-step NYE demo), Trusted Support Circle + single-use token Partner Portal (with live Amazon SES dispatch), cessation resources, and scoped Privacy & Settings data controls.
- **Optional wearable integration**: All core cessation features work without a smartwatch. Manual sensor input and Android Health Connect JSON/API import are optional contextual inputs.
- **Demonstration simulation**: Real-time synthetic heart-rate stream simulator on `/wearable` and 9-step isolated NYE walkthrough on `/festive-shield` (explicitly marked `simulated_dev` and isolated from real baselines/records).
- **Unverified hardware integration**: Live **boAt Storm** heart-rate synchronization is unavailable on the tested phone and remains an unverified optional path inside `mobile/`—BreakLoop never claims live boAt Storm hardware connectivity.

---

## Key Commitments (Responsible Health & AI)

- **Non-Clinical Wellness Tool**: BreakLoop does not diagnose addiction, cure smoking addiction, prescribe medications, or clinically predict relapse.
- **Physiology Is Context, Not Proof**: Optional smartwatch or manual readings are never treated as direct evidence of cravings; missing, stale, and exercise-confounded readings are explicitly surfaced.
- **Strict Data Provenance**: Health Connect imports (`real_health_connect`), manual entries (`manual_entry`), and simulations (`simulated_dev`) are never conflated.
- **Consent-First Human Support**: Support Circle contacts must explicitly accept single-use invitations and can be revoked anytime. Support requests are strictly user-authorized, idempotent, cancellable, duplicate-protected, and use minimal-disclosure emails via Amazon SES (or local simulated outbox in dev).
- **Compassionate Recovery**: No shaming language for slips or setbacks.

---

## Monorepo Structure

```text
BreakLoop/
├── frontend/        # Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Recharts, Framer Motion
├── backend/         # Python AWS Lambda handlers, schemas, safety guardrails, Pytest
├── mobile/          # Android Health Connect companion specs & Kotlin module (Phase 4)
├── infrastructure/  # AWS SAM template (HTTP API, Lambda, Cognito, DynamoDB, EventBridge, SES)
└── docs/            # ARCHITECTURE.md & IMPLEMENTATION_PLAN.md
```

## Quick Start (Local Development)

### 1. Local Python Backend

```powershell
backend\.venv\Scripts\python.exe backend\src\local_server.py
```

### 2. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Quality checks:

```powershell
# Backend
backend\.venv\Scripts\ruff.exe check backend\src backend\tests
backend\.venv\Scripts\python.exe -m pytest backend\tests

# Frontend
cd frontend
npm run lint
npm run typecheck
npm test
npm run build
```

## Deployed AWS Architecture (`ap-south-1`)

BreakLoop runs a serverless, pay-per-request architecture defined in [infrastructure/template.yaml](infrastructure/template.yaml) (1 Cognito User Pool, 1 Cognito App Client, 1 API Gateway HTTP API v2, 16 ARM64 Python 3.12 AWS Lambda functions, 12 DynamoDB `PAY_PER_REQUEST` tables, 1 EventBridge schedule rule, Amazon SES, and AWS Amplify Hosting):

```mermaid
flowchart TB
  User["User Browser & Mobile Web"] -->|"HTTPS Static Assets"| Amplify["AWS Amplify Hosting (https://breakloop.amplify.app)"]
  Partner["Trusted Support Partner"] -->|"Single-Use Token Link (/support-partner)"| Amplify

  User -->|"Sign-up & Sign-in (JWT)"| Cognito["1 Amazon Cognito User Pool + 1 App Client"]
  User -->|"Bearer JWT + HTTPS REST"| ApiGw["1 Amazon API Gateway HTTP API v2 (/prod)"]
  Partner -->|"Unauthenticated Token Verification"| ApiGw

  ApiGw -->|"Cognito JWT Authorizer"| CoreLambdas["15 Domain AWS Lambdas (Python 3.12 ARM64)"]
  ApiGw -->|"Auth NONE (Token-Hashed Guard)"| PartnerLambda["SupportPartnerFunction (Included in 15 HTTP Lambdas)"]

  Schedule["1 Amazon EventBridge Schedule Rule (rate 5 minutes)"] -->|"Periodic Sweep"| SweepLambda["1 SchedulerSweepFunction (Python 3.12 ARM64)"]

  CoreLambdas -->|"Read / Write / Conditional Locking"| DDB["12 Amazon DynamoDB Tables (PAY_PER_REQUEST + SSE)"]
  PartnerLambda -->|"Token Hash GSIs + Optimistic Concurrency"| DDB
  SweepLambda -->|"Timeouts, Backup Escalation & Check-ins"| DDB

  CoreLambdas -->|"SendEmail (aws_ses)"| SES["Amazon SES (ap-south-1)"]
  SweepLambda -->|"Backup Escalation & Festive Reminders"| SES
  SES -->|"Minimal-Disclosure Links"| Partner

  CoreLambdas -.->|"Logs & Metrics"| CW["Amazon CloudWatch"]
  SweepLambda -.->|"Logs & Metrics"| CW
```

- **Frontend Hosting**: Next.js 16.5.3 static export (`output: "export"`, `trailingSlash: true`) served via AWS Amplify Hosting (`https://breakloop.amplify.app`), authenticating directly with Amazon Cognito and calling HTTP API v2.
- **Authentication**: Amazon Cognito User Pool (`BreakLoopUserPool`) + App Client (`BreakLoopUserPoolClient`).
- **API & Compute**: Amazon API Gateway HTTP API v2 (`BreakLoopHttpApi`, `CorsAllowOrigin` locked to `https://breakloop.amplify.app`) backing **16 ARM64 Python 3.12 AWS Lambda functions** (**15 HTTP endpoints** including `SupportPartnerFunction` + **1 EventBridge-triggered worker** `SchedulerSweepFunction`), packaged without Docker via [infrastructure/package-lambdas.ps1](infrastructure/package-lambdas.ps1) (`manylinux2014_aarch64` `cp312` wheels).
- **Persistence**: **12 encrypted (`SSEEnabled: true`) Amazon DynamoDB `PAY_PER_REQUEST` tables** (`UsersTable`, `QuitPlansTable`, `CheckInsTable`, `CravingSessionsTable`, `InterventionHistoryTable`, `WearableSignalsTable`, `WearablePreferencesTable`, `VulnerabilityHistoryTable`, `TrustedContactsTable`, `SupportRequestsTable`, `SupportEventsTable`, `FestiveEventsTable`).
- **Scheduling & Messaging**: Amazon EventBridge 5-minute sweep rule (`SchedulerSweepFunctionEscalationAndFestiveSweepSchedule`) for support timeouts/escalations and Festive Shield check-ins; Amazon SES (`NOTIFICATION_PROVIDER=aws_ses`) for minimal-disclosure invitation and support emails linking to `/support-partner`.

## Verified Test & Production Checks

- **Backend**: `ruff check backend` (0 errors) and `pytest backend\tests` — **33 passed** across Phases 1–6.
- **Frontend**: `npm run lint` (0 errors), `npm run typecheck` (0 errors), `npm test` (`vitest run`) — **9 test files / 22 tests passed**, and `npm run build` static export generated **17/17** routes cleanly.
- **Live AWS Integration (`breakloop-prod`, `ap-south-1` & `https://breakloop.amplify.app`)**: Verified HTTP `200` on all 14 public/app routes, zero horizontal overflow across desktop (`1280×800`) and mobile (`390×844`) viewports, CORS preflight (`OPTIONS -> 204`) and `Access-Control-Allow-Origin: https://breakloop.amplify.app`, Cognito `USER_PASSWORD_AUTH` login, `PUT /onboarding`, `GET`/`PUT /quit-plan`, `POST /check-ins`, `GET /dashboard`, `POST /craving-sessions` + feedback + analytics, `POST /vulnerability/assess-stream` (`simulated_dev`), `POST /festive-shield/events` + check-in/reflection + 9-step NYE demo, Support Circle consent guard + live Amazon SES dispatch (`status: accepted_by_ses`), and scoped history deletion.

## Known Limitations

- **Amazon SES Sandbox**: Recipient email addresses must be verified in Amazon SES (`ap-south-1`) until AWS SES production access is granted (`Max24HourSend: 200`, `MaxSendRate: 1/sec`).
- **Wearable Hardware Integration**: Live **boAt Storm** heart-rate synchronization is unavailable on tested mobile hardware and remains unverified; Android Health Connect JSON/API import, manual entry, and synthetic simulation remain optional contextual inputs.
- **Not Clinically Validated**: Vulnerability heuristics and adaptive coping recommendations are explainable engineering models, not clinical relapse prediction or diagnostic tools, and never diagnose addiction or prescribe medications.
- **Consent-First Outreach Boundary**: Trusted Support Circle contacts must accept single-use email invitations before receiving alerts, and notifications are never auto-triggered solely from vulnerability or heart-rate estimates.

## Local Packaging & Static Build Reference

- **Docker-free ARM64 Lambda Packaging**: `powershell -ExecutionPolicy Bypass -File infrastructure\package-lambdas.ps1` (installs `manylinux2014_aarch64` Python 3.12 wheels into `.aws-sam/build/bundle` and runs `sam validate --lint`).
- **Static Frontend Bundle**: Set `NEXT_PUBLIC_*` environment variables in `frontend/.env.local` (never committed), run `npm run build` in `frontend/`, and package `frontend/out/` for static Amplify Hosting.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)
- [Backend Guide](backend/README.md)
- [Infrastructure Guide](infrastructure/README.md)
- [Mobile Companion Guide](mobile/README.md)
