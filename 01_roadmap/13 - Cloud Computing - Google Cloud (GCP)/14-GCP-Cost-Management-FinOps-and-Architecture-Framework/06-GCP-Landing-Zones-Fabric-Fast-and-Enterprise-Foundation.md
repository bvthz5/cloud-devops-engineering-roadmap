# GCP Landing Zones: Fabric Fast and Enterprise Foundation

When an enterprise moves beyond a handful of ad-hoc GCP projects to 50, 200, or 1,000+ projects across multiple business units, manual setup breaks down immediately. Without a standardized **Landing Zone**, teams create inconsistent VPC CIDR overlaps, forget to enable Audit Logs, deploy VMs with public IPs, leave billing unallocated, and accumulate dangerous Organization-level IAM privileges.

A **GCP Landing Zone** is a repeatable, code-defined, security-hardened enterprise cloud foundation governing **Resource Hierarchy, IAM, Networking, Security, Logging, Billing, and Project Vending**. Google Cloud's premier open-source implementation of this architecture is **Cloud Foundation Fabric FAST**.

---

## 1. What Is Cloud Foundation Fabric FAST?

**Cloud Foundation Fabric** (`github.com/GoogleCloudPlatform/cloud-foundation-fabric`) is Google Cloud's modular, opinionated, production-grade Terraform framework. Inside it, **FAST (Fabric Automated Setup Tool / Enterprise Foundation)** splits an entire enterprise GCP estate into **loosely coupled, independently deployable Terraform stages** linked cleanly through versioned GCS output files (`*.tfvars.json`) rather than fragile monolithic Terraform state files.

### Why Modular Staged Foundations Beat Monolithic Terraform
* **Blast-Radius Isolation**: A change to a single team's Project Factory cannot accidentally touch the Organization Bootstrap, Billing IAM, or Core Shared VPC Interconnects.
* **Least-Privilege Separation of Duties**: Each FAST stage runs under its **own dedicated impersonated Service Account** with minimal IAM permissions (e.g., Networking engineers can only apply Stage 2 Networking; Security engineers own Stage 2 Security).
* **Deterministic Stage Handoff**: Stage 0 writes machine-readable JSON outputs (folder IDs, automation SA emails, GCS state buckets) into a secure GCS outputs bucket; Stage 1, 2, and 3 consume those outputs automatically as Terraform variable files.

---

## 2. Complete Cloud Foundation Fabric FAST Architecture (Stages 0 → 3)

```
+==============================================================================+
|                     STAGE 0: BOOTSTRAP (0-bootstrap)                         |
|  - Automation Project (prj-iac-core-0) + GCS Remote State & Output Buckets   |
|  - CI/CD Workload Identity Federation (GitHub Actions / GitLab / Cloud Build)|
|  - Org-Level IAM, Billing Exports, & Aggregated Org Audit Log Sinks          |
+======================================+=======================================+
                                       | Outputs (.tfvars.json in GCS)
                                       v
+==============================================================================+
|                 STAGE 1: RESOURCE MANAGEMENT (1-resman)                      |
|  - Top-Level Folder Hierarchy:                                               |
|      [Core]  [Networking]  [Security]  [Teams / Workloads]  [Sandbox]        |
|  - Organization Policies (Allowed Regions, No SA Keys, No External IPs)      |
|  - Resource Manager Tag Keys/Values (env, cost_center) & Billing Budgets     |
|  - Creates per-stage Automation SAs & delegates Folder Admin IAM             |
+======================+===============================+=======================+
                       |                               |
          +------------+------------+     +------------+------------+
          v                         v                               v
+-----------------------+ +-----------------------+ +--------------------------+
| STAGE 2: NETWORKING   | | STAGE 2: SECURITY     | | STAGE 2: DATA / GKE BASE |
| (2-networking)        | | (2-security)          | | (Optional Platforms)     |
| - Hub-and-Spoke       | | - Centralized Cloud   | | - Shared Data Lake /     |
|   Shared VPC Hosts    | |   KMS / CMEK Project  | |   BigQuery Governance    |
|   (Landing/Prod/Dev)  | | - VPC Service Controls| | - Shared GKE Fleet Hub   |
| - Cloud Interconnect /| |   (VPC-SC) Perimeters | |                          |
|   HA VPN + CloudRouter| | - Security Command    | |                          |
| - Private Service     | |   Center (SCC) Config | |                          |
|   Connect (PSC) & NAT | | - Centralized Secrets | |                          |
| - Cloud DNS Peering & | |                       | |                          |
|   Firewall Policies   | |                       | |                          |
+-----------+-----------+ +-----------+-----------+ +------------+-------------+
            |                         |                          |
            +-------------------------+--------------------------+
                                      | Consumes Shared VPC Subnets, KMS Keys,
                                      | Folder IDs & Budgets via GCS outputs
                                      v
+==============================================================================+
|                  STAGE 3: PROJECT FACTORY (3-project-factory)                |
|  Declarative YAML-driven self-service Application Project Vending:           |
|   1. Creates GCP Project inside target Folder (Prod / Non-Prod / Sandbox)    |
|   2. Links Cloud Billing Account + creates Project Budget Alert              |
|   3. Enables approved APIs & attaches Project to Prod/Dev Shared VPC Host    |
|   4. Grants subnet compute.networkUser + KMS cryptoKeyEncrypterDecrypter     |
|   5. Applies mandatory Resource Labels & Resource Manager Tags               |
|   6. Provisions Workload Service Accounts + CI/CD WIF pools                  |
+==============================================================================+
```

---

## 3. Deep Dive Into Each FAST Stage

### Stage 0: Bootstrap (`0-bootstrap`)
* **Who runs it**: Initially run once by an Organization Administrator, then handed off to CI/CD via **Workload Identity Federation (WIF)** (zero exported JSON keys!).
* **Key Resources**:
  * **Automation Project**: Hosts Terraform state buckets (one bucket per downstream stage, enforcing strict IAM isolation), GCS stage-output bucket, and CI/CD runners.
  * **Organization-Level Audit Logging**: Aggregated Organization Log Sinks routing `Admin Activity`, `Data Access`, and `System Event` logs to a centralized **Logging Project** (BigQuery for security analytics, Cloud Storage with **Bucket Lock / WORM retention** for 7-year compliance archives, and Pub/Sub for SIEM ingestion like Chronicle/Splunk).
  * **Billing Architecture**: Configures Billing IAM (`roles/billing.user` for Stage 1/3 SAs) and provisions the FinOps BigQuery Detailed Billing Export destination.

### Stage 1: Resource Management (`1-resman`)
* **Folder Hierarchy Blueprint**:
  * `Networking` (Shared VPC Host projects, Interconnect/VPN landing project)
  * `Security` (KMS/CMEK key project, SCC, VPC-SC, central Secrets)
  * `Prod` / `Non-Prod` / `Teams` (Business-unit folders delegating workload autonomy)
  * `Sandbox` (Relaxed experimentation folder with strict low budgets & zero connectivity to Prod Shared VPC!)
* **Day-0 Organization Policies**:
  * `constraints/gcp.resourceLocations`: Restricts resource creation to approved regions (e.g., `in:us-locations` or `in:eu-locations` for GDPR residency).
  * `constraints/iam.disableServiceAccountKeyCreation`: Eliminates leaked static JSON keys across the entire Org.
  * `constraints/compute.vmExternalIpAccess`: Denies public IPv4 addresses on GCE VMs (forcing egress via Cloud NAT and ingress via Cloud Load Balancing / IAP).
  * `constraints/storage.uniformBucketLevelAccess`: Enforces pure IAM on Cloud Storage (disables legacy ACLs).
  * `constraints/compute.requireOsLogin`: Ties SSH access directly to Cloud IAM & 2FA instead of static SSH keys in VM metadata.

### Stage 2: Networking (`2-networking`)
FAST ships with battle-tested enterprise network blueprints you pick during deployment:
1. **Hub-and-Spoke with VPC Peering or Network Connectivity Center (NCC)**: A central **Landing/Hub VPC** terminates on-prem **Dedicated/Partner Interconnect** or **HA VPN**, routing traffic through centralized **Next-Generation Firewall Appliances (NVAs)** or Cloud NGFW to **Prod Shared VPC Host** and **Non-Prod Shared VPC Host** spokes.
2. **Private Service Connect (PSC) & Private Google Access**: Exposes Google APIs (`*.googleapis.com`) and managed services (Cloud SQL, AlloyDB, Vertex AI) on internal RFC 1918 IP addresses without traversing the public internet.
3. **Centralized Cloud DNS & Hierarchical Firewall Policies**: Split-horizon DNS peering between on-premises Active Directory / BIND and GCP Cloud DNS, paired with Org/Folder-level Hierarchical Firewall Policies that application teams cannot override.

### Stage 2: Security (`2-security`)
* **Centralized Cloud KMS / CMEK Project**: Separates key custodians (Security team) from data owners (Application teams). Stage 3 grants service agents `roles/cloudkms.cryptoKeyEncrypterDecrypter` on specific regional CryptoKeys without ever letting app admins delete or destroy keys.
* **VPC Service Controls (VPC-SC)**: Defines perimeter boundaries around sensitive Production data projects so even a compromised Service Account or insider cannot `bq extract` or `gcloud storage cp` data to an unauthorized external GCP project.

### Stage 3: Project Factory (`3-project-factory`)
Turns multi-week Jira networking/IAM tickets into a **5-minute GitOps Pull Request**. Developers add a concise YAML manifest describing their new service project; Platform Engineering approves the PR, and Terraform deterministically provisions a fully compliant project hooked into the Shared VPC, CMEK, Budgets, and Tags.

---

## 4. Declarative YAML Project Factory & Terraform Example

### Sample FAST Project Factory Manifest (`data/projects/payments-ledger-prod.yaml`)

```yaml
# Declarative project request submitted via GitOps PR
billing_account: 01ABCD-23EF45-6789GH
parent: folders/987654321098 # Teams / Payments / Prod folder
prefix: acme
name: payments-ledger-prod-01

# Mandatory FinOps & Governance Labels + Inherited Resource Manager Tags
labels:
  env: prod
  cost_center: cc-4010-payments
  team: payments-core
  app: ledger-api
  data_classification: confidential

tag_bindings:
  env: env/prod
  cost_center: cost_center/cc-4010-payments

# Approved GCP APIs only
services:
  - container.googleapis.com
  - compute.googleapis.com
  - spanner.googleapis.com
  - cloudkms.googleapis.com
  - monitoring.googleapis.com

# Automatic Shared VPC Service Project Attachment + Subnet IAM
shared_vpc_service_config:
  host_project: acme-prod-net-host-0
  service_iam_grants:
    - roles/container.hostServiceAgentUser
  network_users:
    - group:payments-sre@example.com

# Centralized CMEK Grant for Spanner / GKE Disks
kms_service_agents:
  us-central1:
    - spanner
    - compute

# Automated Service Accounts & Minimal IAM
service_accounts:
  ledger-workload:
    display_name: "Ledger API Workload Identity SA"
    iam_project_roles:
      acme-payments-ledger-prod-01:
        - roles/spanner.databaseUser
        - roles/logging.logWriter
        - roles/monitoring.metricWriter

# Built-in Project Budget Alert wired to Central FinOps Pub/Sub
budgets:
  monthly-guardrail:
    amount: 15000
    thresholds: [0.5, 0.8, 1.0]
```

### Consuming FAST Stage Outputs in Terraform (`3-project-factory/main.tf`)

```hcl
module "project_factory" {
  source = "github.com/GoogleCloudPlatform/cloud-foundation-fabric//modules/project-factory?ref=v34.1.0"

  # Automatically consumes Folder IDs, Host VPCs, and KMS Keys exported by Stages 0-2
  data_defaults = {
    billing_account = var.billing_account.id
    storage_location = "US"
  }

  factories_config = {
    projects_data_path = "${path.module}/data/projects"
    budgets_data_path  = "${path.module}/data/budgets"
    context = {
      folder_ids      = var.folder_ids
      vpc_host_projects = var.host_project_ids
      kms_keys        = var.kms_keys
      pubsub_topics   = var.finops_pubsub_topics
    }
  }
}
```

---

## 5. Comparing GCP Enterprise Foundation Approaches

| Feature | Cloud Foundation Fabric FAST *(Recommended)* | Terraform Example Foundation (`terraform-example-foundation`) | Cloud Console Setup Checklist (Landing Zone UI) |
| :--- | :--- | :--- | :--- |
| **Maintainer** | Google Cloud Professional Services / CFT (Open Source) | Google Cloud Foundation Toolkit (CFT / Google Solutions) | Google Cloud Console Guided Wizard |
| **Architecture Style** | Highly modular, self-contained **Fabric modules** (minimal external module dependencies) + YAML factories | Uses official `terraform-google-modules/*` registry modules across 5 sequential Git repos (`0-bootstrap` to `5-app-infra`) | UI-driven guided setup generating starter Terraform / Console configs |
| **State & Output Passing** | Native GCS `.tfvars.json` stage outputs (clean, decoupled, easy local & CI runs) | Terraform `remote_state` data sources between stage repositories | Single generated config (requires manual refactoring for scale) |
| **Project Vending** | First-class declarative **YAML Project Factory** (`data/projects/*.yaml`) | Dedicated `4-projects` Terraform repo using `project-factory` module | Manual per-project console setup or basic scripts |
| **Customization Speed** | Very fast — swap Hub-and-Spoke, NCC, NVA, or GKE add-ons cleanly | Structured & strict — closely aligned with Google's official CIS Security Foundations Blueprint | Fast initial Day-0 PoC, poor Day-2 multi-team scalability |
| **Best Fit** | Production enterprises (20–2,000+ projects) wanting clean modular IaC + GitOps YAML factories | Strictly regulated orgs aligning verbatim to Google's official CIS Benchmark repo structure | Small startups (< 10 projects) bootstrapping their very first Organization |

---

## Key Takeaways

1. **Build Your Landing Zone Before Migrating Workloads**: Retrofitting Shared VPCs, Organization Policies, and centralized KMS across 100 existing ClickOps projects is 10x harder than establishing Stages 0–2 upfront.
2. **Isolate Terraform State by Blast Radius**: Cloud Foundation Fabric FAST splits Bootstrap, Resource Management, Networking, Security, and Project Vending into discrete stages with dedicated WIF Service Accounts.
3. **Shift to YAML-Driven Project Factories**: Empower product teams to request compliant, tagged, budgeted, Shared-VPC-attached projects via Pull Requests in minutes rather than filing multi-week tickets.
4. **Enforce Day-0 Guardrails via Org Policies**: Eliminate whole classes of risk (leaked SA keys, unapproved regions, rogue public VM IPs) at the Organization and Folder root from Day 1.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - Google Cloud Architecture Framework 5 Pillars](./05-Google-Cloud-Architecture-Framework-5-Pillars.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
