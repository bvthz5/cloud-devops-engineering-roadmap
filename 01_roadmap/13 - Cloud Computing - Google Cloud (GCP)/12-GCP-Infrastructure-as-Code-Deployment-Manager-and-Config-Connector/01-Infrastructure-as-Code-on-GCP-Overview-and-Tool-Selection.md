# Infrastructure as Code on GCP: Overview and Tool Selection

> **Module Focus:** Understanding the complete Google Cloud Infrastructure as Code (IaC) ecosystem—comparing **Terraform / OpenTofu**, **Google Cloud Infrastructure Manager**, **Kubernetes Config Connector**, **Pulumi / Crossplane**, and the deprecated **Cloud Deployment Manager**—so you can architect the right provisioning control plane for your organization.

---

## 1. Why Infrastructure as Code Matters on Google Cloud

Modern Google Cloud Platform (GCP) environments span dozens to thousands of isolated **GCP Projects** organized under **Organizations** and **Folders**, interconnected through **Shared VPCs**, governed by **Organization Policies**, and protected by fine-grained **Cloud IAM** bindings. Managing this hierarchy manually in the Google Cloud Console introduces:

- **Configuration Drift:** Ad-hoc console edits silently diverge production from staging, turning routine releases into outages.
- **Permission Sprawl:** Engineers clicking through the Console require broad interactive roles (`roles/editor` or `roles/owner`) instead of automated, least-privilege CI/CD pipelines.
- **Non-Reproducible Disaster Recovery:** Rebuilding a regional GKE cluster, Cloud KMS key ring, Private Service Connect attachment, and Cloud Armor policy from tribal knowledge takes days instead of minutes.
- **Audit & Compliance Gaps:** Without Git commit history, peer-reviewed pull requests, and automated policy gates (`gcloud beta terraform vet`), proving compliance for SOC 2, ISO 27001, or PCI-DSS becomes a manual nightmare.

Infrastructure as Code transforms GCP resource provisioning into **declarative, version-controlled, peer-reviewed, and testable software artifacts**.

---

## 2. The GCP Infrastructure as Code Ecosystem

Google Cloud supports multiple IaC paradigms. Rather than forcing a single tool for every layer of the stack, mature GCP organizations choose tools based on **execution model**, **state management**, **drift remediation**, and **team personas** (Platform Engineering vs. Application Teams).

```
                     ┌──────────────────────────────────────────────────┐
                     │          Git Repository (Single Source of Truth) │
                     └────────────────────────┬─────────────────────────┘
                                              │
          ┌───────────────────────────────────┼───────────────────────────────────┐
          ▼                                   ▼                                   ▼
┌─────────────────────┐          ┌─────────────────────────┐          ┌─────────────────────────┐
│  Terraform / OpenTofu│         │ Cloud Infrastructure    │          │   Config Connector      │
│  (Self-Managed CI)   │         │ Manager (Managed TF)    │          │   (Kubernetes Operator) │
├─────────────────────┤          ├─────────────────────────┤          ├─────────────────────────┤
│ • HCL declarative   │          │ • Serverless TF runner  │          │ • K8s CRDs (YAML)       │
│ • GCS remote state  │          │ • Runs via Cloud Build  │          │ • Runs inside GKE       │
│ • Multi-cloud ready │          │ • Managed revisions &   │          │ • Continuous reconcile  │
│ • Full CFT / Fabric │          │   previews via GCP API  │          │   loop (auto-heals      │
│   module ecosystem  │          │ • Native IAM & Audit    │          │   drift every ~10m)     │
└──────────┬──────────┘          └────────────┬────────────┘          └────────────┬────────────┘
           │                                  │                                    │
           └──────────────────────────────────┼────────────────────────────────────┘
                                              ▼
                     ┌──────────────────────────────────────────────────┐
                     │          Google Cloud Resource APIs              │
                     │ (Compute, GKE, IAM, Cloud SQL, GCS, KMS, VPC)    │
                     └──────────────────────────────────────────────────┘
```

### 2.1 Terraform and OpenTofu (Industry Standard)

**Terraform** (and its CNCF/Linux Foundation open-source fork **OpenTofu**) is the dominant IaC engine on GCP. Google actively co-maintains the official `hashicorp/google` and `hashicorp/google-beta` providers alongside the **Cloud Foundation Toolkit (CFT)** and **Cloud Foundation Fabric (FAST)** blueprints.

- **Model:** Declarative HCL (`*.tf`), graph-based dependency resolution, explicit state file (`terraform.tfstate`) stored in a Cloud Storage (GCS) bucket with native atomic locking.
- **Strengths:** Massive module ecosystem, day-zero coverage of GCP services via `google-beta`, multi-cloud portability (GCP + AWS + Azure + Cloudflare + Datadog), and rich policy tooling (`gcloud beta terraform vet`, Checkov, Trivy, Infracost).
- **Trade-off:** Point-in-time execution—drift is only detected when `terraform plan` is triggered by a human or scheduled pipeline.

### 2.2 Google Cloud Infrastructure Manager (Managed Serverless Terraform)

**Infrastructure Manager** (`config.googleapis.com`) is Google Cloud's fully managed, native replacement for Cloud Deployment Manager. Instead of requiring teams to maintain Terraform binaries, Cloud Build runner containers, state locks, and revision tracking themselves, Infrastructure Manager exposes Terraform execution directly as a **first-class GCP API**.

- **How It Works:** You point Infrastructure Manager at a Git repository, GCS bucket, or local directory containing standard Terraform HCL. Behind the scenes, Infrastructure Manager spins up an ephemeral **Cloud Build** worker, executes the pinned Terraform version using a designated **Service Account**, manages state locking and revision history natively, and exposes deployments as trackable GCP resources.
- **Key Features:**
  - **Managed Previews (`gcloud infra-manager previews create`):** Dry-run infrastructure diffs via API before committing changes.
  - **Immutable Revisions:** Every deployment update creates an auditable revision (`r-0`, `r-1`, ...) tied to Cloud Audit Logs.
  - **Native Lock Management:** Explicit `lock` / `unlock` APIs prevent concurrent updates across CI/CD pipelines.
  - **Zero Runner Maintenance:** Google patches and hosts the Terraform execution environment.
- **When to Prefer:** Organizations standardized on GCP + Terraform that want Google-managed execution, native IAM governance, and Cloud Console visibility without operating Terraform Cloud/Enterprise or custom CI runner fleets.

### 2.3 Kubernetes Config Connector (Continuous Reconciliation)

**Config Connector** is a Google-supported Kubernetes addon for **GKE** that lets you provision and manage GCP resources (Cloud SQL, Spanner, Pub/Sub, GCS, Cloud KMS, IAM bindings, Memorystore) using standard **Kubernetes Custom Resource Definitions (CRDs)**.

- **Model:** Controller-based **continuous reconciliation loop** (level-triggered). There is no external state file; `etcd` holds desired state and the `cnrm-controller-manager` continuously compares live GCP APIs against Kubernetes manifests.
- **Auto-Healing Drift:** If someone manually deletes a Pub/Sub subscription or weakens a Cloud SQL flag in the Console, Config Connector automatically reverts it to the declared YAML specification within minutes.
- **Unified GitOps:** Pairs seamlessly with **Config Sync** (GKE Enterprise) or **ArgoCD**, allowing application teams to commit their `Deployment`, `Service`, `SQLInstance`, and `PubSubTopic` manifests in the same Git repository.
- **Trade-off:** Requires a running GKE management cluster (chicken-and-egg problem—you still use Terraform to bootstrap the Organization, Folders, Shared VPC, and the GKE cluster itself).

### 2.4 Cloud Deployment Manager (LEGACY — Officially Sunset March 2026)

**Google Cloud Deployment Manager** was GCP's original native IaC service (analogous to AWS CloudFormation), using YAML configurations with Jinja2 or Python templates.

> **Deprecation & Sunset Notice:** Google Cloud officially deprecated Cloud Deployment Manager and **retired/sunset the service on March 31, 2026**. New deployments are blocked and existing estates must migrate to **Terraform** and/or **Google Cloud Infrastructure Manager**. You still encounter Deployment Manager in legacy enterprise environments, migration engagements, and historical architectural reviews—detailed migration mechanics are covered in Module 02.

### 2.5 Pulumi and Crossplane (Ecosystem Alternatives)

- **Pulumi:** Uses general-purpose programming languages (TypeScript, Python, Go, C#, Java) backed by the GCP Native or Terraform-bridged GCP provider. Strong fit when software engineering teams prefer real loops, unit testing frameworks (`pytest`, `jest`), and IDE type safety over HCL, while accepting Pulumi Cloud or self-managed GCS state backends.
- **Crossplane:** CNCF open-source Kubernetes control plane framework (similar to Config Connector's CRD reconciliation model, but multi-cloud via Upbound GCP providers). Ideal when building an Internal Developer Platform (IDP) that abstracts **both** AWS and GCP resources behind custom Composite Resources (`XRDs`). If you are strictly on GCP and GKE, **Config Connector** offers tighter Google support and zero third-party provider licensing overhead.

---

## 3. Comprehensive GCP IaC Comparison Matrix

| Dimension | Terraform / OpenTofu | Cloud Infrastructure Manager | Kubernetes Config Connector | Pulumi | Crossplane | Cloud Deployment Manager |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Authoring Format** | HCL (`.tf`) | Standard Terraform HCL (`.tf`) | Kubernetes YAML CRDs | TypeScript, Python, Go, C# | Kubernetes YAML CRDs / XRDs | YAML + Jinja2 / Python |
| **State Storage** | Remote GCS bucket (`default.tfstate`) | Managed GCS bucket + Revision metadata | Kubernetes `etcd` (no state file) | Pulumi Cloud or GCS bucket | Kubernetes `etcd` (no state file) | GCP internal service backend |
| **Drift Handling** | Point-in-time (`terraform plan`) | Point-in-time (`previews create`) | **Continuous auto-reconciliation** | Point-in-time (`pulumi preview`) | **Continuous auto-reconciliation** | Manual preview / update |
| **Multi-Cloud Support** | Excellent (3,000+ providers) | GCP-hosted execution (TF providers) | GCP-only (native GCP APIs) | Excellent | Excellent (AWS/GCP/Azure) | GCP-only |
| **Bootstrap Capability** | Yes (Org, Folders, Projects, VPC) | Yes (requires bootstrap SA & API) | **No** (needs GKE cluster first) | Yes | **No** (needs K8s cluster first) | Legacy only |
| **Support Status (2026)** | Active / Industry Standard | Active / Strategic GCP Service | Active / Strategic GKE Addon | Active (3rd-party) | Active (CNCF) | **Deprecated / Sunset (Mar 2026)** |
| **Learning Curve** | Low–Medium | Low (if knowing Terraform) | Medium–High (requires K8s mastery) | Low for app devs | High (K8s + Composition) | Legacy (do not invest new work) |
| **Best Fit** | Cloud Foundation, Multi-cloud, Full lifecycle | Serverless GCP-native Terraform ops | App-adjacent infra on GKE GitOps | App-dev-led infra & SDK workflows | Multi-cloud Internal Developer Platforms | Legacy migration only |

---

## 4. Architectural Decision Framework

In production GCP architectures, tool selection is rarely "either/or"—the **Two-Tier Hybrid Pattern** is widely considered the gold standard on Google Cloud:

```
START: What are you provisioning on GCP?
  │
  ├──► Core Cloud Foundation (Org Policies, Folders, Projects, Shared VPC, KMS, GKE Clusters)
  │       │
  │       ├──► Need multi-cloud or existing CI/CD (GitHub Actions / GitLab / Terraform Enterprise)?
  │       │       └──► USE: Terraform / OpenTofu + GCS Remote State
  │       │
  │       └──► Pure GCP shop wanting serverless managed execution, previews & API auditability?
  │               └──► USE: Google Cloud Infrastructure Manager (running Terraform HCL)
  │
  ├──► Application-Adjacent Cloud Resources (Cloud SQL, Pub/Sub, GCS Buckets, App IAM, Redis)
  │       │
  │       ├──► Teams already deploy apps to GKE via ArgoCD / Config Sync GitOps?
  │       │       └──► USE: Config Connector (Namespaced Mode) for continuous drift self-healing
  │       │
  │       └──► Workloads run on Cloud Run / GCE / Dataflow (not K8s-centric)?
  │               └──► USE: Terraform / Infrastructure Manager modular blueprints
  │
  └──► Existing Legacy Cloud Deployment Manager Stacks?
          └──► MIGRATE IMMEDIATELY: Bulk export to Terraform HCL + Infrastructure Manager
```

### The Production Hybrid Blueprint (Foundation + App Layer)

1. **Layer 0 & Layer 1 (Platform Team — Terraform / Infrastructure Manager):** Provisions the GCP Organization hierarchy, Folders, Billing links, Shared VPCs, Cloud Interconnect/VPN, Cloud KMS, central Logging/Monitoring sinks, and GKE clusters with Workload Identity and Config Connector enabled.
2. **Layer 2 (Application / Product Teams — Config Connector or Scoped Terraform Modules):** Application teams deploy their microservices alongside app-scoped Cloud SQL databases, Pub/Sub topics, and GCS buckets using Config Connector CRDs inside their isolated GKE namespace, governed by Kubernetes RBAC and least-privilege GCP Service Accounts.

---

## 5. Quickstart: Console UI, Infrastructure Manager CLI, and Terraform

### 5.1 Google Cloud Console Navigation

- **Infrastructure Manager:** Open **Google Cloud Console → Infrastructure Manager** (or search `Infrastructure Manager` in the top search bar) → **Deployments** to inspect active revisions, Terraform outputs, and deployment previews.
- **Terraform Export / Blueprints:** Open **Google Cloud Console → Cloud Shell** or **Solution Deployments (Jump Start Solutions)** to inspect Google-authored Terraform blueprints directly backed by Infrastructure Manager.
- **Config Connector:** Open **Google Cloud Console → Kubernetes Engine → Clusters → [Cluster Name] → Features** and verify **Config Connector** is `Enabled`.

### 5.2 Enabling and Running Google Cloud Infrastructure Manager (`gcloud infra-manager`)

```bash
# 1. Set environment variables
export PROJECT_ID="acme-platform-iac-dev"
export REGION="us-central1"
export DEPLOYMENT_ID="network-foundation-dev"
export IM_SA="infra-manager-runner@${PROJECT_ID}.iam.gserviceaccount.com"

# 2. Enable the Infrastructure Manager and Cloud Build APIs
gcloud services enable \
  config.googleapis.com \
  cloudbuild.googleapis.com \
  compute.googleapis.com \
  --project="${PROJECT_ID}"

# 3. Create a dedicated least-privilege Service Account for Infrastructure Manager
gcloud iam service-accounts create infra-manager-runner \
  --display-name="Infrastructure Manager Runner SA" \
  --project="${PROJECT_ID}"

# Grant Infrastructure Manager agent role + scoped resource roles (avoid broad roles/owner)
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${IM_SA}" \
  --role="roles/config.agent"

gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${IM_SA}" \
  --role="roles/storage.admin"

# 4. Run a Dry-Run Preview from a local Terraform directory (no changes applied yet)
gcloud infra-manager previews create "preview-001" \
  --location="${REGION}" \
  --service-account="projects/${PROJECT_ID}/serviceAccounts/${IM_SA}" \
  --local-source="./terraform-stack" \
  --input-values="project_id=${PROJECT_ID},region=${REGION}"

# Inspect the preview diff
gcloud infra-manager previews describe "preview-001" \
  --location="${REGION}"

# 5. Apply the Terraform blueprint as a managed Infrastructure Manager Deployment
gcloud infra-manager deployments apply \
  "projects/${PROJECT_ID}/locations/${REGION}/deployments/${DEPLOYMENT_ID}" \
  --service-account="projects/${PROJECT_ID}/serviceAccounts/${IM_SA}" \
  --local-source="./terraform-stack" \
  --input-values="project_id=${PROJECT_ID},region=${REGION}"

# 6. List revisions and inspect provisioned resources
gcloud infra-manager revisions list \
  --deployment="${DEPLOYMENT_ID}" \
  --location="${REGION}"
```

### 5.3 Minimal Terraform Stack Compatible with Both Local CLI and Infrastructure Manager

```hcl
# versions.tf
terraform {
  required_version = ">= 1.5.7"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }
}

# variables.tf
variable "project_id" {
  description = "Target GCP Project ID"
  type        = string
}

variable "region" {
  description = "Primary GCP Region"
  type        = string
  default     = "us-central1"
}

# main.tf
provider "google" {
  project = var.project_id
  region  = var.region
}

resource "google_storage_bucket" "artifact_archive" {
  name                        = "${var.project_id}-artifact-archive"
  location                    = var.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  versioning {
    enabled = true
  }
}
```

---

## 6. Key Architectural Takeaways

1. **Never start greenfield projects on Cloud Deployment Manager.** It is officially retired; default to **Terraform / OpenTofu** or **Google Cloud Infrastructure Manager**.
2. **Use Terraform + GCS (or Infrastructure Manager) for the Cloud Foundation layer** because it handles Org/Folder/Project bootstrapping cleanly without circular dependencies.
3. **Adopt Config Connector when GKE is your platform backbone** and you want continuous, self-healing drift remediation alongside Kubernetes GitOps (`Config Sync` / `ArgoCD`).
4. **Treat Terraform state and Runner Service Accounts as Tier-0 security assets**—never embed static JSON keys in repos or CI variables; enforce Workload Identity Federation or Service Account Impersonation.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (11-GCP-Security-Cloud-Armor-KMS-and-Security-Command-Center)](../11-GCP-Security-Cloud-Armor-KMS-and-Security-Command-Center/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Google Cloud Deployment Manager YAML Templates and Jinja2 →](./02-Google-Cloud-Deployment-Manager-YAML-Templates-and-Jinja2.md) |
