# BreakLoop

**Break the habit. Not the connection.**

BreakLoop is an evidence-informed smoking cessation platform built for **AWS Winter Hacks 2026**. It combines personalized recovery planning, Craving Rescue with adaptive coping recommendations, explainable contextual insights, optional wearable support, and consent-based Trusted Support Circle outreach.

---

## Implementation & Hardware Transparency

- **Implemented & tested locally**: Authentication, onboarding, personalized quit plan, recovery dashboard, Craving Rescue + adaptive ranking, Craving Intelligence analytics, explainable vulnerability engine, Trusted Support Circle + Partner Portal, cessation resources, and Privacy & Settings.
- **Optional wearable integration**: All core cessation features work without a smartwatch. Manual sensor input and Android Health Connect JSON/API import are optional contextual inputs.
- **Demonstration simulation**: Real-time synthetic heart-rate stream simulator on `/wearable` (explicitly marked `simulated_dev` and isolated from real baselines).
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
├── mobile/          # Android Health Connect companion specs & Kotlin module (Phase 3)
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

## Amazon SES Verification Requirements (Production)

- Before deploying `NOTIFICATION_PROVIDER=aws_ses`, verify your `SesSenderEmail` identity (domain DKIM or email address) in Amazon SES for your deployment region (`ap-south-1`).
- While your AWS account is in the **Amazon SES Sandbox**, every trusted contact recipient email must also be verified in SES. Request SES production access before inviting unverified external contacts.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)
- [Backend Guide](backend/README.md)
- [Infrastructure Guide](infrastructure/README.md)
- [Mobile Companion Guide](mobile/README.md)
