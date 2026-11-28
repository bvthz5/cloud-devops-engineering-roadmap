# 08 - Troubleshooting Runbook: GCP IAM, Service Accounts & Workload Identity Federation

Battle-tested diagnostic commands and fixes for the most common production GCP IAM authentication and authorization failures.

---

## Issue 1: Compute Engine VM Gets `403: Request had insufficient authentication scopes` Despite Correct IAM Roles

### Symptom
A Python app on a GCE VM runs with `sa-checkout-api` (which definitely has `roles/storage.objectAdmin` and `roles/pubsub.publisher`), yet fails with:
```text
google.api_core.exceptions.Forbidden: 403 POST https://pubsub.googleapis.com/...: Request had insufficient authentication scopes.
```

### Root Cause
Legacy **GCE VM OAuth Access Scopes** default to `devstorage.read_only` + `logging.write` + `monitoring.write`—which **excludes** `pubsub`, `secretmanager`, `sqladmin`, and storage writes! Effective VM access is the intersection of `(IAM Roles ∩ VM Access Scopes)`.

### Diagnostic & Resolution
```bash
# 1. Inspect the VM's current service account & scopes
gcloud compute instances describe checkout-vm-01 \
  --zone="us-central1-a" \
  --format="yaml(serviceAccounts)"

# 2. Stop VM, set scope to full 'cloud-platform' (letting IAM enforce strict least privilege), and restart
gcloud compute instances stop checkout-vm-01 --zone="us-central1-a"
gcloud compute instances set-service-account checkout-vm-01 \
  --zone="us-central1-a" \
  --service-account="sa-checkout-api@prj-p-app.iam.gserviceaccount.com" \
  --scopes="https://www.googleapis.com/auth/cloud-platform"
gcloud compute instances start checkout-vm-01 --zone="us-central1-a"
```

---

## Issue 2: GitHub Actions WIF Fails with `Error 400: invalid_target` or `Unable to acquire impersonated credentials`

### Symptom
```text
google-github-actions/auth failed with: retry function failed after 4 attempts:
failed to generate Google Cloud OAuth 2.0 access token for sa-github-deploy@...:
Permission 'iam.serviceAccounts.getAccessToken' denied on resource
```

### Root Causes (Check All 4!)
1. Missing `permissions: id-token: write` in the GitHub Actions workflow YAML.
2. Used **Project ID** instead of numeric **Project Number** in `workload_identity_provider` or `principalSet://`.
3. `attribute_condition` on the WIF provider rejected the token (e.g., typo in `repository_owner` or branch `ref`).
4. Forgot to bind **`roles/iam.workloadIdentityUser`** (not `serviceAccountUser`!) to the exact `principalSet://` on the target Service Account, or `iamcredentials.googleapis.com` API is disabled.

### Diagnostic & Resolution
```bash
# 1. Verify IAM policy on the target Service Account (check exact Project Number & repo spelling!)
gcloud iam service-accounts get-iam-policy "sa-github-deploy@prj-b-seed-iac.iam.gserviceaccount.com"

# 2. Verify provider attribute mapping and condition
gcloud iam workload-identity-pools providers describe "github-provider" \
  --workload-identity-pool="github-pool" \
  --location="global" \
  --project="prj-b-seed-iac"

# 3. Verify STS and IAM Credentials APIs are enabled
gcloud services list --enabled --project="prj-b-seed-iac" \
  --filter="config.name:(sts.googleapis.com OR iamcredentials.googleapis.com)"
```

---

## Issue 3: `PERMISSION_DENIED` When Attaching a Service Account During VM / Cloud Run Deployment

### Symptom
```text
ERROR: (gcloud.run.deploy) PERMISSION_DENIED: Permission 'iam.serviceAccounts.actAs' denied on service account sa-checkout-api@prj-p-app.iam.gserviceaccount.com
```

### Root Cause
Deploying a compute resource configured to run as a Service Account requires **`iam.serviceAccounts.actAs`** (`roles/iam.serviceAccountUser`) on that target Service Account—even if the deployer holds `roles/run.admin` or `roles/compute.admin`!

### Resolution
```bash
gcloud iam service-accounts add-iam-policy-binding \
  "sa-checkout-api@prj-p-app.iam.gserviceaccount.com" \
  --member="serviceAccount:sa-github-deploy@prj-b-seed-iac.iam.gserviceaccount.com" \
  --role="roles/iam.serviceAccountUser"
```

---

## Issue 4: Unexpected `403 PERMISSION_DENIED` Even for a Project Owner!

### Symptom
A user holding `roles/owner` on `prj-p-app` suddenly gets `403 PERMISSION_DENIED` when attempting to create a Service Account key or delete a Cloud Logging Sink.

### Root Cause
One of three higher-precedence controls is blocking the call:
1. An **IAM Deny Policy** attached at the Organization, Folder, or Project level (Deny always beats `roles/owner`!).
2. A **VPC Service Controls** perimeter violation.
3. An **Organization Policy** constraint (usually returns `412 FAILED_PRECONDITION`).

### Diagnostic Commands
```bash
# 1. Run Policy Troubleshooter (shows exact Allow AND Deny evaluation results!)
gcloud policy-troubleshoot iam \
  "//cloudresourcemanager.googleapis.com/projects/prj-p-app" \
  --principal-email="alice@acme-corp.com" \
  --permission="logging.sinks.delete"

# 2. List IAM Deny Policies attached to the Organization and Project
gcloud iam policies list \
  --attachment-point="cloudresourcemanager.googleapis.com/organizations/123456789012" \
  --kind="denypolicies"
```

---

## Issue 5: Terraform Accidentally Wiped Out All Project IAM & Broke GKE / Cloud SQL

### Symptom
After running `terraform apply`, GKE node pools fail to register, Cloud Build fails, and engineers lose console access.

### Root Cause
Someone used **`google_project_iam_policy`** (which overwrites the **entire** project IAM policy!) instead of **`google_project_iam_member`**, wiping out Google-managed Service Agents (`@gcp-sa-gkenode`, `@gcp-sa-compute`, etc.)!

### Recovery Steps
```bash
# 1. Immediately inspect the previous IAM policy from Cloud Audit Logs (Admin Activity)
gcloud logging read \
  'protoPayload.methodName="SetIamPolicy" AND resource.type="project"' \
  --project="prj-p-app" --limit=5 --format="yaml(protoPayload.serviceData.policyDelta)"

# 2. Restore missing Google-managed Service Agent roles by disabling/re-enabling or explicit re-binding
PROJECT_NUM=$(gcloud projects describe prj-p-app --format="value(projectNumber)")
gcloud projects add-iam-policy-binding prj-p-app \
  --member="serviceAccount:service-${PROJECT_NUM}@container-engine-robot.iam.gserviceaccount.com" \
  --role="roles/container.serviceAgent"

# 3. Replace google_project_iam_policy with google_project_iam_member in Terraform!
```

---

## Issue 6: Service Account Impersonation Fails with `IAM Service Account Credentials API has not been used` or `403`

### Symptom
`gcloud --impersonate-service-account=...` returns `403 Permission 'iam.serviceAccounts.getAccessToken' denied` or `API not enabled`.

### Resolution
```bash
# 1. Enable iamcredentials.googleapis.com in the project owning the SA (and caller quota project)
gcloud services enable iamcredentials.googleapis.com --project="prj-b-seed-iac"

# 2. Ensure caller has roles/iam.serviceAccountTokenCreator (NOT serviceAccountUser!)
gcloud iam service-accounts add-iam-policy-binding "$TARGET_SA" \
  --member="group:platform-engineers@acme-corp.com" \
  --role="roles/iam.serviceAccountTokenCreator"
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
