# 11 - MCQ: AWS CloudWatch, CloudTrail, Config & EventBridge

> **Instructions:** Test your mastery of AWS observability, governance, and event-driven automation with these 14 certification- and senior-interview-grade scenario questions. Check your answers against the detailed explanations at the bottom.

---

### Questions

**1. An Auto Scaling Group of EC2 instances experiences out-of-memory (OOM) crashes, yet CloudWatch shows CPU at 20%. How should you collect OS memory utilization metrics reliably?**
- A) Enable EC2 Detailed Monitoring (1-minute interval) on the Launch Template.
- B) Install and configure the Unified CloudWatch Agent with an IAM Instance Profile containing `CloudWatchAgentServerPolicy`.
- C) Enable AWS CloudTrail Data Events on the EC2 instances.
- D) Create a CloudWatch Metric Filter on VPC Flow Logs.

**2. You created a CloudWatch Alarm on an AWS Lambda function's `Errors` metric (`Sum >= 1`). Whenever zero errors occur, the alarm flips to `INSUFFICIENT_DATA` and breaks your executive dashboard. What is the cleanest fix?**
- A) Set `TreatMissingData` to `breaching`.
- B) Set `TreatMissingData` to `notBreaching`.
- C) Change the alarm statistic from `Sum` to `p99`.
- D) Increase `EvaluationPeriods` to `60`.

**3. A security engineer needs to prove mathematically during a SOC 2 audit that no CloudTrail log files stored in S3 over the past 6 months were modified or deleted. Which feature validates this?**
- A) CloudTrail Insights Events
- B) CloudTrail Log File Integrity Validation (SHA-256 hash chain + signed digest files)
- C) CloudWatch Logs Data Protection Policies
- D) AWS Config Delivery Channel Snapshots

**4. Which statement accurately describes CloudWatch Logs **Infrequent Access (IA)** log class compared to **Standard** class?**
- A) IA costs 50% less for ingestion and supports Logs Insights queries, but does NOT support Live Tail, Metric Filters, or Subscription Filters.
- B) IA supports Metric Filters and Live Tail, but cannot be queried using Logs Insights.
- C) You can dynamically switch an existing Log Group between Standard and IA at any time via CLI.
- D) IA automatically deletes all logs after 30 days.

**5. A high-throughput Lambda microservice wants to publish custom business metrics (`CheckoutLatency`, `OrderTotal`) while retaining high-cardinality `OrderId` values for debugging — with minimal latency and cost. What is the AWS best practice?**
- A) Call `PutMetricData` synchronously inside the Lambda handler with `OrderId` as a Metric Dimension.
- B) Print JSON formatted with CloudWatch Embedded Metric Format (EMF) to `stdout`, using only low-cardinality dimensions (`Service`, `Environment`).
- C) Write metrics to an RDS database and poll it every minute with EventBridge.
- D) Enable High-Resolution 1-second Basic Monitoring on Lambda.

**6. Your team enabled AWS Config across all 17 active AWS regions and noticed unexpectedly high monthly billing for IAM configuration items. What caused this?**
- A) AWS Config charges per S3 bucket evaluated.
- B) `includeGlobalResourceTypes` was enabled in all 17 regions, causing every global IAM change to be recorded 17 times.
- C) AWS Config automatically enables CloudTrail Data Events on every S3 bucket.
- D) Conformance Packs charge per API call in CloudTrail.

**7. Which AWS service automatically records historical resource state snapshots, evaluates compliance rules (e.g., `restricted-ssh`), and triggers SSM Automation runbooks to self-heal non-compliant resources?**
- A) AWS CloudTrail
- B) Amazon CloudWatch Synthetics
- C) AWS Config
- D) AWS X-Ray

**8. A developer attaches a KMS Customer Managed Key (CMK) to a CloudWatch Log Group in `us-west-2` and receives `AccessDeniedException`. What is the most likely cause?**
- A) CloudWatch Logs does not support KMS CMK encryption.
- B) The KMS Key Policy does not grant `logs.us-west-2.amazonaws.com` permission to use the key.
- C) The Log Group retention policy must be set to `Never Expire` before enabling KMS.
- D) KMS keys can only encrypt Standard-class logs in `us-east-1`.

**9. You need to schedule 50,000 customer billing reminders that fire once at exact customer-local timestamps across 15 time zones (respecting Daylight Saving Time). Which AWS service is the best fit?**
- A) Legacy EventBridge Scheduled Rules on the Default Event Bus
- B) Amazon EventBridge Scheduler
- C) AWS CloudTrail Event History
- D) CloudWatch Synthetics Heartbeat Canaries

**10. An EventBridge Rule is configured to detect AWS Root user console logins, deployed in `eu-west-1`. When someone tests a Root login, the rule never triggers. Why?**
- A) Root logins are not logged by CloudTrail.
- B) Global AWS Console Sign-In events are emitted exclusively in **`us-east-1`**, so the EventBridge Rule must be created in `us-east-1`.
- C) EventBridge cannot read CloudTrail events without a Subscription Filter.
- D) Root logins are classified as Data Events and disabled by default.

**11. How long does Amazon CloudWatch retain 1-minute (60-second) metric datapoints before rolling them up into 5-minute aggregates?**
- A) 3 hours
- B) 15 days
- C) 63 days
- D) 455 days (15 months)

**12. A CloudWatch Logs Insights query runs slowly and scans 200 GB of unstructured logs. What are the two most impactful optimizations?**
- A) Increase the Log Group retention to 365 days and use `sort` before `filter`.
- B) Narrow the query time window, place the most selective `filter` statement first, and emit structured JSON logs.
- C) Switch the Log Group from Standard to Infrequent Access class.
- D) Replace `fields` with `dedup` on every query.

**13. You want to verify your public e-commerce login and checkout flow every 5 minutes (capturing browser screenshots, HAR waterfalls, and failing if CSS layout breaks visually) — even at 3 AM when there is zero customer traffic. Which feature should you deploy?**
- A) CloudWatch RUM (Real User Monitoring)
- B) CloudWatch Synthetics Canaries (Playwright/Puppeteer + Visual Monitoring)
- C) AWS X-Ray Sampling Rules
- D) CloudWatch Internet Monitor

**14. An enterprise with 80 AWS accounts wants a single Monitoring Account where SREs can query CloudWatch Logs, view X-Ray traces, and build dashboards across all 80 accounts without duplicating log ingestion fees. What should they configure?**
- A) CloudWatch Logs Subscription Filters forwarding every log group to Kinesis Firehose in the Monitoring Account.
- B) CloudWatch Observability Access Manager (OAM) with a Monitoring Account Sink linked to all 80 Source Accounts.
- C) An AWS CloudTrail Organization Trail.
- D) AWS Config Conformance Packs.

---

### ✅ Answer Key & Explanations

1. **B** — Hypervisor-based Basic and Detailed Monitoring cannot inspect guest OS memory or disk; the **Unified CloudWatch Agent** inside the OS pushes `mem_used_percent` and `disk_used_percent` to the `CWAgent` namespace.
2. **B** — Sparse error metrics only emit datapoints when errors occur. Setting `TreatMissingData = notBreaching` treats missing periods as healthy (`OK`).
3. **B** — CloudTrail Log File Integrity Validation builds a SHA-256 hash chain across hourly signed digest files verifiable with `aws cloudtrail validate-logs`.
4. **A** — IA cuts ingestion costs by 50% and keeps Logs Insights/retention/KMS, but drops real-time features (Live Tail, Metric/Subscription Filters, EMF, PII Masking). Log class is immutable once created.
5. **B** — **Embedded Metric Format (EMF)** extracts metrics asynchronously from stdout logs with zero API latency/cost while preserving high-cardinality `OrderId` in searchable logs without dimension-explosion fees.
6. **B** — Global IAM resources should only be recorded in **one** primary region (`includeGlobalResourceTypes = true` in one region, `false` in all others).
7. **C** — **AWS Config** tracks configuration history (CIs), evaluates Managed/Custom compliance rules, and executes **SSM Automation** auto-remediation.
8. **B** — CloudWatch Logs requires the **regional** service principal (`logs.<region>.amazonaws.com`) to be authorized in the KMS CMK Key Policy.
9. **B** — **EventBridge Scheduler** supports millions of one-time and recurring schedules with native IANA time zones and DST handling (legacy EventBridge rules cap at 300/bus and UTC only).
10. **B** — AWS IAM and Console Sign-In are global services whose CloudTrail events are delivered in **`us-east-1`**.
11. **B** — CloudWatch retention tiers: `<60s` = **3 hours**, `60s` = **15 days**, `300s` = **63 days**, `3600s` = **455 days (15 months)**.
12. **B** — Narrowing time range + filtering early + structured JSON logs dramatically shrinks scanned bytes and query cost (\$0.005/GB).
13. **B** — **CloudWatch Synthetics Canaries** run proactive headless browser tests 24×7 with screenshots/HAR/visual diffs even with zero real users (RUM only captures real user browser sessions).
14. **B** — **CloudWatch OAM** enables zero-duplication cross-account metrics, logs, and traces querying directly from a central Monitoring Account.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
