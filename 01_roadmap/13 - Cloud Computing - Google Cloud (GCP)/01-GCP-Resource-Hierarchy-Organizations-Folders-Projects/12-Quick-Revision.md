# 12 - Quick Revision Cheat Sheet: GCP Resource Hierarchy, Organizations, Folders & Org Policies

High-density summary for rapid exam review (ACE / PCA) and senior GCP engineering interviews.

---

## 1. Hierarchy & Limits at a Glance

| Tier | Identifier Format | Key Limits & Rules |
| :--- | :--- | :--- |
| **Organization** | `organizations/123456789012` | Auto-created via verified **Cloud Identity** or **Google Workspace** domain. Root of trust. |
| **Folder** | `folders/987654321098` | Optional; up to **10 levels deep**; max **300 active children** per parent; must be completely empty (no pending-delete projects) to delete. |
| **Project** | Name (mutable) / **ID** (globally unique, immutable) / **Number** (Google int64, immutable) | Mandatory billing, API enablement, quota, and IAM boundary. **30-day pending deletion** grace period (`DELETE_REQUESTED`). |
| **Resource** | Zonal / Regional / Dual-Region / Multi-Region / Global | Always has **exactly one** parent Project. |
| **Billing Account** | `01A2B3-C4D5E6-F7G8H9` | Orthogonal to Folders; links **1 Billing Account → Many Projects** (`1 Project → ≤1 Billing Account`). |

---

## 2. Policy Inheritance Matrix (Exam Favorite!)

| Policy Mechanism | Inherits Down? | Can Child Override? | Notes |
| :--- | :---: | :---: | :--- |
| **IAM Allow Policy** | ✅ Yes | ❌ **No** (Additive Union) | Project Owner cannot revoke a Folder/Org Allow binding. |
| **IAM Deny Policy** | ✅ Yes | ❌ **No** (Deny Always Wins) | Overrides even `roles/owner` unless listed in `exceptionPrincipals`. |
| **Organization Policy** | ✅ Yes | ✅ **Yes** (by `orgpolicy.policyAdmin`) | Boolean (`enforce`), List (`allowedValues`/`deniedValues`), Custom CEL, Tag-conditional, Dry-Run (`dryRunSpec`). **Not retroactive!** |
| **Resource Manager Lien** | ❌ Project-only | N/A | Blocks `projects.delete` until removed by `roles/resourcemanager.lienModifier`. |

---

## 3. Must-Know Day-1 Security Hardening Checklist

1. **Break-Glass Super Admins:** 2 cloud-only accounts excluded from SSO + FIDO2 hardware keys; never used for daily work.
2. **Revoke Default Shadow-IT Roles:** Remove `roles/resourcemanager.projectCreator` and `roles/billing.creator` from `domain:<company>`.
3. **Top Org Policies to Enforce Immediately:**
   - `constraints/iam.disableServiceAccountKeyCreation` (no static JSON keys)
   - `constraints/iam.automaticIamGrantsForDefaultServiceAccounts` (no auto `roles/editor`)
   - `constraints/iam.allowedPolicyMemberDomains` (block `@gmail.com`)
   - `constraints/compute.skipDefaultNetworkCreation` (no insecure `default` VPC)
   - `constraints/compute.vmExternalIpAccess` (force Cloud NAT + IAP)
   - `constraints/storage.uniformBucketLevelAccess` & `storage.publicAccessPrevention`
   - `constraints/gcp.resourceLocations` (enforce regional compliance)
4. **Essential Contacts:** Configure `SECURITY`, `BILLING`, and `SUSPENSION` contacts at the Org root.
5. **Project Liens:** Lock Shared VPC Host, KMS, Audit Logging, and Production projects.

---

## 4. Essential `gcloud` CLI Cheat Sheet

```bash
# Hierarchy Discovery
gcloud organizations list
gcloud resource-manager folders list --organization="<ORG_ID>"
gcloud projects list --format="table(projectId, projectNumber, parent.id, lifecycleState)"
gcloud projects get-ancestors "<PROJECT_ID>"

# Project Lifecycle & Liens
gcloud projects create "<PROJECT_ID>" --folder="<FOLDER_ID>" --labels="env=prod"
gcloud billing projects link "<PROJECT_ID>" --billing-account="<BILLING_ID>"
gcloud alpha resource-manager liens create --project="<PROJECT_ID>" \
  --restrictions="resourcemanager.projects.delete" --reason="Prod lock"
gcloud projects delete "<PROJECT_ID>"
gcloud projects undelete "<PROJECT_ID>"   # Within 30-day grace period

# Organization Policies (v2)
gcloud org-policies describe constraints/compute.vmExternalIpAccess --project="<PROJECT_ID>" --effective
gcloud org-policies set-policy policy.yaml

# Auth, ADC & Named Configurations
gcloud auth login                                  # For gcloud CLI
gcloud auth application-default login              # For Terraform & SDKs (ADC)
gcloud auth application-default set-quota-project "<PROJECT_ID>"
gcloud config configurations create prod-ctx
gcloud config configurations activate prod-ctx
```

---

## 5. Rapid-Fire Gotchas
- **Org Admin ≠ Org Policy Admin:** `roles/resourcemanager.organizationAdmin` cannot edit Org Policies without `roles/orgpolicy.policyAdmin`.
- **Moving a Project drops old Folder IAM:** Always check `gcloud projects get-ancestors-iam-policy` before `gcloud beta projects move`.
- **Cloud Shell persistence:** Only the **5 GB `$HOME`** persists across sessions; system installs in `/usr/local` vanish after ~20 min idle.
- **Retired Project IDs:** Once permanently purged after 30 days, a Project ID can **never** be reused anywhere on GCP.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (02-Google-Cloud-IAM-and-Service-Accounts) →](../02-Google-Cloud-IAM-and-Service-Accounts/01-GCP-IAM-Architecture-Principals-Roles-and-Bindings.md) |
