# 02 - CloudWatch Logs: Log Groups, Log Streams, Filters & Logs Insights

> **Focus:** Complete Amazon CloudWatch Logs architecture — Log Events, Log Streams, Log Groups, Standard vs. Infrequent Access (IA) log classes, Retention & KMS CMK encryption, PII Data Protection policies, Metric Filters, Real-Time Subscription Filters, Live Tail, and a production mastery guide to **CloudWatch Logs Insights** query syntax.

---

## 🏗️ 1. CloudWatch Logs Hierarchy & Data Flow

**Amazon CloudWatch Logs** centralizes, indexes, masks, queries, and streams operational logs from EC2 instances, Lambda functions, ECS/EKS containers, VPC Flow Logs, Route 53 DNS queries, RDS databases, and CloudTrail.

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                           CLOUDWATCH LOGS ARCHITECTURE                                 │
│                                                                                        │
│  LOG PRODUCERS                                                                         │
│  [ EC2 Unified Agent ]  [ Lambda Runtime ]  [ ECS awslogs Driver ]  [ VPC Flow Logs ] │
│            │                     │                     │                    │          │
│            └─────────────────────┴──────────┬──────────┴────────────────────┘          │
│                                             ▼                                          │
│  ┌──────────────────────────────────────────────────────────────────────────────────┐  │
│  │  LOG GROUP (e.g., /aws/lambda/checkout-api  or  /prod/eks/application)           │  │
│  │  Properties: Retention Policy | KMS CMK | Log Class (Standard/IA) | PII Masking  │  │
│  │                                                                                  │  │
│  │   ├── Log Stream 1: 2026/11/28/[$LATEST]a8f92e1c...  ──► Log Event (ts + msg)    │  │
│  │   ├── Log Stream 2: 2026/11/28/[$LATEST]d4c11b09...  ──► Log Event (ts + msg)    │  │
│  │   └── Log Stream 3: i-0a9f231e882bc01a1              ──► Log Event (ts + msg)    │  │
│  └──────────────┬────────────────────────┬─────────────────────────┬────────────────┘  │
│                 │                        │                         │                   │
│                 ▼                        ▼                         ▼                   │
│  ┌─────────────────────────┐ ┌────────────────────────┐ ┌────────────────────────────┐ │
│  │     METRIC FILTERS      │ │  SUBSCRIPTION FILTERS  │ │  INTERACTIVE ANALYTICS     │ │
│  │ Pattern match on stream │ │  (Max 2 per Log Group) │ │  • CloudWatch Logs Insights│ │
│  │ ─► Emit CW Metric       │ │  ─► AWS Lambda         │ │  • Live Tail (real-time)   │ │
│  │ ─► Trigger CW Alarm     │ │  ─► Kinesis Streams    │ │  • Log Anomaly Detection   │ │
│  │                         │ │  ─► Data Firehose ─►S3 │ │  • Export Task to S3 (batch│ │
│  │                         │ │  ─► OpenSearch Service │ │                            │ │
│  └─────────────────────────┘ └────────────────────────┘ └────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### Core Components
1. **Log Event:** A single immutable log record containing a **timestamp** (epoch milliseconds) and a **raw UTF-8 message** (max 256 KB per event). Prefer **structured JSON** logs so CloudWatch auto-discovers fields without regex!
2. **Log Stream:** A sequence of log events sharing the same source (one per EC2 instance ID, ECS task ID, or Lambda execution sandbox).
3. **Log Group:** A logical container sharing **retention**, **IAM access control**, **KMS encryption**, **log class**, and **filters**.

---

## 💰 2. Log Classes: Standard vs. Infrequent Access (IA)

CloudWatch Logs ingestion costs \$0.50/GB in Standard class (us-east-1) — often the #1 surprise line item in AWS observability bills. Choosing the right **Log Class** cuts ingestion costs by **50%** immediately.

| Capability | Standard Log Class (~$0.50/GB ingest) | Infrequent Access (IA) (~$0.25/GB ingest) |
| :--- | :---: | :---: |
| **Logs Insights Ad-Hoc Querying** | ✅ Full support | ✅ Full support |
| **Cross-Account Querying & KMS Encryption** | ✅ Supported | ✅ Supported |
| **Retention Policies & S3 Export** | ✅ Supported | ✅ Supported |
| **Live Tail (Real-Time Streaming)** | ✅ Supported | ❌ Not supported |
| **Metric Filters & Subscription Filters** | ✅ Supported | ❌ Not supported |
| **Embedded Metric Format (EMF) Extraction** | ✅ Supported | ❌ Not supported |
| **Log Anomaly Detection & Data Protection** | ✅ Supported | ❌ Not supported |
| **Best Fit** | Application error logs, security audit trails, Lambda EMF, real-time SIEM pipelines. | **High-volume forensic logs:** VPC Flow Logs, CloudFront/ALB access logs, debug traces rarely queried unless an incident occurs. |

> [!WARNING]
> **Log Class Cannot Be Changed After Creation!** You must specify `--log-group-class INFREQUENT_ACCESS` when creating the Log Group (via Console, CLI, or Terraform `log_group_class = "INFREQUENT_ACCESS"`).

---

## 🔐 3. Foundation Governance: Retention, KMS Encryption & PII Data Protection

### 3.1 Mandatory Retention Policies
By default, auto-created Log Groups (e.g., created by AWS Lambda on first invoke) have retention set to **`Never Expire`** — causing storage bills to grow infinitely! Always enforce retention (`7`, `14`, `30`, `90`, `365` days) via IaC or an automated Lambda sweeper.

```bash
# Create an encrypted Log Group with 30-day retention
aws logs create-log-group \
  --log-group-name "/prod/checkout/api" \
  --kms-key-id "arn:aws:kms:us-east-1:123456789012:key/1234abcd-12ab-34cd-56ef-1234567890ab" \
  --log-group-class STANDARD

aws logs put-retention-policy \
  --log-group-name "/prod/checkout/api" \
  --retention-in-days 30
```

### 3.2 KMS Key Policy Requirement for CloudWatch Logs
Attaching a Customer Managed Key (CMK) fails with `AccessDeniedException` unless the **KMS Key Policy** explicitly grants the regional CloudWatch Logs service principal (`logs.<region>.amazonaws.com`) permission scoped via `kms:EncryptionContext:aws:logs:arn`:

```json
{
  "Sid": "AllowCloudWatchLogsEncryption",
  "Effect": "Allow",
  "Principal": { "Service": "logs.us-east-1.amazonaws.com" },
  "Action": ["kms:Encrypt*", "kms:Decrypt*", "kms:ReEncrypt*", "kms:GenerateDataKey*", "kms:Describe*"],
  "Resource": "*",
  "Condition": {
    "ArnEquals": {
      "kms:EncryptionContext:aws:logs:arn": "arn:aws:logs:us-east-1:123456789012:log-group:/prod/checkout/api"
    }
  }
}
```

### 3.3 Data Protection Policies (Automatic PII Redaction)
CloudWatch Logs uses ML pattern matching to **audit** and **mask** sensitive data (credit card numbers, SSNs, email addresses, AWS Secret Keys, JWTs) in transit before logs are stored or viewed by developers who lack `logs:Unmask`.
- **Console Setup:** Open **CloudWatch → Log groups → Select group → Data protection → Create data protection policy** → choose managed identifiers (e.g., `CreditCardNumber`, `AwsSecretKey`, `Ssn`) → select **Audit** (send findings to S3/Firehose/CW Logs) and **Mask** (`*****`).

---

## ⚙️ 4. Metric Filters vs. Subscription Filters

### 4.1 Metric Filters (Log Events → CloudWatch Metrics)
Metric filters watch incoming log events in real time and increment a CloudWatch Metric whenever a pattern matches.

| Pattern Syntax | Example Filter Pattern | Matches |
| :--- | :--- | :--- |
| **Simple Term** | `"ERROR" -"TimeoutWarning"` | Contains `ERROR`, excludes `TimeoutWarning`. |
| **JSON Filter** | `{ $.level = "ERROR" && $.statusCode >= 500 }` | Structured JSON logs with `level:"ERROR"` and `statusCode >= 500`. |
| **Space-Delimited** | `[ip, id, user, timestamp, request, status_code=5*, size]` | Apache/Nginx common log format with any `5xx` HTTP status. |

**AWS CLI v2 Example (Alert on Unauthorized API Calls / Application 5xx):**
```bash
aws logs put-metric-filter \
  --log-group-name "/prod/checkout/api" \
  --filter-name "PaymentGateway5xxErrors" \
  --filter-pattern '{ $.level = "ERROR" && $.statusCode >= 500 }' \
  --metric-transformations \
    metricName=Checkout5xxCount,metricNamespace=Payments/Logs,metricValue=1,defaultValue=0
```
*(Setting `defaultValue=0` ensures continuous zeroes are emitted when no errors happen, preventing `INSUFFICIENT_DATA` on alarms!)*

### 4.2 Subscription Filters (Real-Time Log Streaming)
Stream matching log events (gzip-compressed, Base64-encoded JSON) within milliseconds to downstream consumers. Each Log Group supports up to **2 Subscription Filters**.

| Destination | Typical Architecture Use Case |
| :--- | :--- |
| **Amazon Data Firehose** | Near real-time archival to **S3 (Parquet/GZIP)** for Athena/compliance, or direct delivery to **Splunk, Datadog, New Relic, Dynatrace**. |
| **AWS Lambda** | Custom log enrichment, instant Slack/PagerDuty alert formatting, automated security incident response. |
| **Amazon Kinesis Data Streams** | High-throughput fan-out to multiple real-time consumers (Apache Flink, custom SIEMs). |
| **Amazon OpenSearch Service** | Full-text search and Kibana/OpenSearch Dashboards visualization. |

**Terraform Example (Subscription Filter → Data Firehose → S3):**
```hcl
resource "aws_cloudwatch_log_subscription_filter" "firehose_stream" {
  name            = "stream-prod-errors-to-siem"
  log_group_name  = "/prod/checkout/api"
  filter_pattern  = "{ $.level = \"ERROR\" || $.level = \"WARN\" }"
  destination_arn = aws_kinesis_firehose_delivery_stream.siem_archive.arn
  role_arn        = aws_iam_role.cw_logs_to_firehose.arn
  distribution    = "ByLogStream"
}
```

---

## 🔍 5. CloudWatch Logs Insights: Complete Query Language & Production Recipes

**CloudWatch Logs Insights** is a serverless, interactive log analytics engine capable of scanning gigabytes of logs across **up to 50 Log Groups simultaneously** in seconds. You pay only per GB scanned (\$0.005/GB in us-east-1) — **always narrow the time range first!**

### 5.1 Core Commands Reference

| Command | Purpose | Syntax Example |
| :--- | :--- | :--- |
| **`fields`** | Select specific fields or compute derived expressions. | `fields @timestamp, @message, status, latency_ms / 1000 as latency_sec` |
| **`filter`** | Narrow results using boolean logic, regex (`=~`), or `in`/`like`. | `filter status >= 500 and path like /checkout/` |
| **`parse`** | Extract fields from unstructured strings using glob (`*`) or regex (`(?<name>...)`). | `parse @message /user=(?<user>\w+) duration=(?<ms>\d+)ms/` |
| **`stats`** | Aggregate with `count()`, `sum()`, `avg()`, `max()`, `pct(field, 99)` grouped by `by` or `bin(5m)`. | `stats count() as reqs, pct(duration, 99) as p99 by bin(5m)` |
| **`sort`** | Order rows ascending (`asc`) or descending (`desc`). | `sort p99 desc` |
| **`limit`** | Restrict returned rows (max 10,000). | `limit 50` |
| **`dedup`** | Remove duplicate results based on specified fields. | `dedup requestId` |

### 5.2 Eight Battle-Tested Production Queries

#### 1. Top 20 Slowest Requests & Tail Latency (p50 / p95 / p99) — JSON App Logs
```sql
fields @timestamp, requestId, route, durationMs, statusCode
| filter statusCode >= 200
| stats count() as requests,
        avg(durationMs) as avg_ms,
        pct(durationMs, 95) as p95_ms,
        pct(durationMs, 99) as p99_ms
  by route
| sort p99_ms desc
| limit 20
```

#### 2. AWS Lambda Cold Start Frequency & Over-Provisioned Memory Audit
```sql
filter @type = "REPORT"
| stats count(@type) as invocations,
        count(@initDuration) as coldStarts,
        (count(@initDuration) / count(@type)) * 100 as coldStartPct,
        avg(@initDuration) as avgColdStartMs,
        max(@maxMemoryUsed / 1000 / 1000) as maxMemUsedMB,
        max(@memorySize / 1000 / 1000) as allocatedMemMB,
        (max(@memorySize) - max(@maxMemoryUsed)) / 1000 / 1000 as wastedMemMB
  by bin(1h)
```

#### 3. Group & Count Unique Application Exceptions Over Time
```sql
fields @timestamp, @message
| filter @message like /Exception|ERROR|Traceback/
| parse @message /(?<exceptionType>[A-Za-z0-9_]+Exception|Error): (?<errorDetail>[^\n]+)/
| stats count() as occurrences by exceptionType, errorDetail
| sort occurrences desc
| limit 15
```

#### 4. VPC Flow Logs — Top Rejected Source IPs & Target Ports (Port Scan Detection)
```sql
fields @timestamp, srcAddr, dstAddr, dstPort, protocol, action
| filter action = "REJECT"
| stats count() as rejectedPackets by srcAddr, dstPort
| sort rejectedPackets desc
| limit 25
```

#### 5. CloudTrail Logs — Detect `AccessDenied` & Root Account Activity
```sql
fields @timestamp, eventName, userIdentity.arn, sourceIPAddress, errorCode, errorMessage
| filter errorCode in ["AccessDenied", "UnauthorizedOperation", "Client.UnauthorizedOperation"]
         or userIdentity.type = "Root"
| stats count() as attempts by userIdentity.arn, eventName, errorCode, sourceIPAddress
| sort attempts desc
```

#### 6. Query Logs Insights from AWS CLI v2 (Automated Incident Scripting)
```bash
# Start asynchronous query
QUERY_ID=$(aws logs start-query \
  --log-group-name "/prod/checkout/api" \
  --start-time $(date -d '1 hour ago' +%s) \
  --end-time $(date +%s) \
  --query-string 'fields @timestamp, requestId, error | filter level = "ERROR" | sort @timestamp desc | limit 20' \
  --query 'queryId' --output text)

# Poll and fetch JSON results
aws logs get-query-results --query-id "$QUERY_ID"
```

#### 7. Real-Time Terminal Debugging with CloudWatch Live Tail (CLI)
```bash
aws logs start-live-tail \
  --log-group-identifiers "arn:aws:logs:us-east-1:123456789012:log-group:/prod/checkout/api" \
  --log-event-filter-pattern '{ $.level = "ERROR" }'
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - Amazon CloudWatch Metrics Alarms and Dashboards](./01-Amazon-CloudWatch-Metrics-Alarms-and-Dashboards.md) | [Index](../../../README.md) | [03 - AWS CloudTrail Management and Data Events →](./03-AWS-CloudTrail-Management-and-Data-Events.md) |
