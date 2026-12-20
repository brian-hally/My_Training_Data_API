# Training Data

Personal training dashboard. Pulls Garmin data into DynamoDB, serves it through a Spring Boot API, shows it in a React app, and answers questions with Claude on Amazon Bedrock. Hosted on AWS, locked to one Cognito user.

```
backend/   Spring Boot 3 (Java 21) API: Garmin webhook + backfill, DynamoDB, Bedrock coach
frontend/  React + Vite + TypeScript dashboard (built into the container, served by Spring)
infra/     Terraform: VPC, ALB + Cognito auth, ECS Fargate + autoscaling, DynamoDB, ECR, IAM, secrets
```

## Architecture

- **Garmin → app:** Garmin pushes data to `POST /api/garmin/webhook?token=...`. The app stores each item in DynamoDB. To pull history, `POST /api/garmin/backfill` asks Garmin to resend a date window, and the results arrive through the same webhook.
- **Frontend → app:** the React app calls `/api/activities`, `/api/dailies`, `/api/sleep`, and `/api/coach`.
- **Access:** the ALB requires a Cognito login for everything except the webhook path, which is protected by a shared secret. Only the one user created by Terraform can log in.
- **Scaling:** ECS Fargate autoscales on CPU (min/max set in `infra/variables.tf`). DynamoDB is on-demand.

## Local development

Prerequisites: Java 21+, Node 22+, AWS CLI with an SSO/profile that can read DynamoDB and call Bedrock.

```bash
# backend (port 8080)
cd backend
export AWS_REGION=us-east-1 TABLE_NAME=training-data
export GARMIN_ACCESS_TOKEN=...          # from your Garmin OAuth flow
export GARMIN_WEBHOOK_SECRET=dev-secret
./mvnw spring-boot:run

# frontend (port 5173, proxies /api to 8080)
cd frontend
npm install
npm run dev
```

## Deploy

1. **Bedrock access:** in the Bedrock console, enable the Claude model you want in your region. Set `bedrock_model_id` to that ID or inference profile.
2. **Certificate and DNS:** request an ACM certificate in your region for your hostname and validate it. Point the hostname's CNAME at the ALB after the first apply.
3. **Terraform:**
   ```bash
   cd infra
   cat > terraform.tfvars <<'EOF'
   owner_email           = "you@example.com"
   domain_name           = "training.example.com"
   certificate_arn       = "arn:aws:acm:us-east-1:123456789012:certificate/..."
   cognito_domain_prefix = "your-unique-prefix"
   EOF
   terraform init && terraform apply
   ```
4. **Secrets:** store the real values (never in Terraform):
   ```bash
   aws secretsmanager put-secret-value --secret-id training-data/garmin-access-token --secret-string "<token>"
   aws secretsmanager put-secret-value --secret-id training-data/garmin-webhook-secret --secret-string "<long random string>"
   ```
5. **Image:** build from the repo root (the Dockerfile needs both `frontend/` and `backend/`) and push to the ECR URL from the Terraform output:
   ```bash
   docker build -f backend/Dockerfile -t training-data .
   # log in to ECR, tag, and push (see the ecr_repository_url output)
   ```
6. **Roll out:** `aws ecs update-service --cluster training-data-cluster --service training-data --force-new-deployment`.
7. **Garmin:** register `https://<domain>/api/garmin/webhook?token=<webhook secret>` as the push endpoint in the Garmin developer portal.

## Things to verify before relying on this

- **Garmin auth flow and endpoints.** `GarminClient` and `GarminWebhookController` assume the wellness API paths and the payload field names (`summaryId`, `calendarDate`, `startTimeInSeconds`, and the `dailies`/`sleeps`/`activities` keys). Check them against your program's documentation. The auth flow (OAuth 1.0a or 2.0 PKCE) is not implemented; the app uses a bearer token you supply.
- **Backfill support depends on your Garmin program tier.** Confirm your tier includes it.
- **Bedrock model ID** in `application.yml` and `variables.tf` must match a model you have enabled.
- **Cost guardrail:** `min_tasks = 1` keeps one task running around the clock. Set it to `0` to stop the app when idle. The ALB then returns 503 until you scale back up.

## Notes

- The top-level `pom.xml`, `src/`, and `.idea/` are an unused JavaFX template from earlier. Nothing here depends on them.
- The Garmin payload is stored as raw JSON, so schema changes don't break ingestion. Parsing happens at read time.
