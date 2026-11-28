# 11 - MCQ: AWS Lambda, API Gateway, Step Functions & Serverless

> **Instructions:** Validate your production serverless expertise across Lambda packaging, SnapStart, API Gateway types, Step Functions, and SAM/CDK. Check your answers below.

---

### Questions

**1. Your ML inference Lambda function requires 2.8 GB of Python libraries and model weights. How should you package and deploy it?**
- A) Upload a `.zip` package directly to Lambda via S3.
- B) Split the 2.8 GB across 5 Lambda Layers.
- C) Package the function as an **Amazon ECR Container Image** (supports up to **10 GB**!).
- D) Store the 2.8 GB inside Lambda Environment Variables.

**2. A Java 21 Lambda microservice suffers 5-second cold starts during morning traffic bursts. You want to slash cold start latency by up to 90% WITHOUT paying hourly idle charges for pre-warmed instances. Which feature should you enable?**
- A) Reserved Concurrency
- B) Provisioned Concurrency
- C) **AWS Lambda SnapStart** (on Published Versions / Aliases)
- D) Lambda Function URLs

**3. You need to expose a private internal API inside your VPC accessible ONLY from corporate on-premises networks over Direct Connect — never from the public internet — with partner API Keys and Usage Plans. Which API Gateway type must you select?**
- A) HTTP API (Regional)
- B) **REST API (Private endpoint via `execute-api` Interface VPC Endpoint)**
- C) WebSocket API
- D) Lambda Function URL

**4. A Lambda function attached to a VPC public subnet times out after 10 seconds every time it attempts to call `https://api.stripe.com`. Why?**
- A) Lambda functions inside a VPC never receive public IP addresses and therefore cannot reach the internet directly via an Internet Gateway — they must be placed in private subnets with a **NAT Gateway**.
- B) Lambda cannot make outbound HTTPS calls on port 443.
- C) AWS blocks Stripe IPs inside public subnets.
- D) You must attach an Elastic IP directly to the Lambda function.

**5. Your Lambda function consumes batches of 10 messages from an Amazon SQS queue. When message #4 is malformed and throws an error, all 10 messages return to the queue and the 9 valid messages are processed twice! How do you fix this?**
- A) Disable SQS Visibility Timeout.
- B) Enable **`ReportBatchItemFailures`** on the SQS Event Source Mapping and return only the failed `messageId` in `batchItemFailures`.
- C) Switch from SQS to SNS.
- D) Increase Lambda memory to 10,240 MB.

**6. Which AWS Step Functions workflow type supports executions pausing for 14 days waiting on a manager's manual approval via `.waitForTaskToken` with **exactly-once** semantics?**
- A) Express Synchronous Workflow
- B) Express Asynchronous Workflow
- C) **Standard Workflow** (supports up to 1 year + `.waitForTaskToken` + exactly-once!)
- D) EventBridge Pipe

**7. A Step Functions workflow fails with `States.DataLimitExceeded` when passing a 1.2 MB customer order history array between two states. What is the AWS best practice to fix this?**
- A) Switch from Standard to Express Workflow to raise the payload limit to 10 MB.
- B) Apply the **Claim Check Pattern**: store the large JSON file in **Amazon S3** and pass only the S3 bucket/key URI (staying well under the **256 KB** Step Functions payload limit).
- C) Compress the JSON into Lambda Environment Variables.
- D) Split the array across 5 Lambda Layers.

**8. A REST API Gateway client receives `403 Forbidden: {"message": "Missing Authentication Token"}` on a public endpoint that has NO authorizer configured. What is the most common cause?**
- A) The client forgot to send an `Authorization: Bearer` header.
- B) The requested **HTTP method or URL path does not exist** (or the Stage name is missing / REST API wasn't re-deployed after adding the route).
- C) Lambda ran out of memory (`OOM`).
- D) DynamoDB throttled the request.

**9. How does AWS Lambda **Reserved Concurrency** behave when set to `0`?**
- A) Allows unlimited burst concurrency.
- B) Immediately **throttles all invocations** of that function (acts as an instant emergency kill switch to stop runaway billing/loops!).
- C) Keeps 10 warm instances running continuously.
- D) Deletes the Lambda function permanently.

**10. You need to process 4 million CSV files stored in an S3 bucket in parallel using serverless orchestration without provisioning EMR/Spark clusters. Which Step Functions state is purpose-built for this?**
- A) `Wait` State
- B) `Choice` State
- C) **Distributed Map State** (up to 10,000 concurrent child executions reading directly from S3!)
- D) `Pass` State

**11. Which AWS SAM property enables automatic CodeDeploy canary traffic shifting (`Canary10Percent5Minutes`) with automatic CloudWatch Alarm rollback?**
- A) `AutoPublishAlias` + `DeploymentPreference`
- B) `ReservedConcurrentExecutions`
- C) `Architectures: [arm64]`
- D) `FunctionUrlConfig`

**12. Why should you initialize `boto3` clients and database connection pools *outside* the Lambda `handler()` function (at module scope)?**
- A) AWS rejects any SDK call made inside `handler()`.
- B) Execution environments are **reused across warm invocations** — initializing clients once during the `INIT` phase avoids repeated TCP/TLS handshakes and slashes warm execution latency and cost!
- C) Module-scope code does not count toward the 250 MB package limit.
- D) Module-scope variables persist permanently across all accounts in a region.

---

### ✅ Answer Key & Explanations

1. **C** — ZIP + Layers cap at 250 MB uncompressed; **ECR Container Images** support up to **10 GB**.
2. **C** — **Lambda SnapStart** snapshots pre-initialized Firecracker memory state on Published Versions (free for Java), cutting cold starts up to 90% with zero hourly idle cost.
3. **B** — Only **REST APIs** support Private VPC endpoints (`execute-api`) and API Keys/Usage Plans.
4. **A** — VPC-attached Lambda ENIs never get public IPs; place them in **private subnets** routing through a **NAT Gateway** (plus free Gateway Endpoints for S3/DynamoDB).
5. **B** — **Partial Batch Responses (`ReportBatchItemFailures`)** let Lambda succeed 9 items and retry only the single failed `itemIdentifier`.
6. **C** — Only **Standard Workflows** support >5-minute duration (up to 1 year), exactly-once semantics, and `.waitForTaskToken` callbacks.
7. **B** — Step Functions caps inter-state payloads at **256 KB**; store big blobs in S3 (**Claim Check Pattern**) and pass only the S3 pointer.
8. **B** — API Gateway returns the notoriously confusing `403 Missing Authentication Token` when a route/method/stage is missing or undeployed.
9. **B** — Setting **Reserved Concurrency = `0`** immediately blocks all invocations of a runaway function.
10. **C** — **Step Functions Distributed Map** natively reads S3 inventories/CSVs/JSONs and fans out up to 10,000 concurrent executions.
11. **A** — `AutoPublishAlias` + `DeploymentPreference` wires up AWS CodeDeploy Canary/Linear shifting with automatic alarm rollback.
12. **B** — Warm Lambda sandboxes preserve global/module-scope memory across invocations, reusing TCP/TLS pools for dramatically lower latency.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
