# 04 - AWS Config: Resource Inventory, Compliance Rules & Auto-Remediation

> **Focus:** Continuous cloud asset configuration recording (CMDB), Configuration Items (CIs), Recorder & Delivery Channel foundation setup, AWS Managed vs. Custom Lambda/Guard Rules, Conformance Packs, Multi-Account Aggregators, and automated self-healing via **AWS Systems Manager (SSM) Automation Remediation**.

---

## 🏗️ 1. AWS Config vs. CloudTrail vs. CloudWatch (Clear Mental Model)

Engineers frequently confuse these three pillars of AWS observability and governance. Each answers a completely different operational question:

| Service | Primary Question Answered | What It Records | Example |
| :--- | :--- | :--- | :--- |
| **Amazon CloudWatch** | *"How is my system performing right now?"* | Metrics, Application/OS Logs, Traces, Alarms. | EC2 CPU hit 95%; ALB 5xx rate jumped to 3%. |
| **AWS CloudTrail** | *"Who called which API, from where, and when?"* | Every AWS API request (actor, IP, params). | IAM user `bob` called `AuthorizeSecurityGroupIngress` at 02:14 UTC. |
| **AWS Config** | *"What did this resource look like over time, and is it compliant with policy?"* | Point-in-time resource state snapshots (CIs), relationships, and compliance pass/fail history. | Security Group `sg-09a1b2` changed to allow `0.0.0.0/0` on port 22 → **NON_COMPLIANT** with `restricted-ssh` → auto-remediated in 18 seconds! |

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                           AWS CONFIG COMPLIANCE ARCHITECTURE                           │
│                                                                                        │
│  AWS Resources (EC2, S3, IAM, RDS, SG, KMS, EKS)                                       │
│                       │  Resource State Change Detected                                │
│                       ▼                                                                │
│  ┌──────────────────────────────────────────────────────────────────────────────────┐  │
│  │                       AWS CONFIG RECORDER                                        │  │
│  │  Generates JSON Configuration Item (CI) + Relationship Graph + Timeline History  │  │
│  └──────────────┬───────────────────────────────────────────┬───────────────────────┘  │
│                 │                                           │                          │
│                 ▼                                           ▼                          │
│  ┌──────────────────────────────┐            ┌──────────────────────────────────────┐  │
│  │      DELIVERY CHANNEL        │            │      AWS CONFIG RULES ENGINE         │  │
│  │ • S3 Bucket (Snapshots/Diffs)│            │ • AWS Managed Rules (300+ built-in)  │  │
│  │ • SNS Topic (Change Stream)  │            │ • Custom Rules (Lambda or CFN Guard) │  │
│  └──────────────────────────────┘            │ • Conformance Packs (CIS / PCI-DSS)  │  │
│                                              └──────────────────┬───────────────────┘  │
│                                                                 │ NON_COMPLIANT        │
│                                                                 ▼                      │
│                                              ┌──────────────────────────────────────┐  │
│                                              │  SSM AUTOMATION AUTO-REMEDIATION     │  │
│                                              │  e.g., AWS-DisableIncomingSSHOnPort22│  │
│                                              │  • Automatic or Manual execution     │  │
│                                              │  • Max retries + Security Hub finding│  │
│                                              └──────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 🛠️ 2. Foundation Setup: Configuration Recorder & Delivery Channel

Before AWS Config can evaluate a single rule, you must enable a **Configuration Recorder** and a **Delivery Channel** in every active region.

### 2.1 Critical Cost Optimization Warning (Global Resources!)
- **IAM Users, Groups, Roles, and Policies** are **global resources**.
- Enable `includeGlobalResourceTypes = true` in **ONLY ONE primary region** (e.g., `us-east-1`). Enabling it in all 17 regions bills you **17×** for the exact same IAM configuration changes!
- Choose **Continuous Recording** (real-time compliance for critical resources like S3, IAM, SG, KMS) vs. **Daily Periodic Recording** (cuts Config costs by 50–70% for high-churn ephemeral resources like Auto Scaling EC2/ENI/EBS!).

### 2.2 AWS Management Console Setup
1. Open **AWS Config → Get started** (or **Settings → Edit**).
2. **Recording strategy:** Select *All resource types with customizable overrides* (set high-churn types like `AWS::EC2::NetworkInterface` to Daily if desired; enable Global resources **only** in `us-east-1`).
3. **IAM Role:** Use the AWS Config Service-Linked Role (`AWSServiceRoleForConfig`).
4. **Delivery method:** Select a centralized S3 bucket (`company-config-archive-bucket`) and optionally an SNS topic.
5. Add initial baseline rules (`s3-bucket-public-read-prohibited`, `restricted-ssh`, `encrypted-volumes`, `cloudtrail-enabled`) → **Confirm**.

### 2.3 AWS CLI v2 & Terraform Foundation Setup
```bash
# 1. Create Configuration Recorder (us-east-1 with global resources)
aws configservice put-configuration-recorder \
  --configuration-recorder name=default,roleARN=arn:aws:iam::123456789012:role/aws-service-role/config.amazonaws.com/AWSServiceRoleForConfig \
  --recording-group allSupported=true,includeGlobalResourceTypes=true

# 2. Create Delivery Channel pointing to S3
aws configservice put-delivery-channel \
  --delivery-channel name=default,s3BucketName=company-config-archive-123456789012,configSnapshotDeliveryProperties='{deliveryFrequency=TwentyFour_Hours}'

# 3. Start Recording
aws configservice start-configuration-recorder --configuration-recorder-name default
```

```hcl
resource "aws_config_configuration_recorder" "main" {
  name     = "org-config-recorder"
  role_arn = aws_iam_role.config.arn

  recording_group {
    all_supported                 = true
    include_global_resource_types = true # Set false in all non-primary regions!
  }

  recording_mode {
    recording_frequency = "CONTINUOUS"
    recording_mode_override {
      description         = "Daily recording for high-churn ENIs to control cost"
      resource_types      = ["AWS::EC2::NetworkInterface"]
      recording_frequency = "DAILY"
    }
  }
}

resource "aws_config_delivery_channel" "main" {
  name           = "org-config-delivery"
  s3_bucket_name = aws_s3_bucket.config_archive.id
  depends_on     = [aws_config_configuration_recorder.main]
}

resource "aws_config_configuration_recorder_status" "main" {
  name       = aws_config_configuration_recorder.main.name
  is_enabled = true
  depends_on = [aws_config_delivery_channel.main]
}
```

---

## 📏 3. AWS Config Rules: Managed vs. Custom (Lambda & CloudFormation Guard)

AWS Config Rules evaluate resource compliance whenever a configuration changes (**Configuration Change Trigger**) or on a schedule (`1h` to `24h` **Periodic Trigger**).

### 3.1 Must-Have AWS Managed Rules (Production Baseline)

| AWS Managed Rule Identifier | What It Enforces | Trigger Type |
| :--- | :--- | :--- |
| **`s3-bucket-public-read-prohibited`** | Flags any S3 bucket allowing public read via ACL or bucket policy. | Configuration Change + Periodic |
| **`restricted-ssh`** | Flags Security Groups allowing TCP port `22` from `0.0.0.0/0`. | Configuration Change |
| **`encrypted-volumes`** | Verifies all attached EBS volumes are encrypted at rest. | Configuration Change |
| **`rds-storage-encrypted`** | Verifies RDS database instances have KMS storage encryption enabled. | Configuration Change |
| **`iam-user-mfa-enabled`** | Ensures every IAM user with console access has MFA active. | Periodic (24h) |
| **`root-account-mfa-enabled`** | Verifies the AWS account root user has hardware/virtual MFA. | Periodic (24h) |
| **`cloudtrail-enabled`** | Verifies at least one multi-region trail is actively logging. | Periodic (24h) |
| **`required-tags`** | Enforces mandatory FinOps tags (`Owner`, `CostCenter`, `Environment`). | Configuration Change |

### 3.2 Custom Policy Rules with CloudFormation Guard (Zero Lambda Maintenance!)
AWS Config supports **Custom Policy Rules** written in **CloudFormation Guard DSL** — evaluating resource JSON declaratively with **no Lambda functions to manage or patch**:

```ruby
# Custom Guard Rule: Ensure every EC2 instance uses IMDSv2 (httpTokens == required)
rule check_imdsv2_required when resourceType == "AWS::EC2::Instance" {
    configuration.metadataOptions.httpTokens == "required"
}
```

---

## 🤖 4. Auto-Remediation with SSM Automation

AWS Config does **not** prevent misconfigurations (use SCPs or IAM for prevention) — it **detects** them and triggers **AWS Systems Manager (SSM) Automation Runbooks** to automatically fix drift within seconds!

### Terraform: Auto-Revoke `0.0.0.0/0` SSH on Security Groups
```hcl
resource "aws_config_config_rule" "restricted_ssh" {
  name = "restricted-ssh"
  source {
    owner             = "AWS"
    source_identifier = "INCOMING_SSH_DISABLED"
  }
  depends_on = [aws_config_configuration_recorder_status.main]
}

resource "aws_config_remediation_configuration" "revoke_ssh" {
  config_rule_name = aws_config_config_rule.restricted_ssh.name
  target_type      = "SSM_DOCUMENT"
  target_id        = "AWS-DisableIncomingSSHOnPort22"
  automatic        = true
  maximum_automatic_attempts = 3
  retry_attempt_seconds      = 60

  parameter {
    name           = "SecurityGroupIds"
    resource_value = "RESOURCE_ID"
  }
  parameter {
    name         = "AutomationAssumeRole"
    static_value = aws_iam_role.ssm_remediation.arn
  }
}
```

---

## 🌐 5. Enterprise Scale: Conformance Packs, Aggregators & Advanced Queries

### 5.1 Conformance Packs
Bundle dozens of Config Rules + SSM Remediation actions into a single YAML template and deploy organization-wide (`aws configservice put-organization-conformance-pack`). AWS provides prebuilt templates for **CIS AWS Foundations Benchmark**, **PCI-DSS v4.0**, **HIPAA**, **SOC 2**, and **NIST 800-53**.

### 5.2 Multi-Account / Multi-Region Aggregators
Deploy an **AWS Config Aggregator** in your Security/Audit Account linked to your AWS Organization (`AWSOrganizationsSource`). This creates a single pane of glass showing compliance scores and non-compliant resources across **hundreds of accounts and all regions**.

### 5.3 Advanced SQL Inventory Queries (Instant CMDB!)
Query live infrastructure state across your entire organization without writing Python/boto3 loops:

```bash
# Find every EC2 instance with a public IP address and IMDSv1 still enabled
aws configservice select-resource-config \
  --expression "SELECT accountId, awsRegion, resourceId, configuration.instanceType, configuration.publicIpAddress
                FROM AWS::EC2::Instance
                WHERE configuration.publicIpAddress IS NOT NULL
                  AND configuration.metadataOptions.httpTokens != 'required'"

# Find unencrypted EBS volumes currently attached to instances
aws configservice select-resource-config \
  --expression "SELECT resourceId, configuration.size, configuration.volumeType
                FROM AWS::EC2::Volume
                WHERE configuration.encrypted = false"
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - AWS CloudTrail Management and Data Events](./03-AWS-CloudTrail-Management-and-Data-Events.md) | [Index](../../../README.md) | [05 - Amazon EventBridge Rules and Automated Operations →](./05-Amazon-EventBridge-Rules-and-Automated-Operations.md) |
