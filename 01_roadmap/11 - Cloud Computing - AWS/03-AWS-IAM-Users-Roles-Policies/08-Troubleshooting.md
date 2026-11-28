# 08 - Troubleshooting AWS IAM AccessDenied, PassRole & Policy Errors

> **Focus:** Systematic debugging of `AccessDenied` across Identity Policies, Resource Policies, SCPs, Permissions Boundaries, `iam:PassRole`, KMS Key Policies, STS Session Chaining, and S3 ARN mismatches.

---

## 🩺 1. Top 7 Real-World IAM Errors & Surgical Fixes

### 1. "User Has `AdministratorAccess` Yet Still Gets `AccessDenied`"
- **Symptom:** Even an account admin gets `AccessDeniedException` on EC2, S3, or KMS operations.
- **Root Cause (Check in This Exact Order):**
  1. **AWS Organizations SCP Explicit Deny** (or missing Allow in a deny-list/allow-list OU).
  2. **IAM Permissions Boundary** attached to the user/role capping effective permissions.
  3. **Resource-Based Policy Explicit Deny** (e.g., S3 Bucket Policy denying everyone except a VPC Endpoint or `aws:SecureTransport=false`).
  4. **KMS Key Policy** missing `"Principal": {"AWS": "arn:aws:iam::ACCOUNT:root"}` — KMS keys ignore IAM policies unless the key policy delegates trust to the account!
  5. **STS Session Policy** restricting the current assumed role session.
- **Fix:** Check the exact denial message—AWS now distinguishes **explicit deny** vs **implicit deny** in newer error responses (`with an explicit deny in a service control policy` vs `no identity-based policy allows...`).

### 2. Missing `iam:PassRole` When Launching EC2, Lambda, or ECS Tasks
- **Symptom:** Developer runs `aws ec2 run-instances --iam-instance-profile Name=AppRole` or deploys a Lambda function and receives: `User is not authorized to perform: iam:PassRole on resource: arn:aws:iam::123456789012:role/AppRole`.
- **Root Cause:** Passing an IAM Role to an AWS service requires explicit `iam:PassRole` permission on the target role ARN (otherwise a low-privilege developer could attach an Admin role to an EC2 instance and SSH in to escalate privileges!).
- **Fix:** Add a tightly scoped `iam:PassRole` statement restricted by `iam:PassedToService`:
  ```json
  {
    "Effect": "Allow",
    "Action": "iam:PassRole",
    "Resource": "arn:aws:iam::123456789012:role/app-*",
    "Condition": {
      "StringEquals": {
        "iam:PassedToService": ["ec2.amazonaws.com", "lambda.amazonaws.com"]
      }
    }
  }
  ```

### 3. The Famous S3 ARN Mismatch (`ListBucket` vs. `GetObject`)
- **Symptom:** `aws s3 ls s3://my-bucket/` fails with `AccessDenied`, or `aws s3 cp` fails even though `s3:GetObject` and `s3:ListBucket` are both listed in the policy!
- **Root Cause:**
  - `s3:ListBucket` is a **Bucket-level** action → requires `"Resource": "arn:aws:s3:::my-bucket"` (NO `/*`).
  - `s3:GetObject` / `s3:PutObject` are **Object-level** actions → require `"Resource": "arn:aws:s3:::my-bucket/*"` (WITH `/*`).
- **Fix:** Include **both** the bucket ARN and the `/*` object ARN (or separate them into two clean statements).

### 4. `AccessDenied` on Encrypted S3 Objects (`SSE-KMS`)
- **Symptom:** A role has `s3:GetObject` on the bucket and can download AES-256 (`SSE-S3`) files, but gets `AccessDenied` on KMS-encrypted files.
- **Root Cause:** Reading/writing an `SSE-KMS` object requires **BOTH** S3 permissions AND KMS cryptographic permissions (`kms:Decrypt` for reads; `kms:GenerateDataKey` + `kms:Encrypt` for writes) on the exact Customer Managed Key (CMK), granted in both the IAM Policy and the KMS Key Policy (especially cross-account!).

### 5. `sts:AssumeRole` Fails With `is not authorized to perform: sts:AssumeRole`
- **Symptom:** Calling `aws sts assume-role --role-arn ...` fails immediately.
- **Root Cause (Check Both Sides of the Handshake):**
  1. **Caller Identity Policy** lacks `sts:AssumeRole` on the target Role ARN.
  2. **Target Role Trust Policy** does not list the caller's Account/Role ARN, OR requires a missing condition (`sts:ExternalId` or `aws:MultiFactorAuthPresent`).
  3. **Role Chaining Duration Trap:** Chaining Role A → Role B strictly caps `--duration-seconds` at **3,600 seconds (1 hour)** even if the target role's max duration is 12 hours!

### 6. Eventual Consistency Delay After Creating a New IAM Role
- **Symptom:** Automated Terraform or Bash scripts create an IAM Role and immediately launch a Lambda/ECS task 1 second later, failing with `The role defined for the function cannot be assumed by Lambda`.
- **Root Cause:** IAM is a **global replicated service**; newly created roles/policies take **5–15 seconds** to propagate across all regional AWS endpoints.
- **Fix:** Add explicit retry/backoff or a short wait (`time_sleep` in Terraform or `aws iam wait role-exists`) before invoking dependent services.

### 7. Cross-Account S3 Copy Succeeds, But Destination Account Cannot Read the Object!
- **Symptom:** Account A uploads an object to Account B's S3 bucket; Account B's administrators get `AccessDenied` reading the file in their own bucket.
- **Root Cause:** Legacy S3 Bucket Ownership setting (`ObjectWriter`) leaves object ownership with uploader Account A.
- **Fix:** Set **S3 Object Ownership → Bucket owner enforced** (disables ACLs completely—AWS default since April 2023) so the bucket owner automatically owns 100% of uploaded objects.

---

## 🔍 2. IAM Debugging Toolkit & Commands

```bash
# 1. Decode encrypted EC2/IAM authorization failure messages
aws sts decode-authorization-message --encoded-message "<encoded-blob>" \
  --query DecodedMessage --output text | jq .

# 2. Simulate permissions safely before deploying changes
aws iam simulate-principal-policy \
  --policy-source-arn arn:aws:iam::123456789012:role/MyAppRole \
  --action-names s3:GetObject kms:Decrypt \
  --resource-arns arn:aws:s3:::prod-bucket/file.csv

# 3. Inspect CloudTrail LookupEvents for the exact AccessDenied API call & errorCode
aws cloudtrail lookup-events \
  --lookup-attributes AttributeKey=Username,AttributeValue=dev-alice \
  --max-results 10 \
  --query "Events[].CloudTrailEvent" --output text | jq '. | {eventName, errorCode, errorMessage}'
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
