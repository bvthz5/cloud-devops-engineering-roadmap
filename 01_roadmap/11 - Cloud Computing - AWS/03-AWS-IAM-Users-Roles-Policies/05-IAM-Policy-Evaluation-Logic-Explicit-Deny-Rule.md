# 05 - IAM Policy Evaluation Logic & The Explicit Deny Rule

> **Focus:** AWS authorization decision engine, implicit vs. explicit deny, multi-layer intersection logic (SCPs, Resource Policies, Permissions Boundaries, Session Policies, Identity Policies), Same-Account vs. Cross-Account evaluation rules, and testing with the IAM Policy Simulator.

---

## 🚦 1. The Golden Rule of IAM Policy Evaluation

```text
Default State: IMPLICIT DENY (All requests start denied)
      │
      ▼
Is there an EXPLICIT DENY in ANY applicable policy?
  (SCP, RCP, Resource Policy, Boundary, Session, Identity, VPCE)
      ├── YES ──► 🛑 ACCESS DENIED (Overrides Everything Immediately!)
      │
      NO
      ▼
Does EVERY applicable ceiling allow it (SCP + Boundary + Session Policy)?
      ├── NO  ──► 🛑 ACCESS DENIED (Implicit Deny at Guardrail Layer)
      │
      YES
      ▼
Is there an EXPLICIT ALLOW in Identity Policy OR Same-Account Resource Policy?
      ├── YES ──► ✅ ACCESS GRANTED
      │
      NO
      ▼
🛑 ACCESS DENIED (Implicit Default Deny)
```

> ⚠️ **The Golden Security Rule:** **An Explicit Deny ALWAYS trumps an Explicit Allow.** If a user has 10 policies granting `AdministratorAccess`, but 1 policy anywhere in the evaluation chain states `Effect: Deny` on `s3:DeleteObject`, that user can **never** delete an S3 object.

---

## 📊 2. Multi-Layer Intersection Logic (Effective Permissions Math)

Guardrail policies (**SCPs**, **Permissions Boundaries**, **Session Policies**) **NEVER grant permissions on their own**—they act as logical **AND (intersection)** ceilings limiting the maximum permissions an identity policy can grant:

```text
Effective Permissions = (Identity Policy) ∩ (Permissions Boundary) ∩ (Organizations SCP) ∩ (Session Policy) − (Any Explicit Deny)
```

### Concrete Example: Why Permissions Boundaries Prevent Privilege Escalation
Suppose you want a Platform Developer (`dev-lead`) to create IAM Roles for their own Lambda functions, **without** being able to create an `AdministratorAccess` role and assume it themselves:
1. Attach an Identity Policy allowing `iam:CreateRole`, **ONLY** with condition `"StringEquals": {"iam:PermissionsBoundary": "arn:aws:iam::123456789012:policy/AppRoleCeiling"}`.
2. `AppRoleCeiling` allows only `s3:*`, `dynamodb:*`, and `logs:*` (NO `iam:*`).
3. Even if `dev-lead` creates a new role and attaches `AdministratorAccess` to it, the **intersection** of `AdministratorAccess` ∩ `AppRoleCeiling` limits the new role strictly to S3, DynamoDB, and CloudWatch Logs!

---

## 🔀 3. Critical Exam Nuance: Same-Account vs. Cross-Account Evaluation

This distinction trips up 80% of engineers in AWS Solutions Architect & Security exams:

| Access Scenario | Identity-Based Policy | Resource-Based Policy (e.g., S3 / KMS) | Final Result | Why? |
| :--- | :---: | :---: | :---: | :--- |
| **Same Account** (User A → Bucket in Account A) | No Allow | **Explicit Allow** | ✅ **ALLOWED** *(for S3/SQS/SNS/KMS; unless Explicit Deny)* | Within the same account, **either** an Identity Allow **OR** a Resource Policy Allow grants access (OR logic, provided SCP/Boundary allows). |
| **Same Account** (User A → KMS Key in Account A) | Explicit Allow (`kms:*`) | Missing Account Root Trust | ❌ **DENIED** | **KMS Exception!** KMS requires the KMS Key Policy to explicitly trust the account root (`arn:aws:iam::ACCOUNT:root`) before IAM Identity Policies take effect. |
| **Cross-Account** (User A → Bucket in Account B) | **Explicit Allow** | **Explicit Allow** | ✅ **ALLOWED** | Cross-account direct access strictly requires **BOTH** the caller's Identity Policy AND the target's Resource Policy to explicitly Allow (AND logic)! |
| **Cross-Account** (User A → Bucket in Account B) | Explicit Allow | No Allow | ❌ **DENIED** | Account A cannot unilaterally grant itself access to Account B's resources. |
| **Cross-Account** (User A → Bucket in Account B) | No Allow | Explicit Allow | ❌ **DENIED** | Account B cannot unilaterally bypass Account A's least-privilege restrictions on User A. |

---

## 📜 4. Production Guardrail Policy: Enforcing MFA for All Actions

This pattern uses `Effect: Deny` + `NotAction` + `BoolIfExists` so users without MFA can **only** register/enable their own MFA device and are blocked from everything else:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DenyAllActionsExceptSelfServiceMFAWhenMFAMissing",
      "Effect": "Deny",
      "NotAction": [
        "iam:CreateVirtualMFADevice",
        "iam:EnableMFADevice",
        "iam:GetUser",
        "iam:ListMFADevices",
        "iam:ListVirtualMFADevices",
        "iam:ResyncMFADevice",
        "sts:GetSessionToken"
      ],
      "Resource": "*",
      "Condition": {
        "BoolIfExists": {
          "aws:MultiFactorAuthPresent": "false"
        }
      }
    }
  ]
}
```

---

## 🧪 5. Testing Evaluation Safely: AWS IAM Policy Simulator

Never test policy changes blindly in production! Use the **IAM Policy Simulator** in Console (`https://policysim.aws.amazon.com/`) or via AWS CLI v2 to simulate any API call without touching real resources:

```bash
# Dry-run simulate whether dev-alice can delete objects in a specific bucket
aws iam simulate-principal-policy \
  --policy-source-arn arn:aws:iam::123456789012:user/engineering/dev-alice \
  --action-names s3:GetObject s3:DeleteObject \
  --resource-arns arn:aws:s3:::acme-prod-data/report.pdf \
  --context-entries ContextKeyName=aws:MultiFactorAuthPresent,ContextKeyValues=false,ContextKeyType=boolean \
  --query "EvaluationResults[].{Action:EvalActionName,Decision:EvalDecision,MatchedStatements:MatchedStatements[].SourcePolicyId}" \
  --output table
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - IAM Policies JSON Structure Identity vs Resource](./04-IAM-Policies-JSON-Structure-Identity-vs-Resource.md) | [Index](../../../README.md) | [06 - AWS IAM Identity Center Single Sign On SSO →](./06-AWS-IAM-Identity-Center-Single-Sign-On-SSO.md) |
