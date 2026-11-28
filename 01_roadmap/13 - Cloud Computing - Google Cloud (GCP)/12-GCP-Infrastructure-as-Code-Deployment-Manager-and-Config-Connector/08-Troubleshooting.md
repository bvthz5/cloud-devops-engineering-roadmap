# Troubleshooting Guide - GCP Infrastructure as Code (Deployment Manager & Config Connector)

> **Module Focus:** Seven battle-tested production runbooks for diagnosing and resolving real GCP IaC incidents across Terraform GCS state locking, authoritative IAM wipeouts, GCP API enablement race conditions, Service Account impersonation failures, Config Connector reconciliation stalls, `terraform vet` policy blocks, and manual Console hotfix drift.

---

## Runbook 1: `Error acquiring the state lock` on GCS (`default.tflock`)

### Symptoms

```text
Error: Error acquiring the state lock
Error message: writing "gs://acme-iac-tfstate-prod-01/env/prod/network/default.tflock" failed:
googleapi: Error 412: At least one of the pre-conditions you specified did not hold., conditionNotMet
Lock Info:
  ID:        1732789412345678
  Path:      gs://acme-iac-tfstate-prod-01/env/prod/network/default.tflock
  Operation: OperationTypeApply
  Who:       tf-prod-apply-sa@acme-iac-seed.iam.gserviceaccount.com
  Created:   2026-11-28 06:14:22.104921 +0000 UTC
```

### Root Cause

Either (a) another CI pipeline or engineer is **currently executing** `terraform apply` against this state prefix, OR (b) a previous Cloud Build / GitHub Actions worker crashed, timed out, or was canceled before releasing `default.tflock`. Because the `gcs` backend enforces atomic creation via `ifGenerationMatch=0`, GCS rejects concurrent writes with HTTP `412`.

### Diagnostic & Resolution Steps

1. **NEVER immediately force-unlock!** First check **Cloud Build → History**, **Infrastructure Manager → Deployments**, or GitHub Actions to verify whether the job referenced in `Who` and `Created` is still running.
2. Inspect the live lock file contents directly in GCS:
   ```bash
   gcloud storage cat gs://acme-iac-tfstate-prod-01/env/prod/network/default.tflock
   ```
3. Once confirmed the prior process is genuinely dead, release the stale lock cleanly:
   ```bash
   terraform force-unlock 1732789412345678
   ```
4. Immediately run `terraform plan` to detect and finish any partially applied resource mutations left behind by the crashed runner.

---

## Runbook 2: `google_project_iam_policy` / `google_project_iam_binding` Wiped Out Google Service Agents & Locked Out Users

### Symptoms

- Immediately after a `terraform apply`, GKE node pools stop scaling, Cloud Build fails with `403`, and engineers lose access to the GCP Console with `PERMISSION_DENIED`.
- `gcloud projects get-iam-policy <PROJECT_ID>` shows only 1 or 2 bindings instead of the usual 15+ entries, missing `service-<NUM>@container-engine-robot.iam.gserviceaccount.com` and `<NUM>@cloudservices.gserviceaccount.com`.

### Root Cause

An engineer used **`google_project_iam_policy`** (authoritative over the *entire* project IAM policy) or **`google_project_iam_binding`** (authoritative over all members of a specific role), overwriting every pre-existing principal and Google-managed Service Agent not listed in that Terraform block.

### Diagnostic & Resolution Steps

1. **Emergency Recovery (Requires Org Admin / Folder IAM Admin):** Retrieve the exact previous IAM policy from Cloud Audit Logs (`SetIamPolicy` delta):
   ```bash
   gcloud logging read \
     'protoPayload.methodName="SetIamPolicy" AND resource.type="project"' \
     --project="${PROJECT_ID}" \
     --limit=5 \
     --format=json
   ```
2. Restore your admin group and regenerate missing Google-managed Service Agents:
   ```bash
   gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
     --member="group:gcp-platform-admins@acme.com" \
     --role="roles/owner"

   # Re-trigger default Google Service Agent bindings for affected APIs (e.g., GKE)
   gcloud beta services identity create \
     --service=container.googleapis.com \
     --project="${PROJECT_ID}"
   ```
3. **Permanent Fix in Terraform:** Remove `google_project_iam_policy` from state without triggering another overwrite (`terraform state rm google_project_iam_policy.bad_policy`), rewrite bindings using additive **`google_project_iam_member`**, and enforce a CI policy rule banning `*_iam_policy` in workload repos.

---

## Runbook 3: `Error 403: ... API has not been used in project ... or it is disabled` Race Condition

### Symptoms

```text
Error: Error creating Instance: googleapi: Error 403: Cloud SQL Admin API has not been used
in project 987654321012 before or it is disabled. Enable it by visiting
https://console.developers.google.com/apis/api/sqladmin.googleapis.com/overview
```

Even though `google_project_service` for `sqladmin.googleapis.com` is present in the same Terraform configuration, the first `terraform apply` fails—yet running `terraform apply` a second time magically succeeds!

### Root Cause

1. Terraform builds its dependency graph in parallel. Without an explicit `depends_on` linking the resource to `google_project_service`, Terraform calls the Cloud SQL API **before** Service Usage finishes activating it.
2. Even with `depends_on`, GCP API activation propagates asynchronously across regional frontends (taking 15–60 seconds).

### Resolution

Always chain `google_project_service` + optional `time_sleep` (30–60s for slow-propagating APIs like Compute/GKE/SQL) + `disable_on_destroy = false`:

```hcl
resource "google_project_service" "sqladmin" {
  project                    = var.project_id
  service                    = "sqladmin.googleapis.com"
  disable_dependent_services = false
  disable_on_destroy         = false # CRITICAL: Never disable shared APIs on destroy!
}

resource "time_sleep" "wait_api_propagation" {
  create_duration = "45s"
  depends_on      = [google_project_service.sqladmin]
}

resource "google_sql_database_instance" "orders" {
  name             = "orders-pg-prod"
  database_version = "POSTGRES_16"
  region           = var.region
  settings { tier = "db-custom-2-7680" }

  depends_on = [time_sleep.wait_api_propagation]
}
```

---

## Runbook 4: `impersonate_service_account` Fails with `403 iam.serviceAccounts.getAccessToken`

### Symptoms

```text
Error: impersonate: status code 403: {
  "error": {
    "code": 403,
    "message": "Permission 'iam.serviceAccounts.getAccessToken' denied on resource
                (or it may not exist).",
    "status": "PERMISSION_DENIED"
  }
}
```

### Root Cause

One of three common misconfigurations:
1. The caller identity (developer ADC or Cloud Build/WIF principal) lacks **`roles/iam.serviceAccountTokenCreator`** on the target Terraform Service Account.
2. The **IAM Service Account Credentials API (`iamcredentials.googleapis.com`)** is disabled in the caller's quota project or the target SA's project.
3. The user ran `gcloud auth login` (which only configures the `gcloud` CLI) instead of `gcloud auth application-default login` (which Terraform reads via ADC).

### Diagnostic & Resolution Steps

```bash
# 1. Verify IAM Credentials API is enabled
gcloud services enable iamcredentials.googleapis.com --project="${SEED_PROJECT}"

# 2. Verify and grant roles/iam.serviceAccountTokenCreator strictly on the target SA
gcloud iam service-accounts add-iam-policy-binding \
  "tf-prod-apply-sa@${SEED_PROJECT}.iam.gserviceaccount.com" \
  --project="${SEED_PROJECT}" \
  --member="user:engineer@acme.com" \
  --role="roles/iam.serviceAccountTokenCreator"

# 3. Test impersonation directly before re-running Terraform
gcloud auth application-default login
gcloud auth print-access-token \
  --impersonate-service-account="tf-prod-apply-sa@${SEED_PROJECT}.iam.gserviceaccount.com"
```

---

## Runbook 5: Config Connector Resource Stuck in `UpdateFailed`, `DependencyNotFound`, or `AccessDenied`

### Symptoms

Running `kubectl get gcp -n payments-infra` shows `READY: False` and `STATUS: UpdateFailed` or `DependencyNotFound`.

### Root Cause & Triage Matrix

| Status / Reason | Common Root Cause | Fix |
| :--- | :--- | :--- |
| **`DependencyNotFound`** | Referenced `resourceRef` (e.g., `PubSubTopic` or `ComputeNetwork`) does not exist in the same namespace or has a typo in `name`/`external`. | Check `kubectl describe <kind> <name> -n <ns>`; ensure the target CRD is `Ready=True` or use `external:` full GCP resource path for Terraform-managed resources. |
| **`UpdateFailed` (`403 Forbidden`)** | The namespace's `ConfigConnectorContext` GCP SA lacks the required IAM role on the target project, OR the GKE Workload Identity binding to `cnrm-system/cnrm-controller-manager-<ns>` is missing. | Inspect controller pod logs and verify `roles/iam.workloadIdentityUser` binding on the GCP SA. |
| **`UpdateFailed` (`Immutable field`)** | Attempting to change an immutable GCP field (e.g., GCS bucket `location` or Cloud SQL `name`) in-place. | Revert the immutable field or create a replacement CRD with a new name. |

### Diagnostic Commands

```bash
# 1. Read exact reconciliation error from CRD status conditions & events
kubectl describe sqlinstance payments-ledger-pg -n payments-infra

# 2. Verify ConfigConnectorContext health and bound GCP SA
kubectl describe configconnectorcontext -n payments-infra

# 3. Inspect live controller pod errors for that namespace
kubectl logs -n cnrm-system \
  -l cnrm.cloud.google.com/scoped-namespace=payments-infra \
  --tail=100
```

---

## Runbook 6: `gcloud beta terraform vet` Policy Violations Blocking a Pull Request

### Symptoms

```json
[
  {
    "constraint": "constraints/require-uniform-bucket-level-access",
    "resource": "//storage.googleapis.com/acme-analytics-raw",
    "message": "Bucket acme-analytics-raw does not have uniform_bucket_level_access enabled.",
    "severity": "high"
  }
]
```

### Root Cause

Your planned Terraform changes violate an active OPA/Rego Constraint in the organization's Google Cloud Policy Library—or you are modifying a legacy resource that predates the policy without passing all required attributes in HCL.

### Resolution

1. **Fix the Non-Compliant Resource (95% of cases):** Update your HCL module (e.g., set `uniform_bucket_level_access = true` and `public_access_prevention = "enforced"`), regenerate `tfplan.json`, and re-run `gcloud beta terraform vet` locally before pushing.
2. **Legitimate Exception Process:** If a legacy bucket genuinely requires fine-grained object ACLs for a third-party integration, **never disable the CI gate**. Instead, submit a security-reviewed PR to the `policy-library` repo adding a scoped `excludedResources` entry with an expiration comment and ticket reference.

---

## Runbook 7: Terraform State Drift & `import {}` Reconciliation After an Emergency Console Hotfix

### Symptoms

During a P1 incident at 3:00 AM, an on-call SRE manually created a Cloud Armor security rule and bumped a Cloud SQL instance tier from `db-custom-2-7680` to `db-custom-4-15360` directly in the Google Cloud Console. The next morning, `terraform plan` wants to **downgrade** the production database back to `db-custom-2-7680` and ignores the new unmanaged rule!

### Root Cause

Live GCP API state diverged from both Git HCL and `default.tfstate`. Blindly running `terraform apply` would undo the emergency fix and re-trigger the outage!

### Resolution Steps

1. **Detect Exact Drift Safely (Read-Only):**
   ```bash
   terraform plan -refresh-only
   ```
2. **Adopt Modified Attributes into Git HCL:** Update `tier = "db-custom-4-15360"` in your `.tf` / `.tfvars` files so code matches the desired post-incident production state.
3. **Adopt Newly Created Console Resources via Declarative `import {}` Block:**
   ```hcl
   import {
     to = google_compute_security_policy.emergency_waf
     id = "projects/acme-edge-prod/global/securityPolicies/emergency-waf"
   }
   ```
   (Or run `terraform plan -generate-config-out=generated_hotfix.tf` to auto-scaffold the matching HCL!)
4. **Verify Zero Destructive Changes & Apply via Normal PR:** Confirm `terraform plan` shows `1 to import, 0 to destroy, 0 unexpected changes`, merge through peer review, and remove the one-time `import {}` block in a follow-up cleanup PR.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
