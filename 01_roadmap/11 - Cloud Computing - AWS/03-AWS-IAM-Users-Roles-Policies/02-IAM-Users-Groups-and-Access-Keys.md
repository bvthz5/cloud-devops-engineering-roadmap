# 02 - IAM Users, Groups, MFA & Access Key Lifecycle Management

> **Focus:** IAM Users vs. Groups vs. Roles, AWS Password Policies, Multi-Factor Authentication (MFA) hardware/software types, `AKIA` vs. `ASIA` credentials, zero-downtime Access Key rotation, Credential Reports, and Console + CLI + Terraform configuration.

---

## 👤 1. IAM Users & IAM Groups Architecture

An **IAM User** is a persistent entity inside a single AWS Account representing a human engineer or legacy machine workload that requires **long-term credentials** (a Console password and/or up to **2 programmatic Access Key pairs**).

An **IAM Group** is a logical container of IAM Users used to attach managed IAM policies in bulk (Role-Based Access Control / RBAC).

```text
┌──────────────────────────────────────────────────────────────────────────────────┐
│                         IAM USERS & GROUPS HIERARCHY                             │
│                                                                                  │
│  [Group: PlatformAdmins] ──► Policy: PowerUserAccess + DenyRootBillingDelete     │
│      ├── User: alice (Console + FIDO2 MFA)                                       │
│      └── User: bob   (Console + TOTP MFA)                                        │
│                                                                                  │
│  [Group: ReadOnlyAuditors] ──► Policy: SecurityAudit + ViewOnlyAccess            │
│      ├── User: bob   (A single user CAN belong to up to 10 groups!)              │
│      └── User: carol (Console + TOTP MFA)                                        │
│                                                                                  │
│  ❌ INVALID: Group inside another Group (IAM Groups CANNOT be nested!)           │
│  ❌ INVALID: IAM Group as a Resource Policy Principal (Cannot reference groups)  │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### Critical IAM User & Group Hard Rules (Exam Favorites)
| Rule / Limit | Value / Behavior | Why It Matters |
| :--- | :--- | :--- |
| **Nested Groups** | **Not Supported** | An IAM Group can ONLY contain IAM Users—never other IAM Groups. |
| **Max Groups per User** | **10 Groups** | Users inherit the union of all policies from all groups they belong to. |
| **Max IAM Users per Account** | **5,000 Users** (soft limit) | For large teams or multi-account orgs, use **IAM Identity Center (SSO)** instead. |
| **Max Access Keys per User** | **2 Active Keys** | Deliberately allows **zero-downtime key rotation** (create Key 2 → cut over → disable/delete Key 1). |
| **Group as `Principal`** | **Not Allowed** | You cannot put a Group ARN inside an S3 Bucket Policy or KMS Key Policy `Principal` element—only Users, Roles, or Accounts. |
| **Default Permissions** | **Zero (Implicit Deny)** | Brand-new IAM Users have **zero** permissions until explicitly granted via a policy. |

> **Modern AWS Best Practice (2024+):** Avoid creating long-lived IAM Users for human engineers altogether! Use **AWS IAM Identity Center (AWS SSO)** for humans and **IAM Roles / OIDC Federation** for workloads and CI/CD pipelines. Only create IAM Users when an external legacy appliance strictly cannot assume an IAM Role.

---

## 🔑 2. Credential Types: Console Passwords, MFA & Access Keys (`AKIA` vs. `ASIA`)

### Understanding AWS Credential Prefixes (Instant Triage Skill)
| Key Prefix | Credential Type | Lifetime | Security Posture |
| :--- | :--- | :--- | :--- |
| **`AKIA...`** | Long-term IAM User Access Key | **Permanent** until manually rotated/deleted | **High Risk** if leaked to GitHub; requires strict 90-day rotation. |
| **`ASIA...`** | Temporary AWS STS Session Key | **15 min – 12 hours** (always paired with `AWS_SESSION_TOKEN`) | **Best Practice** (Roles, SSO, OIDC, EC2 IMDSv2). |
| **`AIDA...`** | IAM User Unique ID | Immutable unique ID | Distinguishes recreated users with the same name. |
| **`AROA...`** | IAM Role Unique ID | Immutable unique ID | Used in S3/KMS policies to survive role deletion/recreation. |

### Supported MFA Device Types in AWS IAM
Every IAM User with Console access MUST register at least one MFA device (up to **8 MFA devices** per user/root for backup resilience):
1. **Passkeys / FIDO2 Security Keys (Recommended):** YubiKey, Apple Touch ID, Windows Hello, 1Password Passkeys — phishing-resistant cryptographic authentication.
2. **Virtual MFA Authenticator App:** Google Authenticator, Authy, Microsoft Authenticator, Duo (6-digit rotating TOTP codes).
3. **Hardware TOTP Token:** Physical key-fob device (Gemalto/Thales) generating 6-digit codes for air-gapped environments.

---

## 🖥️ 3. Step-by-Step Setup: AWS Management Console, CLI v2 & Terraform

### A. AWS Management Console Walkthrough (Password Policy + Group + User)
1. **Harden Account Password Policy:**
   - Open **IAM** → **Account settings** → **Password policy** → **Edit** → choose **Custom**.
   - Set minimum length **14 characters**, require uppercase, lowercase, numbers, symbols, enable password expiration (**90 days**), prevent password reuse (**last 5 passwords**), and allow users to change their own passwords.
2. **Create a Least-Privilege IAM Group:**
   - Go to **IAM** → **User groups** → **Create group** → Name: `Developers-Sandbox`.
   - Attach Managed Policy (e.g., `ReadOnlyAccess` or custom scoped policy) → **Create group**.
3. **Create an IAM User & Assign to Group:**
   - Go to **IAM** → **Users** → **Create user** → User name: `dev-alice`.
   - Check **Provide user access to the AWS Management Console** → select **I want to create an IAM user** → Autogenerated password + check **Users must create a new password at next sign-in**.
   - Add user to group `Developers-Sandbox` → **Create user**.

### B. AWS CLI v2 Commands (Zero-Downtime Access Key Rotation & Credential Audit)
```bash
# 1. Enforce a strong account-wide IAM password policy
aws iam update-account-password-policy \
  --minimum-password-length 14 \
  --require-symbols \
  --require-numbers \
  --require-uppercase-characters \
  --require-lowercase-characters \
  --allow-users-to-change-password \
  --max-password-age 90 \
  --password-reuse-prevention 5

# 2. Create Group, User, and attach User to Group
aws iam create-group --group-name Developers-Sandbox
aws iam attach-group-policy \
  --group-name Developers-Sandbox \
  --policy-arn arn:aws:iam::aws:policy/ReadOnlyAccess

aws iam create-user --user-name ci-legacy-uploader
aws iam add-user-to-group --user-name ci-legacy-uploader --group-name Developers-Sandbox

# 3. ZERO-DOWNTIME ACCESS KEY ROTATION (4 Safe Steps)
# Step A: Create a 2nd Access Key while Key #1 is still active
aws iam create-access-key --user-name ci-legacy-uploader

# Step B: Deploy Key #2 into your application / Secrets Manager & verify traffic works
# Check when Key #1 was last used before deactivating!
aws iam get-access-key-last-used --access-key-id AKIAOLDKEY1234567890

# Step C: Deactivate (disable, do not delete yet!) Key #1 and monitor for 24-48h
aws iam update-access-key \
  --user-name ci-legacy-uploader \
  --access-key-id AKIAOLDKEY1234567890 \
  --status Inactive

# Step D: Once verified zero errors, permanently delete Key #1
aws iam delete-access-key \
  --user-name ci-legacy-uploader \
  --access-key-id AKIAOLDKEY1234567890

# 4. Generate & Download Account-Wide IAM Credential Report (CSV Audit)
aws iam generate-credential-report
aws iam get-credential-report --query Content --output text | base64 --decode > iam-audit.csv
```

### C. Terraform HCL (Password Policy + Group + User Membership)
```hcl
resource "aws_iam_account_password_policy" "strict" {
  minimum_password_length        = 14
  require_lowercase_characters   = true
  require_uppercase_characters   = true
  require_numbers                = true
  require_symbols                = true
  allow_users_to_change_password = true
  max_password_age               = 90
  password_reuse_prevention      = 5
}

resource "aws_iam_group" "developers" {
  name = "Developers-Sandbox"
  path = "/engineering/"
}

resource "aws_iam_group_policy_attachment" "developers_ro" {
  group      = aws_iam_group.developers.name
  policy_arn = "arn:aws:iam::aws:policy/ReadOnlyAccess"
}

resource "aws_iam_user" "alice" {
  name          = "dev-alice"
  path          = "/engineering/"
  force_destroy = false
}

resource "aws_iam_user_group_membership" "alice_membership" {
  user   = aws_iam_user.alice.name
  groups = [aws_iam_group.developers.name]
}
```

---

## 🛡️ 4. Auditing & Cleaning Unused IAM Credentials

AWS provides three built-in visibility tools (free) to detect stale users and over-privileged policies:
1. **IAM Credential Report:** Account-wide CSV listing every user, password age, MFA status, and Access Key last-used date/region/service (generated at most once every 4 hours).
2. **IAM Access Advisor (Last Accessed Tab):** Shows which AWS services a user, group, or role actually invoked over the past 400 days—essential for trimming permissions down to least privilege.
3. **AWS Config Managed Rules:** Enable `iam-user-mfa-enabled`, `access-keys-rotated` (90 days), and `iam-user-unused-credentials-check` to auto-flag non-compliant accounts.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - AWS IAM Architecture and Identity Management](./01-AWS-IAM-Architecture-and-Identity-Management.md) | [Index](../../../README.md) | [03 - IAM Roles Trust Policies and AssumeRole →](./03-IAM-Roles-Trust-Policies-and-AssumeRole.md) |
