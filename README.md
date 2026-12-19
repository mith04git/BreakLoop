# BreakLoop

**Break the habit. Not the connection.**

BreakLoop is an evidence-informed smoking cessation platform built for **AWS Winter Hacks 2026**. It combines personalized recovery planning, Craving Rescue with adaptive coping recommendations, explainable contextual insights, optional wearable support, and consent-based Trusted Support Circle outreach.

---

## Implementation & Hardware Transparency

- **Live Website**: [https://breakloop.amplify.app](https://breakloop.amplify.app) (static Next.js export hosted on AWS Amplify Hosting; full route bundle packaged in `frontend/breakloop-amplify-dist.zip`)
- **Implemented & tested end-to-end**: Authentication (Cognito `USER_PASSWORD_AUTH`), onboarding, personalized quit plan, recovery dashboard, Craving Rescue + adaptive ranking, Craving Intelligence analytics, explainable vulnerability engine, Trusted Support Circle + Partner Portal (with Amazon SES outreach), Festive Shield (winter social event protection, timezone scheduling, EventBridge sweep, reflection feedback, and isolated 9-step NYE demo), cessation resources, and Privacy & Settings.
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
├── infrastructure/  # AWS SAM template (HTTP API, Lambda, Cognito, DynamoDB, EventBridge, SNS/SES)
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

BreakLoop runs a serverless, pay-per-request architecture defined in [infrastructure/template.yaml](infrastructure/template.yaml):

- **Frontend Hosting**: Next.js 16.5.3 static export (`output: "export"`, `trailingSlash: true`) served via AWS Amplify Hosting (`https://breakloop.amplify.app`), authenticating directly with Amazon Cognito and calling HTTP API v2.
- **Authentication**: Amazon Cognito User Pool + App Client (`USER_PASSWORD_AUTH`, `USER_SRP_AUTH`, `REFRESH_TOKEN_AUTH`).
- **API & Compute**: Amazon API Gateway HTTP API v2 (`CorsAllowOrigin` locked to `https://breakloop.amplify.app`) with Cognito JWT default authorizer backing 16 ARM64 Python 3.12 AWS Lambda functions packaged without Docker via [infrastructure/package-lambdas.ps1](infrastructure/package-lambdas.ps1) (`manylinux2014_aarch64` `cp312` wheels).
- **Persistence**: 12 encrypted (`SSEEnabled: true`) Amazon DynamoDB `PAY_PER_REQUEST` tables (`users`, `quit-plans`, `checkins`, `craving-sessions`, `intervention-history`, `wearable-signals`, `wearable-preferences`, `vulnerability-history`, `trusted-contacts`, `support-requests`, `support-events`, `festive-events`).
- **Scheduling & Messaging**: Dedicated EventBridge 5-minute sweep rule (`SchedulerSweepFunction`) for support request timeouts/escalations and Festive Shield check-ins; Amazon SES (`NOTIFICATION_PROVIDER=aws_ses`) for minimal-disclosure invitation and support emails linking to `/support-partner`.

## Verified Test & Production Checks

- **Backend**: `ruff check backend` (0 errors) and `pytest backend\tests` — **33 passed** across Phases 1–6.
- **Frontend**: `npm run lint` (0 errors), `npm run typecheck` (0 errors), `npm test` (`vitest run`) — **9 test files / 22 tests passed**, and `npm run build` static export generated **17/17** routes cleanly.
- **Live AWS Integration (`breakloop-prod`, `ap-south-1`)**: Verified CORS preflight (`OPTIONS -> 204`) and `Access-Control-Allow-Origin: https://breakloop.amplify.app`, unauthenticated `401` enforcement, Cognito login (`USER_PASSWORD_AUTH`), `PUT /onboarding`, `GET /dashboard`, `POST /craving-sessions` + feedback, `POST /vulnerability/assess-stream` (`simulated_dev`), `POST /festive-shield/events` + 9-step NYE demo, and live Amazon SES dispatch (`status: accepted_by_ses`).

## Known Limitations

- **Amazon SES Sandbox**: Recipient email addresses must be verified in Amazon SES (`ap-south-1`) until SES production access is granted.
- **Wearable Hardware Integration**: Live **boAt Storm** heart-rate sync is unverified on tested mobile hardware; Android Health Connect JSON/API import, manual input, and synthetic simulation remain optional contextual inputs.
- **Amplify Static Hosting Subroutes**: If deploying via manual ZIP upload in AWS Amplify Console, upload the contents of `frontend/out/` (packaged in `frontend/breakloop-amplify-dist.zip`) directly at archive root so `/_next/` chunks and static route folders resolve cleanly.
- **Not Clinically Validated**: Vulnerability heuristics and intervention rankings are explainable engineering models, not clinical relapse prediction or diagnostic tools.

## Amazon SES & AWS SAM Deployment Reference

- **Docker-free ARM64 Packaging**: Run `powershell -ExecutionPolicy Bypass -File infrastructure\package-lambdas.ps1` to bundle `manylinux2014_aarch64` Python 3.12 wheels and validate `.aws-sam/build/template.yaml`.
- **Amazon SES verification**: Verify `SesSenderEmail` in Amazon SES (`ap-south-1`) and verify test recipient emails while in SES Sandbox.
- **Frontend environment wiring**: Populate `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_COGNITO_USER_POOL_ID`, `NEXT_PUBLIC_COGNITO_CLIENT_ID`, `NEXT_PUBLIC_COGNITO_REGION`, and `NEXT_PUBLIC_APP_URL` before `npm run build` / Amplify export.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)
- [Backend Guide](backend/README.md)
- [Infrastructure Guide](infrastructure/README.md)
- [Mobile Companion Guide](mobile/README.md)
