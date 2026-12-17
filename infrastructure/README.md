# BreakLoop Infrastructure (AWS SAM)

Infrastructure-as-code definitions for the BreakLoop serverless backend.

## Cost-Conscious Design Principles

- **HTTP API (API Gateway v2)** instead of REST API v1 to reduce request costs.
- **ARM64 (Graviton2) Python Lambdas** for better price-performance.
- **DynamoDB On-Demand** billing (`PAY_PER_REQUEST`) with TTL attributes on ephemeral wearable windows and expired support tokens so idle hackathon/dev environments incur near-zero cost.
- **Amazon EventBridge** scheduled rules only when active support retries or Festive Shield sessions exist.
- **Amazon Bedrock** strictly gated behind `BEDROCK_ENABLED` and used only for optional non-clinical copy summarization, never for core vulnerability scoring.

## Phase 1 Note

Do **not** run `sam deploy` during Phase 1. Local validation (`sam validate` when SAM CLI is installed) and Pytest unit tests are sufficient until Phase 2+ cloud provisioning.
