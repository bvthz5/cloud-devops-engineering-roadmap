# 06 - AWS IAM Identity Center (AWS SSO): Multi-Account Human Access

> **Focus:** AWS IAM Identity Center architecture, Identity Sources (Built-in Identity Store vs. Okta/Microsoft Entra ID via SAML 2.0 & SCIM), Permission Sets, Account Assignments, AWS Access Portal, `aws configure sso` CLI workflow, and Terraform automation.

---

## 🏢 1. Why AWS IAM Identity Center Replaced IAM Users

In modern multi-account AWS Organizations (10 to 500+ accounts), managing individual IAM Users and static `AKIA` keys in every account is an operational and security nightmare. **AWS IAM Identity Center** (formerly AWS Single Sign-On / AWS SSO) is AWS's **free, recommended standard** for all human workforce authentication.

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                     AWS IAM IDENTITY CENTER (AWS SSO) ARCHITECTURE                     │
│                                                                                        │
│  [Corporate Identity Provider]     SAML 2.0 (AuthN) + SCIM (Auto User/Group Sync)      │
│  Okta / Entra ID / Google / Built-In ───────────────────────┐                          │
│                                                             ▼                          │
│                                     ┌────────────────────────────────────────────┐     │
│                                     │       AWS IAM IDENTITY CENTER              │     │
│                                     │  • AWS Access Portal (Browser + CLI SSO)   │     │
│                                     │  • Permission Sets (Templates of IAM Role) │     │
│                                     │  • Account Assignments (Group → Acct+Role) │     │
│                                     └─────────┬───────────────┬──────────────┬───┘     │
│                                               │               │              │         │
│       Auto-provisions IAM Role inside each    ▼               ▼              ▼         │
│       target account & issues short-lived ┌────────┐     ┌────────┐     ┌────────┐     │
│       STS tokens (1–12 hrs, ASIA...)      │ Dev    │     │ Staging│     │ Prod   │     │
│                                           │ Account│     │ Account│     │ Account│     │
│                                           └────────┘     └────────┘     └────────┘     │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### Core Building Blocks

| Component | Definition | How It Works Under the Hood |
| :--- | :--- | :--- |
| **Identity Source** | Where users & groups live | Choose **1 of 3**: (1) Built-in Identity Center Directory, (2) **External IdP** (Okta, Microsoft Entra ID, Google Workspace, Ping via SAML 2.0 + SCIM), or (3) AWS Managed Microsoft AD. |
| **Permission Set** | Reusable blueprint of IAM policies + session duration (1–12 hrs) | Can combine up to 10 AWS Managed Policies, Customer Managed Policies, Inline Policies, and a Permissions Boundary. When assigned to an account, AWS automatically provisions an `AWSReservedSSO_<Name>_<Hash>` IAM Role in that account! |
| **Account Assignment** | Mapping: `(User or Group) + (AWS Account) + (Permission Set)` | Example: Group `SRE-Team` gets `ReadOnlyAccess` in `Prod-Account` and `PowerUserAccess` in `Dev-Account`. |
| **AWS Access Portal** | Branded sign-in URL (`https://d-xxxx.awsapps.com/start`) | Gives engineers 1-click browser Console access AND short-lived CLI credentials across every assigned account with zero static keys. |
| **SCIM Automatic Provisioning** | System for Cross-domain Identity Management protocol | When an employee leaves the company and is disabled in Okta/Entra ID, SCIM **instantly revokes** their access across all 200 AWS accounts automatically! |

---

## 🖥️ 2. Step-by-Step Setup in the AWS Management Console

> **Prerequisite:** Enable **AWS Organizations** first (recommended), and register a **Delegated Administrator** security account so daily SSO administration doesn't require the Organizations Management Account.

1. Open **AWS IAM Identity Center** in your chosen home region (e.g., `us-east-1`) → click **Enable**.
2. **Choose Identity Source:**
   - Go to **Settings** → **Identity source** → **Actions** → **Change identity source**.
   - For small teams/labs: keep **Identity Center directory** (free, built-in MFA enforcement).
   - For enterprises: select **External identity provider**, exchange SAML 2.0 metadata XML with Okta/Entra ID, and click **Enable automatic provisioning (SCIM)** to copy the SCIM endpoint + bearer token.
3. **Create Users & Groups** (if using built-in directory):
   - Go to **Groups** → **Create group** → e.g., `CloudAdmins` and `AppDevelopers`.
   - Go to **Users** → **Add user** → assign to group → user receives an email verification & MFA enrollment link.
4. **Create Permission Sets:**
   - Go to **Permission sets** → **Create permission set**.
   - Example 1: **Predefined permission set** → `AdministratorAccess` (Session duration: `4 hours`).
   - Example 2: **Custom permission set** → Name: `DeveloperSandbox` → attach `PowerUserAccess` + inline Deny on `iam:*` and `organizations:*` (Session duration: `8 hours`).
5. **Assign Groups to AWS Accounts:**
   - Go to **AWS accounts** → check the target account(s) → **Assign users or groups**.
   - Select Group `AppDevelopers` → select Permission Set `DeveloperSandbox` → **Submit**.

---

## ⌨️ 3. Developer Experience: AWS CLI v2 with `aws configure sso`

Once assigned, engineers never create `AKIA` keys again. They configure SSO once and refresh short-lived tokens with a single command:

```bash
# 1. One-time interactive SSO setup
aws configure sso
# SSO session name:       acme-corp
# SSO start URL:          https://acme-corp.awsapps.com/start
# SSO region:             us-east-1
# SSO registration scopes: sso:account:access
# (Browser opens → Confirm code → Pick Account & Permission Set → Profile name: prod-readonly)

# 2. Resulting ~/.aws/config (safe — contains ZERO secret keys!)
# [sso-session acme-corp]
# sso_start_url = https://acme-corp.awsapps.com/start
# sso_region = us-east-1
# sso_registration_scopes = sso:account:access
#
# [profile prod-readonly]
# sso_session = acme-corp
# sso_account_id = 222222222222
# sso_role_name = ReadOnlyAccess
# region = us-east-1
# output = json

# 3. Daily morning authentication (opens browser SSO/Okta + MFA)
aws sso login --sso-session acme-corp

# 4. Run AWS CLI or Terraform using temporary ASIA credentials
aws sts get-caller-identity --profile prod-readonly
export AWS_PROFILE=prod-readonly
terraform plan
```

---

## 🏗️ 4. Managing Permission Sets & Assignments as Code (Terraform HCL)

In production organizations, never click-create 50 Permission Sets manually—codify them in Terraform:

```hcl
data "aws_ssoadmin_instances" "main" {}

resource "aws_ssoadmin_permission_set" "dev_power_user" {
  name             = "DeveloperSandbox"
  description      = "PowerUser permissions excluding IAM & Billing modifications"
  instance_arn     = tolist(data.aws_ssoadmin_instances.main.arns)[0]
  session_duration = "PT8H"
}

resource "aws_ssoadmin_managed_policy_attachment" "dev_power_user_policy" {
  instance_arn       = tolist(data.aws_ssoadmin_instances.main.arns)[0]
  managed_policy_arn = "arn:aws:iam::aws:policy/PowerUserAccess"
  permission_set_arn = aws_ssoadmin_permission_set.dev_power_user.arn
}

data "aws_identitystore_group" "app_developers" {
  identity_store_id = tolist(data.aws_ssoadmin_instances.main.identity_store_ids)[0]
  alternate_identifier {
    unique_attribute {
      attribute_path  = "DisplayName"
      attribute_value = "AppDevelopers"
    }
  }
}

resource "aws_ssoadmin_account_assignment" "dev_account_access" {
  instance_arn       = tolist(data.aws_ssoadmin_instances.main.arns)[0]
  permission_set_arn = aws_ssoadmin_permission_set.dev_power_user.arn
  principal_id       = data.aws_identitystore_group.app_developers.group_id
  principal_type     = "GROUP"
  target_id          = "111122223333" # Dev AWS Account ID
  target_type        = "AWS_ACCOUNT"
}
```

---

## ⚖️ 5. IAM Identity Center vs. Legacy IAM SAML Federation

| Feature | AWS IAM Identity Center (Modern Standard) | Legacy IAM SAML 2.0 Providers |
| :--- | :--- | :--- |
| **Multi-Account Scale** | Centralized single setup across entire AWS Organization | Must manually configure SAML IdP & Roles inside **every** AWS account |
| **CLI v2 Integration** | Native `aws sso login` with auto-refreshing tokens | Requires third-party wrappers (`saml2aws`, `aws-azure-login`) |
| **Auto De-Provisioning** | Native **SCIM** sync from Okta/Entra ID | Not supported natively |
| **Managed AWS Apps** | Built-in SSO for Amazon QuickSight, CodeCatalyst, SageMaker Studio, Grafana | Separate per-app integration |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - IAM Policy Evaluation Logic Explicit Deny Rule](./05-IAM-Policy-Evaluation-Logic-Explicit-Deny-Rule.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
