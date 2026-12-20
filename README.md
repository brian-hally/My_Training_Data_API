# Training Data

Personal training dashboard. Pulls Garmin data into DynamoDB, serves it through a Spring Boot API, shows it in a React app, and answers questions with Claude on Amazon Bedrock. Hosted on AWS, locked to one Cognito user.

```
backend/   Spring Boot 3 (Java 21) API: Garmin sync, DynamoDB storage, Bedrock coach
frontend/  React + Vite + TypeScript dashboard (built into the container, served by Spring)
infra/     Terraform: VPC, ALB + Cognito auth, ECS Fargate + autoscaling, DynamoDB, ECR, IAM, secrets
```

## Architecture

- **Garmin → app (pull):** `POST /api/garmin/sync?from=YYYY-MM-DD&to=YYYY-MM-DD` calls the Garmin Connect Personal API for that date range and fetches three data types: daily summaries, sleep, and activities (up to 100 activities per sync). Each item is stored in DynamoDB as raw JSON. Re-syncing a range overwrites the same rows, so it's safe to repeat.
- **Garmin auth:** the app exchanges the Garmin API key (`GARMIN_API_KEY`) for a bearer token, caches it for about 23 hours, and retries once on 401.
- **Storage:** one DynamoDB table (`training-data`). Partition key `USER#me`; sort key `TYPE#yyyy-MM-dd#id`, where `TYPE` is `DAILY`, `SLEEP`, or `ACTIVITY`. Payloads are stored as strings, so Garmin schema changes don't break writes. Parsing happens at read time.
- **Frontend → app:** the React app calls `GET /api/activities`, `/api/dailies`, `/api/sleep` (each takes `from` and `to`), triggers `POST /api/garmin/sync`, and sends questions to `POST /api/coach`.
- **Coach (Bedrock):** `/api/coach` loads the last N days (default 30, max 365) of daily, sleep, and activity data from DynamoDB, sends it with the question to Claude via the Bedrock Converse API, and returns the answer.
- **Access:** the ALB requires a Cognito login for every path. Only the one user created by Terraform can log in.
- **Scaling:** ECS Fargate autoscales on CPU (min/max set in `infra/variables.tf`). DynamoDB is on-demand.

## Local development

Prerequisites: Java 21+, Node 22+, AWS CLI with a profile that can read and write DynamoDB and call Bedrock in `eu-west-1`.

```bash
# backend (port 8080)
cd backend
export AWS_REGION=eu-west-1 TABLE_NAME=training-data
export GARMIN_API_KEY=...               # Garmin Personal API key
# The Java SDK can't read an AWS login-session profile. If `aws sts get-caller-identity`
# works but the app reports missing credentials, export short-lived credentials first:
eval "$(aws configure export-credentials --format env)"
./mvnw spring-boot:run

# frontend (port 5173, proxies /api to 8080)
cd frontend
npm install
npm run dev
```

The Vite proxy points at port 8080. The production build (`npm run build`) runs inside the Docker image, which serves it from the backend.

## Deploy

1. **Bedrock access:** in the Bedrock console, fill in the Anthropic use-case form for your account, then enable the Claude model you want in your region. Until the form is submitted, Bedrock calls fail with "Model use case details have not been submitted." Set `bedrock_model_id` to the model or inference-profile ID you enabled.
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
4. **Secrets:** store the Garmin API key (never in Terraform). ECS injects it as the `GARMIN_API_KEY` environment variable:
   ```bash
   aws secretsmanager put-secret-value --secret-id training-data/garmin-access-token --secret-string "<garmin api key>"
   ```
5. **Image:** build from the repo root (the Dockerfile needs both `frontend/` and `backend/`) and push to the ECR URL from the Terraform output:
   ```bash
   docker build -f backend/Dockerfile -t training-data .
   # log in to ECR, tag, and push (see the ecr_repository_url output)
   ```
6. **Roll out:** `aws ecs update-service --cluster training-data-cluster --service training-data --force-new-deployment`.
7. **First sync:** open the app, choose a range, and click **Sync from Garmin**. The page shows how many items were saved per type.

## Things to verify before relying on this

- **Garmin endpoints and payload fields.** `GarminSyncService` and `GarminClient` assume the Personal API paths (`/usersummary-service`, `/sleep-service`, `/activitylist-service`, `/personalapitoken-service`) and the payload fields `calendarDate`, `activityId`, and `summaryId`. Confirm them against your Garmin program's documentation. Items without a usable date or ID are skipped, not stored.
- **Activity cap.** Each sync fetches at most 100 activities for the range (`limit=100`). Sync shorter ranges if you have more than that.
- **Bedrock model ID** in `backend/src/main/resources/application.yml` and `infra/variables.tf` must match a model you have enabled in the same region.
- **Leftover webhook infrastructure.** The app no longer has a webhook endpoint, but Terraform still creates the `/api/garmin/webhook*` listener rule, the `garmin-webhook-secret` secret and its env var, and the `garmin_webhook_url` output. They do nothing. Remove them from `infra/` once you confirm you don't need push delivery.
- **Cost guardrail:** `min_tasks = 1` keeps one task running around the clock. Set it to `0` to stop the app when idle. The ALB then returns 503 until you scale back up.

## Notes

- The top-level `pom.xml`, `src/`, and `.idea/` are an unused JavaFX template from earlier. Nothing here depends on them.
- The frontend uses `frontend/package-lock.json`. The Docker build runs `npm ci`, so keep the lockfile committed.
