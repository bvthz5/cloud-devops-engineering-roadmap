# Cloud Build Architecture, Build Steps and cloudbuild.yaml

> **Module**: Google Cloud Build & Artifact Registry  
> **Level**: Production & Deep-Dive  

---

## Executive Summary

**Google Cloud Build** is GCP's fully managed, serverless Continuous Integration and Continuous Delivery (CI/CD) execution engine. Unlike legacy self-hosted CI servers (such as Jenkins) where persistent worker VMs accumulate configuration drift, stale credentials, and idle compute charges, Cloud Build provisions an ephemeral, isolated Compute Engine worker VM per build, executes each pipeline step inside an independent container image, shares state across steps solely via a mounted `/workspace` volume, and destroys the entire environment immediately upon completion.

Understanding Cloud Build's container-per-step execution model, DAG-based step scheduling (`waitFor`), BuildKit/Kaniko layer caching, Secret Manager injection, and modern service account security boundaries is essential for designing fast, deterministic, SLSA Level 3-compliant build pipelines at enterprise scale.

---

## Serverless Execution Architecture

Every Cloud Build invocation—whether triggered by a Git push, webhook, Pub/Sub event, or manual `gcloud builds submit`—follows a deterministic lifecycle inside a regional or global execution control plane.

```
+--------------------------------------------------------------------------------------+
|                       GOOGLE CLOUD BUILD EXECUTION ARCHITECTURE                      |
+--------------------------------------------------------------------------------------+
|                                                                                      |
|  [Source: Git Repo / GCS Tarball] ----+                                              |
|                                       v                                              |
|  +--------------------------------------------------------------------------------+  |
|  | Ephemeral Build Worker VM (Default Pool or Private Pool)                       |  |
|  |  +--------------------------------------------------------------------------+  |  |
|  |  | Shared Docker Bridge Network: "cloudbuild"                               |  |  |
|  |  | Shared Persistent Disk Mount:  /workspace (auto-populated with source)   |  |  |
|  |  +--------------------------------------------------------------------------+  |  |
|  |       |                     |                     |                     |      |  |
|  |       v                     v                     v                     v      |  |
|  |  +----------+         +-----------+         +-----------+         +---------+  |  |
|  |  | Step 0   |  wait   | Step 1A   |  ||     | Step 1B   |  wait   | Step 2  |  |  |
|  |  | pytest   | ------> | docker    |  ||     | trivy /   | ------> | push /  |  |  |
|  |  | (python) |         | buildx    |  ||     | sonar     |         | deploy  |  |  |
|  |  +----------+         +-----------+         +-----------+         +---------+  |  |
|  +--------------------------------------------------------------------------------+  |
|       |                        |                                          |          |
|       v                        v                                          v          |
|  [Secret Manager]      [Cloud Logging / GCS]                     [Artifact Registry] |
|  (availableSecrets)    (Regional Logs Bucket)                    (Images & Packages) |
+--------------------------------------------------------------------------------------+
```

### Core Execution Mechanics

1. **Container-Per-Step Isolation**: Every element under `steps:` runs as `docker run` using the image specified in `name:`. Because each step is just a container, you can use official Cloud Builders, community builders, or any public/private container image from Artifact Registry or Docker Hub (e.g., `golang:1.23`, `node:22-alpine`, `hashicorp/terraform:1.9`).
2. **Shared `/workspace` Volume**: Cloud Build clones your Git repository (or extracts your GCS source tarball) into `/workspace` on the worker's local SSD/PD and bind-mounts `/workspace` as the working directory (`WORKDIR`) for every step. Files written to `/workspace` persist across steps; files written outside `/workspace` (such as `/tmp` or `/root`) are lost when a step container exits unless explicitly shared via `volumes:`.
3. **Shared `cloudbuild` Docker Network**: All containers launched during a build are attached to a local Docker network named `cloudbuild`. Container steps can communicate with sidecar services or Docker Compose test containers over this bridge network using container names.
4. **Implicit Docker Daemon Access**: The official `gcr.io/cloud-builders/docker` builder automatically receives access to the host worker's Docker socket (`/var/run/docker.sock`) and pre-configured Artifact Registry credentials minted from the build's IAM service account.
5. **Regional vs. Global Pools**: Submitting builds to a specific regional endpoint (`--region=us-central1`) guarantees data residency for build metadata, source staging, and regional logs buckets, which is mandatory for regulated workloads and VPC Service Controls.

---

## Complete Anatomy of `cloudbuild.yaml`

A production `cloudbuild.yaml` orchestrates parallel DAG steps, injects secrets securely from Secret Manager, optimizes layer caching, publishes immutable artifacts, and enforces verifiable SLSA provenance.

```yaml
# Production cloudbuild.yaml demonstrating DAG parallelism, BuildKit caching,
# Secret Manager integration, SLSA L3 provenance, and Artifact Registry push.

steps:
  # Step 1: Run unit tests and lint in parallel (waitFor: ['-'] starts immediately)
  - id: 'unit-tests'
    name: 'python:3.12-slim'
    entrypoint: 'bash'
    args:
      - '-c'
      - |
        pip install --no-cache-dir -r requirements-dev.txt
        pytest --junitxml=/workspace/test-results.xml --cov=app
    waitFor: ['-']

  - id: 'security-lint'
    name: 'python:3.12-slim'
    entrypoint: 'bash'
    args:
      - '-c'
      - |
        pip install --no-cache-dir ruff bandit
        ruff check .
        bandit -r app/ -ll
    waitFor: ['-']

  # Step 2: Pull previous image for registry-backed BuildKit cache
  - id: 'build-and-cache'
    name: 'gcr.io/cloud-builders/docker'
    entrypoint: 'bash'
    args:
      - '-c'
      - |
        docker buildx create --use --name cb-builder || docker buildx use cb-builder
        docker buildx build \
          --platform linux/amd64 \
          --cache-from=type=registry,ref=${_REGION}-docker.pkg.dev/${PROJECT_ID}/${_REPO}/${_SERVICE}:buildcache \
          --cache-to=type=registry,ref=${_REGION}-docker.pkg.dev/${PROJECT_ID}/${_REPO}/${_SERVICE}:buildcache,mode=max \
          --tag ${_REGION}-docker.pkg.dev/${PROJECT_ID}/${_REPO}/${_SERVICE}:${SHORT_SHA} \
          --tag ${_REGION}-docker.pkg.dev/${PROJECT_ID}/${_REPO}/${_SERVICE}:${_ENV_TAG} \
          --load \
          .
    env:
      - 'DOCKER_BUILDKIT=1'
    waitFor: ['unit-tests', 'security-lint']

  # Step 3: Push image explicitly OR let top-level `images:` push it.
  # Using top-level `images:` is required to generate native SLSA L3 provenance!
  - id: 'integration-smoke'
    name: 'gcr.io/cloud-builders/curl'
    entrypoint: 'bash'
    secretEnv: ['INTERNAL_API_TOKEN']
    args:
      - '-c'
      - |
        echo "Validating schema with injected secret (length: $${#INTERNAL_API_TOKEN})"
        test -n "$$INTERNAL_API_TOKEN"
    waitFor: ['build-and-cache']

# Automatically pushed upon step success AND recorded in build provenance
images:
  - '${_REGION}-docker.pkg.dev/${PROJECT_ID}/${_REPO}/${_SERVICE}:${SHORT_SHA}'
  - '${_REGION}-docker.pkg.dev/${PROJECT_ID}/${_REPO}/${_SERVICE}:${_ENV_TAG}'

# Non-container artifacts uploaded to Cloud Storage (or Python/Maven/npm packages)
artifacts:
  objects:
    location: 'gs://${PROJECT_ID}-build-artifacts/${BUILD_ID}/'
    paths:
      - '/workspace/test-results.xml'

# Fetch runtime secrets from GCP Secret Manager (never hardcode in substitutions!)
availableSecrets:
  secretManager:
    - versionName: 'projects/${PROJECT_ID}/secrets/internal-api-token/versions/latest'
      env: 'INTERNAL_API_TOKEN'

# User-defined substitutions MUST start with an underscore (_)
substitutions:
  _REGION: 'us-central1'
  _REPO: 'platform-apps'
  _SERVICE: 'billing-api'
  _ENV_TAG: 'staging'

# Execution tuning, logging behavior, and provenance options
options:
  machineType: 'E2_HIGHCPU_8'
  diskSizeGb: 100
  logging: 'CLOUD_LOGGING_ONLY'
  defaultLogsBucketBehavior: 'REGIONAL_USER_OWNED_BUCKET'
  dynamicSubstitutions: true
  requestedVerifyOption: 'VERIFIED'
  env:
    - 'CI=true'

# Hard build timeout (default is 10m; maximum is 24h)
timeout: '1200s'

# Dedicated least-privilege custom service account (mandatory for production)
serviceAccount: 'projects/${PROJECT_ID}/serviceAccounts/sa-cloudbuild-billing@${PROJECT_ID}.iam.gserviceaccount.com'
```

### Critical `cloudbuild.yaml` Directives Explained

| Field | Behavior & Production Nuance |
| :--- | :--- |
| `id` & `waitFor` | By default, steps run sequentially. Setting `waitFor: ['-']` launches a step immediately at build start. Listing explicit step IDs (e.g., `waitFor: ['unit-tests', 'security-lint']`) forms a **Directed Acyclic Graph (DAG)**, slashing build wall-clock time by running independent stages concurrently. |
| `entrypoint` vs `args` | If `entrypoint` is omitted, the container's default `ENTRYPOINT` runs with `args`. Overriding `entrypoint: 'bash'` lets you run multi-line shell scripts (`-c`), but remember to escape bash variable expansions as `$$VAR` so Cloud Build does not treat `$VAR` as a substitution token. |
| `substitutions` & `dynamicSubstitutions` | Built-in variables (`$PROJECT_ID`, `$BUILD_ID`, `$COMMIT_SHA`, `$SHORT_SHA`, `$BRANCH_NAME`) have no leading underscore; custom variables **must** begin with `_` (e.g., `$_REGION`). Enabling `dynamicSubstitutions: true` allows bash parameter-expansion syntax inside substitution values (e.g., `${BRANCH_NAME//\//-}`). |
| `availableSecrets` & `secretEnv` | Secrets are retrieved at build runtime via Secret Manager IAM (`roles/secretmanager.secretAccessor`) and injected **only** into steps that explicitly list the env var in `secretEnv:`. Never pass secrets via `substitutions`, which appear in plaintext in Cloud Build history and audit logs. |
| `images` vs `docker push` | Listing container tags under top-level `images:` guarantees Cloud Build captures image digests, emits build outputs to Pub/Sub, and generates cryptographic **SLSA Level 3 provenance** when `requestedVerifyOption: VERIFIED` is enabled. |
| `logging` & `defaultLogsBucketBehavior` | When using a **custom service account**, you **must** specify `logging: CLOUD_LOGGING_ONLY`, `logging: GCS_ONLY` with a custom `logsBucket`, or `defaultLogsBucketBehavior: REGIONAL_USER_OWNED_BUCKET` (recommended so logs remain in-region inside your project rather than a Google-owned global bucket). |

---

## Official & Community Cloud Builders

Cloud Build supports three tiers of builder images:

1. **Google-Maintained Official Builders (`gcr.io/cloud-builders/*`)**: Pre-cached on default worker VMs for near-instant startup. Examples include `docker`, `gcloud`, `kubectl`, `git`, `gsutil`, `go`, `mvn`, `npm`, `gradle`, `bazel`, and `curl`.
2. **Community Builders**: Open-source Dockerfiles maintained in `GoogleCloudPlatform/cloud-builders-community` (e.g., `terraform`, `helm`, `packer`, `skaffold`, `trivy`). You build and host these inside your own Artifact Registry repository so you control version pinning and security patching.
3. **Standard & Custom Container Images**: Any OCI image from Artifact Registry (e.g., `us-central1-docker.pkg.dev/my-proj/builders/rust-ci:1.82`). Pinning custom builders by digest (`@sha256:...`) prevents upstream image tampering and eliminates redundant `apt-get install` or `pip install` overhead on every build.

---

## Container Layer Caching: Kaniko vs. Docker BuildKit

Because Cloud Build workers are ephemeral, a naive `docker build` starts with an empty local layer cache on every run. Two production patterns solve this:

### 1. Docker BuildKit with Registry Cache (Recommended Modern Pattern)
Using `docker buildx` with `--cache-from=type=registry` and `--cache-to=type=registry,...,mode=max` stores intermediate multi-stage build layers directly inside Artifact Registry alongside your images. Unlike legacy `--cache-from` (which only caches final-stage layers), `mode=max` caches **every stage** of a multi-stage Dockerfile (builder, dependency install, compiler cache).

### 2. Kaniko (`gcr.io/kaniko-project/executor`)
Kaniko builds container images in userspace **without requiring a Docker daemon** and automatically caches intermediate layers in Artifact Registry (`--cache=true`, `--cache-ttl=168h`).

```yaml
steps:
  - id: 'kaniko-build'
    name: 'gcr.io/kaniko-project/executor:v1.23.2'
    args:
      - '--destination=us-central1-docker.pkg.dev/$PROJECT_ID/apps/api:$SHORT_SHA'
      - '--cache=true'
      - '--cache-ttl=168h'
      - '--cache-repo=us-central1-docker.pkg.dev/$PROJECT_ID/apps/kaniko-cache'
```

> **Production Note**: Kaniko pushes the image directly inside the step rather than leaving it in the local Docker daemon, so do **not** also list the same tag under top-level `images:` (doing so will fail because the local Docker daemon doesn't have the image). For SLSA Level 3 provenance with Kaniko, write the digest to a file or prefer Docker BuildKit with `--load` + top-level `images:` or `--metadata-file`.

---

## Service Account Security Model (Custom SA vs. Legacy Default)

Historically, Cloud Build executed all builds using the legacy Cloud Build Service Account (`PROJECT_NUMBER@cloudbuild.gserviceaccount.com`). However, Google Cloud deprecated using the legacy SA by default for new projects (switching new projects to the Compute Engine default SA `PROJECT_NUMBER-compute@developer.gserviceaccount.com` with reduced default privileges) and strongly recommends **dedicated custom user-managed service accounts per trigger or application**.

| Service Account Pattern | Identity Format | Security Posture |
| :--- | :--- | :--- |
| **Legacy Cloud Build SA** | `PROJECT_NUMBER@cloudbuild.gserviceaccount.com` | **Avoid in production**. Shared across every build in the project; often accumulates over-privileged roles (`roles/editor`, `roles/container.admin`, `roles/secretmanager.admin`), creating massive blast radius if a single PR script is compromised. |
| **Compute Engine Default SA** | `PROJECT_NUMBER-compute@developer.gserviceaccount.com` | **Avoid in production**. Default for newer projects if unspecified; still shared with GCE/GKE nodes and frequently over-permissioned. |
| **Dedicated Custom User SA** | `sa-cb-payments@PROJECT_ID.iam.gserviceaccount.com` | **Production Standard**. Scoped per pipeline/repo with strict least privilege: `roles/logging.logWriter`, `roles/artifactregistry.writer` (scoped to one repo), and `roles/secretmanager.secretAccessor` (scoped to specific secrets). |

> **IAM Prerequisite**: The principal triggering or configuring a build with a custom service account requires `roles/iam.serviceAccountUser` on that custom SA. Additionally, the Cloud Build Service Agent (`service-PROJECT_NUMBER@gcp-sa-cloudbuild.iam.gserviceaccount.com`) handles control-plane operations (fetching repos, generating impersonated tokens) and must not be deleted.

---

## Machine Types, Quotas & Pricing Model

Cloud Build bills per **build-minute** (rounded up to the nearest second after the free tier of **2,500 build-minutes/month** on `e2-medium` default workers). Larger machine types cost more per minute but frequently **reduce total build cost** by cutting compilation and test times by 4x–8x.

| Machine Type (`options.machineType`) | vCPUs | Memory | Default Disk | Typical Workload Fit |
| :--- | :---: | :---: | :---: | :--- |
| Default (`UNSPECIFIED` / `e2-medium`) | 1 (2 shared) | 4 GB | 100 GB | Lightweight scripts, linting, tiny Go/Python builds |
| `E2_HIGHCPU_8` | 8 | 8 GB | 100 GB | Node.js/TypeScript, Java/Maven, Docker multi-stage builds |
| `E2_HIGHCPU_32` | 32 | 32 GB | 100 GB | C++/Rust/Bazel monorepos, parallel test suites |
| `N1_HIGHCPU_8` | 8 | 7.2 GB | 100 GB | Legacy high-CPU parity workloads |
| `N1_HIGHCPU_32` | 32 | 28.8 GB | 100 GB | Legacy large compilation pipelines |
| **Private Pool Custom** (e.g., `e2-standard-16`) | 1–32 | up to 128 GB | up to 4,000 GB | Memory-heavy JVM/Webpack builds, large container images, private VPC access |

### Key Default Quotas (Per Project / Region)
- **Concurrent builds**: 10 concurrent builds per region on the default pool (requestable increase to hundreds).
- **Max build timeout**: 24 hours (`86400s`); default is 10 minutes (`600s`).
- **Max `cloudbuild.yaml` steps**: 100 steps per build (up to 300 in certain configurations; prefer consolidating shell commands per container image to avoid container startup overhead).
- **Artifact staging size**: Source tarballs uploaded via `gcloud builds submit` use a `.gcloudignore` file (create one to exclude `.git/`, `node_modules/`, and build caches to prevent multi-GB upload bottlenecks).

---

## Hands-On Configuration: Console, CLI & Terraform

### Google Cloud Console Steps
1. Navigate to **Cloud Build → Settings** in the Google Cloud Console.
2. Under **Service Account**, review whether the legacy Cloud Build SA or Compute Engine default SA is set as preferred, and verify which APIs (Cloud Run, GKE, Secret Manager) are granted. For production, create dedicated service accounts under **IAM & Admin → Service Accounts** instead of granting broad toggles here.
3. Navigate to **Cloud Build → History** to inspect build timelines, per-step execution durations (DAG waterfall view), build artifacts, SLSA provenance status (`Security Insights`), and streaming logs.

### `gcloud` CLI Execution & Inspection
```bash
# Submit a regional build using a custom least-privilege service account and substitutions
gcloud builds submit . \
  --region=us-central1 \
  --config=cloudbuild.yaml \
  --service-account="projects/${PROJECT_ID}/serviceAccounts/sa-cloudbuild-billing@${PROJECT_ID}.iam.gserviceaccount.com" \
  --substitutions="_ENV_TAG=rc-1,_SERVICE=billing-api"

# Submit a quick container build without a cloudbuild.yaml (auto-generates a single docker build step)
gcloud builds submit . \
  --region=us-central1 \
  --tag="us-central1-docker.pkg.dev/${PROJECT_ID}/platform-apps/billing-api:v1.0.0"

# List recent regional builds with status, duration, and worker pool
gcloud builds list \
  --region=us-central1 \
  --limit=10 \
  --format="table(id,createTime,duration,status,options.machineType)"

# Stream logs for an in-flight build
gcloud builds log --region=us-central1 --stream <BUILD_ID>
```

### Terraform Configuration (Custom SA, Least-Privilege IAM & Regional Trigger)
```hcl
resource "google_service_account" "cb_billing" {
  project      = var.project_id
  account_id   = "sa-cloudbuild-billing"
  display_name = "Cloud Build SA - Billing Service"
}

# Minimum logging permission required for custom Cloud Build service accounts
resource "google_project_iam_member" "cb_log_writer" {
  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.cb_billing.email}"
}

# Scoped Artifact Registry write permission on a single repository (not project-wide!)
resource "google_artifact_registry_repository_iam_member" "cb_ar_writer" {
  project    = var.project_id
  location   = "us-central1"
  repository = "platform-apps"
  role       = "roles/artifactregistry.writer"
  member     = "serviceAccount:${google_service_account.cb_billing.email}"
}

# Scoped Secret Manager read access on a single secret
resource "google_secret_manager_secret_iam_member" "cb_secret_reader" {
  project   = var.project_id
  secret_id = "internal-api-token"
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.cb_billing.email}"
}

# Regional Cloud Build trigger bound to the custom service account
resource "google_cloudbuild_trigger" "billing_main_ci" {
  project         = var.project_id
  location        = "us-central1"
  name            = "billing-api-main-ci"
  description     = "Build, test, and publish billing-api with SLSA L3 provenance"
  service_account = google_service_account.cb_billing.id
  filename        = "cloudbuild.yaml"

  repository_event_config {
    repository = var.cloudbuildv2_repo_id
    push {
      branch = "^main$"
    }
  }

  substitutions = {
    _REGION  = "us-central1"
    _REPO    = "platform-apps"
    _SERVICE = "billing-api"
    _ENV_TAG = "staging"
  }
}
```

---

## Production Best Practices

- **Always use `.gcloudignore`** when running manual `gcloud builds submit` commands; excluding `.git/`, `node_modules/`, and virtualenvs avoids slow multi-gigabyte uploads to the GCS source bucket.
- **Pin builder images by digest or immutable semantic version** (`python:3.12.7-slim` rather than `python:latest`) to ensure deterministic, reproducible builds.
- **Maximize DAG concurrency**: Decouple linting, SAST, unit tests, and dependency vulnerability scans with `waitFor: ['-']` before gating the Docker build step on their IDs.
- **Enable `requestedVerifyOption: VERIFIED`** and declare outputs in top-level `images:` so Cloud Build automatically emits verifiable SLSA Build Level 3 provenance.
- **Never grant `roles/editor` to Cloud Build**: Create one dedicated service account per workload or repository and bind IAM at the resource level (specific Artifact Registry repo, specific GCS bucket, specific Secret Manager secret).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (08-Google-Cloud-Run-and-Cloud-Functions)](../08-Google-Cloud-Run-and-Cloud-Functions/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Cloud Build Triggers GitHub Bitbucket Cloud Source Repositories →](./02-Cloud-Build-Triggers-GitHub-Bitbucket-Cloud-Source-Repositories.md) |
