# 05 - AWS Step Functions: State Machines, ASL, Distributed Map & Saga Orchestration

> **Focus:** Visual serverless workflow orchestration with **AWS Step Functions** — **Standard vs. Express Workflows**, **Amazon States Language (ASL)** JSON state types, **Direct AWS SDK Integrations** (zero Lambda glue!), **Callback (`.waitForTaskToken`)**, **Distributed Map** (10,000 parallel S3 items), built-in `Retry`/`Catch` resilience, and the **Saga Pattern**.

---

## 🏗️ 1. Why Step Functions? (Orchestration vs. Choreography)

When a multi-step business workflow (e.g., *Reserve Inventory → Charge Credit Card → Wait for Fraud Manager Approval → Trigger Fulfillment → Email Receipt; Rollback if Payment Fails*) is chained together using Lambda-calling-Lambda or tangled SQS queues, state gets lost and retries become brittle. **AWS Step Functions** extracts workflow state, retries, branching, and timeouts out of application code into a durable, visually auditable state machine.

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│              STEP FUNCTIONS SAGA PATTERN (DISTRIBUTED ORDER CHECKOUT)                  │
│                                                                                        │
│  [ Start ] ──► [ Reserve Inventory (DynamoDB SDK) ] ──► [ Charge Payment (Lambda) ]    │
│                        │ (Error)                               │ (Card Declined!)      │
│                        ▼                                       ▼                       │
│                  [ OrderFailed ]             [ Compensate: Release Inventory! ]        │
│                                                                │                       │
│                                                                ▼                       │
│                                                        [ NotifyCustomerSNS ]           │
│                                                                │                       │
│                       (Payment Succeeded)                      ▼                       │
│                              │                         [ OrderFailed ]                 │
│                              ▼                                                         │
│           [ Wait for Fraud Approval (.waitForTaskToken) ] (Pauses up to 1 Year!)       │
│                              │ (Human clicks Approve ──► SendTaskSuccess)              │
│                              ▼                                                         │
│           [ Parallel: ShipOrder ECS Task  +  SendReceipt SES SDK ] ──► [ Success ]     │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## ⚖️ 2. Standard Workflows vs. Express Workflows (Must-Know Exam & Design Matrix!)

| Capability | Standard Workflows | Express Workflows (Sync & Async) |
| :--- | :--- | :--- |
| **Max Execution Duration** | **1 Year** (can pause for days waiting on human approvals!) | **5 Minutes** |
| **Execution Semantics** | **Exactly-Once** (each state runs at most once unless retried) | **At-Least-Once** (Async) / **At-Most-Once** (Sync) |
| **Max Start Rate** | 2,000 executions/second | **100,000+ executions/second** |
| **Pricing Model** | **Per State Transition** (\$0.025 per 1,000 transitions) — expensive for high-volume loops! | **Per Execution + Duration & Memory** (massively cheaper for high-volume short workflows!) |
| **Execution Audit History** | Visual step-by-step UI in Step Functions Console (90 days) | Must send to **CloudWatch Logs** |
| **Supports `.sync` & `.waitForTaskToken`?** | ✅ **Yes** | ❌ No |
| **Ideal Use Case** | E-commerce Sagas, human approval pipelines, ML training orchestration, multi-hour ETL. | High-throughput API Gateway backends (Sync Express), IoT telemetry ingestion, streaming enrichment. |

---

## 🧩 3. Amazon States Language (ASL) Core State Types & Service Integrations

### 3.1 The 8 Core ASL State Types
- **`Task`:** Executes work (Lambda, ECS RunTask, Glue, DynamoDB, SQS, Bedrock, HTTP Endpoint).
- **`Choice`:** Conditional `if / else if / else` branching on JSONPath or JSONata expressions.
- **`Parallel`:** Runs multiple independent branches concurrently and waits for all to finish.
- **`Map` (Inline vs. Distributed):**
  - **Inline Map:** Loops over a small JSON array (up to 40 concurrent iterations).
  - **Distributed Map:** Streams millions of objects/CSV/JSON rows directly from **Amazon S3** across **up to 10,000 concurrent child executions** — serverless MapReduce without provisioning Spark/EMR!
- **`Wait`:** Pauses execution for a fixed duration (`Seconds: 300`) or until an ISO timestamp (`TimestampPath`) at **zero compute cost** (unlike `time.sleep()` in Lambda!).
- **`Pass` / `Succeed` / `Fail`:** Transform JSON data or terminate with explicit status/error codes.

### 3.2 Three Integration Patterns (No Polling Lambdas!)
1. **Request-Response (Default):** Calls API and moves immediately to the next state (`arn:aws:states:::dynamodb:putItem` — **Direct AWS SDK Integration**, calling 220+ AWS services with **ZERO Lambda code!**).
2. **Run a Job (`.sync`):** Starts an async job (ECS Fargate Task, AWS Batch, AWS Glue, CodeBuild) and **automatically waits** until completion (`arn:aws:states:::ecs:runTask.sync`).
3. **Wait for Callback (`.waitForTaskToken`):** Pushes a unique `$$.Task.Token` to SQS/EventBridge/email and **pauses indefinitely (up to 1 year)** until an external human or legacy mainframe calls `SendTaskSuccess` or `SendTaskFailure`!

---

## 🛠️ 4. Production ASL JSON Example (Direct SDK + Retry + Catch + Saga Compensation)

```json
{
  "Comment": "Order Checkout Saga with Direct DynamoDB SDK, Retry/Catch, and Human Approval",
  "StartAt": "ReserveInventory",
  "States": {
    "ReserveInventory": {
      "Type": "Task",
      "Resource": "arn:aws:states:::dynamodb:updateItem",
      "Parameters": {
        "TableName": "InventoryTable",
        "Key": { "sku": { "S.$": "$.sku" } },
        "UpdateExpression": "SET stock = stock - :qty",
        "ConditionExpression": "stock >= :qty",
        "ExpressionAttributeValues": { ":qty": { "N.$": "States.Format('{}', $.quantity)" } }
      },
      "ResultPath": "$.inventoryResult",
      "Retry": [
        {
          "ErrorEquals": ["DynamoDB.ProvisionedThroughputExceededException", "States.Timeout"],
          "IntervalSeconds": 2,
          "MaxAttempts": 3,
          "BackoffRate": 2.0,
          "JitterStrategy": "FULL"
        }
      ],
      "Catch": [{ "ErrorEquals": ["States.ALL"], "Next": "OrderFailed" }],
      "Next": "ChargePayment"
    },
    "ChargePayment": {
      "Type": "Task",
      "Resource": "arn:aws:states:::lambda:invoke",
      "OutputPath": "$.Payload",
      "Parameters": {
        "FunctionName": "arn:aws:lambda:us-east-1:123456789012:function:charge-stripe-payment",
        "Payload.$": "$"
      },
      "Retry": [
        { "ErrorEquals": ["TransientGatewayError"], "IntervalSeconds": 3, "MaxAttempts": 3, "BackoffRate": 2.0 }
      ],
      "Catch": [
        { "ErrorEquals": ["States.ALL"], "ResultPath": "$.paymentError", "Next": "CompensateReleaseInventory" }
      ],
      "Next": "HighValueOrderCheck"
    },
    "HighValueOrderCheck": {
      "Type": "Choice",
      "Choices": [
        { "Variable": "$.amountUsd", "NumericGreaterThan": 5000, "Next": "WaitForFraudApproval" }
      ],
      "Default": "OrderConfirmed"
    },
    "WaitForFraudApproval": {
      "Type": "Task",
      "Resource": "arn:aws:states:::sqs:sendMessage.waitForTaskToken",
      "TimeoutSeconds": 86400,
      "Parameters": {
        "QueueUrl": "https://sqs.us-east-1.amazonaws.com/123456789012/fraud-review-queue",
        "MessageBody": { "orderId.$": "$.orderId", "taskToken.$": "$$.Task.Token" }
      },
      "Catch": [{ "ErrorEquals": ["States.Timeout", "States.TaskFailed"], "Next": "CompensateReleaseInventory" }],
      "Next": "OrderConfirmed"
    },
    "CompensateReleaseInventory": {
      "Type": "Task",
      "Resource": "arn:aws:states:::dynamodb:updateItem",
      "Parameters": {
        "TableName": "InventoryTable",
        "Key": { "sku": { "S.$": "$.sku" } },
        "UpdateExpression": "SET stock = stock + :qty",
        "ExpressionAttributeValues": { ":qty": { "N.$": "States.Format('{}', $.quantity)" } }
      },
      "Next": "OrderFailed"
    },
    "OrderConfirmed": { "Type": "Succeed" },
    "OrderFailed": { "Type": "Fail", "Error": "OrderCheckoutFailed" }
  }
}
```

### Critical Limit to Remember: 256 KB Payload Cap!
State input/output JSON between states cannot exceed **256 KB** (`States.DataLimitExceeded`). **Best Practice (Claim Check Pattern):** Store large files/arrays in **Amazon S3** and pass only the lightweight `s3://bucket/key` pointer between states!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Event Driven Integration EventBridge SQS and SNS](./04-Event-Driven-Integration-EventBridge-SQS-and-SNS.md) | [Index](../../../README.md) | [06 - Serverless Framework SAM and CDK Deployment →](./06-Serverless-Framework-SAM-and-CDK-Deployment.md) |
