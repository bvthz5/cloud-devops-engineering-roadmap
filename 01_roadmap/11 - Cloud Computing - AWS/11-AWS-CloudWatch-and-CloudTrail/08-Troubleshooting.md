# 08 - Troubleshooting AWS Observability: CloudWatch, CloudTrail, Config & EventBridge

> **Focus:** Battle-tested SRE troubleshooting runbooks for the most common production failures across the Unified CloudWatch Agent, CloudWatch Alarms, CloudWatch Logs & KMS, CloudTrail integrity/delivery, AWS Config, and EventBridge silent drops.

---

## 🔧 1. Unified CloudWatch Agent Not Sending Memory/Disk Metrics

### Symptoms
You installed `amazon-cloudwatch-agent` on EC2, but the `CWAgent` namespace never appears in **CloudWatch → All Metrics**, or `disk_used_percent` is missing.

### Systematic Diagnostic Runbook
1. **Check Agent Service Status & Internal Log File:**
   ```bash
   sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a status
   sudo tail -n 100 /opt/aws/amazon-cloudwatch-agent/logs/amazon-cloudwatch-agent.log
   ```
2. **Check IAM Instance Profile & IMDSv2 Hop Limit:**
   - Error in log: `NoCredentialProviders` or `AccessDenied: cloudwatch:PutMetricData` → Verify the EC2 instance has an IAM Instance Profile with **`CloudWatchAgentServerPolicy`**.
   - Running inside a container or host requiring IMDSv2? Verify `http-put-response-hop-limit` is `2` for containers, and that outbound HTTPS (`443`) reaches `monitoring.<region>.amazonaws.com` (via NAT Gateway or **CloudWatch Monitoring VPC Interface Endpoint**!).
3. **Check Region Mismatch:**
   - The agent sends metrics to the region where the EC2 instance runs by default. Ensure you are viewing the **same AWS Region** in the CloudWatch Console!
4. **Check `ignore_file_system_types` and `resources`:**
   - If `disk_used_percent` is missing for `/data`, verify `/data` is mounted (`df -hT`) and not excluded by `ignore_file_system_types` or missing from `resources: ["*"]`.
5. **Check Dimension Mismatch on Alarms:**
   - If metrics exist in `CWAgent` but your Alarm is in `INSUFFICIENT_DATA`, check the **exact dimension list**! By default, disk metrics emit `InstanceId`, `device`, `fstype`, AND `path`. Unless you configure `aggregation_dimensions`, querying only `(InstanceId, path)` returns **zero datapoints**!

---

## 🚨 2. CloudWatch Alarm Stuck in `INSUFFICIENT_DATA` or Never Firing

| Root Cause | Diagnostic Evidence | Immediate Fix |
| :--- | :--- | :--- |
| **Sparse Metric (Zero-on-quiet)** | Error metric (`HTTPCode_Target_5XX_Count`, Lambda `Errors`, Metric Filter without `defaultValue`) emits nothing when healthy. | Set **`TreatMissingData = notBreaching`** on the alarm, or set `defaultValue = 0` on the Metric Filter. |
| **Period Shorter Than Metric Frequency** | Alarm Period = `60s`, but EC2 has **Basic Monitoring** (emits every `300s`). | Either enable **Detailed Monitoring** on EC2 or change Alarm Period to `300s`. |
| **Wrong Dimension or Metric Name Typo** | Metric exists in Console graph, but alarm graph shows flat empty canvas. | Run `aws cloudwatch list-metrics --namespace ...` and copy the **exact** dimension keys/values. |
| **SNS Topic KMS Encryption Blocked** | Alarm transitions to `ALARM`, Alarm History shows: `Failed to execute action arn:aws:sns:... KMS.AccessDeniedException`. | Add `cloudwatch.amazonaws.com` with `kms:GenerateDataKey*` and `kms:Decrypt` to the **SNS Topic's KMS CMK Key Policy**! |

---

## 📝 3. CloudWatch Logs & Logs Insights Failure Modes

### Issue A: Lambda Function Executes Successfully, But Zero Logs Appear in CloudWatch
- **Cause:** The Lambda Execution Role lacks `logs:CreateLogGroup`, `logs:CreateLogStream`, and `logs:PutLogEvents` (usually missing `AWSLambdaBasicExecutionRole`), OR a VPC-attached Lambda does not need internet for CloudWatch Logs (AWS injects logs via the control plane), so check **IAM permissions** or an explicit **SCP Deny** on `logs:*`.

### Issue B: `AccessDeniedException` When Attaching KMS Key to Log Group
- **Cause:** CloudWatch Logs requires a **regional service principal** in the KMS Key Policy (`logs.us-east-1.amazonaws.com`, NOT `logs.amazonaws.com`!).
- **Fix:** Update the KMS Key Policy to allow `Principal: { "Service": "logs.<region>.amazonaws.com" }` with condition `ArnLike: { "kms:EncryptionContext:aws:logs:arn": "arn:aws:logs:<region>:<account>:*" }`.

### Issue C: Logs Insights Query Times Out or Scans Too Much Data
- **Cause:** Querying 7+ days across verbose Log Groups with unanchored regex (`filter @message like /.*error.*/`).
- **Fix:**
  1. Put the most selective `filter` (e.g., `filter statusCode = 500`) **first** before `parse` or `stats`.
  2. Narrow the time window to 15–60 minutes first.
  3. Migrate apps to structured **JSON logging** so Logs Insights uses indexed field lookups instead of full-text regex scans.

---

## 📜 4. CloudTrail Troubleshooting

| Symptom | Root Cause | Resolution |
| :--- | :--- | :--- |
| **Trail created via CLI records nothing** | `aws cloudtrail create-trail` leaves logging **STOPPED** by default! | Run `aws cloudtrail start-logging --name <trail>` and verify `IsLogging: true` via `get-trail-status`. |
| **S3 Bucket Delivery Error (`InsufficientS3BucketPolicyException`)** | S3 bucket policy missing `s3:GetBucketAcl` and `s3:PutObject` (with `s3:x-amz-acl: bucket-owner-full-control`) for `cloudtrail.amazonaws.com`, or missing `aws:SourceArn`. | Apply the standard AWS CloudTrail S3 bucket policy and verify the KMS Key Policy allows `cloudtrail.amazonaws.com` to call `kms:GenerateDataKey*`. |
| **Cannot see S3 `GetObject` / `PutObject` calls in Event History** | S3 object-level calls are **Data Events**, which are NOT recorded by default and do NOT appear in Event History! | Configure **Advanced Event Selectors** for `AWS::S3::Object` on a Trail or CloudTrail Lake Event Data Store. |
| **`aws cloudtrail validate-logs` reports `INVALID` / `DELETED`** | Someone modified/deleted log files in S3, OR S3 Lifecycle deleted old logs before digest validation window. | Check S3 Bucket Versioning & Access Logs for unauthorized deletions; enable **S3 Object Lock (Compliance Mode)** on the Log Archive bucket. |

---

## ⚙️ 5. AWS Config & EventBridge Silent Failures

### Issue A: EventBridge Rule Matches Events, But Target Never Executes
1. **Check CloudWatch Metrics for EventBridge:** Look at `TriggeredRules` vs. `FailedInvocations` in namespace `AWS/Events`.
   - If `TriggeredRules == 0`: Your **Event Pattern JSON** doesn't match the exact schema (remember: CloudTrail `detail-type` is `"AWS API Call via CloudTrail"`, and IAM/Root login events ONLY occur in **`us-east-1`**!). Use **EventBridge Sandbox → Test pattern** to validate!
   - If `FailedInvocations > 0`: Target **Resource-Based Policy** is missing!
     - Lambda target needs `aws lambda add-permission --principal events.amazonaws.com`.
     - SQS/SNS target needs a Queue/Topic Policy allowing `events.amazonaws.com` (and KMS Key Policy if encrypted!).
     - Attach an **SQS Dead-Letter Queue** to capture the exact failure payload.

### Issue B: AWS Config Remediation Fails Silently
- **Check SSM Automation Execution History:** Open **AWS Systems Manager → Automation → Executions** to read the exact step failure.
- **Most Common Causes:**
  1. `AutomationAssumeRole` IAM role lacks permissions for the remediation action (e.g., `ec2:RevokeSecurityGroupIngress` or `s3:PutBucketPublicAccessBlock`) or lacks `ssm.amazonaws.com` in its Trust Policy.
  2. The Config Recorder stopped recording or lacks S3 Delivery Channel permissions (`InsufficientDeliveryPolicyException`).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
