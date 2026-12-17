# BreakLoop Backend (Python / AWS Lambda)

Serverless Python backend for BreakLoop, designed for deployment via AWS SAM (`infrastructure/template.yaml`).

## Structure

- `src/breakloop/` — Shared domain schemas, configuration, response helpers, and responsible AI / health guardrails.
- `src/handlers/` — AWS Lambda entry points (`health.py` in Phase 1; feature handlers added in Phases 2–5).
- `tests/` — Pytest unit and integration tests.

## Local Setup

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements-dev.txt
pytest
```
