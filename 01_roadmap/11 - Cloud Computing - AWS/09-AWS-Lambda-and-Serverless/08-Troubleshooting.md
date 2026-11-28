# 08 - Troubleshooting AWS Lambda, API Gateway & Step Functions

> **Focus:** Battle-tested SRE troubleshooting guide diagnosing the top serverless production errors: Lambda timeouts & VPC internet blackholes, `429` concurrency throttling, SQS partial batch failure loops, API Gateway `502`/`403`/CORS failures, and Step Functions 256 KB payload errors.

---

## ⚡ 1. AWS Lambda Troubleshooting Matrix

| Symptom / Error | Root Cause | Diagnostic Check & Fix |
| :--- | :--- | :--- |
| **`Task timed out after 3.00 seconds` (VPC-attached Lambda calling S3 / DynamoDB / Stripe)** | Lambda attached to a **public subnet** does **NOT** receive a public IP — it cannot use an Internet Gateway! Or private subnet lacks NAT Gateway / VPC Endpoint. | **Never** place VPC Lambda in public subnets! Place in **private subnets** with a route to a **NAT Gateway** (for external APIs) + **S3/DynamoDB Gateway VPC Endpoints** (free!). Also raise timeout above default 3s. |
| **`429 TooManyRequestsException` (`Rate Exceeded`)** | Hit Account Concurrency Quota (1,000 default), Function Reserved Concurrency cap, or Burst Scaling limit (1,000 new instances every 10 seconds per function). | Check `Throttles` and `ConcurrentExecutions` in CloudWatch; request Account Concurrency quota increase; front spiky workloads with **SQS** (`MaximumConcurrency`). |
| **`Runtime.ExitError` (`Error: Runtime exited with error: signal: killed`)** | **Out-Of-Memory (OOM)** crash! Lambda does not use swap; exceeding `memory_size` kills the process instantly. | Inspect CloudWatch `REPORT` line (`Max Memory Used` vs. `Memory Size`). Remember: increasing RAM **proportionally increases vCPU** (1,769 MB = 1 full vCPU) — often making runs **faster AND cheaper!** |
| **`Unable to import module 'app': No module named 'psycopg2'`** | C-extension compiled on macOS/Windows (wrong OS/ABI) instead of Amazon Linux `x86_64` / `arm64`, OR wrong Layer folder layout (`python/` missing). | Build with `sam build --use-container` or `pip install --platform manylinux2014_aarch64 --only-binary=:all:`. Verify Layer ZIP starts with `python/` or `nodejs/node_modules/`. |
| **SQS Poison-Pill Infinite Reprocessing Loop** | Batch of 10 SQS messages fails on item #7, throwing an unhandled exception — causing all 10 messages (including 9 already succeeded!) to be retried repeatedly! | 1) Enable **`FunctionResponseTypes: ["ReportBatchItemFailures"]`** on the SQS Event Source Mapping and return `{ "batchItemFailures": [{ "itemIdentifier": msgId }] }`.<br>2) Attach an **SQS Dead-Letter Queue** (`maxReceiveCount: 3`) and ensure SQS `VisibilityTimeout >= 6 × LambdaTimeout`! |
| **Cold Starts Remain Slow Even With Provisioned Concurrency Enabled** | Client / API Gateway is still invoking **`$LATEST`** instead of the **Published Version / Alias**! | Point API Gateway / EventBridge strictly to `my-func:live` (the Alias where PC or SnapStart is attached). |

---

## 🚪 2. Amazon API Gateway Troubleshooting Runbook

### 2.1 `502 Bad Gateway` (`Internal server error` — Lambda Proxy Integration)
- **Cause:** Lambda threw an unhandled crash, OR returned malformed JSON missing the strict Proxy Integration schema (`statusCode` must be integer; `body` must be a **stringified JSON string**, not a raw JSON object!).
- **Fix:** Check API Gateway Execution/Access Logs (`$context.integrationErrorMessage`) and return:
  ```json
  { "statusCode": 200, "headers": { "Content-Type": "application/json" }, "body": "{\"ok\":true}" }
  ```

### 2.2 `403 Forbidden` (`Missing Authentication Token`)
- **Confusing AWS Error Message!** Almost NEVER means missing auth headers — it means **404 Route Not Found**:
  1. You requested a path/HTTP method that doesn't exist (e.g., `GET /order` instead of `GET /orders`), OR
  2. You forgot to include the **Stage Name** in the URL (`/prod/orders`), OR
  3. You modified routes on a **REST API** and forgot to click **Deploy API** (unlike HTTP API with `auto_deploy = true`!).

### 2.3 `403` on Route B After Route A Succeeded (REST Lambda Authorizer Caching Bug)
- **Cause:** Lambda Authorizer returned an IAM policy scoped strictly to `event.methodArn` (`.../GET/orders`), and API Gateway cached that policy for 5 minutes keyed only on the `Authorization` token — denying `GET /profile`!
- **Fix:** Return wildcard resource `arn:aws:execute-api:<region>:<acct>:<apiId>/<stage>/*/*` inside the authorizer policy when caching is enabled.

### 2.4 CORS Errors (`No 'Access-Control-Allow-Origin' header`)
- Even when Lambda returns CORS headers on `200 OK`, **Gateway-generated `4XX`/`5XX` errors** (authorizer `401`, throttle `429`, integration timeout `504`) bypass Lambda — so browsers block them with CORS errors!
- **Fix:** On REST APIs, configure **Gateway Responses** (`DEFAULT_4XX`, `DEFAULT_5XX`) to include `Access-Control-Allow-Origin` headers, and ensure `OPTIONS` preflight routes have **no authorizer**.

---

## 🔄 3. AWS Step Functions Troubleshooting

| Error Code | Root Cause | Fix |
| :--- | :--- | :--- |
| **`States.DataLimitExceeded`** | Input/output JSON passed between two states exceeded **256 KB**! | Apply the **Claim Check Pattern**: write large arrays/documents to S3, pass only `{ "s3Bucket": "...", "s3Key": "..." }`, and trim bloated task outputs using **`ResultSelector` / `OutputPath`**. |
| **`States.Timeout`** | Task exceeded `TimeoutSeconds` or Express Workflow exceeded **5 minutes**. | Increase `TimeoutSeconds` / configure `HeartbeatSeconds`, or migrate long-running workflows (>5 min) from Express to **Standard Workflows**. |
| **`AccessDeniedException` on Direct SDK State** | Step Functions State Machine IAM Role lacks the specific AWS API permission (`dynamodb:UpdateItem`, `ecs:RunTask`, `iam:PassRole`). | Add least-privilege permissions to the State Machine's execution role (for `.sync` jobs, also grant `events:PutTargets`, `events:PutRule`, `events:DescribeRule`!). |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
