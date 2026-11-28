# 10 - Hands-On Practice Lab: AWS Account Foundation, CLI v2, CloudShell & First S3/IAM Demo Project

> **Lab Objective:** Complete a real-world **Day-0 AWS Foundation Setup** (Root MFA + Zero-Spend Budget + Admin Identity), configure **AWS CLI v2** and **AWS CloudShell**, deploy your first **versioned, encrypted S3 artifact bucket + least-privilege IAM policy** via Console, CLI, and Terraform, and verify full cost cleanup.
> **Estimated Cost:** `$0.00` (100% AWS Free Tier eligible; cleanup steps included at the end).

---

## 🏗️ Lab Architecture Overview

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                     MODULE 01 FOUNDATION DEMO PROJECT                        │
│                                                                              │
│  [1. Account Hardening]  ──► Root MFA + Account Alias + $5 Monthly Budget    │
│           │                                                                  │
│           ▼                                                                  │
│  [2. Identity & CLI]     ──► Admin IAM Identity + AWS CLI v2 + CloudShell    │
│           │                                                                  │
│           ▼                                                                  │
│  [3. First Cloud Stack]  ──► Private S3 Bucket (AES-256 + Versioning + BPA)  │
│                          ──► Scoped IAM Read-Only Policy for that Bucket     │
│           │                                                                  │
│           ▼                                                                  │
│  [4. Cost Modeling]      ──► AWS Pricing Calculator TCO Export               │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 🧪 Part 1: Day-0 AWS Account Hardening (AWS Management Console)

### Step 1.1: Enable Root MFA & Account Alias
1. Sign in to the AWS Console as **Root User**.
2. Top-right Account Menu → **Security credentials** → **Assign MFA device**.
3. Select **Authenticator app**, scan the QR code with Authy / Google Authenticator, enter two consecutive codes, and save.
4. Search **IAM** → right sidebar **AWS Account** → click **Create** next to **Account Alias** → enter `<yourname>-cloud-lab` (must be globally unique).

### Step 1.2: Configure a Zero-Spend & `$5` Safety Budget
1. Search **Billing and Cost Management** → left menu **Billing preferences**.
   - Check **Receive AWS Free Tier alerts** → enter your email → **Save preferences**.
   - Check **Receive CloudWatch billing alerts** → **Save preferences**.
2. Left menu **Budgets** → **Create budget**:
   - **Budget setup:** `Use a template (simplified)`
   - **Template:** `Zero spend budget`
   - **Budget name:** `Day0-Zero-Spend-Alert`
   - **Email recipients:** `<your-email>` → click **Create budget**.
3. Repeat to create a **Monthly cost budget** of `$5.00` so you are notified before any unexpected charge escalates.

---

## 🧪 Part 2: AWS CloudShell & AWS CLI v2 Verification

### Step 2.1: Test Pre-Authenticated AWS CloudShell (Zero Local Setup)
1. Click the **`>_` CloudShell icon** in the top bar of the AWS Console (ensure Region is set to `us-east-1`).
2. Run your first identity and region audit commands inside CloudShell:
   ```bash
   # Verify active account, user/role ARN, and CLI version
   aws --version
   aws sts get-caller-identity

   # List all currently enabled AWS Regions for your account
   aws ec2 describe-regions \
     --query 'Regions[].[RegionName,Endpoint]' \
     --output table
   ```

### Step 2.2: Configure AWS CLI v2 Locally with Named Profiles
> **Best Practice:** Use `aws configure sso` if you enabled IAM Identity Center, or a scoped non-root IAM user profile for sandbox labs.

```bash
# Option A (Preferred): Configure IAM Identity Center SSO profile
aws configure sso --profile cloud-lab
aws sso login --profile cloud-lab

# Option B (Sandbox IAM User): Configure named profile
aws configure --profile cloud-lab
# AWS Access Key ID:     <YOUR_IAM_USER_ACCESS_KEY>
# AWS Secret Access Key: <YOUR_IAM_USER_SECRET_KEY>
# Default region name:   us-east-1
# Default output format: json

# Verify profile resolution & active credential source
aws configure list --profile cloud-lab
aws sts get-caller-identity --profile cloud-lab
```

---

## 🧪 Part 3: End-to-End Demo Project — Hardened S3 Bucket + Scoped IAM Policy

Let's deploy a secure, production-style S3 bucket (Private, Block Public Access ON, Versioning ON, AES-256 Encryption ON) and upload a test manifest, then create a least-privilege IAM policy allowing read access **only** to that bucket.

### Step 3.1: Execute via AWS CLI v2
```bash
# Generate a globally unique bucket name using your AWS Account ID
ACCOUNT_ID=$(aws sts get-caller-identity --profile cloud-lab --query Account --output text)
BUCKET_NAME="foundation-lab-${ACCOUNT_ID}-us-east-1"
echo "Target Bucket: ${BUCKET_NAME}"

# 1. Create the S3 bucket in us-east-1
aws s3api create-bucket \
  --bucket "${BUCKET_NAME}" \
  --region us-east-1 \
  --profile cloud-lab

# 2. Enforce Block Public Access (4 flags ON)
aws s3api put-public-access-block \
  --bucket "${BUCKET_NAME}" \
  --public-access-block-configuration \
    "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true" \
  --profile cloud-lab

# 3. Enable S3 Bucket Versioning
aws s3api put-bucket-versioning \
  --bucket "${BUCKET_NAME}" \
  --versioning-configuration Status=Enabled \
  --profile cloud-lab

# 4. Upload a versioned test file (v1, then v2)
echo '{"env":"sandbox","version":1}' > app-config.json
aws s3 cp app-config.json "s3://${BUCKET_NAME}/configs/app-config.json" --profile cloud-lab

echo '{"env":"sandbox","version":2}' > app-config.json
aws s3 cp app-config.json "s3://${BUCKET_NAME}/configs/app-config.json" --profile cloud-lab

# 5. Verify both object versions exist in S3
aws s3api list-object-versions \
  --bucket "${BUCKET_NAME}" \
  --query 'Versions[].[Key,VersionId,IsLatest,Size]' \
  --output table \
  --profile cloud-lab
```

### Step 3.2: Create a Scoped Least-Privilege IAM Policy for This Bucket
```bash
cat <<EOF > s3-readonly-policy.json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowListSpecificBucket",
      "Effect": "Allow",
      "Action": ["s3:ListBucket", "s3:GetBucketLocation"],
      "Resource": "arn:aws:s3:::${BUCKET_NAME}"
    },
    {
      "Sid": "AllowReadConfigsPrefixOnly",
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:GetObjectVersion"],
      "Resource": "arn:aws:s3:::${BUCKET_NAME}/configs/*"
    }
  ]
}
EOF

aws iam create-policy \
  --policy-name "FoundationLabS3ConfigReadOnly" \
  --policy-document file://s3-readonly-policy.json \
  --profile cloud-lab
```

### Step 3.3: Equivalent Terraform HCL (Infrastructure as Code Comparison)
Notice how clean and repeatable the exact same stack becomes in `main.tf`:
```hcl
resource "aws_s3_bucket" "foundation_lab" {
  bucket = "foundation-lab-${data.aws_caller_identity.current.account_id}-tf"
}

resource "aws_s3_bucket_public_access_block" "foundation_lab" {
  bucket                  = aws_s3_bucket.foundation_lab.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "foundation_lab" {
  bucket = aws_s3_bucket.foundation_lab.id
  versioning_configuration {
    status = "Enabled"
  }
}

data "aws_caller_identity" "current" {}
```

---

## 🧪 Part 4: Build a Real-World Cloud TCO Cost Model

1. Open the [AWS Pricing Calculator](https://calculator.aws/) and click **Create estimate**.
2. Add **Amazon EC2** (`us-east-1`):
   - **Quantity:** 2 instances of `m7g.large` (Graviton3 ARM64, 2 vCPU, 8 GiB RAM) vs `m6i.large` (Intel x86).
   - Compare **On-Demand** pricing vs **1-Year Compute Savings Plan** vs **3-Year EC2 Instance Savings Plan**.
3. Add **Amazon RDS for PostgreSQL**: `db.m7g.large` with **Multi-AZ** enabled and `100 GB` `gp3` storage.
4. Click **Export → CSV** and calculate the annual percentage savings between x86 On-Demand and Graviton + 1-Year Savings Plan (typically **40%–52% savings**).

---

## 🧹 Part 5: Mandatory Lab Cleanup (Prevent Any Residual Charges)

Because versioning is enabled, you must delete **all object versions** before deleting the bucket:
```bash
# 1. Remove all object versions & delete markers
aws s3api list-object-versions --bucket "${BUCKET_NAME}" --profile cloud-lab \
  --query '{Objects: Versions[].{Key:Key,VersionId:VersionId}}' > versions.json
aws s3api delete-objects --bucket "${BUCKET_NAME}" --delete file://versions.json --profile cloud-lab

# 2. Delete the empty bucket
aws s3api delete-bucket --bucket "${BUCKET_NAME}" --profile cloud-lab

# 3. Delete the lab IAM policy
aws iam delete-policy \
  --policy-arn "arn:aws:iam::${ACCOUNT_ID}:policy/FoundationLabS3ConfigReadOnly" \
  --profile cloud-lab

# 4. Clean local temp files
rm -f app-config.json s3-readonly-policy.json versions.json
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
