# 01 - GCP Resource Hierarchy Architecture: Organization, Folders, Projects & Resources

Google Cloud Platform (GCP) structures every cloud asset inside a strict, top-down tree known as the **Resource Hierarchy**. Unlike flat account models where access and guardrails must be re-applied repeatedly, GCP's 4-tier hierarchy provides two foundational mechanisms simultaneously: **ownership/lifecycle containment** (every resource has exactly one parent) and **top-down policy inheritance** (IAM allow/deny policies, Organization Policies, and Tags flow downward from ancestors to descendants).

---

## 1. The 4-Tier GCP Resource Hierarchy

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                          GOOGLE CLOUD RESOURCE HIERARCHY                               │
│                                                                                        │
│  TIER 1: ORGANIZATION NODE  (organizations/123456789012  |  Domain: acme-corp.com)     │
│          • Provisioned automatically via Cloud Identity or Google Workspace            │
│          • Single root of trust, billing ownership, and org-wide guardrails            │
│                                      │                                                 │
│          ┌───────────────────────────┼───────────────────────────┐                     │
│          ▼                           ▼                           ▼                     │
│  TIER 2: FOLDERS  (Up to 10 levels deep; optional logical isolation units)             │
│  ┌───────────────────────┐   ┌───────────────────────┐   ┌───────────────────────┐     │
│  │ Folder: fldr-common   │   │ Folder: fldr-prod     │   │ Folder: fldr-nonprod  │     │
│  │ (Shared Services)     │   │ ├── fldr-payments     │   │ ├── fldr-dev          │     │
│  │                       │   │ └── fldr-analytics    │   │ └── fldr-sandbox      │     │
│  └───────────┬───────────┘   └───────────┬───────────┘   └───────────┬───────────┘     │
│              │                           │                           │                 │
│              ▼                           ▼                           ▼                 │
│  TIER 3: PROJECTS  (Mandatory billing, API, quota, and trust boundary)                 │
│  ┌───────────────────────┐   ┌───────────────────────┐   ┌───────────────────────┐     │
│  │ prj-c-shared-vpc-01   │   │ prj-p-checkout-api    │   │ prj-d-checkout-api    │     │
│  │ (Host VPC / DNS / KMS)│   │ (Billing: CC-Prod)    │   │ (Billing: CC-Eng)     │     │
│  └───────────┬───────────┘   └───────────┬───────────┘   └───────────┬───────────┘     │
│              │                           │                           │                 │
│              ▼                           ▼                           ▼                 │
│  TIER 4: RESOURCES  (Regional, Zonal, Dual-Region, Multi-Region, or Global)            │
│  • Global VPC, Cloud DNS     • GKE Cluster, Cloud SQL    • GCE Dev VMs, GCS Buckets    │
│  • Interconnect, Cloud KMS   • Pub/Sub, Spanner          • Artifact Registry           │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Core Architectural Rules & Inheritance Mechanics

### Strict Tree Topology (Single Parent Rule)
- Every resource (a Compute Engine VM, Cloud Storage bucket, BigQuery dataset, or GKE cluster) belongs to **exactly one Project**.
- Every Project belongs to **at most one parent** (either a Folder, directly under the Organization, or—for personal/unmanaged accounts—no Organization at all).
- Every Folder belongs to **exactly one parent** (either the Organization or another Folder) up to a hard maximum depth of **10 nested Folder levels** beneath the Organization node.

### How Policy Inheritance Flows Downward
Three distinct control planes evaluate downward through the hierarchy, each with subtle, interview-critical differences:

| Control Plane | Direction | Union vs. Override Behavior | Can a Child Block a Parent? |
| :--- | :--- | :--- | :--- |
| **IAM Allow Policies** | Top → Down | **Additive Union** — Effective permissions are the union of policies on Organization + all ancestor Folders + Project + Resource. | **No.** A Project Owner cannot revoke an IAM role granted at the Organization or Folder level. |
| **IAM Deny Policies** | Top → Down | **Always Wins** — Explicit `DENY` at Org/Folder/Project overrides any `ALLOW` policy anywhere in the tree, even `roles/owner`. | **No** (unless explicitly listed in `exceptionPrincipals` on the Deny rule). |
| **Organization Policies** | Top → Down | **Inherits with Optional Override** — Child nodes inherit parent constraints by default, but an Org Policy Admin can override or merge at a lower Folder/Project. | **Only** by a principal holding `roles/orgpolicy.policyAdmin` (granted at Org level). |
| **Resource Manager Tags** | Top → Down | **Inherited Key/Value Metadata** — Tags attached to an Org/Folder are inherited by descendant Projects and Resources for Conditional IAM & Firewall rules. | **No**, child nodes can only attach additional tag values for different tag keys. |

### Billing Accounts Are Orthogonal to the Hierarchy
A common misconception is that Billing Accounts sit inside Folders. In reality, **Cloud Billing Accounts exist parallel to the Resource Hierarchy** (owned by the Organization for visibility, but linked directly to individual Projects in a many-to-one relationship):
- One Cloud Billing Account can pay for hundreds of Projects spread across completely different Folders.
- One Project can link to **at most one** active Cloud Billing Account at a time.
- Folders themselves **cannot** be directly linked to a Billing Account (though Cloud Billing reports can aggregate spend by Folder hierarchy automatically).

---

## 3. Cross-Cloud Comparison: GCP vs. AWS vs. Azure

| Governance Concept | Google Cloud (GCP) | Amazon Web Services (AWS) | Microsoft Azure |
| :--- | :--- | :--- | :--- |
| **Root Identity Provider** | Cloud Identity / Google Workspace | AWS IAM Identity Center / Root Account | Microsoft Entra ID Tenant |
| **Top Governance Root** | Organization Node | AWS Organizations Root | Tenant Root Management Group |
| **Hierarchical Grouping** | Folders (up to 10 levels) | Organizational Units / OUs (up to 5 levels) | Management Groups (up to 6 levels) |
| **Workload & Quota Boundary** | **Project** | **AWS Account** | **Subscription** (+ Resource Group) |
| **Guardrail Enforcement** | Organization Policies (`constraints/*`) | Service Control Policies (SCPs) | Azure Policy |
| **Billing Container** | Cloud Billing Account (linked per Project) | Consolidated Billing (Management Account) | Billing Scope / Subscription |

---

## 4. Resource Scoping Inside a Project

Once inside a Project, every GCP resource has a **location scope** that determines its blast radius, availability SLA, and API endpoint:

| Scope | Blast Radius | Examples of GCP Resources |
| :--- | :--- | :--- |
| **Global** | Multi-continental Google backbone | VPC Networks, Firewall Rules, Cloud DNS, Global External Application Load Balancer, Persistent Disk Snapshots, Custom Images, IAM Policies |
| **Multi-Regional** | Geo-redundant across ≥2 regions in a continent (`US`, `EU`, `ASIA`) | Cloud Storage Multi-Region buckets, BigQuery Multi-Region datasets, Cloud Spanner multi-region configs, Artifact Registry multi-region repos |
| **Dual-Regional** | Exact pair of customer-chosen regions (e.g., `us-central1` + `us-east1`) | Cloud Storage Dual-Region buckets (with optional Turbo Replication 15-min RPO) |
| **Regional** | Replicated across multiple zones inside one region (e.g., `us-central1`) | Subnets, Cloud NAT, Cloud Router, Regional MIGs, Regional Persistent Disks, Cloud SQL HA, Regional GKE Clusters, Cloud Run |
| **Zonal** | Single fault domain / data center cluster (e.g., `us-central1-a`) | GCE VM Instances, Zonal Persistent Disks, Local SSDs, Zonal GKE Clusters, Filestore Basic instances |

---

## 5. Foundation Step-by-Step Inspection & Automation

### Google Cloud Console Walkthrough
1. Open **`https://console.cloud.google.com`**.
2. Click the **Project Picker** dropdown in the top blue navigation bar (next to the Google Cloud logo).
3. Select your **Organization** dropdown at the top of the modal to view the full expandable tree of Folders and Projects.
4. Navigate to **IAM & Admin → Manage Resources** (`console.cloud.google.com/cloud-resource-manager`) to inspect the entire hierarchy tree, view Project Numbers/IDs, move Projects between Folders, and audit IAM policies per node.

### `gcloud` CLI Commands
```bash
# 1. List all Organizations visible to your identity
gcloud organizations list

# 2. List top-level Folders inside an Organization
gcloud resource-manager folders list --organization="123456789012"

# 3. List child Folders under a parent Folder
gcloud resource-manager folders list --folder="987654321098"

# 4. List all Projects with their parent Folder/Org ID and lifecycle state
gcloud projects list \
  --format="table(projectId, projectNumber, parent.type, parent.id, lifecycleState)"

# 5. Inspect the complete ancestor chain (Project -> Folders -> Organization) for a project
gcloud projects get-ancestors my-prod-checkout-api
```

### Terraform HCL (`google_*` Data Sources & Resource Tree)
```hcl
# Discover Organization metadata dynamically by domain
data "google_organization" "acme" {
  domain = "acme-corp.com"
}

# Create a top-level Production folder under the Organization
resource "google_folder" "production" {
  display_name = "fldr-production"
  parent       = data.google_organization.acme.name # "organizations/123456789012"
}

# Create a nested Workload folder under Production
resource "google_folder" "payments" {
  display_name = "fldr-payments"
  parent       = google_folder.production.name # "folders/987654321098"
}

# Create a Project anchored inside the nested folder
resource "google_project" "checkout_api" {
  name                = "Checkout API Production"
  project_id          = "prj-p-checkout-api-8421"
  folder_id           = google_folder.payments.folder_id
  billing_account     = var.billing_account_id
  auto_create_network = false # Never deploy the insecure default VPC
}
```

---

## 6. Production Best Practices
- **Never deploy production workloads in a "No Organization" personal account**: Without an Organization node, you lose Folders, Organization Policies, Shared VPC, VPC Service Controls, and centralized Cloud Asset Inventory.
- **Disable the Default VPC everywhere**: Set `auto_create_network = false` in Terraform and enforce `constraints/compute.skipDefaultNetworkCreation` at the Organization level so every new project starts with zero permissive firewall rules.
- **Design for Project-per-Environment-per-Workload**: Treat GCP Projects like AWS Accounts—isolate `dev`, `staging`, and `prod` into separate Projects under separate Folders rather than sharing one mega-project across environments.
- **Audit effective IAM regularly**: Because IAM Allow policies are purely additive down the tree, granting `roles/editor` at the Organization or top Folder permanently grants write privileges across every descendant Project.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Section (12 - Cloud Computing - Azure)](../../12%20-%20Cloud%20Computing%20-%20Azure/14-Azure-Cost-Management-FinOps-and-Well-Architected/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Google Cloud Organizations Setup and Domain Verification →](./02-Google-Cloud-Organizations-Setup-and-Domain-Verification.md) |
