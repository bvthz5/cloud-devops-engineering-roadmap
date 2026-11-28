# Real-World Scenarios - GCP Infrastructure as Code (Deployment Manager & Config Connector)

> **Module Focus:** Five production enterprise architecture case studies demonstrating how senior GCP platform teams solve complex IaC migration, IAM safety, self-service GitOps, zero-key multi-project CI/CD, and state decomposition challenges at scale.

---

## Scenario 1: Migrating 80 Legacy Deployment Manager Stacks to Modular Terraform + Infrastructure Manager with Zero Downtime

### Problem Statement

A financial services enterprise has 80 production GCP projects provisioned between 2019 and 2023 using **Google Cloud Deployment Manager** (`.yaml` + `.jinja` + `.py` templates). With Deployment Manager retired (March 2026 sunset), the security team also wants to eliminate the overly broad `@cloudservices.gserviceaccount.com` Editor role used by DM. Live workloads (Cloud SQL, Cloud KMS, Pub/Sub, GCS buckets, Shared VPC attachments) **cannot tolerate any downtime or resource recreation**.

### Architecture Diagram

```
Legacy Estate (80 DM Stacks)            Zero-Downtime Cutover Pipeline              Target Modern State
┌───────────────────────────┐         ┌───────────────────────────────────┐      ┌─────────────────────────────┐
│ Cloud Deployment Manager  │         │ 1. gcloud beta resource-config    │      │ Modular Terraform HCL Repo  │
│ • config.yaml + .jinja    ├────────►│    bulk-export --resource-format  ├─────►│ + Google Cloud              │
│ • Broad cloudservices SA  │         │    =terraform                     │      │   Infrastructure Manager    │
│ • Sunset / Unsupported    │         │ 2. Declarative import {} blocks   │      │ • Scoped per-layer SAs      │
└─────────────┬─────────────┘         │ 3. Verify 0 add / 0 destroy plan  │      │ • Managed Previews & Locks  │
              │                       │ 4. DM delete --delete-policy=     │      │ • Immutable Revisions       │
              └──────────────────────►│    ABANDON (keeps live GCP intact)│      └─────────────────────────────┘
                                      └───────────────────────────────────┘
```

### Production Solution

1. **Freeze & Inventory:** Lock Deployment Manager CI triggers and run a Cloud Asset Inventory export across all 80 projects to catalog every DM-managed resource alongside unmanaged Console drift.
2. **Automated HCL Export:** Run `gcloud beta resource-config bulk-export --project=<ID> --resource-format=terraform` per project to generate baseline HCL definitions and resource IDs.
3. **Refactor into Shared Modules + Declarative `import {}` Blocks:** Normalize exported HCL into reusable internal Terraform modules (wrapping official CFT modules) and generate `imports.tf` containing Terraform 1.5+ `import { to = ... id = ... }` blocks so every import is peer-reviewed in Git.
4. **Zero-Diff Verification Gate:** Execute `gcloud infra-manager previews create` (or `terraform plan`) and reject any stack showing `-/+` (force replacement) or `-` (destroy) until HCL attributes (such as `lifecycle { ignore_changes = [...] }` for legacy labels or boot disk images) achieve an exact `0 to add, 0 to change, 0 to destroy` post-import diff.
5. **Safe Retirement (`ABANDON`):** After Infrastructure Manager owns the live resources inside versioned GCS state, remove the legacy DM records **strictly with `--delete-policy=ABANDON`** so zero live infrastructure is deleted, then deprivilege the legacy `@cloudservices` Service Agent.

---

## Scenario 2: Preventing Catastrophic IAM Wipeout Caused by `google_project_iam_policy` & Enforcing Policy-as-Code with `gcloud beta terraform vet`

### Problem Statement

During a routine microservice deployment, an application engineer copied an example using `google_project_iam_policy` into a Terraform workload module to grant `roles/pubsub.publisher` to a single Service Account. When applied to staging, it **wiped out every existing IAM binding on the project**—including the GKE Service Agent (`@container-engine-robot`), Compute Engine Service Agent, and all SRE human admins—immediately causing GKE node autoscaling and Console logins to fail. Leadership mandates preventive guardrails so this can never reach production.

### Architecture Diagram

```
PR Opened with Unsafe HCL
 (google_project_iam_policy / public GCS)
              │
              ▼
┌────────────────────────────────────────────────────────────────────┐
│        Cloud Build PR Validation Pipeline (Read-Only Plan SA)      │
│                                                                    │
│  [1. Trivy / Custom OPA HCL Check]                                 │
│       └── Blocks google_project_iam_policy & google_*_iam_binding  │
│                          │                                         │
│                          ▼                                         │
│  [2. terraform plan -out=plan.bin && terraform show -json]         │
│                          │                                         │
│                          ▼                                         │
│  [3. gcloud beta terraform vet tfplan.json --policy-library=...]   │
│       └── Evaluates CAI assets against Rego Constraints:           │
│           • Protect Google-managed Service Agents                  │
│           • Block roles/owner & allUsers on GCS                    │
│           • Enforce CMEK & Private IP on Cloud SQL                 │
└──────────────────────────────────┬─────────────────────────────────┘
                                   │ Violation Found? ──► HARD FAIL PR!
```

### Production Solution

1. **Immediate Remediation & Standard Mandate:** Replace `google_project_iam_policy` with additive **`google_project_iam_member`** across all workload repositories. Restore accidentally dropped Google Service Agents using `gcloud beta services identity create` and Cloud Audit Log snapshots of the previous IAM policy.
2. **Shift-Left Static Gate:** Add an OPA/Conftest (or Semgrep/Trivy custom rule) check in `cloudbuild-plan.yaml` that immediately fails any Pull Request referencing `google_project_iam_policy`, `google_folder_iam_policy`, or `google_organization_iam_policy` outside the dedicated Security Governance repo.
3. **Runtime Plan Policy Validation (`gcloud beta terraform vet`):** Convert every PR's `tfplan.binary` into `tfplan.json` and run `gcloud beta terraform vet` against the central Google Cloud Policy Library (ConstraintTemplates + Constraints) to catch high-privilege grants, missing UBLA, public SQL IPs, and disallowed regions **before** merge.
4. **Defense-in-Depth IAM Separation:** Strip `roles/resourcemanager.projectIamAdmin` from workload Apply SAs; use IAM Conditions (`api.getAttribute('iam.googleapis.com/modifiedGrantsByRole', [])`) or delegated IAM boundaries so an application pipeline can only grant pre-approved workload roles.

---

## Scenario 3: Multi-Team Platform Engineering Self-Service Infrastructure via GKE Config Connector + ArgoCD

### Problem Statement

A SaaS company has 18 product squads deploying 120 microservices onto shared multi-tenant GKE clusters. Every time a squad needs a new Pub/Sub topic, Memorystore Redis instance, or Cloud SQL database, they open a Jira ticket for the 4-person Platform Team to edit Terraform—creating a 5-day bottleneck. Worse, developers occasionally tweak staging Pub/Sub dead-letter policies manually in the Console, causing hidden drift.

### Architecture Diagram

```
Product Squad Git Repo (Single PR: App + Cloud CRDs)
   ├── k8s/deployment.yaml
   └── infra/pubsub-topic.yaml + sql-instance.yaml
                      │
                      ▼ (ArgoCD / Config Sync)
┌─────────────────────────────────────────────────────────────────────────┐
│             Shared GKE Cluster (Config Connector: Namespaced Mode)      │
│                                                                         │
│  Namespace: squad-checkout              Namespace: squad-billing        │
│  ├─ ConfigConnectorContext              ├─ ConfigConnectorContext       │
│  │  SA: kcc-checkout@checkout-prod      │  SA: kcc-billing@billing-prod │
│  └─ CRDs: PubSubTopic, SQLInstance      └─ CRDs: StorageBucket, IAM     │
│             │                                       │                   │
│             ▼ (Workload Identity Federation)        ▼                   │
│  cnrm-controller-manager-squad-checkout  cnrm-controller-manager-billing│
└─────────────────────┬───────────────────────────────┬───────────────────┘
                      ▼                               ▼
          GCP Project: checkout-prod      GCP Project: billing-prod
```

### Production Solution

1. **Two-Tier Split Ownership:** Keep **Terraform** strictly for Layer 0–3 platform infrastructure (Org, Shared VPC, GKE clusters, Project Factory, and provisioning each squad's Config Connector namespace + GCP SA). Empower squads with **Config Connector** for Layer 4 app-adjacent resources.
2. **Multi-Tenant Isolation via Namespaced Mode:** Configure `ConfigConnector` in `mode: namespaced`. Each squad receives a dedicated namespace with its own `ConfigConnectorContext` bound via **GKE Workload Identity** to a project-scoped GCP SA—guaranteeing Squad A cannot touch Squad B's GCP project.
3. **Self-Service Guardrails:** Enable **Policy Controller (OPA Gatekeeper)** in GKE to enforce mandatory annotations (`cnrm.cloud.google.com/deletion-policy: abandon` on `SQLInstance`, `uniformBucketLevelAccess: true` on `StorageBucket`) and set `stateIntoSpec: Absent` to prevent ArgoCD sync loops.
4. **Zero Drift & Zero Tickets:** Squad deployment lead time drops from 5 days to 8 minutes in one unified Git PR, while Config Connector's continuous reconciliation loop auto-heals unauthorized Console modifications within ~10 minutes.

---

## Scenario 4: Zero-Key CI/CD Terraform Automation Across 50 GCP Projects Using Service Account Impersonation & Isolated GCS State Buckets

### Problem Statement

A fast-growing media enterprise runs Terraform from GitHub Actions across 50 GCP projects. Previously, engineers generated 50 long-lived Service Account JSON keys and pasted them into GitHub Secrets. Following an external security audit flagging unrotated static keys and shared privileges between PR previews and production applies, the organization must achieve **100% keyless CI/CD** with strict blast-radius containment.

### Architecture Diagram

```
GitHub Actions Workflow (OIDC JWT Token — Zero Static Secrets!)
   │  Claims: repo=acme/gcp-infra, ref=refs/heads/main
   ▼
GCP Workload Identity Pool & Provider (Seed Project: acme-iac-seed)
   │  Attribute Condition: assertion.repository == "acme/gcp-infra"
   ├──► PR Workflow (any branch) ──► Impersonates: tf-plan-ro@acme-iac-seed (Read-Only)
   └──► Main Branch (protected)  ──► Impersonates: tf-apply-env@acme-iac-seed (Scoped Write)
                                          │
                    ┌─────────────────────┴──────────────────────┐
                    ▼                                            ▼
      GCS State Bucket (CMEK + UBLA + Versioning)       50 Target Service Projects
      • IAM Condition locks SA to its exact prefix      • Scoped roles per project folder
```

### Production Solution

1. **Eliminate All JSON Keys & Lock Down via Org Policy:** Delete all 50 static SA keys and enforce `constraints/iam.disableServiceAccountKeyCreation` at the GCP Organization root so no new static keys can ever be created.
2. **Workload Identity Federation (WIF) for GitHub OIDC:** Provision a Workload Identity Pool in the central Seed Project with strict OIDC attribute conditions restricting token exchange to `acme-corp/gcp-infra`. Bind the production Apply SA exclusively to `principalSet://.../attribute.ref/refs/heads/main` (or a GitHub Environment with required reviewers).
3. **Dual-SA Plan/Apply Architecture:** Route PR workflows to a read-only `tf-plan-ro` SA and post-merge workflows to environment-scoped Apply SAs (`tf-dev-apply`, `tf-prod-apply`).
4. **Prefix-Isolated GCS Remote State:** Store state in CMEK-encrypted, versioned GCS buckets with IAM Conditions pinning each SA to its exact prefix (e.g., `objects/env/dev/` vs. `objects/env/prod/`), ensuring a compromised non-prod runner cannot read production state secrets.

---

## Scenario 5: Resolving Blast Radius & Slow Plans by Refactoring a Monolithic Terraform State into Layered Cloud Foundation Fabric Stacks

### Problem Statement

An e-commerce company started on GCP with a single Terraform root directory containing 1,800 resources—Folders, Shared VPC, 12 GKE clusters, 25 Cloud SQL databases, Cloud Armor policies, and 400 IAM bindings—all sharing one massive `default.tfstate`. Every `terraform plan` takes 22 minutes, teams constantly hit `Error acquiring the state lock` waiting on each other, and an error in a dev Cloud Run variable once blocked a critical production firewall patch.

### Architecture Diagram

```
BEFORE (Monolithic State — 1,800 Resources)        AFTER (Layered Decoupled Roots)
┌─────────────────────────────────────────┐       ┌──────────────────────────────────────┐
│  1 State File: default.tfstate          │       │ 0-bootstrap/   (Seed + GCS State)    │
│  • 22-minute plans                      │       ├──────────────────────────────────────┤
│  • Global lock bottleneck               │  ───► │ 1-org/         (Folders, Org Policy) │
│  • Single blast radius (Dev + Prod!)    │       ├──────────────────────────────────────┤
│                                         │       │ 2-networking/  (Shared VPC, NAT, DNS)│
└─────────────────────────────────────────┘       ├──────────────────────────────────────┤
                                                  │ 3-projects/    (Service Projects)    │
                                                  ├──────────────────────────────────────┤
                                                  │ 4-workloads/   (Per-App / Per-Env!)  │
                                                  └──────────────────────────────────────┘
```

### Production Solution

1. **Design 5 Domain-Aligned Layers:** Split the monolith into Bootstrap, Org Governance, Shared Networking, Project Factory, and per-application/per-environment Workload stacks, each with its own GCS state prefix (`env/<env>/<layer>`) and dedicated Service Account.
2. **Safe Zero-Downtime State Surgery (`moved` / `removed` + `import`):**
   - Back up the monolithic state (`gcloud storage cp`) and rely on GCS Object Versioning for instant rollback.
   - For each target child stack (starting with lowest-risk Dev workloads), write declarative `import {}` blocks in the new stack, verify `0 to add, 0 to destroy`, and apply the import.
   - In the legacy monolith, add Terraform 1.7+ `removed { from = ... lifecycle { destroy = false } }` blocks (or `terraform state rm`) so the monolith forgets the resource **without destroying it in GCP**.
3. **Decouple Cross-Layer Inputs:** Replace monolithic attribute cross-references with clean native GCP data sources (`data "google_compute_subnetwork"`) and explicit per-stack `.tfvars` files—cutting average `terraform plan` times from 22 minutes to under 35 seconds and eliminating cross-team lock contention completely.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Automating IaC Pipelines with Cloud Build and Terraform](./06-Automating-IaC-Pipelines-with-Cloud-Build-and-Terraform.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
