# 05 - Workload Identity Federation (WIF): AWS, Azure & GitHub Actions (Keyless Auth)

**Workload Identity Federation (WIF)** eliminates static Service Account JSON keys for workloads running **outside** Google Cloud—including **GitHub Actions, GitLab CI, Jenkins, AWS EC2/Lambda/EKS, Microsoft Azure VMs/AKS, and on-premises Kubernetes clusters**. Instead of copying long-lived secrets across clouds, WIF uses industry-standard **OAuth 2.0 Token Exchange (RFC 8693)** via Google's **Security Token Service (`sts.googleapis.com`)** to swap short-lived external OIDC/AWS credentials for short-lived GCP credentials.

---

## 1. End-to-End Workload Identity Federation Flow (GitHub Actions / AWS / Azure)

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│               WORKLOAD IDENTITY FEDERATION (KEYLESS OIDC TOKEN EXCHANGE)               │
│                                                                                        │
│  [1. External Workload: GitHub Actions / AWS IAM Role / Azure Managed Identity]        │
│      • Requests signed short-lived identity token from its native IdP                  │
│        - GitHub Actions: OIDC JWT (iss=token.actions.githubusercontent.com,            │
│          sub="repo:acme/checkout:ref:refs/heads/main", repository_owner="acme")        │
│        - AWS Workload:   Signed AWS STS GetCallerIdentity request (SigV4)              │
│        - Azure Workload: Entra ID Managed Identity OIDC JWT                            │
│                                    │                                                   │
│                                    ▼                                                   │
│  [2. Google Security Token Service (sts.googleapis.com)]                               │
│      • Looks up Workload Identity Pool + Provider (verifies JWKS signature)            │
│      • Evaluates Attribute Mapping (assertion.repository -> attribute.repository)      │
│      • Evaluates Attribute Condition (CEL Security Gate — CRITICAL!):                  │
│          assertion.repository_owner == 'acme' && assertion.ref == 'refs/heads/main'    │
│      • Mints Federated STS Token (principalSet://iam.googleapis.com/projects/...)      │
│                                    │                                                   │
│              ┌─────────────────────┴─────────────────────┐                             │
│              ▼ (Option A: Direct Resource Access)        ▼ (Option B: SA Impersonation)│
│  [3A. Direct IAM Binding on GCS/AR/BQ]       [3B. iamcredentials.googleapis.com]       │
│  • principalSet://... bound directly to      • Checks roles/iam.workloadIdentityUser   │
│    roles/artifactregistry.writer               on sa-github-deploy@prj-p-app...        │
│    (Zero Service Account needed!)            • Mints 1-hour OAuth2 token for that SA   │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Core WIF Building Blocks

| Component | Scope & Role | Critical Security Configuration |
| :--- | :--- | :--- |
| **Workload Identity Pool** | Logical container for external identities (e.g., `github-actions-pool` or `aws-prod-pool`). Create in a dedicated central IAM/Security project. | Supports up to 50 pools per project; soft-deleted for 30 days (pool IDs cannot be reused during soft-delete!). |
| **Workload Identity Provider** | Trust configuration inside a Pool describing **one** external IdP type: **OIDC** (GitHub, GitLab, Azure, K8s), **AWS** (Account ID), **SAML 2.0**, or **X.509 mTLS**. | Always configure an **`--attribute-condition` (CEL)** on the Provider! Without it, *any* public GitHub repository on earth could obtain a federated token from your GitHub OIDC provider! |
| **Attribute Mapping** | Maps claims inside the incoming external token (`assertion.sub`, `assertion.repository`, `assertion.actor`) into Google attributes (`google.subject`, `attribute.repository`). | Keep `google.subject` unique and deterministic (max 127 bytes). |
| **Direct Access vs. SA Impersonation** | **Direct:** Bind `principalSet://...` directly to target GCP resources (no SA needed, fewer hops).<br>**Impersonation:** Grant `roles/iam.workloadIdentityUser` on a GCP Service Account (works with *every* GCP API, including legacy APIs that don't yet support `principalSet://`). | Use **Direct Access** where supported (GCS, Artifact Registry, Secret Manager, BigQuery), and **SA Impersonation** for universal Terraform / Compute / Cloud SQL compatibility. |

---

## 3. Multi-Cloud Provider Configuration Reference

| External Platform | WIF Provider Type | Issuer URI / Identifier | Crucial Attribute Condition (Security Gate) |
| :--- | :--- | :--- | :--- |
| **GitHub Actions** | OIDC | `https://token.actions.githubusercontent.com` | `assertion.repository_owner_id == '<ORG_NUMERIC_ID>'` (even safer than org name, which can be renamed!) |
| **AWS (EC2 / EKS / Lambda)** | AWS | `account-id = "123456789012"` | `attribute.aws_role == "arn:aws:sts::123456789012:assumed-role/prod-app-role"` |
| **Azure (VM / AKS / DevOps)** | OIDC | `https://sts.windows.net/<AZURE_TENANT_ID>/` | `assertion.sub == "<MANAGED_IDENTITY_OBJECT_ID>"` |
| **GitLab CI/CD** | OIDC | `https://gitlab.com` | `assertion.namespace_id == "<GITLAB_GROUP_ID>" && assertion.ref_protected == "true"` |

---

## 4. Foundation Step-by-Step Setup: GitHub Actions Keyless WIF

### Google Cloud Console Walkthrough
1. Open **IAM & Admin → Workload Identity Federation** (`console.cloud.google.com/iam-admin/workload-identity-pools`).
2. Click **`+ CREATE POOL`**: Name `github-actions-pool` → click **Continue**.
3. Under **Add a provider to pool**:
   - **Provider type:** `OpenID Connect (OIDC)`
   - **Provider name:** `github-oidc-provider`
   - **Issuer (URL):** `https://token.actions.githubusercontent.com`
   - **Audiences:** `Default audience`
4. Under **Configure provider attributes**:
   - `google.subject` = `assertion.sub`
   - `attribute.repository` = `assertion.repository`
   - `attribute.repository_owner` = `assertion.repository_owner`
   - **Attribute condition (MANDATORY SECURITY GATE):** `assertion.repository_owner == 'acme-corp'`
5. Click **Save** → click **`GRANT ACCESS`** → choose **Grant access using service account impersonation** → pick `sa-github-deploy` → filter by `repository = acme-corp/checkout-api`.

### `gcloud` CLI Complete WIF Setup (GitHub Actions + AWS)
```bash
PROJECT_ID="prj-b-seed-iac"
PROJECT_NUM=$(gcloud projects describe "$PROJECT_ID" --format="value(projectNumber)")
SA_EMAIL="sa-github-deploy@${PROJECT_ID}.iam.gserviceaccount.com"

# 1. Enable required APIs
gcloud services enable iam.googleapis.com sts.googleapis.com iamcredentials.googleapis.com \
  --project="$PROJECT_ID"

# 2. Create Workload Identity Pool
gcloud iam workload-identity-pools create "github-pool" \
  --project="$PROJECT_ID" \
  --location="global" \
  --display-name="GitHub Actions OIDC Pool"

# 3. Create GitHub OIDC Provider WITH strict owner attribute condition!
gcloud iam workload-identity-pools providers create-oidc "github-provider" \
  --project="$PROJECT_ID" \
  --location="global" \
  --workload-identity-pool="github-pool" \
  --display-name="GitHub OIDC Provider" \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.actor=assertion.actor,attribute.repository=assertion.repository,attribute.repository_owner=assertion.repository_owner,attribute.ref=assertion.ref" \
  --attribute-condition="assertion.repository_owner == 'acme-corp'"

# 4. Bind ONLY the exact GitHub repo + main branch to impersonate sa-github-deploy
gcloud iam service-accounts add-iam-policy-binding "$SA_EMAIL" \
  --project="$PROJECT_ID" \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUM}/locations/global/workloadIdentityPools/github-pool/attribute.repository/acme-corp/checkout-api"

# 5. Bonus: Add an AWS Provider into an AWS Pool (no static GCP keys in AWS Secrets Manager!)
gcloud iam workload-identity-pools create "aws-prod-pool" \
  --project="$PROJECT_ID" --location="global"
gcloud iam workload-identity-pools providers create-aws "aws-account-provider" \
  --project="$PROJECT_ID" --location="global" \
  --workload-identity-pool="aws-prod-pool" \
  --account-id="123456789012"
```

### GitHub Actions Workflow YAML (`.github/workflows/deploy.yml`)
```yaml
name: Deploy to GCP (Keyless WIF)
on:
  push:
    branches: ["main"]

permissions:
  contents: read
  id-token: write # REQUIRED so GitHub mints an OIDC JWT for Google STS!

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - id: gcp_auth
        uses: google-github-actions/auth@v2
        with:
          workload_identity_provider: "projects/492817364510/locations/global/workloadIdentityPools/github-pool/providers/github-provider"
          service_account: "sa-github-deploy@prj-b-seed-iac.iam.gserviceaccount.com"
          token_format: "access_token"
          access_token_lifetime: "600s" # 10-minute short-lived token!

      - uses: google-github-actions/setup-gcloud@v2

      - name: Verify Keyless Identity
        run: gcloud auth list && gcloud projects describe prj-p-checkout-api-8421
```

### Terraform HCL (`google_iam_workload_identity_pool` + Provider)
```hcl
resource "google_iam_workload_identity_pool" "github" {
  project                   = var.seed_project_id
  workload_identity_pool_id = "github-pool"
  display_name              = "GitHub Actions Pool"
  description               = "Keyless OIDC federation for GitHub Actions CI/CD"
}

resource "google_iam_workload_identity_pool_provider" "github" {
  project                            = var.seed_project_id
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github-provider"
  display_name                       = "GitHub OIDC"

  attribute_mapping = {
    "google.subject"             = "assertion.sub"
    "attribute.repository"       = "assertion.repository"
    "attribute.repository_owner" = "assertion.repository_owner"
    "attribute.ref"              = "assertion.ref"
  }

  # CRITICAL: Restrict federation strictly to our GitHub org!
  attribute_condition = "assertion.repository_owner == 'acme-corp'"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account_iam_member" "github_deploy_wif" {
  service_account_id = google_service_account.github_deploy.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/acme-corp/checkout-api"
}
```

---

## 5. Production Best Practices
- **Always Scope Production Deployments to Protected Branches / Environments**: In GitHub Actions, bind production deploy SAs to `subject` (`repo:acme-corp/checkout-api:environment:production`) rather than just `attribute.repository`, otherwise a developer opening a feature branch or PR could deploy to production!
- **Enforce `constraints/iam.workloadIdentityPoolProviders` Org Policy**: Restrict which external OIDC issuer URIs are permitted across your entire GCP Organization so a rogue project admin cannot federate their personal untrusted IdP.
- **Avoid Hardcoding Project IDs in `workload_identity_provider`**: WIF paths strictly require the numeric **Project Number** (`projects/492817364510/...`), NOT the Project ID!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Service Account Keys Impersonation and Security Best Practices](./04-Service-Account-Keys-Impersonation-and-Security-Best-Practices.md) | [Index](../../../README.md) | [06 - IAM Recommender Context Aware Access and PIM in GCP →](./06-IAM-Recommender-Context-Aware-Access-and-PIM-in-GCP.md) |
