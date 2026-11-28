# 07 - Real-World Scenarios: GCP Resource Hierarchy & Enterprise Governance

These production architecture scenarios reflect real challenges faced by Cloud Architects and Platform Engineers designing, governing, and evolving enterprise GCP Landing Zones.

---

## Scenario 1: Global FinTech Enforcing Strict EU GDPR Data Residency While Allowing US Analytics

### Context & Constraints
A global payments company operates a single GCP Organization (`acme-pay.com`). European regulators require that **all EU customer PII**—including GCE VMs, Cloud SQL instances, GCS buckets, and BigQuery tables—must physically reside exclusively inside European Union regions (`europe-west1`, `europe-west3`, `europe-west4`). Meanwhile, the US analytics team needs unrestricted access to US regions (`us-central1`, `us-east1`), and no engineer anywhere in the company should be able to create downloadable Service Account JSON keys.

### Architecture Solution
```text
Organization: acme-pay.com
 ├── Org Policy [Global]: iam.disableServiceAccountKeyCreation = ENFORCED
 ├── Org Policy [Global]: compute.skipDefaultNetworkCreation = ENFORCED
 │
 ├── Folder: fldr-eu-regulated
 │    ├── Org Policy [List]: gcp.resourceLocations = ALLOW [in:eu-locations]
 │    ├── Org Policy [Bool]: sql.restrictPublicIp = ENFORCED
 │    ├── Project: prj-p-eu-payments-api
 │    └── Project: prj-p-eu-ledger-db
 │
 └── Folder: fldr-us-analytics
      ├── Org Policy [List]: gcp.resourceLocations = ALLOW [in:us-locations]
      └── Project: prj-p-us-bi-warehouse
```

### Why This Design Works
- **Folder-scoped `gcp.resourceLocations`** makes cross-region deployment physically impossible at the GCP API layer: any developer or CI/CD pipeline attempting `gcloud storage buckets create --location=us-central1` inside `prj-p-eu-payments-api` receives an immediate `412 FAILED_PRECONDITION` constraint violation.
- **Organization-level boolean guardrails** automatically cascade to both `fldr-eu-regulated` and `fldr-us-analytics` without duplication.
- **Trade-off to Watch:** Certain GCP global services (like Cloud DNS, Global External Load Balancers, and IAM) are exempt from `gcp.resourceLocations`, and multi-region value groups like `in:eu-locations` include EU multi-regions (`eu`) plus EEA single regions—if strict sovereign country residency (e.g., Germany-only `europe-west3`) is required, specify explicit region IDs (`in:europe-west3-locations`) instead of `in:eu-locations`.

---

## Scenario 2: Post-Acquisition Merger — Integrating an Acquired Startup's GCP Projects Without Downtime

### Context & Constraints
Your enterprise (`parent-corp.com`, Org A) just acquired an AI startup (`startup-ai.io`, Org B) that runs 14 production GCP projects with GKE clusters, Cloud SQL databases, and 40 TB of Cloud Storage buckets. Leadership wants unified billing, centralized Organization Policies, and Shared VPC connectivity within 60 days—with zero downtime for live customer APIs.

### Architecture & Migration Strategy
1. **Phase 1 (Zero-Downtime Identity & Billing Alignment):**
   - Do **not** rush immediate Project Migration across Organizations if Shared VPC or VPC Service Controls are attached (GCP blocks cross-org migration of projects attached to a Shared VPC Host or VPC-SC perimeter).
   - First, link Org B's projects to Org A's Cloud Billing Account (cross-org billing linkage is allowed when a principal holds Billing Account User on Org A's billing account and Project Billing Manager on Org B's projects) to consolidate invoicing on Day 1.
2. **Phase 2 (Staged Project Migration into Quarantine Folder):**
   - Create a staging Folder `fldr-acquisition-startup` inside Org A with **relaxed temporary Org Policies** matching Org B's baseline so running deployments don't break on arrival.
   - Configure mandatory cross-org migration constraints:
     - On Org B (Source): `constraints/resourcemanager.allowedExportDestinations` → `under:organizations/<ORG_A_ID>`
     - On Org A (Destination): `constraints/resourcemanager.allowedImportSources` → `under:organizations/<ORG_B_ID>`
   - Replicate critical Org B IAM bindings directly onto the target Folder before moving, because **inherited IAM policies from Org B do not travel with the project!**
   - Execute `gcloud beta projects move <PROJECT_ID> --folder=<QUARANTINE_FOLDER_ID>`.
3. **Phase 3 (Gradual Hardening):** Enable Dry-Run Org Policies on `fldr-acquisition-startup`, remediate public IPs and legacy SA keys, and promote projects into `fldr-production`.

---

## Scenario 3: Preventing Accidental Production Project Deletion During Automated Ephemeral Teardowns

### Context & Constraints
A FinOps automation script runs nightly to reap expired developer sandbox projects older than 30 days. Due to a label-filtering bug in a pull request, the script mistakenly attempts to execute `gcloud projects delete` against the central Shared VPC Host Project (`prj-n-shared-vpc-prod`) and the primary Payment Ledger Project (`prj-p-pay-ledger`).

### Defense-in-Depth Architecture
1. **Least-Privilege Scoped Automation Identity:** Grant the reaper service account `roles/resourcemanager.projectDeleter` **exclusively on `fldr-sandbox`**—never at the Organization node! Attempting to delete any project in `fldr-production` or `fldr-network` fails immediately with `PERMISSION_DENIED`.
2. **Resource Manager Liens on Tier-0 Projects:** Attach `resourcemanager.projects.delete` liens to every production, logging, KMS, and network project. Even if a compromised Org Admin runs `gcloud projects delete`, GCP rejects the API call with `FAILED_PRECONDITION: Project has active liens`.
3. **Terraform State Guardrail:** Enforce `deletion_policy = "PREVENT"` in `google_project` Terraform definitions so a bad `terraform apply` refuses to plan project destruction.

---

## Scenario 4: Eliminating Shadow IT in a 2,000-Engineer Enterprise

### Context & Constraints
Shortly after launching Cloud Identity, Finance discovers 87 unauthorized GCP projects created directly under the Organization root (`organizations/123456789012`), funded by employee corporate credit cards, running unmonitored GPU VMs with public IPs and default `0.0.0.0/0` SSH firewall rules.

### Remediation Architecture
1. **Revoke Default Domain Permissions Immediately:** Remove `roles/resourcemanager.projectCreator` and `roles/billing.creator` from `domain:acme-corp.com` at the Organization root.
2. **Enforce Self-Service via GitOps Project Factory:** Build a Terraform-backed Project Factory where engineers submit a lightweight YAML PR specifying `app_name`, `environment`, `cost_center`, and `owner_group`. Automated CI/CD provisions the project inside the right Folder (`fldr-sandbox` or `fldr-development`), links the corporate Billing Account, sets a USD 200 monthly budget alert, disables the default VPC, and assigns least-privilege group IAM.
3. **Audit & Re-Parent Existing Shadow Projects:** Run Cloud Asset Inventory (`gcloud asset search-all-resources --scope=organizations/<ORG_ID> --asset-types=cloudresourcemanager.googleapis.com/Project`) to list every root-level project, move legitimate workloads into `fldr-sandbox`, and schedule abandoned projects for deletion.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Google Cloud Console gcloud CLI and Cloud Shell](./06-Google-Cloud-Console-gcloud-CLI-and-Cloud-Shell.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
