# GitOps on GCP: Cloud Deploy and ArgoCD Integration

> **Module**: Google Cloud Build & Artifact Registry  
> **Level**: Production & Deep-Dive  

---

## Executive Summary

Continuous Integration (Cloud Build) stops once a verified, signed artifact lands in Artifact Registry. Promoting that artifact safely across Dev, Staging, and Production—with progressive traffic shifting, automated health verification, approval gates, drift reconciliation, and instant rollbacks—requires a dedicated **Continuous Delivery (CD)** engine.

On Google Cloud, engineering teams typically standardize on one of two production CD models (or a hybrid combining both):
1. **Google Cloud Deploy** — GCP's fully managed, declarative, push-based Continuous Delivery service built on **Skaffold**, delivering immutable **Releases** to GKE, Cloud Run, and GKE Enterprise (Anthos) with native Canary rollouts, `verify` jobs, manual approvals, and 1-click rollbacks.
2. **Pull-Based GitOps (ArgoCD on GKE / GKE Config Sync)** — In-cluster controllers that continuously watch a Git configuration repository, automatically reconcile live Kubernetes state against Git, and eliminate drift across fleets of clusters.

---

## Cloud Deploy Architecture & Immutable Release Model

Cloud Deploy enforces strict separation between **what** is being deployed (a point-in-time immutable **Release**) and **where/how** it is deployed (**Delivery Pipeline** + **Targets** + **Rollouts**).

```
+-----------------------------------------------------------------------------------------+
|                   GOOGLE CLOUD DEPLOY CONTINUOUS DELIVERY ARCHITECTURE                  |
+-----------------------------------------------------------------------------------------+
|                                                                                         |
|  [Cloud Build CI] -- pushes signed image @sha256:abc --> [Artifact Registry]            |
|         |                                                                               |
|         | gcloud deploy releases create rel-042 --images=app=...@sha256:abc             |
|         v                                                                               |
|  +-----------------------------------------------------------------------------------+  |
|  | IMMUTABLE RELEASE (rel-042)                                                       |  |
|  |  - Snapshots skaffold.yaml, Kustomize/Helm templates, and exact @sha256 digests   |  |
|  |  - Cloud Build renders manifests once per target -> stored in GCS staging bucket  |  |
|  +-----------------------------------------------------------------------------------+  |
|         |                                                                               |
|         v   (Auto-Deploy)                    (Manual Approve)                           |
|  +-----------------+     Promote      +---------------------+     Promote + Canary      |
|  | TARGET: dev-gke | ---------------> | TARGET: staging-gke | -----------------------+  |
|  | Standard Rollout|                  | Standard + Verify   |                        |  |
|  +-----------------+                  +---------------------+                        v  |
|                                                                +---------------------+  |
|                                                                | TARGET: prod-gke    |  |
|                                                                | requireApproval:true|  |
|                                                                |  Phase 1: 10% Canary|  |
|                                                                |  -> verify job      |  |
|                                                                |  Phase 2: 50% Canary|  |
|                                                                |  -> verify job      |  |
|                                                                |  Phase 3: 100% Stbl |  |
|                                                                +---------------------+  |
|                                                                       |                 |
|                                                                [1-Click Rollback -> rel-041]
+-----------------------------------------------------------------------------------------+
```

### Key Cloud Deploy Concepts

1. **Delivery Pipeline (`DeliveryPipeline`)**: Declares the ordered promotion sequence (`serialPipeline.stages`) from Dev → Staging → Prod (or parallel multi-region fan-out using **Multi-Targets**).
2. **Target (`Target`)**: Represents a single deployment destination—a GKE cluster (`gke`), a Cloud Run service (`run`), an Anthos/Fleet cluster (`anthosCluster`), or a **Multi-Target** (`multiTarget`) grouping multiple regional targets deployed concurrently. Targets support `requireApproval: true` and dedicated execution service accounts (including **Cloud Build Private Worker Pools** for private GKE clusters!).
3. **Skaffold Rendering & Deployment (`skaffold.yaml`)**: Under the hood, Cloud Deploy invokes Cloud Build running **Skaffold** to render raw YAML, Kustomize overlays, or Helm charts into hydrated manifests at Release creation time. Because manifests are rendered once and frozen into the Release, promoting from Staging to Production guarantees zero unexpected Helm chart drift.
4. **Progressive Delivery (Canary Strategy)**: Cloud Deploy natively orchestrates staged rollouts across GKE (via Gateway API / Service Networking / Pod-count deployment scaling) and Cloud Run (via traffic-split revisions):
   - Example stages: `percentages: [10, 50]` → Cloud Deploy automatically creates `canary-10`, `canary-50`, and `stable` (100%) rollout phases.
   - Between phases, Cloud Deploy can pause for manual `gcloud deploy rollouts advance` OR execute an automated **`verify: true`** container (e.g., synthetic smoke tests, Prometheus/Cloud Monitoring SLO queries).
   - **Automation Rules (`Automation`)**: Automatically advance canary phases when `verify` succeeds, promote releases from Dev to Staging automatically, or **auto-rollback** (`repairRolloutRule`) if a deployment or verify job fails!
5. **Deploy Hooks (`predeploy` / `postdeploy`)**: Run arbitrary containerized actions right before or after deployment (e.g., Liquibase/Flyway database schema migrations in `predeploy`, cache warming or Slack/Datadog release markers in `postdeploy`).
6. **DORA Metrics Out of the Box**: Cloud Deploy natively tracks Deployment Frequency, Change Failure Rate, and Rollout Duration in the GCP Console.

---

## Cloud Deploy vs. ArgoCD vs. Config Sync (Architectural Comparison)

| Dimension | Google Cloud Deploy | ArgoCD (Self-Managed on GKE) | GKE Config Sync (Anthos) |
| :--- | :--- | :--- | :--- |
| **Delivery Paradigm** | Managed **Push-based** Release/Pipeline CD | In-cluster **Pull-based** GitOps controller | Google-managed **Pull-based** GitOps controller |
| **Supported Targets** | **GKE, Cloud Run, Anthos/Fleet, Custom Targets** | Kubernetes (GKE, EKS, AKS, on-prem) only | Kubernetes (GKE / Fleet) only |
| **Continuous Drift Detection** | Point-in-time deployment (no continuous reconcile loop) | **Continuous self-healing** (`selfHeal: true`, `prune: true`) | **Continuous self-healing** across multi-cluster fleets |
| **Progressive Delivery** | **Native** Canary + `verify` + `pre/postdeploy` hooks + Auto-Rollback | Requires **Argo Rollouts** + AnalysisTemplates | Delegated to external controllers / Flagger |
| **Multi-Cluster Scale** | Multi-Targets + Parallel Deploy | **ApplicationSets** (Git/Cluster generators across 100s of clusters) | Fleet-wide RootSync / RepoSync |
| **IAM & Audit Integration** | Native GCP IAM (`roles/clouddeploy.approver`), Cloud Audit Logs, VPC-SC | RBAC inside ArgoCD + Workload Identity / SSO | Native GCP IAM + Workload Identity |
| **Operational Overhead** | Zero (fully serverless Google-managed control plane) | Medium-High (HA controller upgrades, Redis, SSO, repo creds) | Low (managed GKE add-on) |

### When to Choose Which?
- **Choose Cloud Deploy** when your organization deploys to **both Cloud Run and GKE**, wants turnkey compliance approvals, Cloud Audit Logs, DORA metrics, and zero CD control-plane operations.
- **Choose ArgoCD on GKE** when you are Kubernetes-first (especially multi-cloud/hybrid), need continuous drift prevention (`selfHeal`), want Git to be the absolute single source of truth for live cluster state, and need rich UI visualization of live Kubernetes resource trees.
- **Hybrid Enterprise Pattern (Best of Both Worlds)**: Use **Cloud Build** for CI (build, test, scan, sign Binary Authorization attestation) → either invoke **Cloud Deploy** for Cloud Run & GKE services OR commit the updated image digest (`@sha256:...`) via a Pull Request to a **GitOps Config Repository** that **ArgoCD** reconciles onto GKE!

---

## Integrating Cloud Build with ArgoCD (Pull-Based GitOps Pattern)

To avoid giving Cloud Build direct `kubectl` cluster-admin access to Production GKE, decouple CI from CD through a **GitOps Environment Repository**:

```
[App Repo] -> Cloud Build CI (build + scan + sign @sha256)
                    |
                    | Automated commit / PR updating image digest in kustomization.yaml
                    v
         [GitOps Config Repo] (envs/staging/kustomization.yaml, envs/prod/kustomization.yaml)
                    ^
                    | Pulls & reconciles continuously (every 3m or via Webhook)
        [ArgoCD Controller inside Private GKE] (No inbound firewall/peering needed!)
```

- **Why this shines with Private GKE**: Because ArgoCD pulls outbound from Git (or Artifact Registry OCI Helm charts via ArgoCD OCI support / **ArgoCD Image Updater**), you never need to punch holes to a Private GKE control plane from your CI pipeline!
- **ArgoCD Image Updater**: Alternatively, run ArgoCD Image Updater inside GKE with Workload Identity (`roles/artifactregistry.reader`), polling Artifact Registry for new semver tags (`^v1\.2\..*`) and automatically writing updated immutable `@sha256` digests back to your GitOps repo.

---

## Hands-On Configuration: Cloud Deploy YAML, Skaffold, CLI & Terraform

### 1. `skaffold.yaml` (Kustomize Profiles + Automated Verification)
```yaml
apiVersion: skaffold/v4beta11
kind: Config
metadata:
  name: billing-api

profiles:
  - name: dev
    manifests:
      kustomize:
        paths: ["k8s/overlays/dev"]
  - name: staging
    manifests:
      kustomize:
        paths: ["k8s/overlays/staging"]
  - name: prod
    manifests:
      kustomize:
        paths: ["k8s/overlays/prod"]

deploy:
  kubectl: {}

verify:
  - name: smoke-test-verify
    container:
      name: curl-verify
      image: gcr.io/cloud-builders/curl
      command: ["/bin/sh", "-c"]
      args:
        - |
          curl -fsS --retry 5 https://billing-internal.acme.local/healthz || exit 1
```

### 2. `clouddeploy.yaml` (Canary Pipeline with Verification & Approval)
```yaml
apiVersion: deploy.cloud.google.com/v1
kind: DeliveryPipeline
metadata:
  name: billing-api-pipeline
description: Progressive delivery pipeline for billing-api
serialPipeline:
  stages:
    - targetId: dev-gke
      profiles: ["dev"]
    - targetId: staging-gke
      profiles: ["staging"]
      strategy:
        standard:
          verify: true
    - targetId: prod-gke
      profiles: ["prod"]
      strategy:
        canary:
          runtimeConfig:
            kubernetes:
              serviceNetworking:
                service: billing-api-svc
                deployment: billing-api-deploy
          canaryDeployment:
            percentages: [10, 50]
            verify: true
---
apiVersion: deploy.cloud.google.com/v1
kind: Target
metadata:
  name: prod-gke
description: Production GKE cluster (Approval Required)
requireApproval: true
gke:
  cluster: projects/my-prod-project/locations/us-central1/clusters/prod-gke-uscentral1
executionConfigs:
  - usages: [RENDER, DEPLOY, VERIFY]
    serviceAccount: sa-clouddeploy-prod@my-prod-project.iam.gserviceaccount.com
    workerPool: projects/my-build-project/locations/us-central1/workerPools/cb-pool-secure-uscentral1
```

### 3. `gcloud` CLI Operations & Console Workflow
- **Console UI**: Navigate to **Cloud Deploy → Delivery Pipelines → [Pipeline]** to view the live visual stage graph, inspect rendered YAML diffs between Releases, click **Approve** on pending Production rollouts, click **Advance** on Canary phases, or trigger a **1-click Rollback**.

```bash
# 1. Register Delivery Pipeline and Targets declaratively
gcloud deploy apply --file=clouddeploy.yaml --region=us-central1

# 2. Create an immutable Release (typically the final step in cloudbuild.yaml)
gcloud deploy releases create rel-${SHORT_SHA} \
  --delivery-pipeline=billing-api-pipeline \
  --region=us-central1 \
  --images="billing-api=us-central1-docker.pkg.dev/${PROJECT_ID}/platform-apps/billing-api@sha256:${IMAGE_DIGEST}"

# 3. Promote Release from dev-gke to staging-gke (or prod-gke)
gcloud deploy releases promote \
  --release=rel-${SHORT_SHA} \
  --delivery-pipeline=billing-api-pipeline \
  --region=us-central1

# 4. Approve a pending Production Rollout (requires roles/clouddeploy.approver)
gcloud deploy rollouts approve rel-${SHORT_SHA}-to-prod-gke-0001 \
  --delivery-pipeline=billing-api-pipeline \
  --release=rel-${SHORT_SHA} \
  --region=us-central1

# 5. Advance a Canary Rollout from 10% -> 50% -> 100%
gcloud deploy rollouts advance rel-${SHORT_SHA}-to-prod-gke-0001 \
  --delivery-pipeline=billing-api-pipeline \
  --release=rel-${SHORT_SHA} \
  --region=us-central1

# 6. Instant 1-Click Rollback to the last known-good Release on prod-gke
gcloud deploy targets rollback prod-gke \
  --delivery-pipeline=billing-api-pipeline \
  --region=us-central1
```

### 4. Terraform Infrastructure as Code (`google_clouddeploy_delivery_pipeline` & `Target`)
```hcl
resource "google_clouddeploy_target" "dev_run" {
  project          = var.project_id
  location         = "us-central1"
  name             = "dev-cloudrun"
  description      = "Dev Cloud Run target"
  require_approval = false

  run {
    location = "projects/${var.dev_project_id}/locations/us-central1"
  }

  execution_configs {
    usages          = ["RENDER", "DEPLOY"]
    service_account = var.deploy_dev_sa_email
  }
}

resource "google_clouddeploy_target" "prod_run" {
  project          = var.project_id
  location         = "us-central1"
  name             = "prod-cloudrun"
  description      = "Prod Cloud Run target with manual approval"
  require_approval = true

  run {
    location = "projects/${var.prod_project_id}/locations/us-central1"
  }

  execution_configs {
    usages          = ["RENDER", "DEPLOY", "VERIFY"]
    service_account = var.deploy_prod_sa_email
  }
}

resource "google_clouddeploy_delivery_pipeline" "app_pipeline" {
  project     = var.project_id
  location    = "us-central1"
  name        = "billing-api-pipeline"
  description = "Dev to Prod progressive Cloud Run pipeline"

  serial_pipeline {
    stages {
      target_id = google_clouddeploy_target.dev_run.name
      profiles  = ["dev"]
    }
    stages {
      target_id = google_clouddeploy_target.prod_run.name
      profiles  = ["prod"]
      strategy {
        canary {
          runtime_config {
            cloud_run {
              automatic_traffic_control = true
            }
          }
          canary_deployment {
            percentages = [10, 50]
            verify      = true
          }
        }
      }
    }
  }
}
```

---

## Production Best Practices

- **Always Deploy Immutable Digests (`@sha256:...`)**: Pass resolved SHA-256 digests—never `:latest`—into `gcloud deploy releases create --images=...` or ArgoCD Kustomize overlays so deployments are 100% reproducible and Binary Authorization compliant.
- **Bind Separate Execution Service Accounts Per Target**: Your `dev-gke` target SA must NEVER have IAM rights in Production; assign isolated target-specific SAs under `executionConfigs` so a compromised Dev manifest cannot modify Prod.
- **Use Cloud Deploy Automation Rules for Canary Repair**: Configure `repairRolloutRule` to automatically roll back a failed Canary phase instead of leaving 10% of production users hitting a broken release.
- **Pair Cloud Deploy Notifications with Pub/Sub**: Subscribe Slack/PagerDuty bots to Cloud Deploy's built-in Pub/Sub topics (`clouddeploy-approvals`, `clouddeploy-operations`) so Release Managers get instant approval prompts and deployment status alerts.
- **Enforce `selfHeal: true` and Read-Only Production Clusters in ArgoCD**: When running ArgoCD, revoke manual `kubectl edit/apply` rights from human engineers in Production so every cluster change flows exclusively through peer-reviewed Git commits.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - Binary Authorization Supply Chain Security and Attestations](./05-Binary-Authorization-Supply-Chain-Security-and-Attestations.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
