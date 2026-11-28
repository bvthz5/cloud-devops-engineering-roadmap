# 04 - GCP Projects: Project ID, Project Number, Billing Linking & Lifecycle Management

Every Google Cloud service you provision—from a single Compute Engine VM to a Cloud Spanner instance or Pub/Sub topic—must live inside a **GCP Project**. A Project is the mandatory **trust boundary, API enablement unit, quota scope, IAM isolation container, and billing linkage anchor** in Google Cloud.

---

## 1. Anatomy of a GCP Project

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                           GCP PROJECT BOUNDARY ANATOMY                                 │
│                                                                                        │
│   IDENTIFIERS:                                                                         │
│   ├── Project Name:   "Payments Core API (Prod)"   [Mutable display label]             │
│   ├── Project ID:     "prj-p-pay-core-7391"        [Globally unique, IMMUTABLE]        │
│   └── Project Number:  492817364510                [Google-generated int64, IMMUTABLE] │
│                                                                                        │
│   PROJECT-SCOPED CONTROL PLANES:                                                       │
│   ┌────────────────────┐  ┌────────────────────┐  ┌────────────────────────────────┐   │
│   │ Enabled APIs       │  │ Billing Linkage    │  │ Quota & Usage Limits           │   │
│   │ • compute.goog...  │  │ • 1 Billing Acct   │  │ • Regional vCPU / GPU quotas   │   │
│   │ • container.goog.. │  │   (01A2B3-C4D5E6)  │  │ • API requests/minute          │   │
│   │ • sqladmin.goog... │  │ • Labels for FinOps│  │ • VPC peering / subnet limits  │   │
│   └────────────────────┘  └────────────────────┘  └────────────────────────────────┘   │
│   ┌────────────────────┐  ┌────────────────────┐  ┌────────────────────────────────┐   │
│   │ Local IAM & SAs    │  │ Project Liens      │  │ Lifecycle State Machine        │   │
│   │ • Policy bindings  │  │ • Prevent delete   │  │ ACTIVE -> DELETE_REQUESTED     │   │
│   │ • Service Agents   │  │   (e.g., Shared    │  │ (30-day recovery grace window) │   │
│   │   (@gcp-sa-*)      │  │    VPC Host lock)  │  │ -> Permanently Purged          │   │
│   └────────────────────┘  └────────────────────┘  └────────────────────────────────┘   │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Project Name vs. Project ID vs. Project Number

Understanding all three identifiers is mandatory for GCP exams, Terraform modules, and IAM debugging:

| Attribute | Project Name | Project ID | Project Number |
| :--- | :--- | :--- | :--- |
| **Example** | `Checkout API Prod` | `prj-p-checkout-api-8421` | `492817364510` |
| **Who Chooses It?** | User (arbitrary display string) | User (at creation time) or auto-generated | Automatically assigned by Google |
| **Uniqueness** | Not unique (duplicates allowed) | **Globally unique across ALL of GCP** (even after permanent deletion!) | **Globally unique across ALL of GCP** |
| **Mutable After Creation?** | ✅ Yes (can be renamed anytime) | ❌ **No (100% immutable forever)** | ❌ **No (100% immutable forever)** |
| **Syntax Rules** | 4–30 chars, letters/digits/spaces/hyphens | 6–30 lowercase letters, digits, hyphens; starts with letter; cannot end with hyphen | Positive 64-bit integer |
| **Where Used?** | Console UI display, Billing reports | `gcloud --project`, REST URLs, GCS/AR paths, Terraform `project` arg | Default Service Accounts (`<NUM>-compute@developer.gserviceaccount.com`), Google-Managed Service Agents (`service-<NUM>@gcp-sa-*.iam.gserviceaccount.com`), IAM Principal Sets |

> **Critical Naming Strategy:** Always append a 4-character random suffix or sequence ID to enterprise Project IDs (e.g., `prj-p-checkout-4f9a`). Because Project IDs are **permanently retired globally** once a project is purged, you can never reuse `acme-checkout-prod` if someone deletes and recreates it!

---

## 3. Project Lifecycle State Machine & 30-Day Pending Deletion

```text
                       gcloud projects delete
  ┌──────────┐     ──────────────────────────────▶     ┌───────────────────────┐
  │  ACTIVE  │                                         │   DELETE_REQUESTED    │
  │          │     ◀──────────────────────────────     │ (30-Day Grace Period) │
  └──────────┘         gcloud projects undelete        └───────────┬───────────┘
     ▲  │                                                          │
     │  │ Lien Attached?                                           │ After 30 days
     │  └──▶ Delete BLOCKED (HTTP 400 FAILED_PRECONDITION)         ▼
     │                                                 ┌───────────────────────┐
     │                                                 │  PERMANENTLY PURGED   │
     │                                                 │ (Irrecoverable; ID    │
     │                                                 │  permanently retired) │
     │                                                 └───────────────────────┘
```

### What Happens During `DELETE_REQUESTED` (Shutting Down a Project)?
1. **Immediate Effects:** Billing stops, traffic serving ceases, APIs are disabled, and Owner/Editor/Viewer access to resources is halted.
2. **30-Day Recovery Window:** During the 30-day pending deletion window, a principal with `resourcemanager.projects.undelete` (`roles/resourcemanager.projectDeleter` or `roles/owner`) can restore the project via `gcloud projects undelete`.
3. **Caveat on Restoration:** Not all resources recover cleanly after several days! Cloud SQL instances, GCS buckets with short retention, and some IAM/VPC states may require manual restart or may already start background reclamation well before day 30. **Never use project deletion as a "pause" button.**

---

## 4. Protecting Critical Projects with Resource Manager Liens

A **Project Lien** is an explicit lock attached to a Project that **blocks accidental deletion**—even by an Organization Administrator or Project Owner—until the lien is intentionally removed by someone holding `resourcemanager.projects.updateLiens` (`roles/resourcemanager.lienModifier`).

- **Automatic Liens:** GCP automatically creates liens on **Shared VPC Host Projects** (`restrictions/resourcemanager.projects.delete` with origin `xpn.googleapis.com`) so no one can accidentally delete the central corporate network while Service Projects are attached.
- **Custom Liens:** Platform engineers manually apply custom liens to Production databases, KMS Key Projects, Audit Logging Projects, and Terraform Seed Projects.

---

## 5. API Enablement (`serviceusage.googleapis.com`)

In GCP, **APIs are disabled by default** in new projects (a strong security-by-default design). Before launching a VM or GKE cluster, the corresponding Service Usage API must be enabled per project:
- Compute Engine: `compute.googleapis.com`
- GKE: `container.googleapis.com`
- Cloud SQL: `sqladmin.googleapis.com`
- Cloud KMS: `cloudkms.googleapis.com`
- Secret Manager: `secretmanager.googleapis.com`

When you enable an API, GCP automatically provisions that service's **Google-Managed Service Agent** (`service-<PROJECT_NUMBER>@gcp-sa-<service>.iam.gserviceaccount.com`) so the control plane can manage project resources.

---

## 6. Foundation Step-by-Step Setup

### Google Cloud Console Walkthrough
1. Open the **Project Picker** in the top navigation bar → click **`NEW PROJECT`**.
2. Fill in:
   - **Project name:** `Checkout API Production`
   - Click **EDIT** under Project ID to enforce your corporate naming convention: `prj-p-checkout-api-8421`
   - **Billing account:** Select your corporate Cloud Billing Account.
   - **Location (Parent):** Browse and select `fldr-production`.
3. Click **Create**.
4. Navigate to **APIs & Services → Enabled APIs & services** → click **`+ ENABLE APIS AND SERVICES`** to activate required services (`Compute Engine API`, `Cloud Logging API`, etc.).
5. Navigate to **IAM & Admin → Settings** to add FinOps **Labels** (`env:prod`, `cost-center:cc-402`, `app:checkout`).

### `gcloud` CLI Project Lifecycle Commands
```bash
FOLDER_ID="987654321098"
BILLING_ID="01A2B3-C4D5E6-F7G8H9"
PROJECT_ID="prj-p-checkout-api-8421"

# 1. Create Project inside a specific Folder with FinOps Labels
gcloud projects create "$PROJECT_ID" \
  --name="Checkout API Production" \
  --folder="$FOLDER_ID" \
  --labels="env=prod,cost-center=cc-402,owner=payments-sre"

# 2. Link Cloud Billing Account to the Project
gcloud billing projects link "$PROJECT_ID" \
  --billing-account="$BILLING_ID"

# 3. Enable required APIs explicitly
gcloud services enable \
  compute.googleapis.com \
  container.googleapis.com \
  logging.googleapis.com \
  monitoring.googleapis.com \
  --project="$PROJECT_ID"

# 4. Attach a Deletion Protection Lien so nobody can accidentally delete production!
gcloud alpha resource-manager liens create \
  --project="$PROJECT_ID" \
  --restrictions="resourcemanager.projects.delete" \
  --reason="Production workload - requires Change Advisory Board approval to remove" \
  --origin="platform-governance"

# 5. Inspect active liens on the project
gcloud alpha resource-manager liens list --project="$PROJECT_ID"

# 6. Undelete a project accidentally scheduled for deletion (within 30-day window)
gcloud projects undelete "$PROJECT_ID"
```

### Terraform HCL (Project Factory Pattern with Liens & APIs)
```hcl
resource "random_id" "project_suffix" {
  byte_length = 2
}

resource "google_project" "workload" {
  name                = "Checkout API Production"
  project_id          = "prj-p-checkout-${random_id.project_suffix.hex}"
  folder_id           = var.prod_folder_id
  billing_account     = var.billing_account_id
  auto_create_network = false
  deletion_policy     = "PREVENT" # Terraform-level guard against destroy

  labels = {
    env         = "prod"
    cost-center = "cc-402"
    managed-by  = "terraform"
  }
}

resource "google_project_service" "enabled_apis" {
  for_each = toset([
    "compute.googleapis.com",
    "container.googleapis.com",
    "secretmanager.googleapis.com",
    "cloudkms.googleapis.com",
  ])
  project                    = google_project.workload.project_id
  service                    = each.value
  disable_dependent_services = false
  disable_on_destroy         = false
}

resource "google_resource_manager_lien" "prevent_delete" {
  parent       = "projects/${google_project.workload.number}"
  restrictions = ["resourcemanager.projects.delete"]
  origin       = "terraform-project-factory"
  reason       = "Critical production project protected against accidental deletion"
}
```

---

## 7. Production Best Practices
- **Implement a Terraform "Project Factory"**: Automate project creation, billing linkage, API enablement, Shared VPC attachment, default SA disabling, budget alerts, and Resource Manager Liens through a GitOps PR pipeline.
- **Avoid "Mega-Projects"**: Putting 20 unrelated microservices into one project causes blast-radius coupling, noisy IAM policies, shared API quota exhaustion, and blurry FinOps billing attribution.
- **Set `disable_on_destroy = false` on `google_project_service` in Terraform**: Accidentally removing an API resource from Terraform state can otherwise disable `compute.googleapis.com` and forcibly destroy running VMs!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - GCP Folders Structuring Environments and Business Units](./03-GCP-Folders-Structuring-Environments-and-Business-Units.md) | [Index](../../../README.md) | [05 - GCP Organization Policies Constraints and Inheritance →](./05-GCP-Organization-Policies-Constraints-and-Inheritance.md) |
