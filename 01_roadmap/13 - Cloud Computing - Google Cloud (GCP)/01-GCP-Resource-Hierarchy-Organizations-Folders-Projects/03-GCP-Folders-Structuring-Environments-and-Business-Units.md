# 03 - GCP Folders: Structuring Environments, Business Units & Landing Zones

**GCP Folders** (`folders/<FOLDER_ID>`) are optional grouping nodes placed between the Organization and Projects. They serve as the primary architectural building block of a **Google Cloud Landing Zone**, enabling enterprise teams to delegate IAM autonomy, enforce differentiated Organization Policies per environment, and aggregate FinOps cost reporting without touching individual projects one by one.

---

## 1. Enterprise Landing Zone Folder Architecture

Google's Cloud Architecture Framework recommends an **environment-oriented** or **hybrid (business-unit + environment)** folder structure aligned with the principle of least blast radius:

```text
Organization: acme-corp.com (organizations/123456789012)
 │
 ├── 📁 fldr-bootstrap              (Terraform state, CI/CD seed projects, Project Factory)
 │    └── prj-b-seed-iac
 │
 ├── 📁 fldr-common                 (Cross-environment shared infrastructure)
 │    ├── prj-c-logging-audit       (Central Org Log Sinks, BigQuery Audit Analytics)
 │    ├── prj-c-kms-central         (Enterprise Cloud KMS / HSM Key Rings)
 │    └── prj-c-scc-security        (Security Command Center & Forseti/CSPM)
 │
 ├── 📁 fldr-network                (Hub-and-Spoke Shared VPC Host Projects)
 │    ├── prj-n-hub-interconnect    (Dedicated Interconnect, HA VPN, Cloud Router)
 │    ├── prj-n-shared-vpc-prod     (Prod Host Project -> attached to fldr-production)
 │    └── prj-n-shared-vpc-nonprod  (Non-Prod Host Project -> attached to fldr-nonprod)
 │
 ├── 📁 fldr-production             [Strict Org Policies: No External IPs, CMEK Required]
 │    ├── 📁 fldr-payments-pci      [Additional Policy: US-only data residency + VPC-SC]
 │    │    ├── prj-p-pay-core-api
 │    │    └── prj-p-pay-ledger-db
 │    └── 📁 fldr-ecommerce
 │         ├── prj-p-storefront-gke
 │         └── prj-p-catalog-search
 │
 ├── 📁 fldr-nonprod                [Relaxed IAM for Dev/QA; Automated Shutdown Budgets]
 │    ├── 📁 fldr-staging           (Prod-parity UAT & load testing)
 │    └── 📁 fldr-development       (Continuous integration & feature environments)
 │
 └── 📁 fldr-sandbox                [Isolated Billing Cap, No Shared VPC, Auto-Nuke 30d]
      ├── prj-s-alice-ml-exp
      └── prj-s-bob-gke-poc
```

---

## 2. Folder Design Patterns: Choosing the Right Hierarchy

The most important rule when designing GCP Folders is: **structure Folders around who needs distinct IAM boundaries and Organization Policy guardrails—not simply mirroring the company's HR org chart.**

| Pattern | Top-Level Split | Strengths | Weaknesses / Anti-Pattern Risk |
| :--- | :--- | :--- | :--- |
| **Environment-First (Recommended Default)** | `Production` / `Non-Production` / `Shared` / `Sandbox` | Makes enforcing strict Prod guardrails (`No Public IPs`, `No Human Owner`, `CMEK`) effortless at a single folder node. | Cross-environment views for a single Business Unit require labels/tags instead of one folder. |
| **Business-Unit-First** | `Retail` / `FinTech` / `Healthcare` → then `Prod` / `Dev` inside each | Clean delegation when subsidiaries have totally independent IT teams, compliance regimes (HIPAA vs PCI-DSS), or planned divestitures. | Must duplicate identical `Production` Org Policies across every BU's `Prod` subfolder (solved via Terraform modules). |
| **Flat (No Folders)** | All Projects directly under Organization | Zero folder setup overhead for small startups (<10 projects). | Unmanageable once you need different policies for Sandbox vs. Production; cannot delegate folder admin to BU leads. |
| **Over-Nested (Anti-Pattern)** | 7–10 levels deep mimicking every sub-team | Hits the 10-level hard limit, breaks policy debugging (`get-ancestors` nightmares), slows reorganizations. | **Avoid.** Keep real-world hierarchies **3 to 4 levels deep** maximum. |

---

## 3. Folder Limits, Quotas & Lifecycle Nuances

| Constraint / Feature | Exact GCP Limit / Behavior |
| :--- | :--- |
| **Maximum Folder Nesting Depth** | **10 levels** below the Organization node (Org → F1 → F2 → ... → F10 → Project). |
| **Maximum Child Folders per Parent** | **300 active folders** directly under a single parent Folder or Organization. |
| **Maximum Display Name Length** | 3–30 characters; must be **unique among sibling folders** under the same parent (can repeat under different parents). |
| **Folder ID Format** | System-generated immutable numeric ID (e.g., `folders/847291038472`), independent of the mutable display name. |
| **Deletion Requirement** | A Folder **must be completely empty** (zero active or pending-deletion Projects and zero child Folders) before `folders delete` succeeds. |
| **IAM Roles for Folder Management** | `roles/resourcemanager.folderAdmin` (full CRUD + IAM), `roles/resourcemanager.folderCreator` (create + auto-Admin on created folders), `roles/resourcemanager.folderMover` (re-parent folders/projects). |

---

## 4. Folder-Level Logging, Billing & Organization Policy Delegation

1. **Aggregated Log Sinks (`--include-children`)**: You can create a single Cloud Logging Sink on `fldr-production` with `--include-children` enabled to route all Audit Logs and GKE logs from every current and future production project into a locked BigQuery dataset or WORM Cloud Storage bucket.
2. **Scoped IAM Delegation**: Granting `group:payments-sre@acme-corp.com` `roles/viewer` + `roles/compute.instanceAdmin.v1` on `fldr-payments-pci` automatically grants access to every project inside `fldr-payments-pci` without touching `fldr-ecommerce` or `fldr-network`.
3. **IAM Deny + Folder Boundaries**: You can attach an IAM Deny Policy to `fldr-production` blocking `iam.serviceAccountKeys.create` for all principals while still permitting temporary exceptions inside `fldr-sandbox` for legacy partner tests.

---

## 5. Foundation Step-by-Step Setup

### Google Cloud Console Walkthrough
1. Open **Google Cloud Console** → select your **Organization** in the top bar.
2. Navigate to **IAM & Admin → Manage Resources**.
3. Click **`+ CREATE FOLDER`** in the top toolbar:
   - Enter **Folder Name** (e.g., `fldr-production`).
   - Confirm **Destination** is your Organization node (or a parent Folder).
   - Click **Create**.
4. To move an existing Project into the new Folder:
   - Check the box next to the Project → click **`MOVE`** in the top action bar → select the destination Folder.
   - *(Note: Moving a Project immediately changes its inherited IAM policies and Organization Policies! Always verify effective policies beforehand to prevent production outages.)*

### `gcloud` CLI Commands
```bash
ORG_ID="123456789012"

# 1. Create top-level environment folders under the Organization
gcloud resource-manager folders create \
  --display-name="fldr-production" \
  --organization="$ORG_ID"

gcloud resource-manager folders create \
  --display-name="fldr-nonprod" \
  --organization="$ORG_ID"

gcloud resource-manager folders create \
  --display-name="fldr-sandbox" \
  --organization="$ORG_ID"

# 2. Capture the numeric Folder ID of fldr-production
PROD_FOLDER_ID=$(gcloud resource-manager folders list \
  --organization="$ORG_ID" \
  --filter="displayName=fldr-production" \
  --format="value(name.basename())")

# 3. Create a nested child folder under fldr-production
gcloud resource-manager folders create \
  --display-name="fldr-payments-pci" \
  --folder="$PROD_FOLDER_ID"

# 4. Delegate Folder Viewer & Project Mover to a Business Unit Platform group
gcloud resource-manager folders add-iam-policy-binding "$PROD_FOLDER_ID" \
  --member="group:gcp-prod-sre@acme-corp.com" \
  --role="roles/viewer"

# 5. Create an aggregated Cloud Logging Sink capturing ALL child folders & projects
gcloud logging sinks create prod-central-audit-sink \
  "bigquery.googleapis.com/projects/prj-c-logging-audit/datasets/prod_audit_logs" \
  --folder="$PROD_FOLDER_ID" \
  --include-children \
  --log-filter='logName:"cloudaudit.googleapis.com"'
```

### Terraform HCL (Multi-Level Enterprise Folder Hierarchy)
```hcl
variable "org_id" {
  type = string
}

locals {
  top_level_folders = toset([
    "fldr-bootstrap",
    "fldr-common",
    "fldr-network",
    "fldr-production",
    "fldr-nonprod",
    "fldr-sandbox",
  ])
}

resource "google_folder" "top_level" {
  for_each     = local.top_level_folders
  display_name = each.value
  parent       = "organizations/${var.org_id}"
}

resource "google_folder" "prod_payments" {
  display_name = "fldr-payments-pci"
  parent       = google_folder.top_level["fldr-production"].name
}

resource "google_folder" "nonprod_dev" {
  display_name = "fldr-development"
  parent       = google_folder.top_level["fldr-nonprod"].name
}

resource "google_folder_iam_member" "payments_sre_viewer" {
  folder = google_folder.prod_payments.name
  role   = "roles/viewer"
  member = "group:payments-sre@acme-corp.com"
}
```

---

## 6. Production Best Practices
- **Never delete or move a folder blindly during an incident**: Re-parenting a Project between Folders instantly swaps its inherited IAM and Org Policies—if the destination Folder lacks a CI/CD service account binding or enforces a stricter constraint, deployments and running API calls can break immediately.
- **Mirror Folder Boundaries with Shared VPC Host Projects**: Attach `prj-n-shared-vpc-prod` only to Service Projects inside `fldr-production`, and `prj-n-shared-vpc-nonprod` to `fldr-nonprod`, ensuring strict L3 network isolation between environments.
- **Quarantine `fldr-sandbox` Completely**: Never connect `fldr-sandbox` to on-premises Interconnect/VPN or Shared VPCs, enforce strict billing budgets, and periodically recycle sandbox projects.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Google Cloud Organizations Setup and Domain Verification](./02-Google-Cloud-Organizations-Setup-and-Domain-Verification.md) | [Index](../../../README.md) | [04 - GCP Projects Project ID Number and Lifecycle Management →](./04-GCP-Projects-Project-ID-Number-and-Lifecycle-Management.md) |
