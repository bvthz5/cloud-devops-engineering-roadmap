# 04 - Service Account Keys, Impersonation & Short-Lived Credentials

**Downloadable Service Account JSON private keys are the #1 root cause of cloud credential breaches on GCP.** Unlike short-lived OAuth tokens, a user-managed JSON key contains an RSA-2048 private key that **never expires by default** (valid for 10 years!), works from anywhere on the public internet, cannot enforce MFA, and—if accidentally committed to GitHub or leaked in a CI log—gives attackers silent, persistent access to your cloud estate.

---

## 1. Service Account Impersonation & Short-Lived Credentials Architecture

Instead of downloading a static JSON key file, GCP's zero-trust standard is **Service Account Impersonation** via the **IAM Service Account Credentials API** (`iamcredentials.googleapis.com`):

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│              ZERO-TRUST SERVICE ACCOUNT IMPERSONATION (NO JSON KEYS!)                  │
│                                                                                        │
│  [1. Human Engineer / CI Runner]                                                       │
│  alice@acme-corp.com (Authenticated with Corporate SSO + Hardware FIDO2 MFA!)          │
│  • Holds ZERO direct permissions on Production Databases/Buckets!                      │
│  • Holds ONLY roles/iam.serviceAccountTokenCreator on sa-tf-prod@...                   │
│                          │                                                             │
│                          │ POST iamcredentials.googleapis.com/v1/projects/-/           │
│                          │      serviceAccounts/sa-tf-prod:generateAccessToken         │
│                          │      (Audit Log records: principalEmail=alice,              │
│                          │       delegationChain=[sa-tf-prod])                         │
│                          ▼                                                             │
│  [2. Google IAM Credentials API]                                                       │
│  • Verifies Alice's live session, MFA, IAM Conditions, & Org Policies                  │
│  • Mints a SHORT-LIVED OAuth 2.0 Bearer Token (Default TTL: 1 hour; Max: 12 hours)     │
│                          │                                                             │
│                          ▼                                                             │
│  [3. Target Production APIs (Compute, Cloud SQL, GCS, BigQuery)]                       │
│  • Request executes with sa-tf-prod's exact least-privilege permissions                │
│  • Token automatically expires in 60 min — ZERO private keys stored on disk!           │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Authentication Methods Ranked: Best Practice to Anti-Pattern

| Priority | Mechanism | Where Used | Static Secret on Disk? | Token Lifetime | Security Verdict |
| :---: | :--- | :--- | :---: | :--- | :--- |
| **1 (Best)** | **Attached Service Account (Metadata Server)** | GCE, GKE (Workload Identity), Cloud Run, Cloud Functions | ❌ None | 1 hour (auto-rotated) | ✅ Gold Standard for GCP-hosted workloads |
| **2 (Best)** | **Workload Identity Federation (WIF)** | GitHub Actions, GitLab CI, AWS, Azure, On-Prem OIDC/SAML | ❌ None | 1 hour (configurable) | ✅ Gold Standard for external workloads |
| **3 (Best)** | **Service Account Impersonation** | Local Terraform runs, SRE break-glass, Admin `gcloud` scripts | ❌ None | 1 hour (max 12h with org constraint) | ✅ Gold Standard for human-driven automation |
| **4 (Legacy)** | **User-Managed SA JSON Key (Rotated via Vault/Secret Mgr)** | Legacy on-prem appliances lacking OIDC/SAML support | ⚠️ Yes (RSA key) | Manual rotation required (90d max) | ⚠️ Last resort ONLY; require documented exception + expiry policy |
| **5 (Danger)** | **Unrotated JSON Key in Repo / Laptop / Env Var** | Shadow IT / Legacy scripts | ❌ CRITICAL RISK | Up to 10 years! | ❌ **Strictly Forbidden** (Block via Org Policy!) |

---

## 3. Exact Impersonation Roles: `serviceAccountUser` vs. `serviceAccountTokenCreator`

This distinction shows up in nearly every GCP Security and Architect interview:

| IAM Role | Key Permission | What It Allows | Example Use Case |
| :--- | :--- | :--- | :--- |
| **`roles/iam.serviceAccountUser`** | `iam.serviceAccounts.actAs` | **Attach** a Service Account to a GCP compute resource (GCE VM, Cloud Run, Cloud Function, Dataflow job) so *that resource* runs as the SA. | CI/CD deploying a Cloud Run service that executes as `sa-checkout-api`. |
| **`roles/iam.serviceAccountTokenCreator`** | `iam.serviceAccounts.getAccessToken`, `signBlob`, `signJwt`, `getOpenIdToken` | **Directly mint short-lived OAuth 2.0 / OIDC tokens or sign GCS V4 Signed URLs** as that SA from anywhere (`gcloud --impersonate-service-account`, Terraform `impersonate_service_account`). | Engineer running local `terraform plan` impersonating `sa-terraform-plan` with zero standing personal privileges! |

---

## 4. Deep Audit Trail: How Cloud Audit Logs Track Impersonation

Security teams sometimes worry: *"If 10 engineers impersonate `sa-terraform-prod`, do we lose individual accountability?"*
**No!** When IAM Data Access Audit Logs are enabled for `iamcredentials.googleapis.com`, every single API call made via an impersonated token automatically populates **`authenticationInfo.serviceAccountDelegationInfo`** in Cloud Logging, showing **both** the exact human caller (`alice@acme-corp.com`) **and** the impersonated Service Account (`sa-terraform-prod@...`).

---

## 5. Foundation Step-by-Step Setup

### Google Cloud Console Walkthrough
1. Enable **IAM Service Account Credentials API**: Search `IAM Service Account Credentials API` → click **Enable**.
2. Open **IAM & Admin → Service Accounts** → click your target SA (e.g., `sa-terraform-deployer`).
3. Open the **Permissions** tab → click **`+ GRANT ACCESS`**:
   - **New principals:** `group:platform-engineers@acme-corp.com`
   - **Role:** **`Service Account Token Creator`** (`roles/iam.serviceAccountTokenCreator`).
4. Enforce Organization-wide zero-key posture under **IAM & Admin → Organization Policies**:
   - Enforce **`constraints/iam.disableServiceAccountKeyCreation`** = `True`.
   - Enforce **`constraints/iam.disableServiceAccountKeyUpload`** = `True`.

### `gcloud` CLI Impersonation & Auditing Existing Keys
```bash
PROJECT_ID="prj-p-checkout-api-8421"
TARGET_SA="sa-terraform-deployer@${PROJECT_ID}.iam.gserviceaccount.com"

# 1. Enable the IAM Credentials API (prerequisite for impersonation!)
gcloud services enable iamcredentials.googleapis.com --project="$PROJECT_ID"

# 2. Grant Service Account Token Creator to the platform group ON THAT SPECIFIC SA
gcloud iam service-accounts add-iam-policy-binding "$TARGET_SA" \
  --project="$PROJECT_ID" \
  --member="group:platform-engineers@acme-corp.com" \
  --role="roles/iam.serviceAccountTokenCreator"

# 3. Single-command impersonation (zero keys!)
gcloud compute instances list \
  --project="$PROJECT_ID" \
  --impersonate-service-account="$TARGET_SA"

# 4. Persistent impersonation inside a named gcloud configuration
gcloud config configurations create prod-impersonated
gcloud config set project "$PROJECT_ID"
gcloud config set auth/impersonate_service_account "$TARGET_SA"

# 5. Authenticate Terraform / Python SDKs via ADC with impersonation!
gcloud auth application-default login \
  --impersonate-service-account="$TARGET_SA"

# 6. Hunt down and delete ANY legacy user-managed JSON keys across a Service Account
gcloud iam service-accounts keys list \
  --iam-account="$TARGET_SA" \
  --managed-by="user" \
  --format="table(name.basename():label=KEY_ID, validAfterTime, validBeforeTime)"

# Delete a legacy static key immediately
gcloud iam service-accounts keys delete "<KEY_ID>" \
  --iam-account="$TARGET_SA" --quiet
```

### Terraform HCL Native Service Account Impersonation (Zero Keys!)
```hcl
# Pattern: Engineer authenticates via personal ADC (zero direct prod rights),
# then Terraform dynamically impersonates the dedicated Terraform SA!

provider "google" {
  alias = "impersonation"
  scopes = [
    "https://www.googleapis.com/auth/cloud-platform",
    "https://www.googleapis.com/auth/userinfo.email",
  ]
}

data "google_service_account_access_token" "tf_deployer" {
  provider               = google.impersonation
  target_service_account = "sa-terraform-deployer@prj-b-seed-iac.iam.gserviceaccount.com"
  scopes                 = ["cloud-platform"]
  lifetime               = "1800s" # 30-minute short-lived token!
}

provider "google" {
  project      = var.project_id
  region       = "us-central1"
  access_token = data.google_service_account_access_token.tf_deployer.access_token
}
```
*(In `hashicorp/google` provider v5.15+, you can even simplify this to a single `impersonate_service_account = "sa-terraform-deployer@..."` attribute directly inside the `provider "google"` block!)*

---

## 6. Production Best Practices
- **Set `constraints/iam.serviceAccountKeyExpiryHours` for Legacy Exceptions**: If an ancient on-premises appliance genuinely cannot use OIDC/WIF, grant a project-level exception to `disableServiceAccountKeyCreation` AND enforce `constraints/iam.serviceAccountKeyExpiryHours` (e.g., 720 hours / 30 days) so keys automatically expire if rotation breaks.
- **Enable IAM Credentials Data Access Audit Logs**: Turn on `DATA_READ` and `DATA_WRITE` audit logs for `iamcredentials.googleapis.com` at the Organization level so every token minting event is captured for SIEM alerting.
- **Enable Google's Automatic Compromised Key Protection**: Google proactively scans public GitHub repositories and automatically alerts or auto-disables exposed GCP Service Account keys (`constraints/iam.automaticServiceAccountKeyDisable`).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - GCP Service Accounts User Managed vs Default Service Accounts](./03-GCP-Service-Accounts-User-Managed-vs-Default-Service-Accounts.md) | [Index](../../../README.md) | [05 - Workload Identity Federation AWS Azure GitHub Actions →](./05-Workload-Identity-Federation-AWS-Azure-GitHub-Actions.md) |
