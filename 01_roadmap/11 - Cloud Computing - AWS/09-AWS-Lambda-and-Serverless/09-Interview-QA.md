# 09 - Interview Q&A: AWS Lambda, API Gateway & Serverless Architecture

> **Focus:** 12 senior-level serverless architecture interview questions covering Lambda scaling & memory-CPU coupling, SnapStart vs. Provisioned Concurrency, VPC networking, API Gateway HTTP vs. REST, SQS partial batching, Step Functions Standard vs. Express, and SAM/CDK deployment strategies.

---

### Q1: How does AWS Lambda allocate CPU power, and why can increasing Lambda memory sometimes *reduce* your total AWS bill?
**Answer:** Lambda allocates **vCPU proportionally to configured memory** (1,769 MB = 1 full vCPU; up to 10,240 MB = 6 vCPUs). Because Lambda bills by `GB-seconds` (`memory × duration`), a CPU-bound function running at 256 MB for 4,000 ms might run in **500 ms at 1,769 MB** — finishing **8× faster** while costing nearly the same or **less**! Use the open-source **AWS Lambda Power Tuning** Step Function to scientifically find the cost/speed sweet spot.

---

### Q2: Compare Reserved Concurrency vs. Provisioned Concurrency vs. Lambda SnapStart.
**Answer:**
- **Reserved Concurrency (Free):** Dedicates a slice of the account's 1,000 concurrency pool AND caps a function's max scale (protects downstream RDS databases, or set to `0` as an emergency kill switch). **Does NOT eliminate cold starts!**
- **Provisioned Concurrency (Paid hourly):** Keeps `N` Firecracker sandboxes permanently pre-initialized for **zero cold starts** on any runtime (invoke via Published Version/Alias).
- **SnapStart (Free for Java; tiny fee for Python/.NET):** Snapshots initialized microVM RAM at publish time and restores from cache on cold starts, cutting startup latency up to **90%** without paying hourly idle fees!

---

### Q3: Why does placing a Lambda function inside a VPC Public Subnet break its ability to call the public internet (e.g., Stripe API or S3)?
**Answer:** Lambda functions attached to a VPC connect via **Hyperplane ENIs**, which **never receive public IPv4 addresses** — even if placed inside a public subnet! Without a public IP, an Internet Gateway drops outbound traffic. **Fix:** Always place VPC-attached Lambdas in **Private Subnets** routing to a **NAT Gateway** (for external APIs) plus **Gateway VPC Endpoints** for S3/DynamoDB (zero data-processing fee!).

---

### Q4: When should you pick API Gateway **REST API** over **HTTP API** despite HTTP API being 70% cheaper?
**Answer:** Default to **HTTP API** for standard Lambda/ECS proxies with OIDC/JWT auth. Choose **REST API** strictly when you require one of its exclusive enterprise capabilities:
1. **API Keys & Usage Plans** (per-partner quotas/monetization).
2. **Private VPC-Only APIs** (`execute-api` Interface Endpoint).
3. **Native AWS WAF attachment** (HTTP API requires putting CloudFront + WAF in front).
4. **Built-in Response Caching**, **JSON Schema Request Validation**, **VTL Payload Transformation / Direct SQS or DynamoDB proxy without Lambda**, or **Canary Stages**.

---

### Q5: How do you process an Amazon SQS queue with AWS Lambda cleanly so one malformed "poison-pill" message doesn't break the entire batch?
**Answer:**
1. Enable **Partial Batch Responses** (`FunctionResponseTypes: ["ReportBatchItemFailures"]`) on the SQS Event Source Mapping and return `{ "batchItemFailures": [{ "itemIdentifier": "<messageId>" }] }` so AWS deletes the 9 healthy messages and retries **only** the 1 failed message.
2. Attach an **SQS Dead-Letter Queue (DLQ)** (`maxReceiveCount: 3–5`) to isolate persistent poison pills.
3. Set SQS **`VisibilityTimeout >= 6 × Lambda Timeout`** so a slow message isn't picked up twice simultaneously!
4. Set **`MaximumConcurrency`** on the SQS Event Source Mapping to protect downstream databases from sudden backlog spikes.

---

### Q6: Compare Asynchronous Lambda Invocation vs. Synchronous Invocation vs. Event Source Mapping (Polling).
**Answer:**
- **Synchronous** (API Gateway, ALB, Function URL, SDK `RequestResponse`): Caller waits for response; **no** built-in AWS retries — caller handles retries.
- **Asynchronous** (S3 Notifications, SNS, EventBridge): AWS queues event internally, retries **2 times automatically** on failure, and routes failures/successes via **Lambda Destinations** (SQS, SNS, EventBridge, Lambda — preferred over legacy DLQs because Destinations include full error stack traces!).
- **Event Source Mapping** (SQS, Kinesis, DynamoDB Streams, Kafka): AWS Lambda service **polls** the stream/queue in batches on your behalf. For ordered streams (Kinesis/DynamoDB), enable **Bisect Batch on Function Error** so one bad record doesn't stall the shard!

---

### Q7: When should you choose **Step Functions Standard** vs. **Express** workflows?
**Answer:**
- **Standard Workflows:** Long-running up to **1 year**, **exactly-once**, visual execution history, supports **`.sync`** jobs and **`.waitForTaskToken`** human approvals; billed **per state transition** (avoid tight loops over millions of items!).
- **Express Workflows:** Up to **5 minutes**, **100,000+ starts/sec**, **at-least-once** (Async) or **at-most-once** (Sync API Gateway backend), billed by **count + duration** (dramatically cheaper for high-volume short workflows!).

---

### Q8: How do you safely share secrets and database connections across Lambda invocations?
**Answer:**
1. **Reuse Connections Across Warm Invocations:** Initialize AWS SDK clients, HTTP keep-alive agents, and RDS Proxy / MongoDB connections **outside** the `handler()` function (in global/module scope) so warm sandboxes reuse them!
2. **Cache Secrets Locally:** Attach the **AWS Parameters and Secrets Lambda Extension** layer and fetch from `http://localhost:2773` with a 5-minute TTL cache — cutting latency and avoiding Secrets Manager throttling/billing on every request.
3. **Never put plaintext passwords in Lambda Environment Variables** — pass only the Secret ARN / SSM Parameter name!

---

### Q9: What is the **Claim Check Pattern** in Serverless architectures?
**Answer:** Messaging & orchestration services impose strict payload limits (**256 KB** for SQS, SNS, EventBridge, and Step Functions; **6 MB** sync Lambda). With the Claim Check Pattern, the producer uploads large payloads (PDFs, images, 50 MB JSON arrays) to **Amazon S3** and passes only a tiny reference token (`{ "bucket": "...", "key": "..." }`) through SQS/Step Functions, which downstream consumers fetch directly from S3.

---

### Q10: Explain how **AWS SAM** implements zero-downtime Canary deployments for Lambda.
**Answer:** Setting `AutoPublishAlias: live` and `DeploymentPreference: { Type: Canary10Percent5Minutes, Alarms: [...] }` instructs SAM to publish an immutable Lambda version, create a weighted Alias (`90%` old / `10%` new), and orchestrate **AWS CodeDeploy** to monitor your CloudWatch Alarm for 5 minutes. If errors spike, CodeDeploy shifts 100% of traffic back to the old version automatically; otherwise, it promotes `100%` to the new version.

---

### Q11: When should you package a Lambda function as a **Container Image** instead of a **`.zip` + Layers**?
**Answer:** Use **Container Images (up to 10 GB)** when your dependencies exceed the **250 MB unzipped ZIP/Layer ceiling** (e.g., PyTorch/ONNX ML models, Chromium/Playwright, FFmpeg, SciPy/Pandas + LibreOffice), or when your team already builds standardized Docker pipelines in ECR and wants identical local Docker parity. Use **ZIP** when package sizes are small and you want AWS to automatically apply managed runtime security patches!

---

### Q12: How do you implement idempotency in an event-driven Lambda consumer (SNS / SQS / EventBridge)?
**Answer:** Because distributed AWS event sources deliver messages **at-least-once**, duplicate deliveries WILL happen! Implement **idempotency** using an **Amazon DynamoDB Idempotency Table** (or **AWS Lambda Powertools Idempotency utility**): compute a deterministic key (e.g., `orderId` or hash of payload), execute a conditional `PutItem` with `attribute_not_exists(idempotencyKey)` and a `TTL` expiration; if the key already exists, return the cached success result without double-charging the customer!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
