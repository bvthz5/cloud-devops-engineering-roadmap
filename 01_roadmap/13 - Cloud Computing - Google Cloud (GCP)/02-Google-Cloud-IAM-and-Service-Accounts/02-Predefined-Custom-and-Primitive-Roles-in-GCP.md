# 02 - Basic (Primitive), Predefined & Custom IAM Roles in GCP

Every authorization decision in Google Cloud revolves around **IAM Roles**—named bundles of granular API permissions (`<service>.<resource>.<verb>`). Choosing the right role tier is the difference between a compliant, least-privilege production platform and an over-privileged blast radius waiting for a breach.

---

## 1. The Three Tiers of GCP IAM Roles

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                           GCP IAM ROLE GRANULARITY SPECTRUM                            │
│                                                                                        │
│   BROADEST / DANGEROUS                                         LEAST-PRIVILEGE / EXACT │
│  ◄──────────────────────────────────────────────────────────────────────────────────►  │
│                                                                                        │
│  ┌─────────────────────────┐  ┌─────────────────────────┐  ┌────────────────────────┐  │
│  │ 1. BASIC (PRIMITIVE)    │  │ 2. PREDEFINED ROLES     │  │ 3. CUSTOM ROLES        │  │
│  │    (Legacy — AVOID!)    │  │    (Recommended Default)│  │    (Surgical Precision)│  │
│  │                         │  │                         │  │                        │  │
│  │ • roles/viewer  (~3,000)│  │ • Google-curated per    │  │ • Customer-defined     │  │
│  │ • roles/editor  (~7,000)│  │   service & job persona │  │   exact permission list│  │
│  │ • roles/owner   (~8,000)│  │ • Auto-updated by Google│  │ • Scoped to Org or     │  │
│  │                         │  │   as new APIs launch    │  │   Project (NOT Folder!)│  │
│  │ ❌ Cross-service sprawl │  │ • Supports IAM Conds    │  │ • Customer maintains   │  │
│  │ ❌ No IAM Conditions    │  │ • e.g., storage.object  │  │   newly added perms    │  │
│  │ ❌ Includes data read!  │  │   Viewer, pubsub.editor │  │ • Soft-delete 7-day    │  │
│  └─────────────────────────┘  └─────────────────────────┘  └────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Comprehensive Comparison Matrix

| Dimension | Basic (Primitive) Roles | Predefined Roles | Custom Roles |
| :--- | :--- | :--- | :--- |
| **Role ID Syntax** | `roles/viewer`, `roles/editor`, `roles/owner` | `roles/<service>.<roleName>` (e.g., `roles/bigquery.dataViewer`) | `organizations/<ORG_ID>/roles/<id>` OR `projects/<PROJ_ID>/roles/<id>` |
| **Maintained By** | Google (legacy coarse buckets) | Google (actively maintained per service) | **Customer** (must manually add new permissions as GCP services evolve) |
| **Supports IAM Conditions (CEL)?** | ❌ **No** | ✅ Yes | ✅ Yes |
| **Can Be Defined at Folder Level?** | Can be *bound* on Folders | Can be *bound* on Folders | ❌ **NO!** Custom Role *definitions* can ONLY live at **Organization** or **Project** level (an Org-level Custom Role can then be *bound* to any Folder or Project!). |
| **Limit per Org / Project** | 3 fixed roles | Thousands (Google-managed) | **300 Custom Roles per Project** / **300 Custom Roles per Organization** (max 3,000 permissions per role) |
| **Production Recommendation** | ❌ **Never use in Production** (even `roles/viewer` can read sensitive GCS data & BigQuery tables in some contexts!) | ✅ **First Choice** (covers 90%+ of enterprise least-privilege needs) | ✅ Use **only** when Predefined roles are too broad (e.g., CI/CD deployer needing exact 6 permissions) |

---

## 3. Why Basic (Primitive) Roles Are Dangerous in Production

Many engineers assume `roles/viewer` is "safe read-only metadata access" or `roles/editor` is "fine for developers." Both assumptions are dangerous:
1. **`roles/viewer` leaks sensitive data:** It includes read access to Cloud Storage objects (in legacy ACL buckets), App Engine source code, Cloud Functions source, and Cloud Logging entries! Use **`roles/browser`** (hierarchy metadata only) or **`roles/iam.securityReviewer`** instead.
2. **`roles/editor` is almost equivalent to Owner:** It bundles **7,000+ permissions** across every GCP service—allowing modification of VPC firewalls, Cloud SQL databases, Pub/Sub topics, and impersonation via default Service Accounts. The only major actions `roles/editor` lacks compared to `roles/owner` are modifying project IAM policies, deleting the project, and managing billing linkage.
3. **`roles/owner` breaks Separation of Duties:** Grants full data-plane + control-plane + IAM + billing power in a single binding.

---

## 4. Essential Predefined Roles Every GCP Engineer Must Know

| Domain | Read-Only / Audit | Operational / Write | Admin / Full Control |
| :--- | :--- | :--- | :--- |
| **Resource Hierarchy** | `roles/browser` (hierarchy metadata only) | `roles/resourcemanager.folderViewer` | `roles/resourcemanager.organizationAdmin` |
| **Compute Engine (GCE)** | `roles/compute.viewer` | `roles/compute.instanceAdmin.v1` | `roles/compute.admin` |
| **VPC Networking** | `roles/compute.networkViewer` | `roles/compute.networkUser` (Shared VPC subnet consumer!) | `roles/compute.networkAdmin`, `roles/compute.securityAdmin` (Firewalls) |
| **Cloud Storage (GCS)** | `roles/storage.objectViewer` | `roles/storage.objectUser` / `objectCreator` | `roles/storage.admin` |
| **Service Accounts** | `roles/iam.serviceAccountViewer` | `roles/iam.serviceAccountUser` (`actAs`), `roles/iam.serviceAccountTokenCreator` | `roles/iam.serviceAccountAdmin` |
| **GKE (Kubernetes)** | `roles/container.clusterViewer` | `roles/container.developer` | `roles/container.admin` |
| **Cloud SQL** | `roles/cloudsql.viewer` | `roles/cloudsql.client` (Auth Proxy connect!) | `roles/cloudsql.admin` |
| **Security & Audit** | `roles/iam.securityReviewer`, `roles/logging.privateLogViewer` | `roles/orgpolicy.policyViewer` | `roles/orgpolicy.policyAdmin` |

---

## 5. Custom Role Lifecycle, Permission Testing & Launch Stages

When creating a Custom Role, keep three operational nuances in mind:
1. **Not Every Permission Is Supported in Custom Roles:** Check `customRolesSupportLevel` (`SUPPORTED`, `TESTING`, `NOT_SUPPORTED`). For example, certain billing or legacy permissions return `NOT_SUPPORTED` and will fail creation.
2. **Launch Stage (`ALPHA`, `BETA`, `GA`, `DEPRECATED`, `DISABLED`)**: Set `stage: GA` for active production custom roles; set `stage: DISABLED` to temporarily suspend a custom role without losing its definition.
3. **7-Day Soft Delete & 30-Day Hard Purge Window:** When you delete a Custom Role (`gcloud iam roles delete`), it enters a **7-day undelete period** (during which you can run `gcloud iam roles undelete`). After 7 days, Google enters a **30-day permanent purge window** during which the Role ID cannot be reused until day 37!

---

## 6. Foundation Step-by-Step Setup

### Google Cloud Console Walkthrough
1. Open **IAM & Admin → Roles** (`console.cloud.google.com/iam-admin/roles`).
2. Select your **Organization** (preferred so the Custom Role is reusable across all Folders & Projects!) or a single Project.
3. Click **`+ CREATE ROLE`**:
   - **Title:** `VM Start Stop Operator`
   - **ID:** `vmStartStopOperator`
   - **Role launch stage:** `General Availability`
   - Click **`+ ADD PERMISSIONS`** → filter for `compute.instances.get`, `compute.instances.list`, `compute.instances.start`, `compute.instances.stop` → click **Add**.
4. Click **Create**.

### `gcloud` CLI Role Inspection & Custom Role Management
```bash
ORG_ID="123456789012"

# 1. Inspect every single permission inside a Predefined Role
gcloud iam roles describe roles/compute.networkUser

# 2. Discover which testable permissions exist on a target project/resource
gcloud iam list-testable-permissions \
  "//cloudresourcemanager.googleapis.com/projects/prj-p-checkout-api-8421" \
  --filter="name:compute.instances"

# 3. Create an Organization-level Custom Role from YAML (reusable across all Folders/Projects!)
cat << 'EOF' > vm-operator-role.yaml
title: "VM Start Stop Operator"
description: "Allows starting, stopping, and viewing Compute Engine instances without delete or SSH metadata edit rights"
stage: "GA"
includedPermissions:
  - compute.instances.get
  - compute.instances.list
  - compute.instances.start
  - compute.instances.stop
  - compute.zones.list
EOF

gcloud iam roles create vmStartStopOperator \
  --organization="$ORG_ID" \
  --file="vm-operator-role.yaml"

# 4. Bind the Org-level Custom Role to a specific Production Folder or Project
gcloud projects add-iam-policy-binding "prj-p-checkout-api-8421" \
  --member="group:ops-nightshift@acme-corp.com" \
  --role="organizations/${ORG_ID}/roles/vmStartStopOperator"

# 5. Soft-delete and restore a Custom Role within the 7-day grace period
gcloud iam roles delete vmStartStopOperator --organization="$ORG_ID"
gcloud iam roles undelete vmStartStopOperator --organization="$ORG_ID"
```

### Terraform HCL (`google_organization_iam_custom_role`)
```hcl
resource "google_organization_iam_custom_role" "vm_operator" {
  org_id      = var.org_id
  role_id     = "vmStartStopOperator"
  title       = "VM Start Stop Operator"
  description = "Least-privilege operator role for scheduled VM start/stop automation"
  stage       = "GA"

  permissions = [
    "compute.instances.get",
    "compute.instances.list",
    "compute.instances.start",
    "compute.instances.stop",
    "compute.zones.list",
  ]
}

resource "google_project_iam_member" "nightshift_vm_ops" {
  project = var.project_id
  role    = google_organization_iam_custom_role.vm_operator.name
  member  = "group:ops-nightshift@acme-corp.com"
}
```

---

## 7. Production Best Practices
- **Define Custom Roles at the Organization Level**: Never duplicate identical Custom Roles across 100 individual projects—define once at `organizations/<ORG_ID>/roles/<name>` and bind anywhere in the hierarchy.
- **Avoid Custom Roles for Fast-Moving Managed Services**: When Google launches a new GKE or BigQuery sub-feature, Google automatically updates Predefined roles (`roles/container.developer`), whereas Custom Roles silently drift and require manual maintenance.
- **Enforce `roles/iam.serviceAccountUser` Carefully**: Remember that granting someone `compute.instances.create` **plus** `roles/iam.serviceAccountUser` on a high-privilege Service Account lets them launch a VM attached to that SA and escalate privileges immediately!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - GCP IAM Architecture Principals Roles and Bindings](./01-GCP-IAM-Architecture-Principals-Roles-and-Bindings.md) | [Index](../../../README.md) | [03 - GCP Service Accounts User Managed vs Default Service Accounts →](./03-GCP-Service-Accounts-User-Managed-vs-Default-Service-Accounts.md) |
