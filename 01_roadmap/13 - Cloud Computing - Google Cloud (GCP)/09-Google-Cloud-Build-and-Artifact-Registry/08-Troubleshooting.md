# Troubleshooting Guide - Google Cloud Build & Artifact Registry

> **Module**: Google Cloud Build & Artifact Registry  
> **Level**: Production & Deep-Dive  

---

## Incident Runbook 1: Cloud Build `PERMISSION_DENIED` After Custom / Default SA Change & Logs Bucket Errors

### Exact Error Signatures
```text
ERROR: (gcloud.builds.submit) INVALID_ARGUMENT: if 'build.service_account' is specified, the build must either (a) specify 'build.logs_bucket', (b) use the REGIONAL_USER_OWNED_BUCKET build.options.default_logs_bucket_behavior option, or (c) use either CLOUD_LOGGING_ONLY / NONE logging options

ERROR: build step 0 "gcr.io/cloud-builders/docker" failed: permission denied while trying to access gs://PROJECT_ID_cloudbuild/source/... OR caller does not have permission to act as service account
```

### Root Cause
1. In newer GCP projects (mid-2024 onward), Cloud Build no longer defaults to the over-privileged legacy `PROJECT_NUMBER@cloudbuild.gserviceaccount.com` SA; it defaults to the Compute Engine default SA (`PROJECT_NUMBER-compute@developer.gserviceaccount.com`) or a custom SA which lacks `roles/logging.logWriter`, `roles/storage.objectAdmin` on the source staging bucket, or `roles/artifactregistry.writer`.
2. Whenever `serviceAccount` is explicitly configured, Cloud Build **forbids** writing build logs to the legacy Google-managed global logs bucket—forcing an explicit logging destination.

### Diagnostic Commands
```bash
# Inspect which service account the build or trigger actually executed as
gcloud builds describe <BUILD_ID> --region=us-central1 \
  --format="yaml(serviceAccount,options.logging,options.defaultLogsBucketBehavior,logsBucket)"

# Check IAM roles held by the custom Cloud Build SA
gcloud projects get-iam-policy ${PROJECT_ID} \
  --flatten="bindings[].members" \
  --filter="bindings.members:sa-cloudbuild-billing@" \
  --format="table(bindings.role)"
```

### Resolution
1. Add explicit logging configuration inside `cloudbuild.yaml`:
   ```yaml
   options:
     logging: 'CLOUD_LOGGING_ONLY'
     # OR store logs in-region inside your project:
     # defaultLogsBucketBehavior: 'REGIONAL_USER_OWNED_BUCKET'
   ```
2. Grant the custom SA strictly required roles: `roles/logging.logWriter`, `roles/artifactregistry.writer` (on the target repo), and `roles/storage.objectViewer` (on the GCS source bucket if using `gcloud builds submit`).
3. Ensure the human user or automation triggering the build holds `roles/iam.serviceAccountUser` on the custom build SA.

---

## Incident Runbook 2: Private Worker Pool Transitive Peering Failure (Private GKE / On-Prem Git Timeout)

### Exact Error Signatures
```text
Unable to connect to the server: dial tcp 172.16.0.2:443: i/o timeout
fatal: unable to access 'https://gitlab.internal.corp/platform/api.git/': Failed to connect to gitlab.internal.corp port 443 after 130124 ms: Couldn't connect to server
```

### Root Cause
- **Private GKE**: VPC Network Peering is **non-transitive**. The Cloud Build Private Pool (Tenant VPC A) is peered to your Customer VPC (B), and Private GKE's control plane (Tenant VPC C) is separately peered to Customer VPC (B). Packets cannot hop `A -> B -> C`.
- **On-Premises GitLab/Nexus over HA VPN**: Either `export_custom_routes` is disabled on the `servicenetworking-googleapis-com` peering, OR Cloud Router is not advertising the Private Pool's `/24` PSA CIDR range to on-prem BGP peers, OR the on-prem firewall drops packets from `10.240.0.0/24`.

### Diagnostic Commands
```bash
# 1. Verify Private Pool network config & allocated CIDR
gcloud builds worker-pools describe cb-pool-secure-uscentral1 --region=us-central1

# 2. Check whether custom route export/import is enabled on the PSA peering
gcloud compute networks peerings list --network=vpc-platform-cicd \
  --format="table(name,network,state,exportCustomRoutes,importCustomRoutes)"

# 3. Verify Cloud Router custom advertised IP ranges include the Private Pool /24
gcloud compute routers describe router-ha-vpn-uscentral1 --region=us-central1 \
  --format="yaml(bgp.advertisedIpRanges)"
```

### Resolution
- **For On-Premises Resources**: Run `gcloud compute networks peerings update servicenetworking-googleapis-com --network=vpc-platform-cicd --export-custom-routes --import-custom-routes` AND add `10.240.0.0/24` to Cloud Router's `--set-advertisement-ranges`, plus permit `10.240.0.0/24` on your on-premises firewall.
- **For Private GKE Control Plane**: Switch GKE to its **DNS-based control plane endpoint** (no peering required), route `kubectl` through an **Internal Envoy/Tinyproxy VM** located inside `vpc-platform-cicd` (whitelisted in GKE `masterAuthorizedNetworksConfig`), or adopt pull-based **ArgoCD** running inside the GKE cluster.

---

## Incident Runbook 3: Artifact Registry `403 Forbidden`, Docker Auth Helper Mismatch & `gcr.io` Redirect Failures

### Exact Error Signatures
```text
denied: Permission "artifactregistry.repositories.uploadArtifacts" denied on resource "projects/my-proj/locations/us-central1/repositories/platform-apps"

unauthorized: Unauthenticated request. Unauthenticated requests do not have permission "artifactregistry.repositories.downloadArtifacts"

denied: Container Registry is deprecated and shut down. Please migrate to Artifact Registry.
```

### Root Cause
1. Docker CLI (`~/.docker/config.json`) is missing the regional hostname entry (`us-central1-docker.pkg.dev`) under `credHelpers`, so Docker sends unauthenticated requests.
2. On GKE nodes pulling from a **central shared Artifact Registry project**, the GKE **node service account** (NOT the Kubernetes Pod Workload Identity SA!) is used by `kubelet` to pull images and is missing `roles/artifactregistry.reader`.
3. Legacy pipelines still pushing to `gcr.io/PROJECT_ID/img` after Container Registry shutdown without redirecting `gcr.io` traffic to Artifact Registry `gcr.io` repos.

### Diagnostic Commands
```bash
# Inspect local Docker credential helpers
cat ~/.docker/config.json

# Verify IAM policy on the specific Artifact Registry repository
gcloud artifacts repositories get-iam-policy platform-apps --location=us-central1

# Check GKE node pool service account (this identity pulls container images!)
gcloud container node-pools describe default-pool \
  --cluster=prod-gke-uscentral1 --region=us-central1 \
  --format="value(config.serviceAccount)"

# Check gcr.io redirection status in the project
gcloud artifacts settings describe --project=${PROJECT_ID}
```

### Resolution
1. Register the exact regional endpoint in Docker: `gcloud auth configure-docker us-central1-docker.pkg.dev` (note: configuring `gcr.io` does NOT authorize `us-central1-docker.pkg.dev`).
2. Grant `roles/artifactregistry.reader` to the **GKE node service account** on the Artifact Registry repository (for pushes from CI, grant `roles/artifactregistry.writer` to the CI SA).
3. Migrate image URLs from `gcr.io/PROJECT_ID/app` to `us-central1-docker.pkg.dev/PROJECT_ID/platform-apps/app` (or temporarily run `gcloud artifacts docker upgrade migrate --projects=${PROJECT_ID}` for legacy host compatibility).

---

## Incident Runbook 4: Binary Authorization Denying GKE Pods (`Image ... denied by attestor`)

### Exact Error Signatures
```text
Error creating: pods "billing-api-7f98d..." is forbidden: image policy webhook backend denied one or more images: Image us-central1-docker.pkg.dev/my-proj/platform-apps/billing-api:v1.4.2 denied by Binary Authorization cluster admission rule for us-central1.prod-gke. Image us-central1-docker.pkg.dev/...:v1.4.2 denied by attestor projects/my-proj/attestors/qa-passed-attestor: Expected digest, got tag
```

### Root Cause
1. **Mutable Tag Deployed Instead of Digest**: Manifest specified `:v1.4.2` instead of `@sha256:<64-hex-digest>`. Binary Authorization strictly refuses mutable tags to prevent TOCTOU image replacement.
2. **Missing Attestation or KMS Key Version Mismatch**: The CI pipeline signed with KMS key version `2`, while the Attestor only lists public key version `1`, OR the image was pushed manually outside Cloud Build so `built-by-cloud-build` has no occurrence.
3. **Unexempted Sidecar / InitContainer**: An Istio/Vault/Datadog sidecar injected by a mutating webhook lacks an attestation and is missing from `admissionWhitelistPatterns`.

### Diagnostic Commands
```bash
# 1. List existing attestations for the exact image digest
gcloud container binauthz attestations list \
  --attestor=qa-passed-attestor \
  --attestor-project=${PROJECT_ID} \
  --artifact-url="us-central1-docker.pkg.dev/${PROJECT_ID}/platform-apps/billing-api@sha256:<DIGEST>"

# 2. Verify Cloud Build SLSA provenance / built-by-cloud-build occurrence
gcloud artifacts docker images describe \
  "us-central1-docker.pkg.dev/${PROJECT_ID}/platform-apps/billing-api@sha256:<DIGEST>" \
  --show-provenance

# 3. Inspect Binary Authorization denial logs in Cloud Logging
gcloud logging read \
  'protoPayload.serviceName="k8s.io" AND protoPayload.status.message:"denied by Binary Authorization"' \
  --limit=10 --format="table(timestamp,protoPayload.resourceName,protoPayload.status.message)"
```

### Resolution
1. Always deploy images by immutable digest (`image@sha256:...`).
2. If you rotated the Cloud KMS signing key, add the new key version public key to the Attestor (`gcloud container binauthz attestors public-keys add ...`) **before** signing new releases, while retaining the old public key until old rollbacks age out.
3. For third-party infrastructure sidecars you do not build in-house, mirror them into an audited internal repo (`vendor-approved/*`), scan them, and either sign them with a vendor-approval attestor or explicitly exempt `us-central1-docker.pkg.dev/PROJECT/vendor-approved/*`.

---

## Incident Runbook 5: Cloud Build Timeouts (`DEADLINE_EXCEEDED`), OOM Kills (`Exit Code 137`) & Cache Misses

### Exact Error Signatures
```text
ERROR: build step 2 "node:22" failed: step exited with non-zero status: 137
TIMEOUT: build timed out after 10m0s (DEADLINE_EXCEEDED)
```

### Root Cause
- **Exit Code 137 (`SIGKILL`)**: The Linux OOM killer terminated the step container (commonly `webpack`, `tsc`, `gradle`, or `cargo` exceeding the 4 GB RAM of default `e2-medium` or 8 GB RAM of `E2_HIGHCPU_8`).
- **10-Minute Default Timeout**: Omitting top-level `timeout:` defaults to `600s` (10 minutes).
- **Persistent Layer Cache Misses**: Copying the entire repo (`COPY . .`) *before* `npm ci` / `pip install` invalidates Docker layer caching on every commit, forcing a full cold rebuild every time.

### Diagnostic Commands
```bash
# Inspect per-step timing breakdown to locate bottleneck steps
gcloud builds describe <BUILD_ID> --region=us-central1 \
  --format="table(steps[].id,steps[].timing.startTime,steps[].timing.endTime,steps[].status)"

# Check source upload size (bloated tarballs add minutes before Step 0 starts!)
gcloud builds describe <BUILD_ID> --region=us-central1 \
  --format="value(sourceProvenance.resolvedStorageSource)"
```

### Resolution
1. **Fix OOM (137)**: Switch to a Private Pool with `e2-standard-8` (32 GB RAM) or `e2-highmem-8` (64 GB RAM), or cap Node/JVM heap (`NODE_OPTIONS="--max-old-space-size=6144"` / `MAVEN_OPTS="-Xmx5g"`).
2. **Increase Timeout & Add `.gcloudignore`**: Set `timeout: '1800s'` in `cloudbuild.yaml` and exclude `.git/`, `node_modules/`, and `target/` via `.gcloudignore`.
3. **Optimize Dockerfile Layer Ordering**: Always copy dependency manifests first (`COPY package*.json ./` → `RUN npm ci` → `COPY . .`) and enable BuildKit registry caching (`--cache-to=type=registry,...,mode=max`).

---

## Incident Runbook 6: Cloud Deploy Skaffold Rendering Failure & Failed `verify` Phase Stuck Rollout

### Exact Error Signatures
```text
RENDER_FAILED: error rendering manifests for target prod-gke: skaffold render failed: parsing skaffold config: unknown apiVersion "skaffold/v2beta28"
Rollout rel-042-to-prod-gke-0001 FAILED in phase canary-10 (job verify FAILED): container exited with code 1
```

### Root Cause
1. Outdated `skaffold.yaml` schema version incompatible with the Skaffold version bundled in Cloud Deploy's execution environment, OR a missing Kustomize overlay file referenced by a profile.
2. During a Canary rollout, the `verify` job exited non-zero (e.g., smoke test curl hit an internal DNS name unreachable from the Default Pool, or the new revision returned HTTP 500s), halting the rollout at 10% traffic.

### Diagnostic Commands
```bash
# Inspect detailed failure cause & link to underlying Cloud Build render/verify logs
gcloud deploy releases describe rel-042 \
  --delivery-pipeline=billing-api-pipeline --region=us-central1 \
  --format="yaml(renderState,targetRenders)"

gcloud deploy rollouts describe rel-042-to-prod-gke-0001 \
  --release=rel-042 --delivery-pipeline=billing-api-pipeline --region=us-central1 \
  --format="yaml(state,failureCause,phases)"

# Fetch exact stderr output from the failed Cloud Build job executed by Cloud Deploy
gcloud builds log --region=us-central1 <UNDERLYING_DEPLOY_BUILD_ID>
```

### Resolution
1. Test rendering locally before pushing using `skaffold render --profile=prod --digest-source=none` and upgrade `skaffold.yaml` to a supported `skaffold/v4beta*` schema.
2. If `verify` failed because the canary service is private, bind `executionConfigs` with `usages: [VERIFY]` on the Cloud Deploy Target to your **Private Worker Pool**.
3. If `verify` caught a real application regression at 10% traffic, immediately cancel/rollback the canary rollout:
   ```bash
   gcloud deploy targets rollback prod-gke \
     --delivery-pipeline=billing-api-pipeline --region=us-central1
   ```
   (Or configure a Cloud Deploy `repairRolloutRule` so future verify failures auto-rollback without manual intervention.)

---

## Incident Runbook 7: Artifact Analysis Vulnerability Scanning Missing CVEs or Quota Errors

### Exact Error Signatures
```text
No vulnerability occurrences found for us-central1-docker.pkg.dev/my-proj/platform-apps/api@sha256:...
ERROR: (gcloud.artifacts.docker.images.scan) RESOURCE_EXHAUSTED: Quota exceeded for quota metric 'On-Demand Scanning requests'
```

### Root Cause
1. **APIs Disabled**: `containerscanning.googleapis.com` (automatic scanning on push) or `ondemandscanning.googleapis.com` (CI pre-push scanning) was never enabled in the Artifact Registry project.
2. **Stale Image Beyond 30-Day Continuous Scan Window**: Artifact Analysis continuously refreshes vulnerability data for images pushed or pulled within the last **30 days**; older dormant images stop receiving automated CVE updates until pulled/pushed again or scanned on demand.
3. **Unsupported Base OS / Stripped Static Binaries**: Custom scratch images without OS package databases (`/var/lib/dpkg`, `/lib/apk`) or stripped non-Go/Java binaries without recognizable dependency metadata yield zero OS vulnerabilities.
4. **IAM Missing**: Calling identity lacks `roles/containeranalysis.occurrences.viewer` to read scan results.

### Diagnostic Commands
```bash
# Verify scanning APIs are enabled
gcloud services list --enabled --filter="name:(containerscanning OR ondemandscanning OR containeranalysis)"

# Check scan discovery status (PENDING, FINISHED_SUCCESS, FINISHED_UNSUPPORTED)
gcloud artifacts docker images describe \
  us-central1-docker.pkg.dev/${PROJECT_ID}/platform-apps/api@sha256:<DIGEST> \
  --show-all-metadata --format="yaml(discovery_summary)"
```

### Resolution
1. Enable both `containerscanning.googleapis.com` and `ondemandscanning.googleapis.com` in the registry project and grant CI readers `roles/containeranalysis.occurrences.viewer`.
2. Ensure `discovery_summary` reports `FINISHED_SUCCESS` (if `PENDING`, poll with backoff in CI before evaluating the CVE gate).
3. For `RESOURCE_EXHAUSTED` during On-Demand Scans in massive monorepos, avoid scanning on every draft commit—run On-Demand Scanning on PR merge candidates and rely on Automatic Push Scanning + Pub/Sub alerts for published artifacts, or request a quota increase under **IAM & Admin → Quotas**.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
