# 09 - Interview Q&A: AWS CloudWatch, CloudTrail, Config & EventBridge

> **Focus:** 12 senior/principal-level DevOps & Cloud Architect interview questions covering CloudWatch internals, Unified Agent, EMF vs. PutMetricData, Logs classes, CloudTrail forensics, AWS Config auto-remediation, EventBridge, and distributed tracing.

---

### Q1: Why can't Amazon CloudWatch display EC2 Memory (`RAM`) or Disk Space usage out of the box? How do you set it up at scale across 500 servers?
**Answer:** Under the AWS Shared Responsibility Model, the AWS Nitro hypervisor only observes host-level virtualization telemetry (vCPU utilization, network I/O, EBS read/write ops, status checks). It has zero visibility into the guest operating system's kernel memory page tables or mounted filesystems.
- **Scale-out Setup (Zero SSH):**
  1. Attach an IAM Instance Profile containing `CloudWatchAgentServerPolicy` and `AmazonSSMManagedInstanceCore` to the Launch Template.
  2. Store a standardized `amazon-cloudwatch-agent.json` config (with `aggregation_dimensions` by `AutoScalingGroupName`!) in **SSM Parameter Store** (`AmazonCloudWatch-prod-baseline`).
  3. Use **SSM State Manager** associations targeting tag `Environment=prod` to install `AmazonCloudWatchAgent` (`AWS-ConfigureAWSPackage`) and continuously apply the config (`AmazonCloudWatch-ManageAgent`) across all 500 instances automatically.

---

### Q2: Explain the difference between CloudWatch, CloudTrail, and AWS Config in one concrete security incident.
**Answer:** Suppose someone compromises an IAM key and opens port `22` (`0.0.0.0/0`) on a production Security Group while launching crypto-mining EC2 instances:
- **CloudTrail** tells you **WHO** called `AuthorizeSecurityGroupIngress` and `RunInstances`, from what **source IP**, using which **IAM principal**, and at what exact UTC timestamp.
- **AWS Config** records the **exact before/after JSON state** of the Security Group, marks it **`NON_COMPLIANT`** against the `restricted-ssh` rule, shows every EC2 instance attached to that SG via its relationship graph, and invokes **SSM Automation** to revoke `0.0.0.0/0:22`.
- **CloudWatch** alerts you that **EC2 CPUUtilization jumped to 99%** and outbound network traffic spiked, while **CloudWatch Logs / Metric Filters** alert on abnormal application/auth logs.

---

### Q3: What is CloudWatch Embedded Metric Format (EMF), and why is it superior to calling `PutMetricData` directly from Lambda or microservices?
**Answer:** Calling `PutMetricData` synchronously from application code adds network latency, consumes IAM/API rate limits (150 TPS default), requires VPC NAT/endpoints if in private subnets, and incurs `PutMetricData` API request fees.
With **EMF**, your application simply writes a structured JSON log line containing an `_aws.CloudWatchMetrics` schema block to `stdout` (CloudWatch Logs). CloudWatch **asynchronously extracts the metrics** with zero added request latency, zero `PutMetricData` API cost, AND keeps high-cardinality metadata (`orderId`, `userId`, `traceId`) inside the log event for **Logs Insights** without exploding metric dimension billing!

---

### Q4: How do CloudWatch Alarm `TreatMissingData` modes work? Which mode should you use for sparse Lambda error metrics vs. EC2 heartbeat metrics?
**Answer:**
- **Sparse Error Metrics (e.g., Lambda `Errors`, ALB `5XX`, Metric Filters):** Set `TreatMissingData = notBreaching`. When zero errors occur, no datapoints are emitted — `notBreaching` treats silence as healthy (`OK`) so the alarm doesn't get stuck in `INSUFFICIENT_DATA` or stay in `ALARM` forever.
- **Heartbeat / Dead-Man's Switch Metrics (e.g., Unified Agent `disk_used_percent`, batch job liveness):** Set `TreatMissingData = breaching`. If the host hangs or the agent crashes and stops reporting, the alarm immediately transitions to `ALARM` and pages on-call!

---

### Q5: How do you prevent alert fatigue and cascading alarm storms during a major database outage?
**Answer:** Use **CloudWatch Composite Alarms** with **Alarm Suppression**:
- Configure individual child alarms (CPU, Disk, ALB 5xx, RDS Connections, Synthetics Canary) with **no direct paging actions**.
- Create a parent **Composite Alarm** using Boolean logic:
  `ALARM("RDS-Primary-Unhealthy") OR (ALARM("ALB-5xx-High") AND ALARM("Checkout-Canary-Failed") AND NOT ALARM("Active-Deployment-Window"))`
- Use **Actions Suppressor** on downstream microservice alarms so that if the upstream `RDS-Primary-Unhealthy` alarm fires, downstream alerts are automatically suppressed for a grace window, sending **one actionable root-cause page** instead of 40 noisy notifications.

---

### Q6: When should you choose CloudWatch Logs **Infrequent Access (IA)** class vs. **Standard** class? What features do you sacrifice?
**Answer:** **Infrequent Access (IA)** cuts ingestion costs by **50%** (\$0.25/GB vs. \$0.50/GB) while keeping full **CloudWatch Logs Insights** querying, cross-account search, KMS encryption, and retention policies.
However, IA **does not support**: **Live Tail**, **Metric Filters**, **Subscription Filters** (Kinesis/Lambda/Firehose streaming), **EMF metric extraction**, **Data Protection PII masking**, or **Log Anomaly Detection**.
- **Rule of thumb:** Use **IA** for high-volume forensic/compliance logs (VPC Flow Logs, ALB/CloudFront logs, verbose debug archives). Use **Standard** for production application logs needing alarms, EMF, PII masking, or real-time SIEM streaming. Note: Log class is **immutable after creation**.

---

### Q7: A CloudWatch Alarm transitioned to `ALARM`, yet no one received the email/PagerDuty alert from the attached SNS Topic. What is the #1 hidden culprit in enterprise AWS accounts?
**Answer:** **KMS Customer Managed Key (CMK) Encryption on the SNS Topic!** Enterprise security baselines encrypt SNS topics with a CMK, but teams forget to add `cloudwatch.amazonaws.com` (with `kms:GenerateDataKey*` and `kms:Decrypt`) to the **KMS Key Policy**. Always check the **Alarm History** tab — it will immediately show `Failed to execute action arn:aws:sns:... KMS.AccessDeniedException`.

---

### Q8: Compare CloudTrail Trails (S3 + Athena) vs. CloudTrail Lake. When would you deploy both?
**Answer:**
- **Organization Multi-Region Trail (S3):** Mandatory baseline (first copy of Management events is free), integrates directly with **CloudWatch Logs** for real-time CIS alarms, feeds **EventBridge** and external SIEMs (Splunk/Chronicle), and supports **S3 Object Lock (WORM)** + Glacier archival.
- **CloudTrail Lake:** A managed, immutable SQL data store retaining events up to **10 years** with zero S3 schema/Athena partition management, capable of ingesting CloudTrail + **AWS Config items** + third-party audit logs (GitHub, Okta).
- **Enterprise pattern:** Run an **Org Trail to S3** for real-time SIEM/CW Logs alerting & cheap archival, and optionally add **CloudTrail Lake** for rapid compliance SQL investigations by auditors without granting S3/Athena infrastructure access.

---

### Q9: How does CloudTrail Log File Integrity Validation mathematically prove logs were not tampered with?
**Answer:** Every hour, CloudTrail computes a **SHA-256 hash** of every log file delivered in the past hour, chains it with the **SHA-256 hash of the previous hour's digest file** (forming a cryptographic hash chain similar to a blockchain), and **digitally signs the digest file using AWS's private RSA key**. Running `aws cloudtrail validate-logs` verifies the RSA signature with AWS's public key and re-hashes every file — immediately detecting any modified, deleted, or injected log file.

---

### Q10: Why can enabling AWS Config across all AWS regions accidentally double or triple your governance bill, and how do you architect it cost-effectively?
**Answer:** Two common pitfalls:
1. Setting `includeGlobalResourceTypes = true` in every region records every global IAM change `N` times (once per region!). **Fix:** Enable global resource recording in **one region only** (e.g., `us-east-1`).
2. Using **Continuous Recording** on high-churn ephemeral resources (e.g., `AWS::EC2::NetworkInterface` or `AWS::EC2::Instance` in Spot/EKS clusters) generates millions of Configuration Items (\$0.003 each). **Fix:** Use **Customizable Recording Mode Overrides** — keep **Continuous** for security-critical resources (IAM, S3, KMS, SG, RDS) and switch ephemeral network/compute types to **Daily Periodic Recording**.

---

### Q11: Compare EventBridge Rules vs. EventBridge Scheduler vs. EventBridge Pipes.
**Answer:**
- **EventBridge Rules:** Many-to-many **event router** matching JSON patterns on a bus (e.g., CloudTrail/GuardDuty/Custom events → up to 5 targets). Legacy scheduled rules are limited to 300/bus and UTC only.
- **EventBridge Scheduler:** Purpose-built **cron & one-time job scheduler** scaling to **millions** of timezone-aware (DST-safe) schedules with flexible jitter windows and 6,000+ direct AWS SDK API targets (no Lambda wrapper needed!).
- **EventBridge Pipes:** Point-to-point **polling-to-push connector** (SQS / DynamoDB Streams / Kinesis / Kafka → Filter → Optional Enrich → Target) replacing custom boilerplate poller Lambdas.

---

### Q12: How does CloudWatch Observability Access Manager (OAM) simplify multi-account observability compared to legacy cross-account log shipping?
**Answer:** Legacy cross-account setups required deploying Kinesis Data Firehose / Lambda forwarders to copy logs and metrics into a central account — **doubling ingestion and storage costs** and adding lag. With **CloudWatch OAM**, you configure one **Monitoring Account Sink** and link up to 100,000 **Source Accounts** (via AWS Organizations). Telemetry stays natively in each source account, yet engineers in the Monitoring Account can view unified dashboards, run cross-account **Logs Insights** queries, trace requests across accounts in **X-Ray / Application Signals**, and create cross-account alarms at **zero extra ingestion cost**!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
