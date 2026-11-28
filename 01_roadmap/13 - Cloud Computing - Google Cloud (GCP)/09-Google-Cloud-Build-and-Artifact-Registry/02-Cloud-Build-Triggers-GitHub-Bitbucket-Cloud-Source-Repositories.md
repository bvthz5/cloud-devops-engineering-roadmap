# Cloud Build Triggers: GitHub, Bitbucket & Cloud Source Repositories

> **Module**: Google Cloud Build & Artifact Registry  
> **Level**: Production & Deep-Dive  

---

## Executive Summary

**Cloud Build Triggers** automate CI/CD execution by listening for source repository events (branch pushes, Git tags, pull requests), inbound webhooks, Pub/Sub messages, or manual operator invocations. Over the past few years, Google Cloud fundamentally modernized its source connectivity layer: **Cloud Source Repositories (CSR)** has been deprecated for new customers, and **Cloud Build Repositories (2nd Gen)**—alongside **Developer Connect**—has replaced legacy 1st Gen host integrations with regional, Secret Manager-backed, Terraform-native connections for GitHub, GitHub Enterprise Server, GitLab, GitLab Enterprise, Bitbucket Cloud, and Bitbucket Data Center.

Designing triggers properly—using path-based monorepo filters, PR comment controls to prevent cryptomining/secret exfiltration from untrusted forks, approval gates for production changes, and dynamic built-in substitutions—separates resilient enterprise CI platforms from noisy, insecure build pipelines.

---

## Repository Connectivity: 2nd Gen vs. 1st Gen & CSR Deprecation

> **Deprecation Notice (Cloud Source Repositories)**: As of **June 17, 2024**, Cloud Source Repositories (CSR) is no longer available to new Google Cloud customers (organizations that had not previously enabled `sourcerepo.googleapis.com`). Existing projects retain legacy access, but all greenfield GCP architectures should connect directly to **GitHub**, **GitLab**, or **Bitbucket** using **Cloud Build Repositories (2nd Gen)** or **Developer Connect**.

```
+------------------------------------------------------------------------------------+
|                   CLOUD BUILD REPOSITORIES (2ND GEN) ARCHITECTURE                  |
+------------------------------------------------------------------------------------+
|                                                                                    |
|  [GitHub / GitLab / Bitbucket] <--- OAuth / GitHub App + Webhook Secret            |
|        |                                   (Stored in GCP Secret Manager)          |
|        |  Webhook Event (Push / Tag / PR)                                          |
|        v                                                                           |
|  +------------------------------------------------------------------------------+  |
|  | Regional Cloud Build Connection (google_cloudbuildv2_connection)             |  |
|  |   Region: us-central1 (supports Private Service Connect / Service Directory) |  |
|  |   +------------------------------------------------------------------------+ |  |
|  |   | Linked Repository (google_cloudbuildv2_repository)                     | |  |
|  |   |   org/monorepo-platform                                                | |  |
|  |   +------------------------------------------------------------------------+ |  |
|  +------------------------------------------------------------------------------+  |
|                                   |                                                |
|             +---------------------+---------------------+                          |
|             |                     |                     |                          |
|             v                     v                     v                          |
|     [PR Validation]       [Monorepo Service A]   [Release Tag Deploy]              |
|     commentControl:       includedFiles:         push.tag: "^v[0-9]+\\."           |
|     EXTERNAL_ONLY         "services/auth/**"     approvalConfig: true              |
+------------------------------------------------------------------------------------+
```

### 1st Gen vs. 2nd Gen Connections Comparison

| Capability | 1st Gen Connections (Legacy) | 2nd Gen Connections (Modern / Recommended) |
| :--- | :--- | :--- |
| **Supported Providers** | GitHub, Bitbucket Cloud, CSR (mirrored) | GitHub, GitHub Enterprise Server, GitLab.com, GitLab Enterprise, Bitbucket Cloud, Bitbucket Data Center |
| **Regional Residency** | Global only | **Regional** (`us-central1`, `europe-west4`, etc.) — aligns with VPC-SC & data residency |
| **Credential Storage** | Opaque internal OAuth mapping | Explicitly stored & rotatable in **GCP Secret Manager** (API tokens, webhook secrets) |
| **Private Git Hosts** | Not natively supported | Supported via **Service Directory** + Private Service Connect / VPC peering |
| **Infrastructure as Code** | Manual Console OAuth flow required first | First-class Terraform resources (`google_cloudbuildv2_connection`, `google_cloudbuildv2_repository`) |
| **Developer Connect Synergy** | None | Shares unified connection model with Developer Connect across Cloud Build, Cloud Deploy, and Apphub |

---

## Trigger Event Types & Security Controls

Cloud Build supports six distinct trigger event modes, each suited to a specific point in the software delivery lifecycle:

### 1. Push to a Branch
Executes when commits are pushed to branches matching an RE2 regular expression (e.g., `^main$` or `^(main|release/.*)$`). You can set `invertRegex: true` to run on all feature branches *except* `main`.

### 2. Push New Tag
Executes when a Git tag matching an RE2 pattern is pushed (e.g., `^v[0-9]+\.[0-9]+\.[0-9]+$` for semantic releases). Ideal for cutting immutable production artifacts and creating Cloud Deploy releases.

### 3. Pull Request (with Comment Control)
Executes when a PR is opened or updated against a target branch (e.g., `^main$`). Reports build pass/fail status directly back to GitHub Checks or Bitbucket/GitLab commit statuses so branch protection rules can block failing merges.

> **Security Critical — Comment Control for Public/Open-Source Repos**: If an external contributor opens a PR from a fork, an unguarded PR trigger would execute untrusted `cloudbuild.yaml` or test code with your build service account's IAM permissions! Configure `commentControl` to mitigate this:
> - `COMMENTS_ENABLED_FOR_EXTERNAL_CONTRIBUTORS_ONLY` (Recommended): Internal repository maintainers trigger builds automatically; external fork PRs do **not** run until a repo owner comments `/gcbrun` on the PR after inspecting the diff.
> - `COMMENTS_ENABLED`: Every PR requires an explicit `/gcbrun` comment.
> - `COMMENTS_DISABLED`: Runs automatically on all PRs (safe only for strictly private enterprise repositories).

### 4. Manual Invocation
Triggers with no automatic source event, invoked on demand via Console UI, `gcloud builds triggers run`, or Cloud Scheduler (using the Cloud Build REST API) for nightly security rescans, Terraform drift checks, or database migrations.

### 5. Webhook Trigger
Generates a unique HTTPS endpoint authenticated by a **Secret Manager webhook secret** (`secret` parameter in the URL or HMAC signature). Allows external SaaS platforms (e.g., Jira, LaunchDarkly, Harbor, custom internal portals, or unsupported Git servers) to trigger builds while extracting JSON payload fields directly into substitutions using CEL expressions (e.g., `$(body.release.version)`).

### 6. Pub/Sub Trigger
Subscribes to a Cloud Pub/Sub topic and triggers a build for each published message. Supports **CEL filter expressions** (e.g., `body.message.attributes.env == "prod"`) and payload extraction into custom substitutions. Frequently used to react to Artifact Registry vulnerability alerts (`projects/PROJECT_ID/topics/gcr` / `cloud-builds` / `container-analysis-occurrences-v1`), GCS object uploads, or event-driven GitOps workflows.

---

## Monorepo Filtering & Approval Gates

### Path Filtering (`includedFiles` & `ignoredFiles`)
In a multi-service monorepo, rebuilding 40 microservices whenever a developer edits a `README.md` or updates one service wastes massive build minutes and causes noisy deployments. Cloud Build evaluates glob patterns against the files modified in the commit diff:

```yaml
# Conceptual trigger filter rules for a payments microservice in a monorepo
includedFiles:
  - "services/payments/**"
  - "libs/shared-proto/**"
  - "cloudbuild/payments.yaml"
ignoredFiles:
  - "**/*.md"
  - "services/payments/docs/**"
```

**Evaluation Precedence**:
1. If **any** changed file matches `includedFiles` AND is **not** excluded by `ignoredFiles`, the trigger fires.
2. If all changed files match `ignoredFiles`, the trigger is skipped even if they also matched `includedFiles`.
3. Note: For initial branch creation or tag pushes where git diff comparison is empty, verify your glob behavior—for tag triggers, use explicit tag prefixes like `^payments-v[0-9]+\.` rather than relying solely on `includedFiles`.

### Manual Approval Gates (`approvalConfig`)
Setting `approvalConfig.approvalRequired: true` pauses a triggered build in the `PENDING` state before any build step runs. A principal holding `roles/cloudbuild.builds.approver` must explicitly approve or reject the build via the Cloud Console, `gcloud alpha builds approve`, or a ChatOps bot calling the Cloud Build API.

- **Use Case**: Production Terraform `apply` triggers or break-glass database schema migrations where Separation of Duties (SoD) requires a peer or Release Manager to sign off before execution.

---

## Built-In & Dynamic Substitutions Reference

Cloud Build automatically populates built-in variables when a trigger fires from a Git repository:

| Variable | Value Provided | Common Usage |
| :--- | :--- | :--- |
| `$PROJECT_ID` | GCP Project ID | Artifact Registry path construction |
| `$PROJECT_NUMBER` | Numeric GCP Project Number | Service agent / IAM references |
| `$LOCATION` | Build execution region (e.g., `us-central1`) | Regional registry & bucket URLs |
| `$BUILD_ID` | Unique UUID of the build | Traceability labels, GCS artifact prefixes |
| `$COMMIT_SHA` | Full 40-character Git commit SHA | Immutable OCI image labels & provenance |
| `$SHORT_SHA` | First 7 characters of `$COMMIT_SHA` | Human-readable immutable container tags |
| `$BRANCH_NAME` | Source branch name (Push triggers) | Preview environment naming |
| `$TAG_NAME` | Git tag name (Tag triggers) | Semantic version release tagging (`v2.4.1`) |
| `$REPO_NAME` / `$REPO_FULL_NAME` | Repository name / `org/repo` | Multi-repo shared `cloudbuild.yaml` templates |
| `$_PR_NUMBER` / `$_HEAD_BRANCH` | PR number & source branch (PR triggers) | Ephemeral PR review deployments |
| `$TRIGGER_NAME` | Name of the Cloud Build trigger | Audit tagging & Slack notifications |

> **Important Edge Case**: When you run `gcloud builds submit` manually from your workstation (outside a Git trigger), `$COMMIT_SHA`, `$SHORT_SHA`, `$BRANCH_NAME`, and `$TAG_NAME` are **empty strings**! Always pass them explicitly via `--substitutions=SHORT_SHA=$(git rev-parse --short HEAD)` or provide fallback defaults when testing trigger configs locally.

---

## Hands-On Configuration: Console, CLI & Terraform

### Google Cloud Console Steps (Connecting GitHub via 2nd Gen)
1. Go to **Cloud Build → Repositories** and select the **2nd gen** tab.
2. Click **Create Host Connection**, select **GitHub** (or GitLab / Bitbucket), choose a specific **Region** (e.g., `us-central1`), and provide a connection name (e.g., `github-enterprise-conn`).
3. Authorize the **Google Cloud Build GitHub App** on your GitHub organization (select only the target repositories rather than "All repositories" to enforce least privilege). Cloud Build automatically stores the OAuth token inside GCP Secret Manager.
4. Click **Link Repositories** under the newly created connection and select your target repositories.
5. Go to **Cloud Build → Triggers → Create Trigger**, select **2nd gen** repository, pick your event type (Push, Tag, PR, Webhook, Pub/Sub), configure `Included files filter` and `Approval`, select your dedicated **Service Account**, and click **Create**.

### `gcloud` CLI Management
```bash
# 1. Create a 2nd Gen GitHub connection in us-central1
gcloud builds connections create github github-org-conn \
  --region=us-central1

# 2. Link a repository to the 2nd Gen connection
gcloud builds repositories create monorepo-platform \
  --remote-uri="https://github.com/acme-corp/monorepo-platform.git" \
  --connection=github-org-conn \
  --region=us-central1

# 3. Create a PR validation trigger with external contributor comment control
gcloud builds triggers create github \
  --name="payments-pr-check" \
  --region=us-central1 \
  --repository="projects/${PROJECT_ID}/locations/us-central1/connections/github-org-conn/repositories/monorepo-platform" \
  --pull-request-pattern="^main$" \
  --comment-control="COMMENTS_ENABLED_FOR_EXTERNAL_CONTRIBUTORS_ONLY" \
  --build-config="services/payments/cloudbuild-pr.yaml" \
  --included-files="services/payments/**,libs/shared/**" \
  --ignored-files="**/*.md" \
  --service-account="projects/${PROJECT_ID}/serviceAccounts/sa-cb-payments@${PROJECT_ID}.iam.gserviceaccount.com"

# 4. Create a semantic tag release trigger with manual approval gate
gcloud builds triggers create github \
  --name="payments-prod-release" \
  --region=us-central1 \
  --repository="projects/${PROJECT_ID}/locations/us-central1/connections/github-org-conn/repositories/monorepo-platform" \
  --tag-pattern="^payments-v[0-9]+\.[0-9]+\.[0-9]+$" \
  --build-config="services/payments/cloudbuild-release.yaml" \
  --require-approval \
  --service-account="projects/${PROJECT_ID}/serviceAccounts/sa-cb-payments@${PROJECT_ID}.iam.gserviceaccount.com"

# 5. Manually execute a trigger against a specific branch
gcloud builds triggers run payments-pr-check \
  --region=us-central1 \
  --branch="feat/stripe-v3"
```

### Terraform Infrastructure as Code (2nd Gen Connection, Repo & Triggers)
```hcl
# Grant the Cloud Build Service Agent access to the GitHub PAT/OAuth secret in Secret Manager
data "google_project" "current" {}

resource "google_secret_manager_secret_iam_member" "cb_sa_github_token" {
  project   = var.project_id
  secret_id = var.github_oauth_secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:service-${data.google_project.current.number}@gcp-sa-cloudbuild.iam.gserviceaccount.com"
}

# 2nd Gen Regional Host Connection
resource "google_cloudbuildv2_connection" "github_conn" {
  project  = var.project_id
  location = "us-central1"
  name     = "github-org-conn"

  github_config {
    app_installation_id = var.github_app_installation_id
    authorizer_credential {
      oauth_token_secret_version = var.github_oauth_secret_version_id
    }
  }

  depends_on = [google_secret_manager_secret_iam_member.cb_sa_github_token]
}

# Linked 2nd Gen Repository
resource "google_cloudbuildv2_repository" "monorepo" {
  project           = var.project_id
  location          = "us-central1"
  name              = "monorepo-platform"
  parent_connection = google_cloudbuildv2_connection.github_conn.name
  remote_uri        = "https://github.com/acme-corp/monorepo-platform.git"
}

# Monorepo PR Trigger with Comment Control & Path Filtering
resource "google_cloudbuild_trigger" "payments_pr" {
  project         = var.project_id
  location        = "us-central1"
  name            = "payments-pr-validation"
  description     = "Validate payments service PRs targeting main"
  service_account = var.payments_build_sa_id
  filename        = "services/payments/cloudbuild-pr.yaml"

  repository_event_config {
    repository = google_cloudbuildv2_repository.monorepo.id
    pull_request {
      branch          = "^main$"
      comment_control = "COMMENTS_ENABLED_FOR_EXTERNAL_CONTRIBUTORS_ONLY"
    }
  }

  included_files = [
    "services/payments/**",
    "libs/shared-proto/**"
  ]
  ignored_files = [
    "**/*.md",
    "services/payments/docs/**"
  ]

  substitutions = {
    _SERVICE = "payments"
    _REGION  = "us-central1"
  }
}

# Tag-Based Production Release Trigger with Approval Gate
resource "google_cloudbuild_trigger" "payments_release" {
  project         = var.project_id
  location        = "us-central1"
  name            = "payments-prod-release"
  service_account = var.payments_build_sa_id
  filename        = "services/payments/cloudbuild-release.yaml"

  repository_event_config {
    repository = google_cloudbuildv2_repository.monorepo.id
    push {
      tag = "^payments-v[0-9]+\\.[0-9]+\\.[0-9]+$"
    }
  }

  approval_config {
    approval_required = true
  }
}
```

---

## Production Best Practices

- **Separate PR and Main/Release Build Service Accounts**: PR triggers execute unreviewed developer code—bind them to a **read-only / test-only service account** that cannot push to production Artifact Registry repositories or access production secrets. Only `main` or signed-tag triggers should hold `roles/artifactregistry.writer` or deployment permissions.
- **Store `cloudbuild.yaml` In-Repo (Not Inline in the Trigger)**: Versioning your pipeline definition inside Git guarantees code review, rollback parity, and branch-specific pipeline testing. Keep inline trigger definitions strictly for bootstrap or emergency triggers.
- **Prefer 2nd Gen Connections Over 1st Gen**: 2nd Gen supports regional execution, VPC-SC perimeters, GitLab/Bitbucket Enterprise, and full Terraform lifecycle management without manual token drift.
- **Protect Branch Merge Rules with Required Status Checks**: Pair `pull_request` triggers with GitHub/GitLab branch protection rules requiring the Cloud Build check to pass before merging to `main`.
- **Use Webhook CEL Filters**: Always validate incoming webhook payloads with a Secret Manager token and filter events via CEL (`body.action == "published"`) so unrelated repository events don't spawn wasted builds.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - Cloud Build Architecture Build Steps and cloudbuild yaml](./01-Cloud-Build-Architecture-Build-Steps-and-cloudbuild-yaml.md) | [Index](../../../README.md) | [03 - Artifact Registry Docker Helm Maven npm Package Management →](./03-Artifact-Registry-Docker-Helm-Maven-npm-Package-Management.md) |
