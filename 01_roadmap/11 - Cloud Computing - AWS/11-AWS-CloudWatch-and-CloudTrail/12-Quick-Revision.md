# 12 - Quick Revision: AWS Observability, CloudWatch & Governance Cheat Sheet

> **Focus:** Rapid-review reference sheet covering every service, retention limit, Unified Agent command, Logs Insights operator, CloudTrail/Config rule, and EventBridge pattern from Module 11.

---

## 🧭 1. Service Picker Matrix (Don't Confuse Them!)

| Need | Choose This AWS Service |
| :--- | :--- |
| CPU, Latency `p99`, Dashboards, Alarms | **Amazon CloudWatch Metrics & Alarms** |
| EC2 OS RAM (`mem_used_percent`) & Disk Space (`disk_used_percent`) | **Unified CloudWatch Agent** (`CWAgent` namespace + `CloudWatchAgentServerPolicy`) |
| Zero-latency custom metrics from Lambda/ECS | **CloudWatch Embedded Metric Format (EMF)** |
| Search/aggregate GBs of app/VPC/CloudTrail logs | **CloudWatch Logs Insights** (`fields`, `filter`, `parse`, `stats`, `sort`, `limit`) |
| 50% cheaper forensic/audit logs (no live tail/filters) | **CloudWatch Logs Infrequent Access (IA)** class |
| Who called which AWS API, when, and from what IP | **AWS CloudTrail** (Multi-Region Org Trail + `validate-logs`) |
| Resource state timeline (CMDB) + Compliance + Auto-Remediation | **AWS Config** + **SSM Automation** |
| Real-time event routing / SaaS triggers / Auto-remediation | **Amazon EventBridge** (Rules, **Scheduler**, **Pipes**) |
| Proactive 24×7 headless browser / API endpoint probes | **CloudWatch Synthetics Canaries** (Playwright / Puppeteer / Python) |
| End-to-end distributed traces, service map & SLOs | **AWS X-Ray** + **ADOT** + **CloudWatch Application Signals** |
| Real browser Core Web Vitals (`LCP`, `CLS`, JS errors) | **CloudWatch RUM** |
| Cross-account dashboards/logs/traces with zero duplication | **CloudWatch OAM** (Observability Access Manager) |

---

## ⏱️ 2. Critical Numbers, Limits & Retention Tiers

| Component | Limit / Rule to Memorize |
| :--- | :--- |
| **CW Metric Retention** | `<60s` = **3 hours** \| `1 min` = **15 days** \| `5 min` = **63 days** \| `1 hr` = **455 days (15 mo)** |
| **CW Metric Dimensions** | Max **30 dimensions** per metric (never use high-cardinality IDs like `UserId`!) |
| **CW Monitoring Intervals** | Basic EC2 = **5 min** (free) \| Detailed EC2 = **1 min** (paid) \| High-Res Custom = **1s** |
| **CW Logs Subscription Filters** | Max **2 per Log Group** (targets: Lambda, Kinesis Data Streams, Data Firehose, OpenSearch) |
| **CW Logs Default Retention** | **`Never Expire`** (always set explicit 7/14/30/90-day retention!) |
| **CloudTrail Event History** | **90 days** free (Management Events only; Data Events require a Trail or Lake) |
| **CloudTrail Lake Retention** | **7 days to 10 years (3,653 days)** immutable SQL event data store |
| **CloudTrail Global Events** | IAM, STS, CloudFront, Route 53, Root Console Sign-In emit in **`us-east-1`** |
| **AWS Config Global Resources** | Enable `includeGlobalResourceTypes` in **ONE region only** to avoid `N×` billing! |

---

## 🛠️ 3. Essential CLI One-Liners

```bash
# 1. Start Unified CloudWatch Agent from SSM Parameter Store
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
  -a fetch-config -m ec2 -s -c ssm:AmazonCloudWatch-linux-prod-baseline

# 2. Check Unified CloudWatch Agent running status
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a status

# 3. Live Tail a CloudWatch Log Group filtered to errors
aws logs start-live-tail \
  --log-group-identifiers "arn:aws:logs:us-east-1:123456789012:log-group:/prod/api" \
  --log-event-filter-pattern '{ $.level = "ERROR" }'

# 4. Cryptographically validate CloudTrail logs in S3
aws cloudtrail validate-logs \
  --trail-arn arn:aws:cloudtrail:us-east-1:123456789012:trail/org-trail \
  --start-time 2026-11-01T00:00:00Z

# 5. Query AWS Config live CMDB inventory via SQL
aws configservice select-resource-config \
  --expression "SELECT resourceId, configuration.encrypted FROM AWS::EC2::Volume WHERE configuration.encrypted = false"
```

---

## ⚡ 4. Exam & Production Gotchas Checklist
- **Alarm `TreatMissingData`:** Use **`notBreaching`** for sparse error counts (`5xx`, Lambda `Errors`); use **`breaching`** for dead-man's switches / agent heartbeats.
- **Composite Alarms:** Combine child alarms with `AND`/`OR`/`NOT` + **Actions Suppressor** to kill alert storms!
- **KMS + CW Logs:** Key Policy MUST allow regional `logs.<region>.amazonaws.com`.
- **KMS + SNS + CW Alarms:** Key Policy MUST allow `cloudwatch.amazonaws.com` (`kms:GenerateDataKey*`, `kms:Decrypt`).
- **CloudTrail CLI Trap:** `create-trail` leaves the trail **stopped** — always run `aws cloudtrail start-logging`!
- **EventBridge Trap:** Always attach an **SQS DLQ** to critical targets and grant target resource policies (`lambda:AddPermission`, SNS/SQS policy).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (12-AWS-Security-Organizations-Landing-Zones-and-Well-Architected) →](../12-AWS-Security-Organizations-Landing-Zones-and-Well-Architected/01-AWS-Organizations-Multi-Account-Strategy-and-OUs.md) |
