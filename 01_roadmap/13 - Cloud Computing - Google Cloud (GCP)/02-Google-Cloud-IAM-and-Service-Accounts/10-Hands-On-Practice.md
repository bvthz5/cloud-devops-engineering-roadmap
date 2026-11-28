# 10 - Hands-On Practice: End-to-End Least-Privilege Service Account Impersonation & GitHub Actions Workload Identity Federation (Keyless!)

> **Demo Project Objective:** Build a 100% keyless, zero-trust GCP IAM architecture from scratch — creating a dedicated least-privilege User-Managed Service Account scoped to a single GCS bucket, configuring Service Account Impersonation (zero JSON keys!) for local `gcloud` & Terraform, setting up a real **Workload Identity Federation (WIF)** Pool + GitHub Actions OIDC Provider with strict CEL attribute conditions, debugging access with **Policy Troubleshooter**, and cleaning up cleanly.

---

## 1. Lab Architecture

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                       KEYLESS IAM & WIF LAB ARCHITECTURE                               │
│                                                                                        │
│  PATH A: Local Engineer (Impersonation)     PATH B: GitHub Actions (Keyless WIF OIDC)  │
│  ┌────────────────────────────────────┐     ┌────────────────────────────────────────┐ │
│  │ You (gcloud auth login)            │     │ GitHub Repo: <YOUR_USER>/<YOUR_REPO>   │ │
│  │ • Holds serviceAccountTokenCreator │     │ • OIDC JWT (id-token: write)           │ │
│  └─────────────────┬──────────────────┘     └───────────────────┬────────────────────┘ │
│                    │                                            │                      │
│                    │ generateAccessToken                        │ STS Token Exchange   │
│                    ▼                                            ▼                      │
│  ┌──────────────────────────────────────────────────────────────────────────────────┐  │
│  │ Workload Identity Pool: github-lab-pool  ->  Provider: github-oidc-provider      │  │
│  │ CEL Gate: assertion.repository_owner == '<YOUR_GITHUB_USER>'                     │  │
│  └──────────────────────────────────────────┬───────────────────────────────────────┘  │
│                                             ▼                                          │
│              ┌────────────────────────────────────────────────────────┐                │
│              │ User-Managed SA: sa-lab-bucket-reader@<PROJECT>.iam... │                │
│              │ • ZERO JSON Keys!                                      │                │
│              │ • Bound ONLY to roles/storage.objectViewer on 1 bucket │                │
│              └──────────────────────────────┬─────────────────────────┘                │
│                                             ▼                                          │
│              [GCS Bucket: bkt-iam-lab-<rand>]  (Uniform Bucket Access)                 │
│              • Can READ objects (200 OK)  |  • Cannot WRITE/DELETE (403 Denied!)       │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Prerequisites & Environment Setup

```bash
# Set your active lab project (reuse a dedicated sandbox/lab project)
export PROJECT_ID=$(gcloud config get-value project)
export PROJECT_NUM=$(gcloud projects describe "$PROJECT_ID" --format="value(projectNumber)")
export MY_EMAIL=$(gcloud config get-value account)
export GITHUB_OWNER="your-github-username"   # Replace with your actual GitHub handle/org!
export GITHUB_REPO="gcp-wif-demo"            # Replace with your repo name
export BUCKET_NAME="bkt-iam-lab-${PROJECT_NUM}"

echo "Project: $PROJECT_ID ($PROJECT_NUM) | Caller: $MY_EMAIL"

# Enable all required IAM, STS, and Storage APIs
gcloud services enable \
  iam.googleapis.com \
  iamcredentials.googleapis.com \
  sts.googleapis.com \
  storage.googleapis.com \
  policytroubleshooter.googleapis.com \
  --project="$PROJECT_ID"
```

---

## 3. Part 1: Google Cloud Console UI Walkthrough (Create User-Managed SA & Bucket)

1. Open **Cloud Storage → Buckets** → click **`+ CREATE`**:
   - Name: `bkt-iam-lab-<YOUR_PROJECT_NUM>`
   - Location: `Region` (`us-central1`)
   - Access control: Ensure **Uniform** bucket-level access and **Enforce public access prevention** are checked → click **Create**.
2. Upload a small test file `welcome.txt` into the bucket.
3. Open **IAM & Admin → Service Accounts** → click **`+ CREATE SERVICE ACCOUNT`**:
   - Name: `Lab Bucket Reader`
   - ID: `sa-lab-bucket-reader`
   - Click **Create and Continue** → skip project-wide roles! (We will bind at the **bucket** level for true least privilege!) → click **Done**.

---

## 4. Part 2: Least-Privilege Resource Binding & Keyless Impersonation (`gcloud`)

```bash
export SA_NAME="sa-lab-bucket-reader"
export SA_EMAIL="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

# 1. Create the bucket & SA via CLI if you skipped the Console UI steps above
gcloud storage buckets create "gs://${BUCKET_NAME}" \
  --location="us-central1" \
  --uniform-bucket-level-access \
  --public-access-prevention 2>/dev/null || true

echo "Zero-trust keyless GCP IAM test!" > welcome.txt
gcloud storage cp welcome.txt "gs://${BUCKET_NAME}/welcome.txt"

gcloud iam service-accounts create "$SA_NAME" \
  --display-name="Lab Bucket Reader" \
  --description="Read-only access to a single GCS bucket" 2>/dev/null || true

# 2. Grant LEAST PRIVILEGE: roles/storage.objectViewer ONLY on this single bucket (NOT project-wide!)
gcloud storage buckets add-iam-policy-binding "gs://${BUCKET_NAME}" \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/storage.objectViewer"

# 3. Grant YOURSELF roles/iam.serviceAccountTokenCreator on THIS SA to impersonate it!
gcloud iam service-accounts add-iam-policy-binding "$SA_EMAIL" \
  --member="user:${MY_EMAIL}" \
  --role="roles/iam.serviceAccountTokenCreator"

# Wait ~30 seconds for IAM propagation, then test impersonation!
sleep 30

# 4. TEST READ (MUST SUCCEED — 200 OK using a short-lived impersonated token!)
gcloud storage cat "gs://${BUCKET_NAME}/welcome.txt" \
  --impersonate-service-account="$SA_EMAIL"

# 5. TEST WRITE (MUST FAIL — 403 PERMISSION_DENIED proving true least privilege!)
echo "unauthorized write" > hack.txt
gcloud storage cp hack.txt "gs://${BUCKET_NAME}/hack.txt" \
  --impersonate-service-account="$SA_EMAIL"
# Expected: ERROR: HTTPError 403: sa-lab-bucket-reader@... does not have storage.objects.create access
```

---

## 5. Part 3: Debug Access Using IAM Policy Troubleshooter

Verify *why* `storage.objects.get` succeeds while `storage.objects.create` fails:
```bash
# Check allowed permission
gcloud policy-troubleshoot iam \
  "//storage.googleapis.com/projects/_/buckets/${BUCKET_NAME}" \
  --principal-email="$SA_EMAIL" \
  --permission="storage.objects.get"

# Check denied permission
gcloud policy-troubleshoot iam \
  "//storage.googleapis.com/projects/_/buckets/${BUCKET_NAME}" \
  --principal-email="$SA_EMAIL" \
  --permission="storage.objects.create"
```

---

## 6. Part 4: Configure Keyless GitHub Actions Workload Identity Federation (WIF)

```bash
# 1. Create a Workload Identity Pool
gcloud iam workload-identity-pools create "github-lab-pool" \
  --project="$PROJECT_ID" \
  --location="global" \
  --display-name="GitHub Lab OIDC Pool"

# 2. Create the GitHub OIDC Provider WITH strict owner attribute condition!
gcloud iam workload-identity-pools providers create-oidc "github-oidc-provider" \
  --project="$PROJECT_ID" \
  --location="global" \
  --workload-identity-pool="github-lab-pool" \
  --display-name="GitHub OIDC Provider" \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.repository_owner=assertion.repository_owner,attribute.ref=assertion.ref" \
  --attribute-condition="assertion.repository_owner == '${GITHUB_OWNER}'"

# 3. Allow ONLY your exact GitHub repository to exchange its OIDC token for sa-lab-bucket-reader
gcloud iam service-accounts add-iam-policy-binding "$SA_EMAIL" \
  --project="$PROJECT_ID" \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUM}/locations/global/workloadIdentityPools/github-lab-pool/attribute.repository/${GITHUB_OWNER}/${GITHUB_REPO}"

# 4. Print the exact Provider Resource Name to paste into GitHub Actions YAML
gcloud iam workload-identity-pools providers describe "github-oidc-provider" \
  --project="$PROJECT_ID" \
  --location="global" \
  --workload-identity-pool="github-lab-pool" \
  --format="value(name)"
```

### Drop-In GitHub Actions Verification Workflow (`.github/workflows/gcp-wif-test.yml`)
```yaml
name: Verify Keyless GCP WIF Auth
on: workflow_dispatch

permissions:
  contents: read
  id-token: write

jobs:
  verify-keyless-read:
    runs-on: ubuntu-latest
    steps:
      - uses: google-github-actions/auth@v2
        with:
          workload_identity_provider: "projects/<PROJECT_NUM>/locations/global/workloadIdentityPools/github-lab-pool/providers/github-oidc-provider"
          service_account: "sa-lab-bucket-reader@<PROJECT_ID>.iam.gserviceaccount.com"

      - uses: google-github-actions/setup-gcloud@v2

      - name: Read GCS Object Without Any Static Keys
        run: gcloud storage cat gs://bkt-iam-lab-<PROJECT_NUM>/welcome.txt
```

---

## 7. Part 5: Production Terraform Equivalent (`iam-wif.tf`)

```hcl
resource "google_service_account" "reader" {
  project      = var.project_id
  account_id   = "sa-tf-bucket-reader"
  display_name = "Terraform Keyless Bucket Reader"
}

resource "google_storage_bucket_iam_member" "bucket_viewer" {
  bucket = var.bucket_name
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${google_service_account.reader.email}"
}

resource "google_iam_workload_identity_pool" "gh" {
  project                   = var.project_id
  workload_identity_pool_id = "gh-tf-pool"
  display_name              = "GitHub Actions TF Pool"
}

resource "google_iam_workload_identity_pool_provider" "gh_oidc" {
  project                            = var.project_id
  workload_identity_pool_id          = google_iam_workload_identity_pool.gh.workload_identity_pool_id
  workload_identity_pool_provider_id = "gh-tf-oidc"
  attribute_mapping = {
    "google.subject"             = "assertion.sub"
    "attribute.repository"       = "assertion.repository"
    "attribute.repository_owner" = "assertion.repository_owner"
  }
  attribute_condition = "assertion.repository_owner == '${var.github_owner}'"
  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account_iam_member" "wif_binding" {
  service_account_id = google_service_account.reader.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.gh.name}/attribute.repository/${var.github_owner}/${var.github_repo}"
}
```

---

## 8. Part 6: Mandatory Cleanup (Zero Ongoing Cost)

```bash
# 1. Delete Workload Identity Provider and Pool (soft-deleted for 30 days; free)
gcloud iam workload-identity-pools providers delete "github-oidc-provider" \
  --workload-identity-pool="github-lab-pool" --location="global" --quiet
gcloud iam workload-identity-pools delete "github-lab-pool" \
  --location="global" --quiet

# 2. Delete Service Account & GCS Bucket
gcloud iam service-accounts delete "$SA_EMAIL" --quiet
gcloud storage rm -r "gs://${BUCKET_NAME}"
rm -f welcome.txt hack.txt
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
