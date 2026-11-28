# 03 - GCP Service Accounts: User-Managed, Default & Google-Managed Service Agents

A **Service Account (SA)** is a special non-human Google identity representing a compute workload, microservice, or automation pipeline rather than a person. Uniquely in GCP, **every Service Account plays a dual role**: it acts both as an **Identity (Principal)** that can be granted IAM roles on other resources, **and** as a **Resource** that has its own IAM policy controlling who can attach or impersonate it!

---

## 1. Dual Nature of a Service Account (Principal + Resource)

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                     DUAL ARCHITECTURE OF A GCP SERVICE ACCOUNT                         │
│                                                                                        │
│  [1. SA AS A RESOURCE]                                 [2. SA AS A PRINCIPAL]          │
│  Who can act as / impersonate this SA?                 What can this SA access?        │
│                                                                                        │
│  ┌──────────────────────┐   roles/iam.serviceAccount   ┌────────────────────────────┐  │
│  │ User / CI Pipeline   │   TokenCreator (impersonate) │ Service Account:           │  │
│  │ alice@acme-corp.com  │ ───────────────────────────▶ │ sa-checkout-api@           │  │
│  └──────────────────────┘   OR serviceAccountUser      │ prj-p-app.iam.gservice     │  │
│                             (attach to GCE/Cloud Run)  │ account.com                │  │
│                                                        └─────────────┬──────────────┘  │
│                                                                      │                 │
│                                        Granted Least-Privilege Roles │                 │
│                                    ┌─────────────────────────────────┼──────────────┐  │
│                                    ▼                                 ▼              ▼  │
│                             [GCS Bucket]                      [Cloud SQL]   [SecretMgr]│
│                             storage.objectViewer              cloudsql.     secret.    │
│                             (ONLY bkt-invoices)               client        accessor   │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. The Three Categories of Service Accounts in GCP

Understanding the exact differences among these three SA types is critical for security architecture and GCP certification exams:

| Category | Email Address Pattern | Created By | Default Privileges & Danger Level | Enterprise Handling Rule |
| :--- | :--- | :--- | :--- | :--- |
| **1. User-Managed Service Accounts** | `<name>@<PROJECT_ID>.iam.gserviceaccount.com` | **Customer** (Terraform / `gcloud` / Console) | **Zero permissions** by default! | ✅ **MANDATORY for all production workloads.** Create 1 dedicated SA per microservice/function/VM tier (never share one SA across apps!). |
| **2. Default Service Accounts** | **Compute Engine:** `<PROJECT_NUMBER>-compute@developer.gserviceaccount.com`<br>**App Engine:** `<PROJECT_ID>@appspot.gserviceaccount.com` | Auto-created by GCP when enabling `compute.googleapis.com` or `appengine.googleapis.com` | ⚠️ **DANGEROUS!** Historically granted **`roles/editor`** across the ENTIRE project automatically! | ❌ **NEVER attach to production workloads.** Enforce Org Policy `constraints/iam.automaticIamGrantsForDefaultServiceAccounts`, revoke `roles/editor`, or disable the default SAs completely. |
| **3. Google-Managed Service Agents** | `service-<PROJECT_NUMBER>@gcp-sa-<service>.iam.gserviceaccount.com` (e.g., `@gcp-sa-cloudsql`, `@gcp-sa-gkenode`, `@gcp-sa-compute`) | Auto-created by GCP control plane when enabling APIs | Assigned specific **Service Agent roles** (e.g., `roles/container.serviceAgent`) so Google's control plane can manage snapshots, disks, and KMS encryption on your behalf. | ⚠️ **DO NOT DELETE OR STRIP!** Deleting a Service Agent breaks GKE upgrades, Cloud SQL backups, or CMEK decryption. You explicitly grant them `roles/cloudkms.cryptoKeyEncrypterDecrypter` when enabling CMEK! |

---

## 4. How Workloads Authenticate Using Attached Service Accounts (Metadata Server)

When you attach a User-Managed Service Account to a GCE VM, GKE Pod (via Workload Identity), or Cloud Run service, **no secret key ever touches the disk**:
1. Your application code uses the standard Google Cloud Client Library (ADC).
2. The SDK sends an internal HTTP request to the link-local **Instance Metadata Server**:
   ```http
   GET http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token
   Metadata-Flavor: Google
   ```
3. Google's hypervisor/control plane dynamically mints a **short-lived OAuth 2.0 access token** (valid for 1 hour) scoped to that Service Account and returns it over memory-local loopback (`169.254.169.254`).

### Legacy GCE Access Scopes vs. IAM Roles
On Compute Engine VMs, an older legacy layer called **OAuth Access Scopes** still exists alongside IAM:
- **Effective Permission = (Service Account IAM Roles) ∩ (VM Access Scopes)**.
- By default, a newly created GCE VM has restricted scopes (e.g., read-only Storage, write Logging)—so even if the SA has `roles/storage.admin`, the VM might get `403 Insufficient Permission`!
- **Google's Official Best Practice:** Set the VM's access scope to **`https://www.googleapis.com/auth/cloud-platform`** (`--scopes=cloud-platform`, allowing all APIs at the scope layer) and enforce strict least privilege **100% via the User-Managed Service Account's IAM roles**.

---

## 5. Cross-Project Service Account Attachment

A Service Account created in Project A **can** be attached to a GCE VM, Cloud Run service, or GKE Pod running in Project B (useful for centralized CI/CD or security agents), provided:
1. Organization Policy `constraints/iam.disableCrossProjectServiceAccountUsage` is **NOT** enforced on Project A (or exempt).
2. The deploying identity holds `roles/iam.serviceAccountUser` on the SA in Project A.
3. Project B's Compute/Cloud Run Service Agent has `roles/iam.serviceAccountTokenCreator` on Project A's SA.

---

## 6. Foundation Step-by-Step Setup

### Google Cloud Console Walkthrough
1. Open **IAM & Admin → Service Accounts** (`console.cloud.google.com/iam-admin/serviceaccounts`).
2. Click **`+ CREATE SERVICE ACCOUNT`**:
   - **Name:** `Checkout API Workload`
   - **ID:** `sa-checkout-api` → creates `sa-checkout-api@prj-p-checkout-api-8421.iam.gserviceaccount.com`
   - **Description:** `Dedicated least-privilege runtime identity for Checkout Cloud Run / GCE API`
3. Click **Create and Continue** → assign ONLY the exact resource-scoped roles needed (e.g., `Cloud SQL Client`, `Secret Manager Secret Accessor` on the exact secret—not project-wide!) → click **Done**.
4. Locate the **Compute Engine default service account** (`<PROJECT_NUMBER>-compute@developer.gserviceaccount.com`) → click the three-dot menu → **Disable service account** (after confirming zero workloads still depend on it!).

### `gcloud` CLI Commands
```bash
PROJECT_ID="prj-p-checkout-api-8421"
SA_NAME="sa-checkout-api"
SA_EMAIL="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

# 1. Create a dedicated User-Managed Service Account
gcloud iam service-accounts create "$SA_NAME" \
  --project="$PROJECT_ID" \
  --display-name="Checkout API Runtime Identity" \
  --description="Least-privilege SA for Checkout microservice"

# 2. Grant ONLY granular required permissions (resource-level wherever possible!)
gcloud secrets add-iam-policy-binding "db-checkout-password" \
  --project="$PROJECT_ID" \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/secretmanager.secretAccessor"

gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/cloudsql.client"

# 3. Allow ONLY the CI/CD deployer SA to attach this runtime SA to GCE/Cloud Run (actAs)
gcloud iam service-accounts add-iam-policy-binding "$SA_EMAIL" \
  --project="$PROJECT_ID" \
  --member="serviceAccount:sa-github-deploy@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/iam.serviceAccountUser"

# 4. Launch a GCE VM with our custom SA and full cloud-platform scope (IAM enforces privilege)
gcloud compute instances create checkout-vm-01 \
  --project="$PROJECT_ID" \
  --zone="us-central1-a" \
  --service-account="$SA_EMAIL" \
  --scopes="https://www.googleapis.com/auth/cloud-platform" \
  --no-address

# 5. Audit and disable the dangerous Default Compute Service Account
PROJECT_NUM=$(gcloud projects describe "$PROJECT_ID" --format="value(projectNumber)")
gcloud iam service-accounts disable \
  "${PROJECT_NUM}-compute@developer.gserviceaccount.com" \
  --project="$PROJECT_ID"
```

### Terraform HCL (User-Managed SA + Scoped Bindings + Default SA Remediation)
```hcl
resource "google_service_account" "checkout_api" {
  project      = var.project_id
  account_id   = "sa-checkout-api"
  display_name = "Checkout API Runtime Identity"
  description  = "Dedicated workload identity for Checkout API"
}

# Resource-level least privilege on a single GCS bucket (NOT project-wide!)
resource "google_storage_bucket_iam_member" "checkout_bucket_read" {
  bucket = google_storage_bucket.receipts.name
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${google_service_account.checkout_api.email}"
}

# Allow Terraform/CI identity to attach this SA to compute resources
resource "google_service_account_iam_member" "deployer_act_as" {
  service_account_id = google_service_account.checkout_api.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${var.ci_deployer_sa_email}"
}

# De-privilege the default Compute Engine SA automatically
resource "google_compute_default_service_account" "default" {
  project = var.project_id
  action  = "DISABLE" # Options: DISABLE, DELETE, DEPRIVILEGE
}
```

---

## 7. Production Best Practices
- **1 Workload = 1 User-Managed Service Account**: If the `invoice-pdf` microservice gets compromised via an RCE vulnerability, isolating it on `sa-invoice-pdf` ensures the attacker cannot access `sa-payment-ledger`'s Cloud SQL database or KMS keys.
- **Never Grant `roles/iam.serviceAccountUser` at the Project Level**: Grant `serviceAccountUser` **on the specific Service Account resource** (`google_service_account_iam_member`). Granting it at the Project level lets a user attach *any* high-privilege SA in that project to a VM and steal its token!
- **Know the 30-Day Service Account Undelete Caveat**: You can undelete a deleted SA within 30 days (`gcloud beta iam service-accounts undelete <UNIQUE_ID>`), **provided** no new SA was created with the same email address—and existing IAM policy bindings referencing a deleted SA become `deleted:serviceAccount:...` and are NOT automatically restored cleanly!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Predefined Custom and Primitive Roles in GCP](./02-Predefined-Custom-and-Primitive-Roles-in-GCP.md) | [Index](../../../README.md) | [04 - Service Account Keys Impersonation and Security Best Practices →](./04-Service-Account-Keys-Impersonation-and-Security-Best-Practices.md) |
