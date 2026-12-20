# BreakLoop System Architecture

> **Tagline:** Break the habit. Not the connection.

## 1. Architectural Overview

BreakLoop is an evidence-informed, wearable-powered smoking cessation platform built as a modular monorepo:

```text
BreakLoop/
├── frontend/        # Next.js App Router (TypeScript, Tailwind CSS, shadcn/ui, Recharts, Framer Motion)
├── backend/         # Python 3.12 AWS Lambda handlers, domain logic, Pytest suite
├── mobile/          # Android Health Connect companion app (Kotlin, planned Phase 3)
├── infrastructure/  # AWS SAM template (HTTP API, Lambda, Cognito, DynamoDB, EventBridge, SES)
└── docs/            # Architecture & Phased Implementation Plan
```

## 2. High-Level Data Flow

```text
[Next.js Web App] ──HTTPS (Cognito JWT)──▶ [API Gateway HTTP API] ──▶ [Python Lambdas]
                                                                            │
[Android Health Connect App] ──HTTPS (Cognito JWT, real_health_connect)─────┤
                                                                            ▼
                                                [DynamoDB On-Demand Tables + TTL]
                                                                            │
                                                [EventBridge] ◀──▶ [Amazon SES Outreach]
```

## 3. Core Architectural Pillars

### 3.1 Frontend (`frontend/`)
- **Next.js App Router** with clear route separation between public marketing/auth pages (`/`, `/login`, `/register`, `/support-partner`) and the authenticated wellness workspace (`/onboarding`, `/dashboard`, `/quit-plan`, `/craving-rescue`, `/wearable`, `/insights`, `/festive-shield`, `/support-circle`, `/resources`, `/settings`).
- **Design System**: Warm off-white (`#FAF9F5`), Forest green (`#123C32`), Soft sage (`#EFF4EF` / `#CFE3D4`), Restrained warm amber (`#C97A2B`), and Dark ink (`#172420`) tokens with light mode default and refined dark mode support.
- **No Fabricated Data**: Unimplemented modules in Phase 1 display explicit readiness placeholders instead of fake metrics.

### 3.2 Serverless Backend (`backend/` & `infrastructure/`)
- **Amazon API Gateway (HTTP API v2)** routing authenticated requests to single-purpose **Python AWS Lambda** functions (`arm64`).
- **Amazon Cognito** for user authentication and JWT validation at the API Gateway authorizer layer.
- **Amazon DynamoDB** (`PAY_PER_REQUEST` on-demand billing) for users, quit plans, craving/smoke check-ins, wearable signals, intervention feedback, support circle memberships, and support requests.
- **Amazon EventBridge + Amazon SES** for idempotent, consent-based support outreach, scheduled retries, cancellations, and **Festive Shield** winter event check-ins (Christmas parties, New Year celebrations, winter weddings).
- **Amazon CloudWatch** structured JSON logs and alarms without PII leakage.
- **Amazon Bedrock (Optional)** disabled by default (`BEDROCK_ENABLED=false`) and reserved strictly for optional non-clinical coaching summaries—never for clinical decisions or core vulnerability scoring.

### 3.3 Mobile & Wearable Integration (`mobile/`)
- Android companion app using **Android Health Connect** to read compatible wearable metrics (such as **boAt Storm** via companion sync when supported on the device).
- Explicit **data provenance** field (`real_health_connect`, `manual_entry`, `simulated_dev`) enforced at ingestion and UI rendering layers so simulated/manual inputs are never presented as real wearable readings.

### 3.4 Explainable Vulnerability & Responsible Health Design
- **Non-Clinical Boundary**: BreakLoop never diagnoses nicotine addiction, prescribes medications, or claims to clinically predict relapse.
- **Physiological Context Only**: Smartwatch heart rate, HRV, sleep, and step metrics are never treated as direct proof of cravings.
- **Signal Quality Guards**: Before estimating vulnerability, the backend explicitly checks for:
  1. **Missing data** (gaps > threshold window)
  2. **Stale readings** (last sync age exceeded)
  3. **Exercise confounding** (elevated HR paired with active `ExerciseSessionRecord` or high step cadence)
- **Explainable Scoring**: Phase 3–4 vulnerability estimation uses transparent statistical baselines (e.g., rolling personal resting HR / HRV z-scores + time-of-day, trigger context, and Festive Shield flags) with human-readable factor breakdowns.
- **Non-Judgmental UX**: Setbacks are logged compassionately as recovery data points to adjust support strategies—never shamed.

### 3.5 Consent-Based Support Circle & Idempotent Outreach
- Trusted contacts receive an explicit invitation and must **accept** before receiving any alerts.
- Users can **pause or revoke** a contact's access at any time.
- Support requests enforce an **idempotency key** and state machine (`pending` → `sent` → `acknowledged` | `cancelled` | `escalated` | `expired`) to prevent duplicate notifications and allow immediate user cancellation.
