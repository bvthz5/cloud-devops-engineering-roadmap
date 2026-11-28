# 03 - AWS CloudTrail: Governance, Auditing, Management vs. Data Events & CloudTrail Lake

> **Focus:** AWS account governance and forensic auditing — recording every API call (Who, What, Where, When), Event History vs. Trails vs. CloudTrail Lake, Management/Data/Insights/Network Activity Events, Organization Multi-Region Trail foundation setup, SHA-256 Log File Integrity Validation, S3 Object Lock (WORM), and Athena/Lake SQL querying.

---

## 📜 1. What is AWS CloudTrail?

**AWS CloudTrail** records every API call and console sign-in executed across your AWS accounts — whether initiated via the AWS Management Console, AWS CLI, SDKs, Terraform, or internal AWS services acting on your behalf.

```text
API Call: "DeleteBucket" executed by IAM Role "DevOpsAdmin" (via Console / CLI / Terraform)
                                        │
                                        ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                   AWS CLOUDTRAIL                                       │
│                                                                                        │
│  Immutable JSON Audit Record:                                                          │
│  • "userIdentity":   { "type": "AssumedRole", "arn": "arn:aws:sts::...:DevOpsAdmin" }  │
│  • "eventTime":      "2026-11-28T14:22:10Z"                                            │
│  • "eventSource":    "s3.amazonaws.com"                                                │
│  • "eventName":      "DeleteBucket"                                                    │
│  • "sourceIPAddress":"198.51.100.42"                                                   │
│  • "requestParameters": { "bucketName": "prod-financial-records" }                     │
│  • "errorCode":      null (or "AccessDenied")                                          │
└──────────────┬────────────────────────┬────────────────────────┬───────────────────────┘
               │                        │                        │
               ▼                        ▼                        ▼
┌──────────────────────────┐ ┌─────────────────────┐ ┌──────────────────────────────────┐
│ Central Log Archive S3   │ │ CloudWatch Logs +   │ │ Amazon EventBridge (Real-Time)   │
│ • KMS CMK Encrypted      │ │ Metric Filters      │ │ • Root login instant alert       │
│ • Object Lock (WORM)     │ │ • CIS Benchmark     │ │ • Security group auto-revert     │
│ • SHA-256 Digest Chain   │ │   Alarms            │ │ • SIEM ingestion                 │
│ • Queried via Athena     │ │                     │ │                                  │
└──────────────────────────┘ └─────────────────────┘ └──────────────────────────────────┘
```

---

## 📊 2. The Four CloudTrail Event Types

| Event Type | Scope & Examples | Enabled by Default? | Billing Model |
| :--- | :--- | :---: | :--- |
| **Management Events** | Control-plane actions modifying or reading AWS resources: `CreateUser`, `AttachRolePolicy`, `RunInstances`, `CreateVpc`, `ConsoleLogin`. | ✅ **Yes** (Free 90-day Event History) | **1st Trail delivering Management Events to S3 is FREE.** Additional trails cost \$2.00 per 100,000 events. |
| **Data Events** | High-volume data-plane resource operations: S3 `GetObject`/`PutObject`/`DeleteObject`, Lambda `Invoke`, DynamoDB `GetItem`/`PutItem`, EBS Direct APIs. | ❌ Disabled by default | \$0.10 per 100,000 events delivered. Use **Advanced Event Selectors** to log only sensitive buckets/prefixes! |
| **Insights Events** | ML-based anomaly detection spotting sudden spikes in **API Call Rate** (e.g., compromised key enumerating IAM) or **API Error Rate** (e.g., burst of `AccessDenied`). | ❌ Opt-in per Trail / Lake | \$0.35 per 100,000 write management events analyzed. |
| **Network Activity Events** | API calls traversing **VPC Endpoints** (e.g., S3/KMS/EC2 Gateway or Interface endpoints), capturing even denied calls blocked by VPC Endpoint policies. | ❌ Opt-in via Advanced Selectors | Priced per 100,000 events. |

---

## ⚖️ 3. Event History vs. Trails vs. CloudTrail Lake

| Capability | Event History | CloudTrail Trails (Multi-Region / Org) | CloudTrail Lake |
| :--- | :--- | :--- | :--- |
| **Setup Required** | Zero (on by default in every account) | Create Trail + S3 Bucket + KMS + CW Logs | Create Event Data Store (managed storage) |
| **Retention** | **90 days** (hard limit) | Unlimited (S3 lifecycle to Glacier) | **7 days to 10 years (3,653 days)** immutable |
| **Event Coverage** | Management events only (single region view) | Management, Data, Insights, Network | Management, Data, Config Items, Audit Manager, 3rd-party (GitHub/Okta) |
| **Query Engine** | Basic Console filter (1 attribute at a time) | Amazon Athena / Logs Insights / External SIEM | **Built-in SQL query engine** (zero ETL or S3 partitioning!) |
| **Real-Time Alerting** | EventBridge (default management events) | CloudWatch Logs Metric Filters + EventBridge | Batch SQL / Scheduled queries (not sub-second alerting) |
| **Best Practice** | Quick troubleshooting of last week's changes. | **Mandatory production baseline** for every AWS Org + SIEM/WORM compliance. | Long-term immutable compliance investigations & cross-source SQL audits. |

---

## 🛠️ 4. Foundation Setup: Organization Multi-Region Trail (Best Practice)

In production, always create a **single Organization Multi-Region Trail** from the AWS Organizations Management Account (or Delegated Administrator) delivering encrypted, tamper-evident logs into a locked-down **Log Archive Account** S3 bucket.

### 4.1 Console Setup Checklist
1. Open **CloudTrail → Trails → Create trail**.
2. Name: `org-baseline-multi-region-trail`.
3. Check **Enable for all accounts in my organization** (automatically captures every existing and newly provisioned member account — member accounts cannot disable it!).
4. **Storage location:** Choose centralized S3 bucket (`company-org-cloudtrail-logs-123456789012`) with **S3 Block Public Access** and **S3 Object Lock (Compliance Mode)** enabled.
5. **Log file SSE-KMS encryption:** Enable with a dedicated Customer Managed Key (CMK).
6. **Additional settings:** Enable **Log file validation** (creates hourly SHA-256 signed digest files).
7. **CloudWatch Logs:** Enable delivery to `/aws/cloudtrail/org-baseline` (required for CIS AWS Benchmark Metric Filters).
8. **Events:** Check **Management events (Read + Write)**, **Insights events (API call rate + error rate)**, and targeted **Data events** (e.g., production PII/financial S3 buckets using Advanced Event Selectors).

### 4.2 AWS CLI v2 Setup + Advanced Event Selector + Integrity Verification
```bash
# 1. Create a Multi-Region Organization Trail with Log File Validation & KMS
aws cloudtrail create-trail \
  --name org-baseline-multi-region-trail \
  --s3-bucket-name company-org-cloudtrail-logs-123456789012 \
  --kms-key-id arn:aws:kms:us-east-1:111122223333:key/abcd1234-5678-90ef-abcd-1234567890ef \
  --is-multi-region-trail \
  --is-organization-trail \
  --enable-log-file-validation \
  --cloud-watch-logs-log-group-arn arn:aws:logs:us-east-1:111122223333:log-group:/aws/cloudtrail/org-baseline:* \
  --cloud-watch-logs-role-arn arn:aws:iam::111122223333:role/CloudTrail-To-CloudWatch-Role

# 2. Configure Advanced Event Selectors: All Management Events + Data Events ONLY for sensitive S3 bucket
aws cloudtrail put-event-selectors \
  --trail-name org-baseline-multi-region-trail \
  --advanced-event-selectors '[
    {
      "Name": "Log all management events",
      "FieldSelectors": [
        { "Field": "eventCategory", "Equals": ["Management"] }
      ]
    },
    {
      "Name": "Log S3 Data Events on Production PII Bucket Only",
      "FieldSelectors": [
        { "Field": "eventCategory", "Equals": ["Data"] },
        { "Field": "resources.type", "Equals": ["AWS::S3::Object"] },
        { "Field": "resources.ARN", "StartsWith": ["arn:aws:s3:::prod-customer-pii-vault/"] }
      ]
    }
  ]'

# 3. Enable CloudTrail Insights (Call Rate & Error Rate anomaly detection)
aws cloudtrail put-insight-selectors \
  --trail-name org-baseline-multi-region-trail \
  --insight-selectors '[{"InsightType":"ApiCallRateInsight"},{"InsightType":"ApiErrorRateInsight"}]'

# 4. Start Logging! (Crucial step: trails created via CLI start in STOPPED state)
aws cloudtrail start-logging --name org-baseline-multi-region-trail

# 5. Cryptographically verify NO log files were altered or deleted in S3!
aws cloudtrail validate-logs \
  --trail-arn arn:aws:cloudtrail:us-east-1:111122223333:trail/org-baseline-multi-region-trail \
  --start-time 2026-11-01T00:00:00Z
```

### 4.3 Terraform Production Configuration
```hcl
resource "aws_cloudtrail" "org_trail" {
  name                          = "org-baseline-multi-region-trail"
  s3_bucket_name                = aws_s3_bucket.cloudtrail_archive.id
  kms_key_id                    = aws_kms_key.cloudtrail.arn
  include_global_service_events = true
  is_multi_region_trail         = true
  is_organization_trail         = true
  enable_log_file_validation    = true
  cloud_watch_logs_group_arn    = "${aws_cloudwatch_log_group.cloudtrail.arn}:*"
  cloud_watch_logs_role_arn     = aws_iam_role.cloudtrail_cw.arn

  insight_selector { insight_type = "ApiCallRateInsight" }
  insight_selector { insight_type = "ApiErrorRateInsight" }

  advanced_event_selector {
    name = "All management events"
    field_selector {
      field  = "eventCategory"
      equals = ["Management"]
    }
  }
}
```

---

## 🔍 5. Forensic Querying: Amazon Athena (Partition Projection) & CloudTrail Lake

### 5.1 Zero-Maintenance Athena Table with Partition Projection
Instead of manually running `MSCK REPAIR TABLE` every day, use **Athena Partition Projection** so queries scan only the exact day/region folder (100× cheaper and faster):

```sql
CREATE EXTERNAL TABLE cloudtrail_logs (
    eventVersion STRING,
    userIdentity STRUCT<type:STRING, principalId:STRING, arn:STRING, accountId:STRING, userName:STRING>,
    eventTime STRING,
    eventSource STRING,
    eventName STRING,
    awsRegion STRING,
    sourceIpAddress STRING,
    userAgent STRING,
    errorCode STRING,
    errorMessage STRING,
    requestParameters STRING,
    responseElements STRING
)
PARTITIONED BY (`region` STRING, `timestamp` STRING)
ROW FORMAT SERDE 'org.apache.hive.hcatalog.data.JsonSerDe'
STORED AS INPUTFORMAT 'com.amazon.emr.cloudtrail.CloudTrailInputFormat'
OUTPUTFORMAT 'org.apache.hadoop.hive.ql.io.HiveIgnoreKeyTextOutputFormat'
LOCATION 's3://company-org-cloudtrail-logs-123456789012/AWSLogs/111122223333/CloudTrail/'
TBLPROPERTIES (
    'projection.enabled'='true',
    'projection.timestamp.format'='yyyy/MM/dd',
    'projection.timestamp.interval'='1',
    'projection.timestamp.interval.unit'='DAYS',
    'projection.timestamp.range'='2025/01/01,NOW',
    'projection.timestamp.type'='date',
    'projection.region.type'='enum',
    'projection.region.values'='us-east-1,us-west-2,eu-west-1',
    'storage.location.template'='s3://company-org-cloudtrail-logs-123456789012/AWSLogs/111122223333/CloudTrail/${region}/${timestamp}'
);
```

### 5.2 Forensic Investigation SQL Query (Who Deleted Resources or Changed IAM?)
```sql
SELECT eventTime,
       userIdentity.arn AS actor,
       sourceIpAddress,
       eventSource,
       eventName,
       requestParameters,
       errorCode
FROM cloudtrail_logs
WHERE region = 'us-east-1'
  AND timestamp >= '2026/11/20'
  AND (eventName LIKE 'Delete%' OR eventName IN ('PutBucketPolicy', 'AuthorizeSecurityGroupIngress', 'CreateAccessKey'))
ORDER BY eventTime DESC
LIMIT 100;
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - CloudWatch Logs Log Groups Log Streams and Insights](./02-CloudWatch-Logs-Log-Groups-Log-Streams-and-Insights.md) | [Index](../../../README.md) | [04 - AWS Config Compliance Rules and Remediation →](./04-AWS-Config-Compliance-Rules-and-Remediation.md) |
