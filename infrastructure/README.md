# BreakLoop Infrastructure (AWS SAM)

Infrastructure-as-code definitions for the BreakLoop serverless backend.

## Cost-Conscious Design Principles

- **HTTP API (API Gateway v2)** instead of REST API v1 to reduce request costs.
- **ARM64 (Graviton2) Python Lambdas** for better price-performance.
- **DynamoDB On-Demand** billing (`PAY_PER_REQUEST`) with TTL attributes on ephemeral wearable windows and expired support tokens so idle hackathon/dev environments incur near-zero cost.
- **Amazon EventBridge** scheduled rules only when active support retries or Festive Shield sessions exist.
- **Amazon Bedrock** strictly gated behind `BEDROCK_ENABLED` and used only for optional non-clinical copy summarization, never for core vulnerability scoring.

## Amazon SES Sender & Recipient Verification

- `SupportCircleFunction`, `SupportPartnerFunction`, `CravingSessionsFunction`, and `VulnerabilityFunction` use `ses:SendEmail` (`NOTIFICATION_PROVIDER=aws_ses`).
- **Sender verification**: Supply a verified domain or email address via the `SesSenderEmail` SAM parameter.
- **Recipient verification (SES Sandbox)**: In AWS accounts still in the SES sandbox, both `SesSenderEmail` and every trusted contact recipient email must be verified in the target AWS region before `SendEmail` succeeds. Request SES production access before inviting arbitrary external contacts.
- **Local Development**: When running `backend/src/local_server.py` (`NOTIFICATION_PROVIDER=local_outbox`), BreakLoop records simulated emails in the local dev outbox (`is_simulated: true`) without invoking AWS SES.

## Deployment Note

Do **not** run `sam deploy` without explicit approval. Local validation and Pytest (`moto`) unit/integration tests verify the repository and handler logic offline.
