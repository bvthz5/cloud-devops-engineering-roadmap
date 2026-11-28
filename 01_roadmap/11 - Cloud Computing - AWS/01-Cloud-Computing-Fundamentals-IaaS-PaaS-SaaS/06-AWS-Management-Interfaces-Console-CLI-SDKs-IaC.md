# 06 - AWS Management Interfaces: Account Setup, Console, CloudShell, CLI v2, SDKs & IaC

> **Focus:** Day-0 AWS Account Foundation Setup (Root MFA, Billing Alarms, AWS Budgets), AWS Management Console walkthrough, AWS CloudShell, AWS CLI v2 installation & IAM Identity Center (`aws configure sso`), Credential Precedence, AWS SDKs (Boto3), and Infrastructure as Code (Terraform, CloudFormation, CDK).

---

## 🏗️ 1. Day-0 AWS Account Foundation Setup (Before Launching Anything)

Creating an AWS account is only step zero. Before launching a single EC2 instance or S3 bucket, every cloud engineer executes a strict **Day-0 Account Hardening & Cost Guardrail Checklist** so the account cannot be hijacked or suffer runaway surprise bills.

```text
┌───────────────────────────────────────────────────────────────────────────────────┐
│                    DAY-0 AWS ACCOUNT FOUNDATION PIPELINE                          │
│                                                                                   │
│  [1. Root Account] ──► Enable Hardware/TOTP MFA ──► Lock away Root credentials    │
│          │                                                                        │
│          ▼                                                                        │
│  [2. Billing Guardrails] ──► Enable IAM Billing Access ──► Set AWS Budget ($10)   │
│          │               ──► Enable Free Tier Alerts   ──► CloudWatch Alarm       │
│          ▼                                                                        │
│  [3. Admin Identity] ──► Create IAM Identity Center (SSO) or IAM Admin User       │
│          │           ──► Enforce MFA + Stop using Root completely                 │
│          ▼                                                                        │
│  [4. Account Hygiene] ──► Set Account Alias ──► Add Alternate Contacts (Security) │
│                       ──► Enable CloudTrail (Multi-Region) & Cost Anomaly Detect  │
└───────────────────────────────────────────────────────────────────────────────────┘
```

### Step-by-Step Console Foundation Walkthrough

#### A. Secure the AWS Root User (Never Use Root for Daily Work)
1. Sign in to the [AWS Management Console](https://console.aws.amazon.com/) using your **Root user email** and password.
2. In the top-right account menu, click your **Account Name** → **Security credentials**.
3. Under **Multi-factor authentication (MFA)**, click **Assign MFA device**.
   - **Device name:** `root-authenticator-primary` (or `root-yubikey-1`).
   - **MFA device type:** Choose **Authenticator app** (Google Authenticator, Authy, 1Password) or **Passkey / Security key (FIDO2/WebAuthn)** (recommended for production).
   - Scan the QR code and enter **two consecutive 6-digit MFA codes** → click **Add MFA**.
4. Under **Access keys**, ensure **0 active Root access keys** exist. Never create programmatic access keys for the Root user.

#### B. Activate IAM Access to Billing & Configure Zero-Spend / Monthly Budgets
1. Click your **Account Name** (top-right) → **Account** → scroll to **IAM User and Role Access to Billing Information** → click **Edit** → check **Activate IAM Access** → **Update**.
2. Open **Billing and Cost Management** → **Billing preferences**:
   - Enable **Receive AWS Free Tier alerts** and enter your email address.
   - Enable **Receive CloudWatch billing alerts** (required before creating billing alarms in CloudWatch).
3. Open **Billing and Cost Management** → **Budgets** → **Create budget**:
   - Choose **Use a template (simplified)** → select **Zero spend budget** (alerts immediately when charges exceed `$0.01`) AND create a second **Monthly cost budget** (e.g., `$10.00/month`) with email alerts at **80% actual** and **100% forecasted** spend.
4. *(Optional CloudWatch Billing Alarm — MUST be in `us-east-1`)*:
   - Switch the Console Region selector (top-right) to **US East (N. Virginia) `us-east-1`** — AWS publishes all global billing metrics exclusively to `us-east-1`.
   - Go to **CloudWatch** → **Alarms** → **All alarms** → **Create alarm** → **Select metric** → **Billing** → **Total Estimated Charge** → **USD**.
   - Set Threshold: `Static`, `Greater/Equal` `$10`, Notification: Create SNS topic `aws-billing-alerts` and confirm the subscription email.

#### C. Configure Account Alias & Alternate Contacts
1. Go to **IAM** → **Dashboard** → **AWS Account** (right panel) → **Account Alias** → **Create** (e.g., `acme-sandbox-dev`). Your sign-in URL becomes `https://acme-sandbox-dev.signin.aws.amazon.com/console`.
2. Go to **Account** → **Alternate contacts** → add **Billing**, **Operations**, and **Security** emails so AWS Abuse/Security notices reach your team even if the root email owner is unavailable.

---

## 🖥️ 2. The 4 AWS Interaction Interfaces

```text
┌────────────────────────────────────────────────────────────────────────┐
│                        HOW YOU TALK TO AWS APIS                        │
│                                                                        │
│  1. Web GUI ────────► AWS Management Console & AWS CloudShell          │
│  2. Terminal ───────► AWS CLI v2 (Command-line scripts, automation)    │
│  3. Code SDKs ──────► Boto3 (Python), AWS SDK v3 (JS/TS), Go, Java     │
│  4. IaC Declarative ► Terraform, AWS CloudFormation, AWS CDK           │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ Every interface signs requests with
                                    ▼ AWS Signature Version 4 (SigV4) over HTTPS
┌────────────────────────────────────────────────────────────────────────┐
│                      AWS REGIONAL API ENDPOINTS                        │
│      (e.g., ec2.us-east-1.amazonaws.com, s3.eu-west-1.amazonaws.com)   │
└────────────────────────────────────────────────────────────────────────┘
```

| Interface | Best Use Case | Authentication Method | Reproducibility | Learning Curve |
| :--- | :--- | :--- | :--- | :--- |
| **AWS Management Console** | Discovery, visual debugging, billing dashboards, initial account setup | Username/Password + MFA or IAM Identity Center (SSO) | Low (manual ClickOps — prone to drift) | Low |
| **AWS CloudShell** | Quick browser-based CLI operations with zero local installation | Automatically inherits your active Console session credentials | Medium | Low |
| **AWS CLI v2** | Shell scripts, CI/CD utility commands, querying live resources (`--query`) | SSO (`aws sso login`), IAM Role, or Access Keys | Medium–High | Medium |
| **AWS SDKs (Boto3, Go, JS)** | Application runtime integration (uploading to S3, reading DynamoDB) | IAM Role (EC2/ECS/Lambda), SSO, or Environment Credentials | High (compiled/tested code) | Medium |
| **IaC (Terraform / CloudFormation / CDK)** | Production infrastructure provisioning, GitOps, multi-environment parity | OIDC Federation (GitHub Actions), IAM Role, or SSO | **Highest** (version-controlled, idempotent) | Medium–High |

---

## 🌐 3. AWS Management Console & AWS CloudShell Walkthrough

### Navigating the AWS Management Console
1. **Unified Search Bar (`Alt+S`):** Search services (`EC2`, `IAM`, `VPC`), features (`Security Groups`), documentation, and Marketplace directly.
2. **Global vs. Regional Services Selector (Top-Right):**
   - **Global Services:** IAM, Route 53, CloudFront, WAF (Global), AWS Organizations — the region dropdown displays **Global**.
   - **Regional Services:** EC2, VPC, RDS, S3 (buckets live in a specific region even though the S3 console shows a global bucket list), Lambda, DynamoDB.
   - **Golden Rule:** Always verify your selected Region (`us-east-1`, `ap-south-1`, `eu-central-1`) before launching resources; orphaned resources in an unintended region are the #1 cause of unexpected student bills.
3. **AWS Resource Groups & Tag Editor:** Use **Tag Editor** to discover all resources across **all AWS Regions** in a single query.

### AWS CloudShell (Built-in Browser Linux Terminal)
Click the **`>_` CloudShell icon** in the top navigation bar of the AWS Console to launch a free, pre-authenticated Amazon Linux 2023 micro-environment:
- **Pre-installed tools:** `aws` CLI v2, `python3`, `git`, `jq`, `bash`, `powershell`, `ecs-cli`, `sam`, `docker` (in supported regions).
- **Persistent storage:** **1 GB** of free persistent storage in `$HOME` per AWS Region (persisted across sessions; deleted after 120 days of inactivity).
- **Zero credential setup:** Automatically inherits the exact IAM permissions of your logged-in Console session—no access keys stored on disk!

---

## ⌨️ 4. AWS CLI v2 Installation & Modern Configuration (`aws configure sso`)

### Installing AWS CLI v2
Always install **AWS CLI v2** (CLI v1 is legacy Python-packaged and lacks native SSO, wizards, and auto-prompt).

```bash
# Linux (x86_64)
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
unzip awscliv2.zip
sudo ./aws/install
aws --version

# macOS (Homebrew)
brew install awscli
aws --version

# Windows (PowerShell with winget)
winget install -e --id Amazon.AWSCLI
aws --version
```

### Option A (Recommended Modern Standard): IAM Identity Center (`aws configure sso`)
Instead of long-lived static `AKIA...` keys sitting in plaintext files, use short-lived SSO tokens:

```bash
# Interactive setup linking your CLI to AWS IAM Identity Center
aws configure sso
# Prompts:
# SSO session name:       acme-sso
# SSO start URL:          https://d-9067abcdef.awsapps.com/start
# SSO region:             us-east-1
# SSO registration scopes: sso:account:access
# (Browser opens → Approve request → Pick AWS Account & Role → Name profile e.g. dev-admin)

# Daily login (opens browser, caches short-lived token in ~/.aws/sso/cache)
aws sso login --profile dev-admin

# Verify active identity
aws sts get-caller-identity --profile dev-admin
```

### Option B (Legacy / Sandbox Only): Static IAM Access Keys (`aws configure`)
```bash
aws configure --profile sandbox
# AWS Access Key ID:     AKIA...
# AWS Secret Access Key: ********
# Default region name:   us-east-1
# Default output format: json

# Inspect generated config files (NEVER commit these to Git!)
cat ~/.aws/config
# [profile sandbox]
# region = us-east-1
# output = json
```

### Essential AWS CLI v2 Power Flags
```bash
# Filter JSON output server/client-side with JMESPath (--query)
aws ec2 describe-instances \
  --query 'Reservations[*].Instances[*].[InstanceId,State.Name,InstanceType,PrivateIpAddress]' \
  --output table

# Dry-run without creating resources (verifies IAM permissions safely)
aws ec2 run-instances --image-id ami-0abcdef1234567890 --instance-type t3.micro --dry-run

# Interactive auto-completion prompt built into CLI v2
aws --cli-auto-prompt
```

---

## ⚙️ 5. AWS CLI v2 & SDK Credential Precedence Order

When you run an AWS CLI command or execute Boto3/Terraform code, AWS searches for credentials in this **strict top-to-bottom precedence order** (first match wins):

```text
Priority 1 (Highest) ──► Command-line options (--profile, --region)
Priority 2           ──► Environment variables (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN)
Priority 3           ──► CLI shared credentials file (~/.aws/credentials)
Priority 4           ──► AWS IAM Identity Center / SSO cached token (~/.aws/sso/cache) via ~/.aws/config
Priority 5           ──► AWS shared config file (~/.aws/config) & credential_process
Priority 6           ──► Container credentials (ECS Task Role via AWS_CONTAINER_CREDENTIALS_RELATIVE_URI / EKS IRSA)
Priority 7 (Lowest)  ──► EC2 Instance Metadata Service (IMDSv2 at http://169.254.169.254) IAM Instance Profile
```

> **Security Pitfall:** If you accidentally export `AWS_ACCESS_KEY_ID` in your terminal shell (`Priority 2`), it will silently override your `--profile` or EC2 IAM Role (`Priority 7`). Always inspect `env | grep AWS` and confirm with `aws sts get-caller-identity` before running destructive commands!

---

## 💻 6. AWS SDKs (Python Boto3) & Infrastructure as Code (IaC)

### Production Python Boto3 SDK Script
```python
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

# Configure automatic adaptive retries for API throttling resilience
boto_config = Config(
    region_name="us-east-1",
    retries={"max_attempts": 5, "mode": "adaptive"},
)

# Boto3 automatically resolves credentials using the precedence chain
session = boto3.Session(profile_name="dev-admin")
sts_client = session.client("sts", config=boto_config)
s3_client = session.client("s3", config=boto_config)

try:
    identity = sts_client.get_caller_identity()
    print(f"Authenticated ARN: {identity['Arn']} (Account: {identity['Account']})")

    response = s3_client.list_buckets()
    print("Accessible Buckets:")
    for bucket in response["Buckets"]:
        print(f" • {bucket['Name']} (Created: {bucket['CreationDate'].date()})")
except ClientError as e:
    error_code = e.response["Error"]["Code"]
    print(f"AWS API Error [{error_code}]: {e.response['Error']['Message']}")
```

### Infrastructure as Code (IaC) Comparison on AWS

| Feature | Terraform (HashiCorp / OpenTofu) | AWS CloudFormation | AWS CDK (Cloud Development Kit) |
| :--- | :--- | :--- | :--- |
| **Language** | HCL (Declarative DSL) | YAML / JSON | TypeScript, Python, Java, C#, Go |
| **Cloud Scope** | **Multi-Cloud** (AWS, Azure, GCP, SaaS) | AWS-only | AWS-only (compiles to CloudFormation) |
| **State Management** | State file (`terraform.tfstate` in S3 + Locking) | Managed natively by AWS Stacks | Managed by CloudFormation Stacks |
| **Drift Detection** | `terraform plan` (shows exact diff live) | Stack Drift Detection API | `cdk diff` |
| **Industry Adoption** | **#1 DevOps Standard** across enterprises | Native AWS baseline & Service Catalog | Rapidly growing among app developers |

#### Minimal Terraform Foundation Example (AWS Budget + S3 Tagging)
```hcl
terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = "us-east-1"
  default_tags {
    tags = {
      ManagedBy   = "Terraform"
      Environment = "sandbox"
      CostCenter  = "platform-engineering"
    }
  }
}

resource "aws_budgets_budget" "monthly_guardrail" {
  name         = "monthly-sandbox-limit"
  budget_type  = "COST"
  limit_amount = "10"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = ["cloud-alerts@example.com"]
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - Capex vs Opex and Cloud Economics](./05-Capex-vs-Opex-and-Cloud-Economics.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
