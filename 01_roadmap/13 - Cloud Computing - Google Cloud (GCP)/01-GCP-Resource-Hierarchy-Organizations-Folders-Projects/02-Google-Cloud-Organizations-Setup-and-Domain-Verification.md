# 02 - Google Cloud Organizations: Setup, Cloud Identity & Domain Verification

The **Organization resource** (`organizations/<ORG_ID>`) is the root node of the Google Cloud Resource Hierarchy. Unlike AWS where an account owner manually enables AWS Organizations, a GCP Organization cannot be created directly inside Google Cloud Console—it is automatically provisioned the moment your domain is verified in **Cloud Identity** or **Google Workspace** and a user signs into Google Cloud.

---

## 1. Organization Bootstrap & Trust Architecture

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                       GOOGLE CLOUD ORGANIZATION BOOTSTRAP FLOW                         │
│                                                                                        │
│  [1. Corporate DNS]       [2. Cloud Identity / Workspace]       [3. GCP Organization]  │
│  acme-corp.com            admin.google.com                      console.cloud.google   │
│  ┌──────────────────┐     ┌──────────────────────────────┐     ┌────────────────────┐  │
│  │ TXT Record:      │────▶│ Domain Ownership Verified    │────▶│ Auto-Provisioned:  │  │
│  │ google-site-     │     │ • Super Admin (Break-Glass)  │     │ organizations/     │  │
│  │ verification=... │     │ • SSO Federation (Entra/Okta)│     │ 123456789012       │  │
│  └──────────────────┘     │ • Security Groups Synced     │     └─────────┬──────────┘  │
│                           └──────────────┬───────────────┘               │             │
│                                          │                               ▼             │
│                                          │  Super Admin assigns   ┌─────────────────┐  │
│                                          └───────────────────────▶│ Org Admin Group │  │
│                                             roles/resourcemanager │ (gcp-org-admins │  │
│                                             .organizationAdmin    │  @acme-corp.com)│  │
│                                                                   └─────────────────┘  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Cloud Identity vs. Google Workspace

Before creating a GCP Organization, you must establish an authoritative identity domain. Google supports two editions:

| Dimension | Cloud Identity Free | Cloud Identity Premium | Google Workspace (Business/Enterprise) |
| :--- | :--- | :--- | :--- |
| **Cost** | **Free** (up to 50 users default, expandable via support) | Per-user/month license | Per-user/month license |
| **Creates GCP Organization?** | ✅ Yes | ✅ Yes | ✅ Yes |
| **Productivity Suite (Gmail, Drive, Meet)** | ❌ No | ❌ No | ✅ Yes |
| **SSO Federation (Okta, Microsoft Entra ID, Ping)** | ✅ Yes (SAML 2.0 + OIDC + SCIM Sync) | ✅ Yes | ✅ Yes |
| **Context-Aware Access / Endpoint Mgmt** | Basic device management | ✅ Enterprise Context-Aware Access & MDM | ✅ Included in Enterprise tiers |
| **Best Fit** | Enterprises using Microsoft 365 / Okta who only need GCP identities | Enterprises needing advanced DLP/CAA without Gmail | Organizations already running Google Workspace |

> **Key Architectural Rule:** If your company uses Microsoft 365 / Entra ID or Okta as its primary IdP, use **Cloud Identity Free** and federate authentication via SAML 2.0 + automated user/group provisioning (SCIM / GCDS). Never maintain separate manually typed passwords in Cloud Identity.

---

## 3. Super Admin vs. Organization Administrator (Separation of Duties)

One of the most critical security boundaries in GCP is the separation between the **Cloud Identity Super Admin** and the **GCP Organization Administrator**:

| Role | Lives In | Capabilities | Enterprise Handling Rule |
| :--- | :--- | :--- | :--- |
| **Cloud Identity / Workspace Super Admin** | `admin.google.com` | Absolute root authority over domain, DNS verification, SSO settings, user deletion, **and** can assign themselves `Organization Administrator` in GCP at any time. | **Break-glass accounts ONLY** (2 dedicated cloud-only accounts excluded from SSO, protected with hardware FIDO2/Titan security keys stored in physical vaults, monitored via instant alerting). Never used for daily GCP work! |
| **Organization Administrator** (`roles/resourcemanager.organizationAdmin`) | GCP IAM (Org Node) | Defines IAM policies on the Org node, grants Folder/Billing/Network Admin roles, delegates hierarchy ownership. Does **not** automatically get permission to create Folders or read data inside Projects! | Granted to a tightly controlled Google Group (`gcp-org-admins@acme-corp.com`), ideally elevated just-in-time via Privileged Access Manager (PAM). |
| **Billing Account Administrator** (`roles/billing.admin`) | Cloud Billing | Links/unlinks Projects, manages payment instruments, creates budgets, exports billing data to BigQuery. | Separated from Org Admin so finance teams control spend without gaining IAM/compute privileges (`gcp-billing-admins@acme-corp.com`). |
| **Organization Policy Administrator** (`roles/orgpolicy.policyAdmin`) | GCP IAM (Org Node) | Creates and modifies guardrails (`constraints/*`) across the Organization and Folders. | Assigned to Security/Platform Engineering (`gcp-security-admins@acme-corp.com`). |

---

## 4. Essential Default Roles to Revoke Immediately After Org Creation

When a new GCP Organization is first provisioned, Google automatically grants **`roles/billing.creator`** and **`roles/resourcemanager.projectCreator`** to **`domain:acme-corp.com`** (every single user in your company!).

If left unchanged, any employee in the company can spin up shadow-IT projects directly under the Organization root with personal credit cards. **First-day hardening MUST remove those default domain-wide bindings** and replace them with:
- Project creation limited strictly to your Terraform / IaC automation service account (`sa-project-factory@...`) or `gcp-platform-admins@acme-corp.com`.
- Billing creation restricted strictly to `gcp-billing-admins@acme-corp.com`.

---

## 5. Foundation Step-by-Step Setup

### Part A: Google Cloud Identity & Domain Verification (Console Walkthrough)
1. Navigate to **`https://cloud.google.com/identity`** and click **Sign up for Cloud Identity Free** (skip if your company already uses Google Workspace).
2. Enter your corporate domain (e.g., `acme-corp.com`) and create your initial **Super Admin** account (`breakglass-admin-01@acme-corp.com`).
3. Sign into **`https://admin.google.com`** and start **Domain Verification**:
   - Copy the unique DNS TXT token (`google-site-verification=<hash>`).
   - Add that TXT record at your domain registrar / DNS provider (Cloudflare, Route 53, Cloud DNS, GoDaddy).
   - Click **Verify Domain** in Google Admin Console (typically completes in 5–15 minutes).
4. Create foundational Google Groups in `admin.google.com → Directory → Groups`:
   - `gcp-organization-admins@acme-corp.com`
   - `gcp-billing-admins@acme-corp.com`
   - `gcp-network-admins@acme-corp.com`
   - `gcp-security-admins@acme-corp.com`
5. Open **`https://console.cloud.google.com`** as the Super Admin → navigate to **IAM & Admin → Identity & Organization**:
   - Verify your new **Organization ID** is automatically displayed.
   - Assign `Organization Administrator` (`roles/resourcemanager.organizationAdmin`) to `gcp-organization-admins@acme-corp.com`.
   - Log out of the Super Admin account and store its FIDO2 security keys safely!

### Part B: `gcloud` CLI Organization Bootstrap & Hardening
```bash
# 1. Verify the newly provisioned Organization ID and Directory Customer ID
gcloud organizations list
# DISPLAY_NAME   ID            DIRECTORY_CUSTOMER_ID
# acme-corp.com  123456789012  C01ab23cd

ORG_ID="123456789012"
DOMAIN="acme-corp.com"

# 2. Inspect initial Organization IAM policy (notice default domain bindings)
gcloud organizations get-iam-policy "$ORG_ID"

# 3. Grant foundational group-based admin roles
gcloud organizations add-iam-policy-binding "$ORG_ID" \
  --member="group:gcp-organization-admins@${DOMAIN}" \
  --role="roles/resourcemanager.organizationAdmin"

gcloud organizations add-iam-policy-binding "$ORG_ID" \
  --member="group:gcp-security-admins@${DOMAIN}" \
  --role="roles/orgpolicy.policyAdmin"

gcloud organizations add-iam-policy-binding "$ORG_ID" \
  --member="group:gcp-network-admins@${DOMAIN}" \
  --role="roles/compute.xpnAdmin"

# 4. CRITICAL HARDENING: Revoke default shadow-IT project & billing creator permissions from all users
gcloud organizations remove-iam-policy-binding "$ORG_ID" \
  --member="domain:${DOMAIN}" \
  --role="roles/resourcemanager.projectCreator"

gcloud organizations remove-iam-policy-binding "$ORG_ID" \
  --member="domain:${DOMAIN}" \
  --role="roles/billing.creator"
```

### Part C: Terraform HCL (Organization IAM & Essential Contacts)
```hcl
data "google_organization" "org" {
  domain = "acme-corp.com"
}

# Manage specific Organization-level IAM bindings safely (non-authoritative)
resource "google_organization_iam_member" "org_admins" {
  org_id = data.google_organization.org.org_id
  role   = "roles/resourcemanager.organizationAdmin"
  member = "group:gcp-organization-admins@acme-corp.com"
}

resource "google_organization_iam_member" "security_org_policy_admins" {
  org_id = data.google_organization.org.org_id
  role   = "roles/orgpolicy.policyAdmin"
  member = "group:gcp-security-admins@acme-corp.com"
}

# Configure Essential Contacts so security & billing alerts never go to a dead inbox
resource "google_essential_contacts_contact" "security_alerts" {
  parent                              = data.google_organization.org.name
  email                               = "secops-alerts@acme-corp.com"
  language_tag                        = "en-US"
  notification_category_subscriptions = ["SECURITY", "SUSPENSION", "LEGAL"]
}
```

---

## 6. Handling Multi-Domain Enterprises & Mergers/Acquisitions

- **Secondary Domains vs. Separate Cloud Identity Tenants:** Adding a secondary domain inside an existing Cloud Identity tenant keeps all users under the **same GCP Organization**. Creating a second Cloud Identity tenant creates a **separate GCP Organization**.
- **Migrating Projects Between Organizations:** Supported via `gcloud beta projects move` (requires `roles/resourcemanager.projectMover` on source and `roles/resourcemanager.projectCreator` on destination, plus setting `constraints/resourcemanager.allowedExportDestinations` and `allowedImportSources` Org Policies). Shared VPC attachments and VPC Service Controls perimeters must be decoupled before moving!
- **Essential Contacts:** Always configure `SECURITY`, `BILLING`, `TECHNICAL`, and `SUSPENSION` notification contacts at the Organization level so Google can reach your SOC/FinOps teams immediately during an abuse notice or incident.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - GCP Resource Hierarchy Architecture Org Folders Projects Resources](./01-GCP-Resource-Hierarchy-Architecture-Org-Folders-Projects-Resources.md) | [Index](../../../README.md) | [03 - GCP Folders Structuring Environments and Business Units →](./03-GCP-Folders-Structuring-Environments-and-Business-Units.md) |
