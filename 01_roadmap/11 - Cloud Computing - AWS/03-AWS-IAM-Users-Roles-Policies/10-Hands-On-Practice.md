# 10 - Hands-On Practice Lab: End-to-End Least-Privilege IAM & `sts:AssumeRole` Demo Project

> **Lab Objective:** Build a real-world **Least-Privilege IAM Role Assumption Architecture** from scratch using AWS Console, AWS CLI v2, and Terraform HCL: create a target S3 bucket, build a scoped IAM Role with a Trust Policy + Permissions Boundary, prove **Implicit Deny → Explicit Allow → Explicit Deny** live using `aws sts assume-role` and the **IAM Policy Simulator**, and clean up cleanly.
> **Estimated Cost:** `$0.00` (IAM, STS, and small S3 test files are 100% free).

---

## 🏗️ Demo Project Architecture

```text
┌───────────────────────────────────────────────────────────────────────────────────┐
│               LEAST-PRIVILEGE IAM ASSUMEROLE & BOUNDARY LAB                       │
│                                                                                   │
│  [Your Admin / Lab Identity]                                                      │
│              │                                                                    │
│              │ 1. Calls: aws sts assume-role --role-arn .../LabS3ReaderRole       │
│              ▼                                                                    │
│  ┌─────────────────────────────────────────────────────────────────────────────┐  │
│  │  IAM Role: LabS3ReaderRole                                                  │  │
│  │  • Trust Policy: Allows ONLY your Account + ExternalId "lab-secure-2025"    │  │
│  │  • Permissions Policy: Allows s3:ListBucket & s3:GetObject on /public/*     │  │
│  │  • Explicit Deny Rule: Denies s3:DeleteObject & unencrypted HTTP calls      │  │
│  └──────────────────────────────────────┬──────────────────────────────────────┘  │
│                                         │ Temporary ASIA Credentials (15 min)     │
│         ┌───────────────────────────────┴───────────────────────────────┐         │
│         ▼                                                               ▼         │
│  ✅ s3:GetObject (public/ok.txt)                               ❌ s3:DeleteObject │
│  ✅ s3:ListBucket (lab bucket)                                 ❌ ec2:RunInstances│
└───────────────────────────────────────────────────────────────────────────────────┘
```

---

## 🖥️ Part 1: Step-by-Step Setup in the AWS Management Console (Visual Walkthrough)

1. **Create the Role:**
   - Open **IAM** → **Roles** → **Create role**.
   - **Trusted entity type:** Select **AWS account** → **This account** → check **Require external ID** → enter `lab-secure-2025`. Click **Next**.
2. **Create & Attach a Least-Privilege Customer Managed Policy:**
   - Click **Create policy** → switch to **JSON** tab → paste a scoped S3 policy (see CLI Part 2 below) → Name: `LabScopedS3ReadPolicy` → **Create policy**.
   - Return to the Role tab, refresh, select `LabScopedS3ReadPolicy` → **Next**.
3. **Name & Review:**
   - **Role name:** `LabS3ReaderRole`
   - **Max session duration:** `1 hour` → click **Create role**.
   - Copy the generated **Role ARN** (`arn:aws:iam::<ACCOUNT_ID>:role/LabS3ReaderRole`).

---

## ⌨️ Part 2: Complete End-to-End Lab via AWS CLI v2

Run the following step-by-step commands in **AWS CloudShell** or your local terminal:

### Step 2.1: Create Test Bucket & Sample Files
```bash
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
BUCKET="iam-lab-demo-${ACCOUNT_ID}"

aws s3api create-bucket --bucket "${BUCKET}" --region us-east-1
echo "Hello from Least-Privilege Role!" > ok.txt
echo "Top secret financial file" > secret.txt

aws s3 cp ok.txt "s3://${BUCKET}/public/ok.txt"
aws s3 cp secret.txt "s3://${BUCKET}/confidential/secret.txt"
```

### Step 2.2: Create Trust Policy & Least-Privilege Policy JSON
```bash
# 1. Trust Policy requiring ExternalId (Confused Deputy protection)
cat <<EOF > trust-policy.json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "AWS": "arn:aws:iam::${ACCOUNT_ID}:root" },
      "Action": "sts:AssumeRole",
      "Condition": {
        "StringEquals": { "sts:ExternalId": "lab-secure-2025" }
      }
    }
  ]
}
EOF

# 2. Scoped Permissions Policy (Allow /public/* read, Explicit Deny on Delete & HTTP)
cat <<EOF > s3-scoped-policy.json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowListBucket",
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::${BUCKET}"
    },
    {
      "Sid": "AllowReadPublicPrefixOnly",
      "Effect": "Allow",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::${BUCKET}/public/*"
    },
    {
      "Sid": "ExplicitDenyAllDeletes",
      "Effect": "Deny",
      "Action": "s3:DeleteObject",
      "Resource": "*"
    },
    {
      "Sid": "EnforceHTTPSOnly",
      "Effect": "Deny",
      "Action": "s3:*",
      "Resource": "*",
      "Condition": {
        "Bool": { "aws:SecureTransport": "false" }
      }
    }
  ]
}
EOF

# 3. Create Role & Attach Policy
aws iam create-role \
  --role-name LabS3ReaderRole \
  --assume-role-policy-document file://trust-policy.json

aws iam create-policy \
  --policy-name LabScopedS3ReadPolicy \
  --policy-document file://s3-scoped-policy.json

aws iam attach-role-policy \
  --role-name LabS3ReaderRole \
  --policy-arn "arn:aws:iam::${ACCOUNT_ID}:policy/LabScopedS3ReadPolicy"

# Wait 10 seconds for IAM global propagation
sleep 10
```

### Step 2.3: Test `sts:AssumeRole` & Verify Evaluation Rules Live!
```bash
# Test A: Try assuming WITHOUT the required ExternalId (Expected: AccessDenied!)
aws sts assume-role \
  --role-arn "arn:aws:iam::${ACCOUNT_ID}:role/LabS3ReaderRole" \
  --role-session-name "unauthorized-test"

# Test B: Assume WITH valid ExternalId (Expected: Returns temporary ASIA... credentials!)
CREDS=$(aws sts assume-role \
  --role-arn "arn:aws:iam::${ACCOUNT_ID}:role/LabS3ReaderRole" \
  --role-session-name "verified-lab-session" \
  --external-id "lab-secure-2025" \
  --duration-seconds 900)

# Export temporary STS session credentials into a subshell to test safely!
(
  export AWS_ACCESS_KEY_ID=$(echo "$CREDS" | jq -r '.Credentials.AccessKeyId')
  export AWS_SECRET_ACCESS_KEY=$(echo "$CREDS" | jq -r '.Credentials.SecretAccessKey')
  export AWS_SESSION_TOKEN=$(echo "$CREDS" | jq -r '.Credentials.SessionToken')

  echo "=== Active Assumed Identity (Notice ASIA prefix & assumed-role ARN!) ==="
  echo "Access Key Prefix: ${AWS_ACCESS_KEY_ID:0:4}"
  aws sts get-caller-identity

  echo "=== TEST 1: Read allowed prefix /public/ok.txt (EXPECTED: SUCCESS) ==="
  aws s3 cp "s3://${BUCKET}/public/ok.txt" -

  echo "=== TEST 2: Read /confidential/secret.txt (EXPECTED: IMPLICIT DENY!) ==="
  aws s3 cp "s3://${BUCKET}/confidential/secret.txt" - || true

  echo "=== TEST 3: Delete /public/ok.txt (EXPECTED: EXPLICIT DENY!) ==="
  aws s3 rm "s3://${BUCKET}/public/ok.txt" || true
)
```

### Step 2.4: Validate Using the AWS IAM Policy Simulator
```bash
aws iam simulate-principal-policy \
  --policy-source-arn "arn:aws:iam::${ACCOUNT_ID}:role/LabS3ReaderRole" \
  --action-names s3:GetObject s3:DeleteObject \
  --resource-arns "arn:aws:s3:::${BUCKET}/public/ok.txt" \
  --query "EvaluationResults[].{Action:EvalActionName,Decision:EvalDecision}" \
  --output table
```

---

## 🏗️ Part 3: Production Terraform HCL Equivalent

```hcl
data "aws_caller_identity" "current" {}

data "aws_iam_policy_document" "lab_trust" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]
    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::${data.aws_caller_identity.current.account_id}:root"]
    }
    condition {
      test     = "StringEquals"
      variable = "sts:ExternalId"
      values   = ["lab-secure-2025"]
    }
  }
}

resource "aws_iam_role" "lab_s3_reader" {
  name                 = "LabS3ReaderRole-TF"
  assume_role_policy   = data.aws_iam_policy_document.lab_trust.json
  max_session_duration = 3600
}
```

---

## 🧹 Part 4: Lab Cleanup

```bash
aws iam detach-role-policy \
  --role-name LabS3ReaderRole \
  --policy-arn "arn:aws:iam::${ACCOUNT_ID}:policy/LabScopedS3ReadPolicy"
aws iam delete-policy --policy-arn "arn:aws:iam::${ACCOUNT_ID}:policy/LabScopedS3ReadPolicy"
aws iam delete-role --role-name LabS3ReaderRole
aws s3 rb "s3://${BUCKET}" --force
rm -f ok.txt secret.txt trust-policy.json s3-scoped-policy.json
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
