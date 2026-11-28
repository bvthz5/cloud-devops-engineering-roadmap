# Interview Q&A - GCP Infrastructure as Code (Deployment Manager & Config Connector)

> **Module Focus:** Twelve Senior and Staff Platform / Cloud Infrastructure Engineer interview questions covering tool architecture trade-offs, GCS native locking internals, IAM blast-radius traps, keyless authentication, Policy-as-Code with `terraform vet`, multi-tenant Config Connector design, and enterprise state layering.

---

### Q1. How do you decide between Terraform, Google Cloud Infrastructure Manager, Config Connector, and Cloud Deployment Manager on GCP?

**Answer:**
- **Cloud Deployment Manager:** Never select it for new work—Google officially deprecated and sunset it on **March 31, 2026**. Only discuss it in the context of migrating legacy stacks to Terraform using `gcloud beta resource-config bulk-export --resource-format=terraform` and deleting old DM metadata with `--delete-policy=ABANDON`.
- **Terraform / OpenTofu (Self-Managed CI):** Best default for **Cloud Foundations** (Org, Folders, Projects, Shared VPC, KMS, GKE clusters) and **multi-cloud** organizations with established CI/CD (Cloud Build, GitHub Actions, GitLab, Terraform Enterprise).
- **Google Cloud Infrastructure Manager:** Best when a GCP-native team wants **Terraform HCL without maintaining runners, lock tooling, or revision tracking**—Infrastructure Manager executes Terraform serverlessly via Cloud Build behind a first-class GCP API with native previews, locks, and immutable revisions.
- **Config Connector:** Best for **GKE-centric application-adjacent infrastructure** (Cloud SQL, Pub/Sub, GCS, App IAM) where teams want **continuous self-healing drift reconciliation** and unified App + Infra GitOps via Config Sync or ArgoCD. Because Config Connector requires a running GKE cluster, mature teams pair **Terraform / Infrastructure Manager** (Foundation Layer) with **Config Connector** (Workload Layer).

---

### Q2. Why does Terraform on GCP not require an external lock table like AWS DynamoDB when using a GCS remote backend?

**Answer:**
Google Cloud Storage provides **strong global read-after-write consistency** combined with **atomic object precondition headers (`ifGenerationMatch=0`)**. When Terraform starts an apply or plan, the `gcs` backend attempts to create a `default.tflock` object next to `default.tfstate` with `ifGenerationMatch=0`. GCS atomically guarantees that only one client can create that object when none exists; any concurrent runner immediately receives HTTP `412 Precondition Failed` and safely aborts with `Error acquiring the state lock` without needing a secondary database service.

---

### Q3. Explain the exact difference between `google_project_iam_policy`, `google_project_iam_binding`, and `google_project_iam_member`. When could each cause an outage?

**Answer:**
- **`google_project_iam_policy` (Authoritative for ENTIRE project):** Replaces the entire project IAM policy with only what is listed in HCL. If you forget to include human admins or Google-managed Service Agents (`@cloudservices`, `@container-engine-robot`), applying it causes an **immediate production outage and admin lockout**. Almost never use on shared projects.
- **`google_project_iam_binding` (Authoritative for ONE role):** Overwrites *all* members holding that specific role across the project. Outage trap: if two separate Terraform stacks both define `google_project_iam_binding` for `roles/logging.logWriter`, they continuously overwrite each other's Service Accounts on every apply!
- **`google_project_iam_member` (Additive / Non-authoritative):** Manages a single `(role, member)` tuple without touching any other principals or Service Agents. This is the **safe production default** for composable modules.

---

### Q4. When should you use `google-beta` vs. `google` in Terraform, and how do you avoid exposing an entire production stack to beta API instability?

**Answer:**
The `hashicorp/google` provider targets Generally Available (`v1`) GCP APIs covered by Google Cloud SLAs, whereas `hashicorp/google-beta` exposes Beta/Preview APIs and newly launched fields before they reach GA. You should **never** point an entire module globally to `google-beta`. Instead, declare **both** `google` and `google-beta` in `required_providers` (pinned to the same minor version constraint, e.g., `~> 6.12`), leave `google` as the implicit default, and explicitly attach `provider = google-beta` **only** to the specific resource requiring a preview attribute—removing that override once the feature graduates to GA.

---

### Q5. Why are static Service Account JSON keys considered a critical anti-pattern for Terraform on GCP, and how do you authenticate securely in local dev, GitHub Actions, and Cloud Build?

**Answer:**
Static JSON keys do not automatically expire, bypass MFA, can leak into Git history or developer laptops, and obscure which human triggered an action in Cloud Audit Logs. Instead, enforce Org Policy `constraints/iam.disableServiceAccountKeyCreation` and use **100% keyless short-lived tokens**:
1. **Local Development:** `gcloud auth application-default login` (ADC) + **Service Account Impersonation** (`GOOGLE_IMPERSONATE_SERVICE_ACCOUNT` or `impersonate_service_account`), requiring only `roles/iam.serviceAccountTokenCreator` and logging full `delegationChain` audit trails.
2. **External CI (GitHub Actions / GitLab):** **Workload Identity Federation (WIF)** via OIDC token exchange restricted by repository and branch/ref conditions (`refs/heads/main`).
3. **GCP-Native CI (Cloud Build / Infrastructure Manager):** Attach a dedicated least-privilege custom Service Account directly to the Cloud Build trigger or Infrastructure Manager deployment (tokens are minted dynamically via the metadata server).

---

### Q6. How does `gcloud beta terraform vet` differ from static IaC scanners like Checkov or Trivy?

**Answer:**
Static scanners like Checkov and Trivy parse raw `.tf` files before execution—they often miss values computed dynamically inside modules, conditional expressions, `for_each` maps, or inherited GCP project/folder hierarchy context. **`gcloud beta terraform vet`** operates **post-plan** on the compiled `tfplan.json` (`terraform show -json tfplan.binary`). It translates every planned GCP change into **Cloud Asset Inventory (CAI)** asset format and validates them against your organization's **Google Cloud Policy Library** (OPA/Rego `ConstraintTemplate` + `Constraint` policies)—the exact same policy language used by GKE Policy Controller and Security Command Center. Using both together gives fast pre-plan syntax feedback plus high-accuracy post-plan compliance enforcement.

---

### Q7. Compare Config Connector Cluster Mode vs. Namespaced Mode. Why is Namespaced Mode mandatory for multi-team GKE clusters?

**Answer:**
- **Cluster Mode:** Runs a single shared `cnrm-controller-manager` pod authenticated as **one** GCP Service Account across all namespaces. Any user with permission to create CRDs in *any* namespace inherits that single SA's full GCP permissions—creating severe lateral movement and privilege escalation risk.
- **Namespaced Mode:** Spawns a dedicated `cnrm-controller-manager-<namespace>` pod for each configured tenant namespace, mapped via a `ConfigConnectorContext` resource and GKE Workload Identity to a **separate, project-scoped GCP Service Account**. Combined with Kubernetes RBAC, Team A can manage resources only in Team A's GCP project, isolating blast radius cleanly.

---

### Q8. How do you protect stateful GCP resources (like Cloud SQL or GCS buckets) from accidental deletion in BOTH Terraform and Config Connector?

**Answer:**
Use **defense-in-depth** across IaC and GCP API layers:
- **In Terraform:**
  1. Set `lifecycle { prevent_destroy = true }` in HCL (blocks `terraform plan` from scheduling destruction).
  2. Set GCP API-level guards: `deletion_protection = true` on `google_sql_database_instance`, `force_destroy = false` + `soft_delete_policy` + Bucket Lock/Retention on `google_storage_bucket`.
- **In Config Connector:**
  1. Annotate stateful CRDs with `cnrm.cloud.google.com/deletion-policy: "abandon"` so deleting the YAML file from Git removes only the Kubernetes object and leaves the live database/bucket untouched.
  2. Set `cnrm.cloud.google.com/force-destroy: "false"` on `StorageBucket` CRDs and enforce these annotations via Policy Controller (OPA Gatekeeper).

---

### Q9. How would you design a layered Terraform state architecture for a large GCP organization, and why is `terraform_remote_state` discouraged across layers?

**Answer:**
Decompose state by **ownership, change cadence, and blast radius** into 5 layers (mirroring Cloud Foundation Fabric / FAST):
1. **Layer 0 (Bootstrap):** Seed project, hardened GCS state buckets, CI/CD & WIF SAs.
2. **Layer 1 (Organization):** Folders, Organization Policies, Org Audit Log Sinks, Billing IAM.
3. **Layer 2 (Shared Networking):** Shared VPC Host projects, subnets, Cloud NAT, Interconnect, Private DNS.
4. **Layer 3 (Project Factory):** Service projects, API enablement, Shared VPC attachments, base IAM.
5. **Layer 4 (Workloads):** Per-environment, per-application GKE, Cloud SQL, Cloud Run, Pub/Sub stacks.

**Why avoid `terraform_remote_state`:** Reading another layer's `default.tfstate` requires granting lower-trust Layer 4 Workload SAs read access to the entire higher-trust Layer 2 Network state file—exposing *all* resource attributes and potentially secrets, not just outputs. Instead, query live metadata using read-only native GCP data sources (`data "google_compute_subnetwork"`) or pass explicit config outputs via Secret Manager / Cloud DNS / versioned read-only JSON manifests.

---

### Q10. Why should PR Plan pipelines and Main-Branch Apply pipelines NEVER share the same GCP Service Account?

**Answer:**
Pull Requests represent **untrusted code** submitted before peer review. Because Terraform configurations can invoke arbitrary external providers, `external` data sources, or `http` requests during `terraform plan`, running a PR under a write-privileged Apply SA allows a malicious contributor to exfiltrate credentials or pivot into production infrastructure before anyone approves the PR. Splitting identities—a **Read-Only Plan SA** on PR triggers and a **Scoped-Write Apply SA** restricted to protected `main` branches with Cloud Build Approval Gates—prevents pre-merge privilege abuse.

---

### Q11. What happens if you omit `disable_on_destroy = false` on `google_project_service` in a shared GCP project?

**Answer:**
By default in the Google provider, `disable_on_destroy` defaults to `true`. If a microservice Terraform module declares `google_project_service` for `compute.googleapis.com` or `sqladmin.googleapis.com` in a shared project and someone later runs `terraform destroy` on that single module, Terraform calls Service Usage to **disable that API across the entire GCP project**, instantaneously taking down unrelated production VMs, load balancers, or databases! Always set `disable_on_destroy = false` and `disable_dependent_services = false`, and ideally manage core API enablement at the Layer 3 Project Factory level.

---

### Q12. How do you safely migrate a live GCP resource from Cloud Deployment Manager (or manual Console creation) into Terraform without recreating it?

**Answer:**
1. Export or author the matching Terraform HCL configuration (using `gcloud beta resource-config bulk-export --resource-format=terraform` or `terraform plan -generate-config-out=...`).
2. Add a Terraform 1.5+ declarative **`import { to = <address> id = "<gcp-id>" }`** block in Git so the import is auditable and runs cleanly inside CI/CD or Infrastructure Manager.
3. Run `terraform plan` and refine HCL until the plan reports **zero replacements (`-/+`) and zero destroys (`-`)**, showing only the expected `to import` count.
4. Run `terraform apply` to populate remote GCS state with zero downtime.
5. If migrating from Deployment Manager, delete the legacy DM record using **`gcloud deployment-manager deployments delete <name> --delete-policy=ABANDON`** so live resources remain untouched.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
