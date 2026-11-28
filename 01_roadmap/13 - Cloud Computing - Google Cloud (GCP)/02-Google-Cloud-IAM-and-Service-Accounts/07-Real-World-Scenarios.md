# 07 - Real-World Scenarios: Google Cloud IAM, Service Accounts & Zero-Trust Federation

Production architecture scenarios illustrating how senior GCP Security and Platform Engineers design keyless multi-cloud authentication, least-privilege IAM, and zero-standing-privilege production operations.

---

## Scenario 1: Eliminating 140 Leaked/Legacy JSON Service Account Keys Across GitHub Actions & AWS Lambda

### Context & Constraints
A SaaS company discovers during a SOC 2 Type II audit that 140 static Service Account JSON keys are stored in GitHub Repository Secrets and AWS Secrets Manager to push Docker images to GCP Artifact Registry and load analytical tables into BigQuery. The CISO mandates **zero static JSON keys within 45 days** without breaking CI/CD deployments or hourly AWS-to-BigQuery ETL pipelines.

### Architecture Solution
```text
[GitHub Actions Workflows]               [AWS Lambda ETL Functions]
  • Native OIDC JWT                        • Native AWS IAM Role (SigV4)
           │                                        │
           ▼                                        ▼
┌──────────────────────────────────────────────────────────────────────┐
│  Central Security Project: prj-c-identity-hub                        │
│  ├── WIF Pool: github-ci-pool                                        │
│  │    └── OIDC Provider (Condition: repository_owner == 'acme-corp') │
│  └── WIF Pool: aws-etl-pool                                          │
│       └── AWS Provider (Account ID: 123456789012)                    │
└──────────────────────────┬──────────────────────────┬────────────────┘
                           ▼                          ▼
        [sa-ar-pusher@prj-c-artifacts]     [sa-bq-loader@prj-p-analytics]
        (roles/artifactregistry.writer)    (roles/bigquery.dataEditor on 1 dataset)
```

### Execution Playbook
1. Create central Workload Identity Pools (`github-ci-pool`, `aws-etl-pool`) in Terraform with strict `attribute_condition` gates.
2. Migrate GitHub workflows to `google-github-actions/auth@v2` (`permissions: id-token: write`) and AWS Lambdas to Google's official external account credential JSON configuration (contains zero secrets—only pool/provider metadata!).
3. Enable `constraints/iam.disableServiceAccountKeyCreation` in **Dry-Run Mode**, verify zero new key generation, switch to **Enforced**, then delete all 140 legacy keys using Cloud Asset Inventory (`iam.googleapis.com/ServiceAccountKey`) to confirm zero `USER_MANAGED` keys remain.

---

## Scenario 2: Stopping Privilege Escalation Through Over-Broad `serviceAccountUser` Grants

### Context & Constraints
During an internal red-team exercise, a junior developer who only had access to a non-sensitive GCE test VM successfully gained full admin access to the project's Cloud SQL customer database and Secret Manager secrets. How did this happen?

### Root Cause Analysis
The developer held two seemingly innocent project-level roles:
1. `roles/compute.instanceAdmin.v1` (can create/SSH into VMs in the project).
2. `roles/iam.serviceAccountUser` **at the Project level** (can attach *any* Service Account in the project to a VM!).
The red-teamer simply launched a new GCE VM attached to `sa-terraform-admin@...` (which lived in the same project!), SSH'd in, and ran `curl -H "Metadata-Flavor: Google" http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token` to steal a high-privilege OAuth token!

### Remediation Architecture
1. **Isolate High-Privilege CI/CD Service Accounts** into a separate seed/bootstrap project (`prj-b-seed-iac`)—never co-locate admin SAs inside application workload projects!
2. **Bind `roles/iam.serviceAccountUser` strictly on individual low-privilege SA resources**, never at the Project or Folder level.
3. Enforce **`constraints/iam.automaticIamGrantsForDefaultServiceAccounts`** and disable the default Compute Service Account so attackers cannot abuse default `roles/editor` attachment either.

---

## Scenario 3: Implementing Zero-Standing-Privilege Production Operations for 40 SREs

### Context & Constraints
Auditors flag that 40 SREs hold permanent `roles/container.admin` and `roles/cloudsql.admin` across `fldr-production`. SREs argue they need instant access during 3 AM Sev-1 outages.

### Architecture Solution
1. **Baseline Standing Access (Read-Only):** Grant `group:prod-sre@acme-corp.com` permanent **`roles/monitoring.viewer`**, **`roles/logging.viewer`**, and **`roles/container.clusterViewer`** (read-only diagnostics—no write/exec/secret access).
2. **Tier-1 Just-In-Time Elevation via PAM:** Create a **Privileged Access Manager (PAM)** Entitlement on `fldr-production` granting `roles/container.developer` and `roles/cloudsql.editor` for **max 2 hours**, requiring 1 peer approval from `group:sre-oncall-leads@acme-corp.com` plus a mandatory Incident ID justification.
3. **Emergency Auto-Approved Break-Glass Entitlement:** Configure a secondary PAM Entitlement for `Sev-1 Outage` with **auto-approval** for 1 hour that triggers an immediate high-severity PagerDuty + Slack security channel alert and ships every API audit log directly to the SOC SIEM.
4. **IAM Deny Safety Net:** Attach an Org-level IAM Deny Policy blocking `logging.googleapis.com/sinks.delete` and `cloudkms.googleapis.com/cryptoKeyVersions.destroy` even during elevated PAM sessions!

---

## Scenario 4: Blocking Data Exfiltration from Stolen Credentials with Context-Aware Access & VPC-SC

### Context & Constraints
An analytics contractor's laptop is phished; attackers steal an active browser cookie and attempt to run `bq extract` from an overseas residential IP to dump a 2 TB BigQuery PII dataset into the attacker's personal GCS bucket (`gs://attacker-exfil-bucket`).

### Defense-in-Depth Outcome
1. **Context-Aware Access (Chrome Enterprise Premium):** Even with valid session tokens, API calls originating from an unmanaged non-corporate device fail the **Access Context Manager** `corp_managed_device` Access Level check immediately.
2. **VPC Service Controls (VPC-SC) Perimeter:** Even if the attacker compromises a valid corporate workstation inside the network, `prj-p-pii-warehouse` sits inside a **VPC-SC Perimeter** protecting `bigquery.googleapis.com` and `storage.googleapis.com`. Attempting `bq extract` to `gs://attacker-exfil-bucket` (which sits outside the perimeter) is **synchronously blocked** with `VPC_SERVICE_CONTROLS_VIOLATION`!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - IAM Recommender Context Aware Access and PIM in GCP](./06-IAM-Recommender-Context-Aware-Access-and-PIM-in-GCP.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
