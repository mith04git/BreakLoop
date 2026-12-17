# BreakLoop

**Break the habit. Not the connection.**

BreakLoop is an evidence-informed, wearable-powered smoking cessation platform built for **AWS Winter Hacks 2026**. It combines personalized recovery planning, physiological baseline awareness, adaptive coping interventions, **Festive Shield** social-event protection, and consent-based human support.

---

## Key Commitments (Responsible Health & AI)

- **Non-Clinical Wellness Tool**: BreakLoop does not diagnose addiction, cure smoking addiction, prescribe medications, or clinically predict relapse.
- **Physiology Is Context, Not Proof**: Smartwatch metrics (including boAt Storm via Android Health Connect when compatible) are never treated as direct evidence of cravings; missing, stale, and exercise-confounded readings are explicitly surfaced.
- **Strict Data Provenance**: Real wearable readings (`real_health_connect`), manual check-ins (`manual_entry`), and development simulations (`simulated_dev`) are never conflated.
- **Consent-First Human Support**: Support Circle contacts must explicitly accept invitations and can be paused or revoked at any time. Support alerts are idempotent, cancellable, and duplicate-protected.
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

## Quick Start (Phase 1)

### 1. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Quality checks:

```bash
cd frontend
npm run lint
npx tsc --noEmit
npm run build
```

### 2. Backend (Python)

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements-dev.txt
pytest
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)
- [Backend Guide](backend/README.md)
- [Infrastructure Guide](infrastructure/README.md)
- [Mobile Companion Guide](mobile/README.md)
