# 07 - Real-World Scenarios: Enterprise Observability, Security Alerting & Cost Recovery

> **Focus:** Four production war stories demonstrating how Principal Cloud/SRE engineers combine CloudWatch, CloudTrail, AWS Config, EventBridge, and Application Signals to detect breaches in seconds, eliminate alert fatigue, tame runaway observability costs, and debug complex distributed outages.

---

## 🛡️ Scenario 1: Real-Time Security Incident Alerting & Self-Healing Perimeter

### The Problem
A fintech company suffered an audit finding: during an urgent hotfix, a developer accidentally added `0.0.0.0/0` on TCP port `22` (SSH) to a production database bastion Security Group and disabled S3 Block Public Access on a temporary export bucket. Neither mistake was caught for 11 days until an external penetration test discovered them.

### Production Architecture Solution
They implemented a **dual-layer Detect + Auto-Remediate pipeline** combining **CloudTrail**, **AWS Config**, **EventBridge**, and **SSM Automation**:

```text
[ Developer Opens 0.0.0.0/0:22 ]
       │
       ├──► Path A (Sub-Second Alerting):
       │    CloudTrail ──► EventBridge Rule (AuthorizeSecurityGroupIngress)
       │                   ├─► Input Transformer ──► SNS ──► Slack #sec-ops + PagerDuty
       │                   └─► Lambda (Tag offender IAM ARN + capture CloudTrail eventId)
       │
       └──► Path B (Automated Self-Healing in < 30s):
            AWS Config Rule (`restricted-ssh`) detects NON_COMPLIANT
            ──► SSM Automation (`AWS-DisableIncomingSSHOnPort22`) automatically revokes rule!
            ──► AWS Config Rule (`s3-account-level-public-access-blocks`) restores BPA!
```

### Measurable Outcome
- **Mean Time to Detect (MTTD):** Dropped from **11 days → 4 seconds**.
- **Mean Time to Remediate (MTTR):** Dropped from manual tickets to **22 seconds fully automated**, with full forensic attribution (exact IAM AssumedRole session + source IP) logged immutably in the Log Archive S3 bucket.

---

## 🌐 Scenario 2: Centralizing Observability Across 120 AWS Accounts (OAM + Org Trail)

### The Problem
An enterprise SaaS company expanded from 5 AWS accounts to 120 accounts across 4 regions. During a production checkout incident, on-call engineers wasted 25 minutes switching IAM roles across 8 different accounts to correlate API Gateway metrics, EKS logs, and DynamoDB throttling — while security teams had no unified CloudTrail search.

### Production Architecture Solution
1. **CloudWatch Observability Access Manager (OAM):** Designated a dedicated **`observability-prod`** Monitoring Account with a Sink policy authorizing the entire AWS Organization (`o-a1b2c3d4e5`). Deployed Source Account links across all 120 accounts in 10 minutes using **CloudFormation StackSets**.
2. **Organization CloudTrail + Athena Partition Projection:** Replaced 120 disparate local trails (which were costing extra for duplicate management event trails) with **one Multi-Region Organization Trail** writing to a WORM-locked **Log Archive Account** S3 bucket with KMS CMK encryption.
3. **AWS Config Aggregator + Organization Conformance Pack:** Aggregated compliance scores for CIS AWS Foundations Benchmark v3.0 into the **Security Tooling Account**.

### Measurable Outcome
- On-call engineers now run a **single CloudWatch Logs Insights query** spanning API Gateway in Account A, Lambda in Account B, and EKS in Account C simultaneously.
- Zero cross-account data replication cost for CloudWatch telemetry.

---

## 💸 Scenario 3: Taming a \$42,000/Month CloudWatch Logs & Metrics Bill Explosion

### The Problem
A rapidly growing e-commerce platform received a shock AWS bill: **\$42,000/month just in CloudWatch** — nearly 35% of their total compute spend! Investigation revealed four silent observability anti-patterns:
1. **High-Cardinality Custom Metrics:** A developer attached `OrderId` as a CloudWatch Metric Dimension in `PutMetricData`, generating **85,000 unique metric streams/month** (\$25,500/month!).
2. **Unbounded Log Retention & Debug Noise:** 180 Lambda Log Groups had default **`Never Expire`** retention and logged full 40 KB JSON payloads at `DEBUG` level on every request.
3. **Standard Log Class for VPC Flow Logs:** Terabytes of VPC Flow Logs were ingested into CloudWatch Logs **Standard** class (\$0.50/GB) even though nobody used Metric Filters or Live Tail on them.
4. **AWS Config Recording Global IAM Resources in 14 Regions:** Multiplied Config recording bills by 14×.

### Production Architecture Solution
- Replaced high-cardinality `PutMetricData` calls with **Embedded Metric Format (EMF)** logging, keeping `OrderId` as a JSON log field (searchable in Logs Insights) while restricting Metric Dimensions strictly to `Service` and `Environment` (< 20 metrics total).
- Migrated VPC Flow Logs directly to **S3 in Apache Parquet format** (90% cheaper!) and switched forensic/access Log Groups to **CloudWatch Logs Infrequent Access (IA)** class (50% cheaper).
- Deployed an EventBridge-triggered Lambda governance rule automatically enforcing **30-day retention** on every newly created Log Group in non-prod (7 days) and prod (30 days, with Firehose archival to S3 Glacier for 7-year compliance).
- Disabled `includeGlobalResourceTypes` in AWS Config across 13 secondary regions, keeping it enabled only in `us-east-1`.

### Measurable Outcome
- Monthly CloudWatch + Config spend plunged from **\$42,000 → \$4,100 (90.2% reduction)** with **better** troubleshooting fidelity!

---

## 🔬 Scenario 4: Debugging Phantom `p99` Latency Spikes with Composite Alarms, X-Ray & Synthetics

### The Problem
VIP customers complained that checkout occasionally froze for 12 seconds, yet the engineering team's existing CloudWatch Alarm (`Average Latency > 2s`) **never fired**, and EC2 CPU hovered calmly at 25%. Meanwhile, when a real downstream payment provider blip occurred, engineers received 38 simultaneous SMS pages from individual microservice alarms.

### Production Architecture Solution
1. **Switched Latency Alarms from `Average` to `p99`:** Immediately exposed a recurring `p99` spike hitting **11.4 seconds** every 15 minutes while `Average` stayed at 180 ms.
2. **Enabled AWS X-Ray + Application Signals:** Inspected the slow traces and discovered a single subsegment (`RDS.ConnectionPoolAcquire`) blocking for 10.8 seconds whenever a background analytics cron job locked the `orders` table.
3. **Deployed Synthetics API Canaries** in 3 AWS regions verifying real end-to-end checkout every 5 minutes, catching TLS certificate / WAF misconfigurations before customers noticed.
4. **Replaced 38 Noisy Alarms with Hierarchical Composite Alarms:** Individual child alarms stopped paging directly; instead, one **Composite Alarm** (`ALARM(CheckoutP99High) AND ALARM(CanaryFailed) AND NOT ALARM(DeployWindowActive)`) paged the on-call engineer with zero false positives.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - CloudWatch Synthetics Canaries and Service Lens](./06-CloudWatch-Synthetics-Canaries-and-Service-Lens.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
