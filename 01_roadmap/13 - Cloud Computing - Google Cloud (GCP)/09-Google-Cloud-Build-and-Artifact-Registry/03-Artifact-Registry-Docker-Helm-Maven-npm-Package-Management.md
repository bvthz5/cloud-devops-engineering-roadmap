# Artifact Registry: Docker, Helm, Maven & npm Package Management

> **Module**: Google Cloud Build & Artifact Registry  
> **Level**: Production & Deep-Dive  

---

## Executive Summary

**Google Cloud Artifact Registry** is GCP's unified, regional and multi-regional package and container management service—the official successor to the deprecated **Container Registry (`gcr.io`)**. Whereas Container Registry stored only Docker images backed by GCS buckets with bucket-wide IAM, Artifact Registry provides repository-level IAM granularity, native support for **10+ artifact formats** (Docker/OCI images, Helm charts via OCI, Maven, npm, Python/PyPI, Go modules, APT, YUM, Kubeflow pipelines, Generic files), **Remote upstream caching proxies**, **Virtual repositories** that neutralize dependency confusion attacks, automated **Cleanup Policies**, **CMEK encryption**, **VPC Service Controls**, and integrated **Artifact Analysis vulnerability scanning**.

---

## Transition from Container Registry (`gcr.io`) to Artifact Registry

Container Registry (`gcr.io`, `us.gcr.io`, `eu.gcr.io`, `asia.gcr.io`) was officially sunsetted (redirection and shutdown completed in March 2025). Any workloads still referencing `gcr.io/PROJECT_ID/image` must either migrate to standard Artifact Registry URLs (`REGION-docker.pkg.dev/PROJECT_ID/REPO/image`) or use Artifact Registry's `gcr.io` domain-hosted compatibility repositories.

| Feature | Container Registry (`gcr.io`) — Legacy | Artifact Registry (`*.pkg.dev`) — Current |
| :--- | :--- | :--- |
| **Supported Formats** | Docker images only | Docker/OCI, Helm (OCI), Maven, npm, Python, Go, APT, YUM, KFP, Generic |
| **IAM Granularity** | Project/Bucket-wide only (all images share one GCS bucket) | **Per-repository IAM** (isolate dev, prod, and per-team repos inside one project) |
| **Regionality** | Multi-region only (`us`, `eu`, `asia`) | **Single-region** (e.g., `us-central1` — zero cross-region egress to regional GKE/Cloud Run) & Multi-region (`us`, `europe`, `asia`) |
| **Proxy & Aggregation** | None | **Remote** (upstream cache) & **Virtual** (priority-weighted aggregator) repositories |
| **Lifecycle Management** | Manual scripts only | Declarative **Cleanup Policies** (`DELETE` & `KEEP`, dry-run preview) |
| **CMEK & VPC-SC** | Limited GCS-level CMEK | Native per-repository Cloud KMS CMEK & full VPC Service Controls integration |
| **Immutable Tags** | Not supported | Native `immutable_tags: true` option preventing tag overwriting |

---

## Supported Formats & Endpoint URL Conventions

Every Artifact Registry repository is bound to a single **location**, **format**, and **mode**.

| Format | Endpoint Pattern | Notes & Integration |
| :--- | :--- | :--- |
| **Docker / OCI** | `<LOCATION>-docker.pkg.dev/<PROJECT>/<REPO>/<IMAGE>:<TAG>` | Also stores **Helm v3 OCI charts** (`oci://...`), Cosign signatures, SBOMs, and WASM modules |
| **Maven (Java/Kotlin)** | `https://<LOCATION>-maven.pkg.dev/<PROJECT>/<REPO>` | Supports Snapshot & Release version policies (`allow_snapshot_overwrites`) via `artifactregistry-maven-wagon` |
| **npm (Node.js)** | `https://<LOCATION>-npm.pkg.dev/<PROJECT>/<REPO>/` | Configured in `.npmrc` with `google-artifactregistry-auth` helper |
| **Python (PyPI)** | `https://<LOCATION>-python.pkg.dev/<PROJECT>/<REPO>/` | Configured via `twine` / `pip` with `keyrings.google-artifactregistry-auth` |
| **Go Modules** | `https://<LOCATION>-go.pkg.dev/<PROJECT>/<REPO>` | Integrates with `GOPROXY` via `gcloud auth` token |
| **APT / YUM** | `https://<LOCATION>-apt.pkg.dev/projects/<PROJECT>` | Internal Debian/Ubuntu and RHEL/Rocky Linux OS package mirrors |

---

## Repository Modes: Standard, Remote & Virtual

Artifact Registry's three repository modes work together to solve external rate limiting (e.g., Docker Hub pull quotas), internet-isolated builds, and **Supply Chain Dependency Confusion** attacks.

```
+--------------------------------------------------------------------------------------+
|          ARTIFACT REGISTRY: VIRTUAL + STANDARD + REMOTE DEFENSIVE TOPOLOGY           |
+--------------------------------------------------------------------------------------+
|                                                                                      |
|  [Cloud Build / Developer Workstation / GKE Nodes]                                   |
|                        |                                                             |
|                        | Single endpoint: npm/pip/maven/docker pull                  |
|                        v                                                             |
|  +--------------------------------------------------------------------------------+  |
|  | VIRTUAL REPOSITORY: "npm-unified-virtual"                                      |  |
|  |   Resolution order evaluated strictly by highest integer Priority Weight:      |  |
|  |     1) Priority 100 --> Standard Repo (Internal Private Packages)              |  |
|  |     2) Priority  10 --> Remote Repo   (Cached Public Upstream Proxy)           |  |
|  +--------------------------------------------------------------------------------+  |
|                |                                              |                      |
|                | Priority 100 (Checked FIRST!)                | Priority 10          |
|                v                                              v                      |
|  +-----------------------------+              +-----------------------------------+  |
|  | STANDARD REPOSITORY         |              | REMOTE REPOSITORY (Caching Proxy) |  |
|  | "npm-internal-standard"     |              | "npmjs-remote-cache"              |  |
|  |  @acme/auth-sdk (v1.4.2)    |              |  Caches public packages locally   |  |
|  |  (Immutable private builds) |              |  Scans upstream packages for CVEs |  |
|  +-----------------------------+              +-----------------------------------+  |
|                                                               | Cache Miss Only      |
|                                                               v                      |
|                                               [Public Registry: registry.npmjs.org]  |
|                                               (Attacker publishes malicious          |
|                                                @acme/auth-sdk v99.0.0 -> IGNORED!)   |
+--------------------------------------------------------------------------------------+
```

### How Virtual Repositories Defeat Dependency Confusion
In a classic **Dependency Confusion** attack, an adversary discovers an internal package name (e.g., `acme-billing-utils`) and publishes a malicious package with the same name and an artificially high version (`99.9.9`) on public PyPI or npmjs. Package managers resolving multiple registries often pick the highest semantic version across all registries—pulling the attacker's code!

By pointing developers and CI pipelines exclusively to an **Artifact Registry Virtual Repository** where your internal **Standard** repository has `priority: 100` and your upstream **Remote** repository has `priority: 10`:
- Artifact Registry checks the highest-priority upstream **first**.
- If the package name exists in the Standard repository, Artifact Registry serves it from the internal repo and **never falls through to the public Remote repository**, regardless of what version number exists publicly.
- Meanwhile, **Remote repositories** cache public Docker Hub, Maven Central, npmjs, and PyPI artifacts inside your GCP region—eliminating Docker Hub rate-limit failures (`429 Too Many Requests`), surviving public registry outages, and allowing **private VPC workloads without public internet egress** to pull external dependencies safely.

---

## Cleanup Policies (Automated Cost & Hygiene Governance)

Unbounded CI pipelines push hundreds of container images daily, rapidly inflating storage costs and cluttering vulnerability dashboards. **Cleanup Policies** automate retention using declarative JSON rules:

- **`DELETE` Policies**: Delete untagged images (`tagState: UNTAGGED`) or images matching tag prefixes (`dev-*`, `pr-*`) older than a threshold (e.g., `olderThan: 2592000s` = 30 days).
- **`KEEP` Policies**: Protect critical artifacts from deletion—for example, always retain the `mostRecentVersions: { keepCount: 10 }` for every package, or preserve all tags matching `prod-*` / `v*`. `KEEP` policies always override `DELETE` policies.
- **Dry-Run Mode (`cleanupPolicyDryRun: true`)**: Always enable dry-run mode first! Artifact Registry evaluates policies periodically and writes simulated deletion events to Cloud Audit Logs without deleting a single byte until you verify the impact and disable dry-run.

```json
[
  {
    "name": "delete-old-untagged",
    "action": { "type": "Delete" },
    "condition": {
      "tagState": "UNTAGGED",
      "olderThan": "604800s"
    }
  },
  {
    "name": "delete-stale-pr-images",
    "action": { "type": "Delete" },
    "condition": {
      "tagState": "TAGGED",
      "tagPrefixes": ["pr-", "dev-"],
      "olderThan": "1209600s"
    }
  },
  {
    "name": "keep-recent-production-versions",
    "action": { "type": "Keep" },
    "mostRecentVersions": {
      "packageNamePrefixes": ["billing-", "payments-"],
      "keepCount": 15
    }
  }
]
```

---

## Artifact Analysis: Vulnerability Scanning, SBOMs & VEX

Enabling the **Container Scanning API** (`containerscanning.googleapis.com`) and **On-Demand Scanning API** (`ondemandscanning.googleapis.com`) integrates automated security intelligence directly into Artifact Registry:

1. **Automatic Continuous Scanning**: Whenever an image is pushed to a Docker repository, Artifact Analysis scans OS packages (Alpine APK, Debian/Ubuntu DPKG, RHEL RPM, Distroless) **and** language packages (Go binaries, Java JAR/Maven, Node.js npm, Python pip, PHP, Rust) for CVEs. Crucially, Artifact Analysis **continuously updates vulnerability occurrences** whenever new CVEs are disclosed—even for images pushed months ago (for up to 30 days since last pull/push).
2. **On-Demand Scanning (Shift-Left in CI)**: Run `gcloud artifacts docker images scan` locally or inside a Cloud Build step *before* pushing the image to a production registry, failing the build if `CRITICAL` or `HIGH` fixable CVEs are found.
3. **SBOM & VEX Support**: Generate SPDX / CycloneDX **Software Bills of Materials (SBOMs)** automatically and attach **Vulnerability Exploitability eXchange (VEX)** statements (`NOT_AFFECTED`, `FIXED`) to suppress false-positive CVEs whose vulnerable code paths are unreachable.

---

## Encryption (CMEK), VPC-SC & Authentication Patterns

- **Customer-Managed Encryption Keys (CMEK)**: Attach a Cloud KMS key (`kms_key_name`) at repository creation time. Grant the Artifact Registry Service Agent (`service-PROJECT_NUMBER@gcp-sa-artifactregistry.iam.gserviceaccount.com`) `roles/cloudkms.cryptoKeyEncrypterDecrypter`. Note: CMEK cannot be added retroactively to an existing repository.
- **VPC Service Controls (VPC-SC)**: Add `artifactregistry.googleapis.com` to your service perimeter so unauthorized external projects cannot pull proprietary container images or exfiltrate packages even if IAM credentials leak.
- **Authentication Best Practices**:
  - **Workstations / CI**: `gcloud auth configure-docker us-central1-docker.pkg.dev` writes a short-lived credential helper (`docker-credential-gcloud`) into `~/.docker/config.json`.
  - **GKE / Cloud Run / GCE**: Attach a workload service account with `roles/artifactregistry.reader`—no static JSON keys needed! GKE nodes use the node service account to pull images; for cross-project pulls, grant the GKE node SA `roles/artifactregistry.reader` on the central registry project/repository.
  - **External CI (GitHub Actions / GitLab CI)**: Use **Workload Identity Federation** to exchange OIDC JWTs for short-lived GCP access tokens (`oauth2accesstoken`) instead of exporting long-lived service account JSON keys.

---

## Hands-On Configuration: Console, CLI & Terraform

### Google Cloud Console Steps
1. Open **Artifact Registry → Repositories → Create Repository**.
2. Set **Name** (`platform-apps`), **Format** (`Docker`), **Mode** (`Standard`, `Remote`, or `Virtual`), and **Location Type** (`Region: us-central1`).
3. Expand **Encryption** to select a Cloud KMS key (CMEK), enable **Immutable image tags** if enforcing strict release immutability, and configure **Cleanup Policies** (toggle **Dry run** initially).
4. Click into the repository → **Permissions** tab to grant `Artifact Registry Reader` (to GKE/Cloud Run runtime SAs) and `Artifact Registry Writer` (exclusively to Cloud Build CI SAs).

### `gcloud` CLI Management
```bash
# 1. Create a standard regional Docker repository with immutable tags
gcloud artifacts repositories create platform-apps \
  --repository-format=docker \
  --location=us-central1 \
  --immutable-tags \
  --description="Production container images for platform services"

# 2. Create a Remote caching repository proxying Docker Hub (authenticated to bypass rate limits)
gcloud artifacts repositories create dockerhub-cache \
  --repository-format=docker \
  --mode=remote-repository \
  --remote-repo-config-desc="Cached Docker Hub upstream" \
  --remote-docker-repo=DOCKER-HUB \
  --remote-username="acme-dockerhub-bot" \
  --remote-password-secret-version="projects/${PROJECT_ID}/secrets/dockerhub-pat/versions/latest" \
  --location=us-central1

# 3. Configure Docker CLI authentication for the regional endpoint
gcloud auth configure-docker us-central1-docker.pkg.dev

# 4. Push a Helm v3 chart as an OCI artifact
helm package ./charts/billing-api
helm push billing-api-1.2.0.tgz oci://us-central1-docker.pkg.dev/${PROJECT_ID}/platform-apps

# 5. Apply Cleanup Policies in Dry-Run mode first
gcloud artifacts repositories set-cleanup-policies platform-apps \
  --location=us-central1 \
  --policy=cleanup-policy.json \
  --dry-run

# 6. Inspect CRITICAL/HIGH vulnerabilities on a pushed image digest
gcloud artifacts docker images describe \
  us-central1-docker.pkg.dev/${PROJECT_ID}/platform-apps/billing-api@sha256:<DIGEST> \
  --show-package-vulnerability
```

### Terraform Infrastructure as Code (Standard + Remote + Virtual + Cleanup Policies)
```hcl
# 1. Standard Internal npm Repository with CMEK & Cleanup Policies
resource "google_artifact_registry_repository" "npm_internal" {
  project       = var.project_id
  location      = "us-central1"
  repository_id = "npm-internal-standard"
  format        = "NPM"
  mode          = "STANDARD_REPOSITORY"
  kms_key_name  = var.kms_key_id

  cleanup_policy_dry_run = false
  cleanup_policies {
    id     = "keep-recent-20"
    action = "KEEP"
    most_recent_versions {
      keep_count = 20
    }
  }
  cleanup_policies {
    id     = "delete-older-than-90d"
    action = "DELETE"
    condition {
      older_than = "7776000s"
    }
  }
}

# 2. Remote Upstream Caching Proxy for public npmjs
resource "google_artifact_registry_repository" "npm_remote" {
  project       = var.project_id
  location      = "us-central1"
  repository_id = "npmjs-remote-cache"
  format        = "NPM"
  mode          = "REMOTE_REPOSITORY"

  remote_repository_config {
    description = "Caching proxy for registry.npmjs.org"
    npm_repository {
      public_repository = "NPMJS"
    }
  }
}

# 3. Virtual Repository preventing Dependency Confusion via Priority Weights
resource "google_artifact_registry_repository" "npm_virtual" {
  project       = var.project_id
  location      = "us-central1"
  repository_id = "npm-unified-virtual"
  format        = "NPM"
  mode          = "VIRTUAL_REPOSITORY"

  virtual_repository_config {
    upstream_policies {
      id         = "internal-highest-priority"
      repository = google_artifact_registry_repository.npm_internal.id
      priority   = 100
    }
    upstream_policies {
      id         = "public-fallback-cache"
      repository = google_artifact_registry_repository.npm_remote.id
      priority   = 10
    }
  }
}

# 4. Production Docker Repository with Immutable Tags
resource "google_artifact_registry_repository" "docker_prod" {
  project       = var.project_id
  location      = "us-central1"
  repository_id = "platform-apps"
  format        = "DOCKER"
  mode          = "STANDARD_REPOSITORY"

  docker_config {
    immutable_tags = true
  }
}
```

---

## Production Best Practices

- **Colocate Regional Registries with Compute**: Always place single-region Artifact Registry repositories in the exact region as your GKE clusters and Cloud Run services (`us-central1`) to achieve faster container image pulls and avoid inter-region network egress charges.
- **Enforce `immutable_tags = true` on Production Repos**: Prevent mutable tags like `:latest` or `:v1.2` from being silently overwritten after security scanning or Binary Authorization attestation.
- **Always Test Cleanup Policies in Dry-Run Mode**: Verify `dryRun` audit logs before activating destructive `DELETE` rules so active rollback targets aren't pruned prematurely.
- **Separate CI Build-Cache Repos from Production Repos**: Store BuildKit/Kaniko cache layers in a dedicated repository with an aggressive 7-day `DELETE` cleanup policy to keep production repos clean and audit-ready.
- **Eliminate Direct Public Registry Pulls**: Route all Docker Hub, Maven Central, npmjs, and PyPI traffic through Artifact Registry Remote + Virtual repositories to guarantee availability, scan third-party dependencies, and neutralize dependency confusion.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Cloud Build Triggers GitHub Bitbucket Cloud Source Repositories](./02-Cloud-Build-Triggers-GitHub-Bitbucket-Cloud-Source-Repositories.md) | [Index](../../../README.md) | [04 - Private Worker Pools and VPC Service Controls in Cloud Build →](./04-Private-Worker-Pools-and-VPC-Service-Controls-in-Cloud-Build.md) |
