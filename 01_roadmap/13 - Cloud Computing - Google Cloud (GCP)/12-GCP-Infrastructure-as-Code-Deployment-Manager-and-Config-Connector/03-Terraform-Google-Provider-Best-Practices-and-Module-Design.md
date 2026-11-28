# Terraform Google Provider Best Practices and Module Design

> **Module Focus:** Designing secure, scalable, production-grade Terraform codebases for Google Cloud—covering `google` vs. `google-beta` providers, keyless authentication patterns, Cloud Foundation Toolkit (CFT) modules, layered state architecture, safe IAM resource patterns, and defensive HCL engineering.

---

## 1. The `google` vs. `google-beta` Providers

Google Cloud exposes APIs across two primary stability channels: **GA (`v1`)** and **Beta / Preview (`v1beta1`)**. Terraform mirrors this split with two separate provider plugins built from the same Magic Modules upstream repository:

- **`hashicorp/google`:** Targets Generally Available (GA) GCP APIs covered by Google Cloud SLAs. Use this as the default for all production resources.
- **`hashicorp/google-beta`:** Targets Beta/Preview API endpoints and newer resource arguments (for example, newly launched GKE features, Cloud Run v2 preview flags, or VPC Service Controls preview attributes) before they graduate to GA.

### Pinning Both Providers Safely

You can declare **both** providers in the same Terraform configuration and opt into `google-beta` **explicitly per resource** using the `provider = google-beta` meta-argument—never switch an entire production module blindly to `google-beta`.

```hcl
# versions.tf — Always pin Terraform and provider major versions
terraform {
  required_version = ">= 1.6.0, < 2.0.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.12"
    }
    google-beta = {
      source  = "hashicorp/google-beta"
      version = "~> 6.12"
    }
  }
}

provider "google" {
  project               = var.project_id
  region                = var.region
  user_project_override = true
  billing_project       = var.project_id
}

provider "google-beta" {
  project               = var.project_id
  region                = var.region
  user_project_override = true
  billing_project       = var.project_id
}

# Opt-in strictly on a resource requiring a Beta API feature
resource "google_compute_security_policy" "adaptive_edge" {
  provider = google-beta
  name     = "prod-adaptive-armor-policy"
  type     = "CLOUD_ARMOR"

  adaptive_protection_config {
    layer_7_ddos_defense_config {
      enable          = true
      rule_visibility = "STANDARD"
    }
  }
}
```

> **Tip (`user_project_override = true`):** When running Terraform with user ADC credentials or a central Automation Project SA, certain APIs (such as Cloud Quota, Cloud Identity, or Billing) bill quota against the caller's default project unless `user_project_override = true` and `billing_project` are configured.

---

## 2. Keyless Authentication Hierarchy (NEVER Use Static JSON Keys)

Exporting long-lived Service Account JSON keys (`credentials = file("key.json")`) is one of the highest-severity anti-patterns on GCP. Leaked keys bypass MFA, do not expire automatically, and complicate attribution in Cloud Audit Logs.

Follow this **strict authentication hierarchy** by environment:

| Execution Environment | Recommended Authentication Method | Token Lifetime |
| :--- | :--- | :--- |
| **Local Developer Workstation** | Application Default Credentials (`gcloud auth application-default login`) + **Service Account Impersonation** | 1 hour (short-lived OAuth2) |
| **GitHub Actions / GitLab CI / Bitbucket** | **Workload Identity Federation (WIF)** via OIDC token exchange + SA Impersonation | Short-lived OIDC + STS token |
| **Cloud Build / Cloud Infrastructure Manager / GCE** | **Attached Workload Service Account** via GCE Metadata Server (`169.254.169.254`) | Auto-rotated short-lived token |

### Implementing Service Account Impersonation in Terraform

With SA impersonation, engineers hold **zero direct write permissions** on production resources. Instead, they only hold `roles/iam.serviceAccountTokenCreator` on a scoped Terraform Service Account, and every action appears in Cloud Audit Logs with **both** the caller's email (`delegationChain`) and the impersonated SA.

```bash
# 1. Authenticate locally using user ADC (no JSON key file!)
gcloud auth application-default login

# 2. Option A: Pass impersonation via environment variable (cleanest for local runs)
export GOOGLE_IMPERSONATE_SERVICE_ACCOUNT="tf-prod-net-admin@acme-iac-seed.iam.gserviceaccount.com"
terraform plan
```

```hcl
# Option B: Explicit token minting inside provider configuration
variable "terraform_service_account" {
  description = "Email of the GCP Service Account Terraform will impersonate"
  type        = string
}

provider "google" {
  alias = "impersonation"
  scopes = [
    "https://www.googleapis.com/auth/cloud-platform",
    "https://www.googleapis.com/auth/userinfo.email",
  ]
}

data "google_service_account_access_token" "default" {
  provider               = google.impersonation
  target_service_account = var.terraform_service_account
  scopes                 = ["userinfo-email", "cloud-platform"]
  lifetime               = "1200s" # 20 minutes
}

provider "google" {
  project      = var.project_id
  region       = var.region
  access_token = data.google_service_account_access_token.default.access_token
}
```

---

## 3. Cloud Foundation Toolkit (CFT) & Official Google Modules

Before writing custom HCL from scratch for complex GCP constructs (such as Shared VPCs, Project Factory pipelines, GKE Private Autopilot/Standard clusters, or Organization Policies), evaluate Google's officially maintained **`terraform-google-modules`** registry modules (part of the **Cloud Foundation Toolkit**) and **Cloud Foundation Fabric**:

| CFT Module | Registry Source | What It Abstracts Safely |
| :--- | :--- | :--- |
| **Project Factory** | `terraform-google-modules/project-factory/google` | Creates projects, links billing, enables APIs, configures Shared VPC attachment, disables default VPC |
| **Network** | `terraform-google-modules/network/google` | Custom VPCs, subnets, secondary Pod/Service ranges, Cloud NAT, Private Google Access, firewall rules |
| **Kubernetes Engine** | `terraform-google-modules/kubernetes-engine/google` | Private GKE clusters, Workload Identity, shielded nodes, node pools, release channels, master authorized networks |
| **Cloud IAM** | `terraform-google-modules/iam/google` | Non-authoritative bindings across Org, Folder, Project, GCS, KMS, and Service Accounts |
| **Bootstrap** | `terraform-google-modules/bootstrap/google` | Seed project, GCS Terraform state buckets, CI/CD Cloud Build / WIF foundation |

```hcl
# Example: Pinning an official CFT module with an explicit version constraint
module "project_factory" {
  source  = "terraform-google-modules/project-factory/google"
  version = "~> 17.0"

  name                    = "acme-payments-prod"
  random_project_id       = true
  org_id                  = var.org_id
  folder_id               = var.prod_folder_id
  billing_account         = var.billing_account
  auto_create_network     = false # Always disable the insecure default VPC
  default_service_account = "deprivilege"

  activate_apis = [
    "compute.googleapis.com",
    "container.googleapis.com",
    "cloudkms.googleapis.com",
    "secretmanager.googleapis.com",
  ]
}
```

---

## 4. Layered State Architecture (Minimizing Blast Radius)

Putting an entire GCP organization into a single monolithic `terraform.tfstate` creates massive operational risk: a 15-minute `terraform plan`, global lock contention across teams, and a single misconfigured `destroy` capable of wiping out production databases alongside a dev subnet.

Enterprise GCP foundations separate Terraform roots into **5 decoupled layers** (following Google's Cloud Foundation Example / FAST blueprint):

```
┌─────────────────────────────────────────────────────────────────────────┐
│ Layer 0: Bootstrap (Seed Project, GCS State Buckets, CI/CD & WIF SAs)   │
│   Frequency: Rarely changed  │ Owner: Security / Cloud Platform Admins  │
└──────────────────────────────┬──────────────────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Layer 1: Organization & Hierarchy (Folders, Org Policies, Audit Sinks)  │
│   Frequency: Monthly         │ Owner: Cloud Governance / SecOps         │
└──────────────────────────────┬──────────────────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Layer 2: Shared Networking (Host Projects, Shared VPCs, Cloud NAT, DNS) │
│   Frequency: Weekly          │ Owner: Network Engineering               │
└──────────────────────────────┬──────────────────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Layer 3: Project Factory (Service Projects, APIs, Base Project IAM)     │
│   Frequency: Daily           │ Owner: Platform Engineering              │
└──────────────────────────────┬──────────────────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Layer 4: Workloads (GKE, Cloud SQL, Cloud Run, Pub/Sub, App Buckets)    │
│   Frequency: Multiple / Day  │ Owner: Product / Application Teams       │
└─────────────────────────────────────────────────────────────────────────┘
```

Each layer has:
- Its own **GCS state prefix** (or dedicated state bucket per security boundary).
- Its own **least-privilege Service Account** (Layer 4 Workload SAs cannot modify Layer 1 Org Policies or Layer 2 Shared VPC firewalls).
- Clean inputs passed via **tfvars / outputs / data sources**, avoiding brittle cross-layer hard coupling.

---

## 5. CRITICAL GCP Anti-Pattern: IAM Resource Types (`policy` vs. `binding` vs. `member`)

The #1 cause of catastrophic production lockouts with Terraform on GCP is choosing the wrong IAM resource variant. Every GCP resource with IAM (Projects, Folders, Orgs, Buckets, Service Accounts, KMS Keys, Pub/Sub Topics) exposes **three** distinct Terraform resources with radically different blast radii:

| Terraform Resource Suffix | Authority Level | Behavior on `terraform apply` | Production Verdict |
| :--- | :--- | :--- | :--- |
| **`*_iam_policy`** (e.g., `google_project_iam_policy`) | **Authoritative for ENTIRE resource** | **WIPES OUT** every IAM role and member not listed in the policy—including Google-managed Service Agents (`@cloudservices`, `@container-engine-robot`) and human admins! | **DO NOT USE** on Projects/Folders/Orgs unless 100% of policies including Google Service Agents are centrally generated. |
| **`*_iam_binding`** (e.g., `google_project_iam_binding`) | **Authoritative for ONE role** | **OVERWRITES** all members for that specific `role` across the project. If two Terraform modules both define `roles/viewer` bindings, they fight in an infinite overwrite loop! | Use **only** when a single central module intentionally enforces exact membership of a sensitive role (e.g., `roles/owner`). |
| **`*_iam_member`** (e.g., `google_project_iam_member`) | **Additive / Non-authoritative** | Safely adds/removes a **single `(role, member)` tuple** without disturbing any other bindings or Google-managed Service Agents. | **DEFAULT CHOICE** for 95%+ of Terraform modules. |

```hcl
# SAFE PATTERN: Additive, composable, preserves Google Service Agents
resource "google_project_iam_member" "app_secret_accessor" {
  project = var.project_id
  role    = "roles/secretmanager.secretAccessor"
  member  = "serviceAccount:${google_service_account.payments_api.email}"

  condition {
    title       = "PaymentsSecretsOnly"
    description = "Restrict secret access to secrets prefixed with payments-"
    expression  = "resource.name.startsWith('projects/${var.project_number}/secrets/payments-')"
  }
}
```

---

## 6. Defensive Module Engineering Patterns

### 6.1 Always Prefer `for_each` Over `count` for Named Resources

Using `count` indexes resources by list position (`[0]`, `[1]`, `[2]`). Removing index `[0]` from a list of 3 Cloud Storage buckets or Service Accounts shifts every remaining index, causing Terraform to **destroy and recreate** innocent resources! Using `for_each` keys resources by stable map/set names (`["logs"]`, `["exports"]`).

```hcl
# BAD: Removing "billing-sa" destroys and recreates "orders-sa"!
# resource "google_service_account" "apps" {
#   count      = length(var.service_accounts)
#   account_id = var.service_accounts[count.index]
# }

# GOOD: Stable keyed resource addresses via for_each
variable "service_accounts" {
  type = map(object({
    display_name = string
    roles        = list(string)
  }))
  default = {
    "billing-api" = {
      display_name = "Billing API Workload Identity"
      roles        = ["roles/cloudsql.client", "roles/pubsub.publisher"]
    }
    "orders-api" = {
      display_name = "Orders API Workload Identity"
      roles        = ["roles/pubsub.subscriber"]
    }
  }
}

resource "google_service_account" "apps" {
  for_each     = var.service_accounts
  project      = var.project_id
  account_id   = each.key
  display_name = each.value.display_name
}
```

### 6.2 Protecting Stateful Resources and API Dependencies

1. **`lifecycle { prevent_destroy = true }`:** Add this to Cloud SQL instances, Cloud KMS Key Rings/CryptoKeys (note: GCP KMS keys cannot be truly deleted immediately anyway), Spanner instances, and production GCS data buckets to block accidental `terraform destroy`.
2. **`google_project_service` with `disable_on_destroy = false`:** Always declare required GCP APIs via `google_project_service` and pass `depends_on` to consuming resources so API activation completes first. Always set `disable_on_destroy = false`—otherwise removing a Terraform module can disable `compute.googleapis.com` across an entire shared project!

```hcl
resource "google_project_service" "required_apis" {
  for_each = toset([
    "sqladmin.googleapis.com",
    "secretmanager.googleapis.com",
    "pubsub.googleapis.com",
  ])

  project                    = var.project_id
  service                    = each.value
  disable_dependent_services = false
  disable_on_destroy         = false # CRITICAL: Prevent cascading project outages
}

resource "google_sql_database_instance" "primary_pg" {
  name                = "acme-orders-pg-prod"
  database_version    = "POSTGRES_16"
  region              = var.region
  deletion_protection = true # GCP API-level guard

  settings {
    tier = "db-custom-4-15360"
  }

  lifecycle {
    prevent_destroy = true # Terraform plan-level guard
  }

  depends_on = [google_project_service.required_apis["sqladmin.googleapis.com"]]
}
```

### 6.3 Recommended Repository & Module Layout

```text
gcp-platform-infra/
├── modules/                        # Reusable, versioned internal building blocks
│   ├── secure-gcs-bucket/
│   │   ├── main.tf
│   │   ├── variables.tf            # Strict type + validation{} rules
│   │   ├── outputs.tf
│   │   └── README.md
│   └── cloud-sql-postgres/
└── environments/                   # Thin composition roots (each has its own GCS state prefix)
    ├── dev/
    │   ├── backend.tf              # prefix = "env/dev/workloads"
    │   ├── main.tf
    │   └── terraform.tfvars
    └── prod/
        ├── backend.tf              # prefix = "env/prod/workloads"
        ├── main.tf
        └── terraform.tfvars
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Google Cloud Deployment Manager YAML Templates and Jinja2](./02-Google-Cloud-Deployment-Manager-YAML-Templates-and-Jinja2.md) | [Index](../../../README.md) | [04 - GCP Terraform Remote State Storage in GCS with State Locking →](./04-GCP-Terraform-Remote-State-Storage-in-GCS-with-State-Locking.md) |
