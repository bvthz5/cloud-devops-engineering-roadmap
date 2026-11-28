# 05 - Amazon EventBridge: Rules, Scheduler, Pipes & Automated Operations

> **Focus:** Event-driven cloud operations and automated remediation — Default/Custom/Partner Event Buses, Content-Based Event Patterns, EventBridge Scheduler vs. legacy cron rules, EventBridge Pipes, Input Transformers, Dead-Letter Queues (DLQs), Archive & Replay, and end-to-end auto-remediation workflows.

---

## 🏗️ 1. Amazon EventBridge Architecture

**Amazon EventBridge** (the modern evolution of CloudWatch Events) is a serverless event router that connects AWS service state changes, CloudTrail API calls, SaaS partners (Datadog, Zendesk, Auth0, Stripe, PagerDuty), and custom microservice events to **20+ target types** (Lambda, Step Functions, SQS, SNS, ECS Tasks, SSM Automation, API Destinations) in real time.

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                          AMAZON EVENTBRIDGE ARCHITECTURE                               │
│                                                                                        │
│  EVENT PRODUCERS                                                                       │
│  ┌──────────────────────┐  ┌──────────────────────────┐  ┌──────────────────────────┐ │
│  │ AWS Services (200+)  │  │ Custom Microservices     │  │ SaaS Partners            │ │
│  │ EC2, S3, CloudTrail, │  │ PutEvents API            │  │ Auth0, Stripe, Datadog,  │ │
│  │ GuardDuty, CW Alarms │  │ (Source: com.myapp.pay)  │  │ Shopify, Zendesk, GitHub │ │
│  └──────────┬───────────┘  └────────────┬─────────────┘  └─────────────┬────────────┘ │
│             ▼                           ▼                              ▼              │
│     [ Default Bus ]              [ Custom Bus ]                 [ Partner Bus ]       │
│             └───────────────────────────┼──────────────────────────────┘              │
│                                         ▼                                             │
│  ┌──────────────────────────────────────────────────────────────────────────────────┐ │
│  │           EVENT RULES (Content-Based Filtering + Input Transformation)           │ │
│  │  • Match JSON fields (prefix, numeric, exists, anything-but, cidr, suffix)       │ │
│  │  • Archive & Replay (store events up to indefinite retention for DR/debugging)   │ │
│  │  • Schema Registry (auto-discover JSON schemas -> generate Java/Python/TS types) │ │
│  └──────────────┬───────────────────────┬──────────────────────────┬────────────────┘ │
│                 ▼                       ▼                          ▼                  │
│          Target 1 (Lambda)     Target 2 (SSM Automation)   Target 3 (SNS / SQS / SFN) │
│                 │                                                                     │
│                 └── (If delivery fails after retries) ──► [ SQS Dead-Letter Queue ]   │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 🚌 2. Event Buses, EventBridge Scheduler & EventBridge Pipes

### 2.1 The Three Event Bus Types
| Bus Type | Producers | Use Case |
| :--- | :--- | :--- |
| **Default Event Bus** | All AWS Services + CloudTrail API calls (`AWS API Call via CloudTrail`) + Custom `PutEvents`. | AWS operational automation (EC2 Spot interruption notices, GuardDuty findings, root logins, Config compliance changes). |
| **Custom Event Bus** | Your own applications via `events:PutEvents` (and cross-account buses). | Domain-driven microservices (`orders.created`, `payments.failed`) isolated from AWS infrastructure noise. |
| **Partner Event Bus** | Authorized third-party SaaS apps (Auth0, Stripe, Zendesk, MongoDB Atlas, PagerDuty). | Triggering AWS Lambda workflows directly from SaaS events without managing webhooks or polling! |

### 2.2 EventBridge Scheduler vs. Legacy Scheduled Rules
AWS recommends **EventBridge Scheduler** over traditional scheduled EventBridge Rules for all new scheduled automation:

| Capability | Legacy EventBridge Rule (`schedule`) | Amazon EventBridge Scheduler (Modern) |
| :--- | :--- | :--- |
| **Scale Limit** | 300 rules per bus (hard ceiling) | **Millions of schedules** per account |
| **Time Zones & Daylight Savings** | UTC only (manual offset nightmares) | **Native IANA Time Zones** (`America/New_York`, `Asia/Kolkata`) with automatic DST! |
| **One-Time Schedules** | Not supported natively | **Supported (`at(2026-12-31T23:59:00)`)** + auto-delete after completion |
| **Flexible Time Windows** | Exact firing (causes thundering herd) | **Built-in jitter window** (e.g., spread 10k jobs randomly over 15 min) |
| **Target Ecosystem** | ~25 standard targets | **270+ AWS services / 6,000+ Universal API actions** without writing Lambda glue! |

### 2.3 EventBridge Pipes (Point-to-Point Serverless Glue)
Connect a polling source (**SQS, DynamoDB Streams, Kinesis, Amazon MQ, Self-Managed Kafka**) directly to a target (**Step Functions, EventBridge Bus, Lambda, API Destination**) with optional **Filter → Enrichment (Lambda/API GW/Step Functions) → Target** stages — eliminating boilerplate poller Lambda functions!

---

## 🎯 3. Content-Based Event Pattern Matching & Input Transformers

### 3.1 Advanced Content-Based Filtering Operators
EventBridge matches nested JSON attributes with microsecond efficiency:
```json
{
  "source": ["aws.ec2"],
  "detail-type": ["AWS API Call via CloudTrail"],
  "detail": {
    "eventSource": ["ec2.amazonaws.com"],
    "eventName": ["AuthorizeSecurityGroupIngress"],
    "requestParameters": {
      "ipPermissions": {
        "items": {
          "fromPort": [{ "numeric": ["<=", 22] }],
          "toPort": [{ "numeric": [">=", 22] }],
          "ipRanges": {
            "items": {
              "cidrIp": ["0.0.0.0/0"]
            }
          }
        }
      }
    },
    "userIdentity": {
      "arn": [{ "anything-but": { "prefix": "arn:aws:sts::123456789012:assumed-role/TerraformBreakGlass" } }]
    }
  }
}
```
Supported operators include `prefix`, `suffix`, `equals-ignore-case`, `wildcard` (`*`), `exists`, `anything-but`, `numeric` (`<`, `<=`, `=`, `>=`, `>`), and `cidr` (IP subnet matching).

### 3.2 Input Transformer (Clean Human-Readable Alerts Without Lambda!)
Raw CloudTrail/CloudWatch JSON notifications sent directly to SNS emails are unreadable walls of JSON. Use an **Input Transformer** directly on the EventBridge Target to extract exact fields and format a crisp alert:
- **Input Paths Map:**
  ```json
  {
    "actor": "$.detail.userIdentity.arn",
    "event": "$.detail.eventName",
    "ip": "$.detail.sourceIPAddress",
    "region": "$.region",
    "time": "$.time"
  }
  ```
- **Input Template:**
  ```text
  "[SEC-ALERT] High-Privilege Action Detected!
  Event: <event>
  Actor: <actor>
  Source IP: <ip>
  Region: <region>
  Time (UTC): <time>"
  ```

---

## 🛡️ 4. Reliability: Retry Policy, Dead-Letter Queues (DLQs) & Archive/Replay

1. **Retry Policy:** By default, EventBridge retries failed target invocations (e.g., throttled Lambda or 5xx API Destination) for up to **24 hours** and **185 attempts** with exponential backoff.
2. **Dead-Letter Queue (DLQ):** Always attach an **Amazon SQS queue** as a target DLQ (`DeadLetterConfig`) so undeliverable events (e.g., IAM permission failure or malformed payload) are never silently lost!
3. **Archive & Replay:** Enable an Event Archive on your bus (filtering specific events or storing all for 30–365 days). If a downstream microservice bug corrupts data or misses 2 hours of events, fix the bug and click **Start Replay** to re-inject historical events automatically!

---

## 🛠️ 5. Foundation Setup: Real-Time Root Login & Auto-Remediation Workflow

### 5.1 Console Setup (Instant Root Account Login Alert)
1. Open **Amazon EventBridge → Rules → Create rule** (in **`us-east-1`** — IAM/Root sign-in events for global console login are emitted in `us-east-1`!).
2. Name: `alert-root-console-login`, Event bus: `default`, Rule type: **Rule with an event pattern**.
3. Event pattern (Custom JSON):
   ```json
   {
     "detail-type": ["AWS Console Sign In via CloudTrail"],
     "detail": {
       "userIdentity": { "type": ["Root"] }
     }
   }
   ```
4. Target: **SNS topic** (`security-sev1-alerts`), expand **Additional settings → Configure target input → Input transformer**, and attach an **SQS DLQ**.

### 5.2 AWS CLI v2 & Terraform: Automated EC2 Spot Interruption + Security Alert
```bash
# Create EventBridge Rule catching EC2 Spot 2-Minute Interruption Warnings
aws events put-rule \
  --name "ec2-spot-interruption-graceful-drain" \
  --event-pattern '{
    "source": ["aws.ec2"],
    "detail-type": ["EC2 Spot Instance Interruption Warning"]
  }' \
  --state ENABLED

# Attach Lambda target with Retry Policy & SQS Dead-Letter Queue
aws events put-targets \
  --rule "ec2-spot-interruption-graceful-drain" \
  --targets '[{
    "Id": "DrainNodeLambda",
    "Arn": "arn:aws:lambda:us-east-1:123456789012:function:drain-spot-node",
    "RetryPolicy": { "MaximumRetryAttempts": 3, "MaximumEventAgeInSeconds": 120 },
    "DeadLetterConfig": { "Arn": "arn:aws:sqs:us-east-1:123456789012:eventbridge-dlq" }
  }]'

# CRITICAL: Grant EventBridge permission to invoke the Lambda!
aws lambda add-permission \
  --function-name drain-spot-node \
  --statement-id AllowEventBridgeInvoke \
  --action lambda:InvokeFunction \
  --principal events.amazonaws.com \
  --source-arn arn:aws:events:us-east-1:123456789012:rule/ec2-spot-interruption-graceful-drain
```

```hcl
# Terraform: EventBridge Scheduler to Stop Dev EC2 Instances Every Weeknight at 7 PM EST (FinOps!)
resource "aws_scheduler_schedule" "stop_dev_ec2" {
  name                         = "stop-dev-ec2-weeknights"
  schedule_expression          = "cron(0 19 ? * MON-FRI *)"
  schedule_expression_timezone = "America/New_York"

  flexible_time_window {
    mode                      = "FLEXIBLE"
    maximum_window_in_minutes = 15
  }

  target {
    arn      = "arn:aws:scheduler:::aws-sdk:ec2:stopInstances"
    role_arn = aws_iam_role.scheduler_ec2_stop.arn
    input    = jsonencode({ InstanceIds = ["i-0dev1111111111111", "i-0dev2222222222222"] })
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - AWS Config Compliance Rules and Remediation](./04-AWS-Config-Compliance-Rules-and-Remediation.md) | [Index](../../../README.md) | [06 - CloudWatch Synthetics Canaries and Service Lens →](./06-CloudWatch-Synthetics-Canaries-and-Service-Lens.md) |
