# 04 - IAM Policies: JSON Anatomy, Condition Keys & Policy Types (Identity vs. Resource)

> **Focus:** Complete JSON policy element breakdown (`Version`, `Statement`, `Sid`, `Effect`, `Principal`, `Action`, `Resource`, `Condition`), the 6 AWS Policy Types, AWS Managed vs. Customer Managed vs. Inline policies, Policy Variables, and Attribute-Based Access Control (ABAC).

---

## 📜 1. Complete IAM Policy JSON Anatomy

Every IAM policy is a JSON document containing one or more `Statement` blocks evaluated by AWS's authorization engine:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowScopedS3ReadOnlyOverTLS",
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:GetObjectVersion"
      ],
      "Resource": "arn:aws:s3:::acme-prod-artifacts/${aws:PrincipalTag/Team}/*",
      "Condition": {
        "Bool": {
          "aws:SecureTransport": "true"
        },
        "IpAddress": {
          "aws:SourceIp": ["203.0.113.0/24"]
        }
      }
    }
  ]
}
```

### Element-by-Element Reference

| JSON Element | Required? | Purpose & Critical Syntax Nuances |
| :--- | :---: | :--- |
| **`Version`** | **Yes** | Always use **`"2012-10-17"`** (current policy language specification supporting policy variables). Never use legacy `"2008-10-17"`. |
| **`Statement`** | **Yes** | Array (or single object) containing one or more individual permission rules. |
| **`Sid`** | Optional | Statement ID (alphanumeric label, e.g., `"AllowS3Read"`). Required to be unique within resource policies like S3/SQS. |
| **`Effect`** | **Yes** | Strictly `"Allow"` or `"Deny"`. Remember: an explicit `"Deny"` ALWAYS overrides any `"Allow"`. |
| **`Principal` / `NotPrincipal`** | Resource Policies ONLY | Specifies *who* is granted/denied access (`AWS` account/role ARN, `Service`, or `Federated`). **Forbidden inside Identity-based policies** (because the attached user/role IS implicitly the principal). |
| **`Action` / `NotAction`** | **Yes** | Service prefix + API operation (e.g., `ec2:StartInstances`, `s3:*`). `NotAction` matches everything *except* listed actions (commonly paired with `Effect: Deny` for MFA/Region enforcement). |
| **`Resource` / `NotResource`** | **Yes** | Target AWS ARN(s). Notice S3's famous trap: `s3:ListBucket` applies to the **bucket ARN** (`arn:aws:s3:::my-bucket`), whereas `s3:GetObject` / `PutObject` applies to **object ARNs** (`arn:aws:s3:::my-bucket/*`). |
| **`Condition`** | Optional | Fine-grained contextual guardrails evaluated with **AND** across multiple condition operators/keys, and **OR** across multiple values inside a single key array! |

---

## 🧩 2. The 6 AWS Policy Types Compared

```text
┌───────────────────────────────────────────────────────────────────────────────────────┐
│                         THE 6 AWS IAM POLICY CATEGORIES                               │
│                                                                                       │
│  WHO CAN DO WHAT?                                                                     │
│  1. Identity-Based Policy  ──► Attached to IAM Users, Groups, or Roles (Grants perms) │
│  2. Resource-Based Policy  ──► Attached directly to S3, SQS, SNS, KMS, Lambda, Secrets│
│                                                                                       │
│  MAXIMUM PERMISSION CEILINGS (GUARDRAILS — NEVER GRANT PERMISSIONS ON THEIR OWN!)     │
│  3. Permissions Boundary   ──► Caps max permissions of an IAM User or Role            │
│  4. Organizations SCP      ──► Caps max permissions for ALL identities in an Account  │
│  5. Session Policy         ──► Inline ceiling passed during sts:AssumeRole            │
│  6. VPC Endpoint Policy    ──► Restricts which principals/buckets can traverse a VPCE │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

### Identity-Based vs. Resource-Based Policies (Crucial Distinction!)

| Feature | Identity-Based Policy | Resource-Based Policy |
| :--- | :--- | :--- |
| **Attached To** | IAM User, IAM Group, or IAM Role | Resource directly (S3 Bucket, KMS Key, SQS Queue, SNS Topic, Secrets Manager, Lambda, IAM Role Trust Policy) |
| **Contains `Principal`?** | **No** (implicit from attached identity) | **Yes (Mandatory)** — explicitly lists allowed/denied principals |
| **Cross-Account Behavior** | Caller must **assume an IAM Role** in target account (loses original account permissions while assumed) | Caller keeps their own session & accesses target resource **directly without calling `AssumeRole`** (requires Allow on both sides!) |
| **Anonymous Public Access** | Impossible | Possible via `"Principal": "*"` (e.g., static website S3 bucket) |

### AWS Managed vs. Customer Managed vs. Inline Policies

| Sub-Type | Maintained By | Reusable? | Versioning & Rollback? | Best Use Case |
| :--- | :--- | :---: | :---: | :--- |
| **AWS Managed** | AWS (auto-updated) | Yes | Managed by AWS | Quick job-function baselines (`ReadOnlyAccess`, `SecurityAudit`, `AmazonSSMManagedInstanceCore`). Avoid overly broad ones like `PowerUserAccess` in prod. |
| **Customer Managed** | **Your Team** | **Yes** | **Yes (up to 5 versions)** | **Production Standard** for least-privilege policies shared across roles with Git/Terraform control. |
| **Inline Policy** | **Your Team** | **No** (1:1 embedded) | No | Strictly unique 1-to-1 binding where policy MUST be deleted automatically when the role/user is deleted. |

---

## 🔍 3. Essential Condition Operators & Global Context Keys

### High-Value Global Condition Keys (Know These Cold!)
| Global Condition Key | Example Check | Real-World Security Use Case |
| :--- | :--- | :--- |
| **`aws:SecureTransport`** | `"Bool": {"aws:SecureTransport": "false"}` with `Deny` | Block all unencrypted HTTP calls to S3/SQS; enforce HTTPS/TLS only. |
| **`aws:MultiFactorAuthPresent`** | `"BoolIfExists": {"aws:MultiFactorAuthPresent": "false"}` | Require MFA before deleting databases or accessing production. |
| **`aws:RequestedRegion`** | `"StringNotEquals": {"aws:RequestedRegion": ["us-east-1"]}` | Restrict workloads to approved regions for GDPR/cost governance. |
| **`aws:SourceIp`** | `"NotIpAddress": {"aws:SourceIp": ["198.51.100.0/24"]}` | Allow API calls only from corporate VPN egress IPs. |
| **`aws:SourceVpce` / `aws:SourceVpc`** | `"StringNotEquals": {"aws:SourceVpce": "vpce-0123456"}` | Lock an S3 bucket so ONLY traffic from a specific private VPC Endpoint can access it. |
| **`aws:PrincipalOrgID`** | `"StringEquals": {"aws:PrincipalOrgID": "o-a1b2c3d4e5"}` | Allow resource sharing cleanly across **all** accounts in your AWS Organization without listing 200 account IDs. |
| **`aws:PrincipalTag/<key>` & `aws:ResourceTag/<key>`** | `"StringEquals": {"aws:ResourceTag/Project": "${aws:PrincipalTag/Project}"}` | **ABAC (Attribute-Based Access Control):** Automatically grant engineers access to EC2/S3/Secrets matching their team tag—zero policy edits when teams scale! |

> **Condition Logic Trap (`...IfExists` & `ForAnyValue` / `ForAllValues`):**
> - If a request is made with long-term Access Keys, `aws:MultiFactorAuthPresent` is **not present** in the request context. A plain `"Bool": {"aws:MultiFactorAuthPresent": "false"}` would NOT match! Always use **`BoolIfExists`** inside `Deny` statements so missing keys evaluate cleanly.

---

## 💻 4. Authoring Policies via Console, CLI v2 & Terraform

### AWS Console: IAM Policy Visual Editor & Access Analyzer Validation
1. Go to **IAM** → **Policies** → **Create policy**.
2. Toggle between **Visual** (guided service/action/resource picker) and **JSON** editor.
3. Click **Check for security warnings** — built-in **IAM Access Analyzer Policy Validation** runs 100+ static security checks (detecting overly broad wildcards, invalid condition keys, and syntax errors) before you save!

### AWS CLI v2: Validate & Create a Customer Managed Policy
```bash
# 1. Validate policy JSON syntax & security best practices using IAM Access Analyzer
aws accessanalyzer validate-policy \
  --policy-type IDENTITY_POLICY \
  --policy-document file://abac-ec2-policy.json

# 2. Create the Customer Managed Policy
aws iam create-policy \
  --policy-name TeamABAC-EC2Control \
  --policy-document file://abac-ec2-policy.json
```

### Terraform HCL: Type-Safe `aws_iam_policy_document` (Recommended Over Raw JSON!)
```hcl
data "aws_iam_policy_document" "abac_ec2_manage" {
  statement {
    sid    = "AllowStartStopMatchingTeamTag"
    effect = "Allow"
    actions = [
      "ec2:StartInstances",
      "ec2:StopInstances",
      "ec2:RebootInstances"
    ]
    resources = ["arn:aws:ec2:*:*:instance/*"]

    condition {
      test     = "StringEquals"
      variable = "aws:ResourceTag/Team"
      values   = ["$${aws:PrincipalTag/Team}"]
    }
  }
}

resource "aws_iam_policy" "abac_ec2_manage" {
  name        = "TeamABAC-EC2Control"
  description = "Allows engineers to manage only EC2 instances tagged with their own Team"
  policy      = data.aws_iam_policy_document.abac_ec2_manage.json
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - IAM Roles Trust Policies and AssumeRole](./03-IAM-Roles-Trust-Policies-and-AssumeRole.md) | [Index](../../../README.md) | [05 - IAM Policy Evaluation Logic Explicit Deny Rule →](./05-IAM-Policy-Evaluation-Logic-Explicit-Deny-Rule.md) |
