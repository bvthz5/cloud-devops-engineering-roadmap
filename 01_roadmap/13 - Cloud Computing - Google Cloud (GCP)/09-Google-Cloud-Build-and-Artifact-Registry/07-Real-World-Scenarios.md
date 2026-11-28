# Real-World Scenarios - Google Cloud Build & Artifact Registry

> **Module**: Google Cloud Build & Artifact Registry  
> **Level**: Production & Deep-Dive  

---

## Scenario 1: High-Velocity Monorepo CI Optimization with `includedFiles` & Kaniko/BuildKit Caching

### Problem Statement
An e-commerce platform hosts 35 Go, Node.js, and Python microservices inside a single GitHub monorepo (`acme/commerce-mono`). Previously, a single Cloud Build trigger ran on every commit to `main`, sequentially rebuilding all 35 Docker images from scratch without layer caching. Average CI wall-clock time reached **42 minutes**, developers were blocked waiting on unrelated service builds, and Docker Hub started returning `429 Too Many Requests` errors on base image pulls (`node:22-alpine`, `golang:1.23`).

### Architecture Diagram
```
[GitHub Monorepo: acme/commerce-mono]
         | (2nd Gen Regional Connection: us-central1)
         +---> Trigger: checkout-ci  (includedFiles: services/checkout/**, libs/proto/**)
         +---> Trigger: catalog-ci   (includedFiles: services/catalog/**, libs/proto/**)
         +---> Trigger: search-ci    (includedFiles: services/search/**)
                     |
                     v (Only affected service builds execute!)
         +--------------------------------------------------------+
         | Cloud Build (E2_HIGHCPU_8, DAG Parallel Steps)         |
         |  [lint] || [unit-test] --> [Kaniko / BuildKit Cache]   |
         +---------------------------+----------------------------+
                                     |
                     +---------------+---------------+
                     v                               v
         [AR Remote Repo: dockerhub-cache]  [AR Standard Repo: build-cache (7d TTL)]
         (Zero Docker Hub 429 rate limits)  (Sub-60s warm layer rebuilds)
```

### Detailed Production Solution
1. **Per-Service Regional 2nd Gen Triggers with Path Globbing**: Create one Cloud Build trigger per microservice via Terraform (`for_each` over a services map) using `included_files = ["services/${each.key}/**", "libs/shared-proto/**"]` and `ignored_files = ["**/*.md", "**/docs/**"]`. Commits touching only `services/checkout/` trigger strictly the `checkout-ci` pipeline.
2. **DAG Parallelism + Right-Sized Workers**: Upgrade workers from default `e2-medium` to `E2_HIGHCPU_8`, and run unit tests, SAST linting, and protobuf validation in parallel (`waitFor: ['-']`) prior to building the container.
3. **Eliminate Cold Builds with Registry Layer Caching**: Configure Kaniko (`--cache=true --cache-repo=us-central1-docker.pkg.dev/$PROJECT/build-cache`) or Docker BuildKit (`--cache-from=type=registry` / `--cache-to=type=registry,mode=max`) targeting a dedicated `build-cache` Artifact Registry repo with a 7-day Cleanup Policy.
4. **Eliminate Docker Hub Rate Limits**: Rewrite all Dockerfiles to pull base images from an authenticated Artifact Registry Remote repository (`FROM us-central1-docker.pkg.dev/shared-infra/dockerhub-cache/library/golang:1.23-alpine`).
5. **Measured Impact**: P95 CI duration dropped from **42 minutes to 3.5 minutes**, monthly Cloud Build spend dropped by 58%, and Docker Hub pull failures dropped to zero.

---

## Scenario 2: Air-Gapped FinTech CI/CD Using Private Worker Pools, VPC-SC & Private GKE

### Problem Statement
A PCI-DSS regulated bank enforces a strict **VPC Service Controls (VPC-SC)** perimeter around its production GCP projects. Source code resides on a self-hosted **GitLab Enterprise** server inside an on-premises data center connected via **HA VPN**. Production workloads run on a **Private GKE Cluster** (no public control plane endpoint, RFC 1918 master CIDR `172.16.0.0/28`). Compliance forbids build workers from having public external IPs (`NO_PUBLIC_EGRESS`), forbids data egress outside the perimeter, and requires build logs to remain encrypted with CMEK inside `us-central1`.

### Architecture Diagram
```
[On-Prem GitLab Enterprise] === HA VPN (BGP advertises 10.240.0.0/24) ===+
                                                                        |
+---------------------------- VPC-SC PERIMETER -------------------------+----------------+
|                                                                       v                |
|  [Cloud Build Private Pool]  --- PSA /24 Peering --->  [Customer Shared VPC]           |
|   CIDR: 10.240.0.0/24           (export_custom_routes)  |  - Internal Envoy Proxy VM   |
|   egress: NO_PUBLIC_EGRESS                              |    (10.10.2.5 -> Private GKE)|
|   logs: REGIONAL_USER_OWNED_BUCKET (CMEK)               |  - Cloud DNS private zone    |
|                                                         |    -> restricted.googleapis  |
|   Outputs signed image --> [Artifact Registry (CMEK)]   +---------------+--------------+
|                                                                         | 1-hop valid  |
|                                                                         v              |
|                                                             [Private GKE Control Plane]|
+----------------------------------------------------------------------------------------+
```

### Detailed Production Solution
1. **Private Worker Pool with Zero Public Egress**: Provision `google_cloudbuild_worker_pool` with `egress_option = "NO_PUBLIC_EGRESS"`, peered via Private Service Access (`10.240.0.0/24`) to the Shared VPC, and enforce Organization Policy `constraints/cloudbuild.allowedWorkerPools` so no build can ever bypass the private pool.
2. **Solve On-Premises Routing to Self-Hosted GitLab**: Enable `export_custom_routes = true` on the `servicenetworking-googleapis-com` peering, configure a 2nd Gen Cloud Build GitLab Enterprise connection backed by **Service Directory**, and advertise `10.240.0.0/24` as a Custom Advertised Route on the Cloud Router BGP session so on-prem firewalls route responses back to workers.
3. **Solve Transitive Peering to Private GKE**: Because VPC peering is non-transitive (Private Pool <-> Shared VPC <-> Private GKE master fails directly), either deploy via an **Internal HTTP Proxy VM** (`10.10.2.5`) added to GKE `masterAuthorizedNetworksConfig`, enable **GKE Control Plane DNS endpoint**, or decouple deployment completely via an in-cluster **ArgoCD** controller pulling manifests from GitLab over VPN.
4. **VPC-SC Perimeter & Regional CMEK Logs**: Protect `cloudbuild.googleapis.com`, `artifactregistry.googleapis.com`, `storage.googleapis.com`, `secretmanager.googleapis.com`, and `cloudkms.googleapis.com` in the perimeter, configure Private DNS to `restricted.googleapis.com`, and set `defaultLogsBucketBehavior: REGIONAL_USER_OWNED_BUCKET` with a CMEK-encrypted GCS bucket.

---

## Scenario 3: Defeating Supply Chain Dependency Confusion with Virtual + Remote Artifact Registry

### Problem Statement
During a red-team engagement at a SaaS enterprise, security researchers discovered internal Python and npm package names leaked inside frontend source maps (`acme-telemetry-core`, `acme-auth-validator`). Because developer laptops and CI pipelines configured both a private PyPI index and public `pypi.org` via `--extra-index-url`, an attacker could publish `acme-telemetry-core==99.9.9` to public PyPI and achieve arbitrary Remote Code Execution (RCE) inside CI pipelines on the very next `pip install`.

### Architecture Diagram
```
[Developer Laptops & Cloud Build CI]
     |  pip.conf / .npmrc points EXCLUSIVELY to Virtual Repo (no --extra-index-url!)
     v
+-------------------------------------------------------------------+
| Artifact Registry VIRTUAL Repository ("python-unified-virtual")   |
|   Policy 1: Priority 100 --> Standard Repo ("python-internal")    |
|   Policy 2: Priority  10 --> Remote Repo   ("pypi-remote-cache")  |
+-----------------------------+-------------------------------------+
                              |
       +----------------------+----------------------+
       v (Checked First)                             v (Fallback ONLY if absent internally)
[python-internal]                             [pypi-remote-cache] -> [pypi.org]
 acme-telemetry-core==1.8.0                    (Malicious acme-telemetry-core==99.9.9
 (Served unconditionally!)                      is NEVER resolved!)
```

### Detailed Production Solution
1. **Deploy Three-Tier Repository Topology**: Create a `STANDARD_REPOSITORY` for internal proprietary packages (`python-internal`), a `REMOTE_REPOSITORY` proxying public PyPI (`pypi-remote-cache`), and a `VIRTUAL_REPOSITORY` (`python-unified-virtual`) combining both.
2. **Assign Strict Priority Weights**: Configure `upstream_policies` on the Virtual repository with `priority = 100` for `python-internal` and `priority = 10` for `pypi-remote-cache`. Because Artifact Registry resolves the highest-priority repository containing a matching package name, public spoofed packages with inflated versions (`99.9.9`) are completely ignored.
3. **Lock Down Client Configurations**: Replace `--extra-index-url` across all Dockerfiles and developer environments with a single `--index-url` pointing solely to `python-unified-virtual`, authenticated via `keyrings.google-artifactregistry-auth` (short-lived ADC tokens).
4. **Block Direct Public Egress**: Pair with Private Worker Pools (`NO_PUBLIC_EGRESS`) so builds cannot physically reach `pypi.org` or `registry.npmjs.org` directly even if a developer misconfigures a local `pip.conf`.

---

## Scenario 4: Zero-Trust SLSA Level 3 & Binary Authorization Enforcement for Production GKE

### Problem Statement
A healthcare SaaS provider suffered an audit finding: a developer accidentally ran `docker build` on their laptop, tagged it `:prod-hotfix`, pushed it to Artifact Registry, and patched a Production GKE Deployment via `kubectl set image`—completely bypassing unit tests, vulnerability scanning, and peer review. Security leadership mandated cryptographic runtime proof that every container running in Production GKE was (1) built by Cloud Build from `main`, and (2) passed a zero-`CRITICAL`-CVE vulnerability gate.

### Architecture Diagram
```
[GitHub main] -> [Cloud Build (VERIFIED)] -> [AR: app@sha256:4a8b...]
                     |                                  |
                     | Auto-Attestation:                | On-Demand / Auto Vuln Scan
                     | "built-by-cloud-build"           | Assert: 0 CRITICAL fixable CVEs
                     | (SLSA Level 3 DSSE)              v
                     |                        [Signing Step (Dedicated KMS SA)]
                     |                         Signs digest -> "vuln-scan-attestor"
                     +----------------+-----------------+
                                      v
                        [Production GKE Admission Control]
                        Binary Authorization Policy:
                         REQUIRE_ATTESTATION (ENFORCED_BLOCK_AND_AUDIT_LOG):
                          1) built-by-cloud-build  AND
                          2) vuln-scan-attestor
                        Result: Laptop push / mutable ":latest" tag -> BLOCKED (403)!
```

### Detailed Production Solution
1. **Separate Projects & IAM Boundaries**: Place Cloud KMS HSM signing keys (`EC_SIGN_P256_SHA256`) and Binary Authorization Attestors inside a dedicated `sec-attestors-prod` project. Revoke `roles/artifactregistry.writer` from all human engineers on the production Artifact Registry repository—only the `main` branch Cloud Build SA can push images.
2. **Dual Attestation Pipeline**:
   - Enable `options.requestedVerifyOption: VERIFIED` and declare the output image under `images:` in `cloudbuild.yaml` to automatically produce the `built-by-cloud-build` SLSA L3 attestation.
   - Add a post-push Cloud Build step (or Cloud Run Pub/Sub verifier) that inspects Artifact Analysis CVE occurrences; if `CRITICAL` fixable CVEs == `0`, it calls `gcloud beta container binauthz attestations sign-and-create` using the HSM KMS key for `vuln-scan-attestor`.
3. **Staged Rollout with Dry-Run First**: Enable Binary Authorization on Production GKE with `DRYRUN_AUDIT_LOG_ONLY` for 14 days, audit Cloud Logging to verify every system DaemonSet and third-party sidecar is either attested or explicitly allowlisted in `admissionWhitelistPatterns` (plus `globalPolicyEvaluationMode: ENABLE`), and switch to `ENFORCED_BLOCK_AND_AUDIT_LOG`.
4. **Enforce Immutable Digests & Breakglass Alerting**: Configure Cloud Deploy to inject `@sha256:` digests into Kubernetes manifests, and create a high-priority PagerDuty alert on any pod deployed with `alpha.image-policy.k8s.io/break-glass: "true"`.

---

## Scenario 5: Multi-Region Canary Progressive Delivery with Automated Verification & Auto-Rollback

### Problem Statement
A global payments API serves traffic across `us-central1` and `europe-west4` on GKE and Cloud Run. Previously, Cloud Build executed `kubectl apply` directly against both regions simultaneously. When a subtle memory leak slipped past unit tests, it instantly took down 100% of global traffic across both continents, and SREs spent 25 minutes manually reverting Git commits and waiting for a full CI rebuild to roll back.

### Architecture Diagram
```
[Cloud Build CI] -- gcloud deploy releases create rel-108 --images=api@sha256:...
                                 |
                                 v
                  +------------------------------+
                  | Cloud Deploy Pipeline        |
                  +--------------+---------------+
                                 |
      +--------------------------+--------------------------+
      v (Stage 1: Auto)          v (Stage 2: Auto + Verify) v (Stage 3: Approval + Canary)
[dev-gke-us]             [staging-gke-us]            [prod-multi-region (Multi-Target)]
 Standard Rollout         Standard + Verify job       requireApproval: true
                                                       ├─ Phase 1: 10% Canary -> verify job
                                                       ├─ Phase 2: 50% Canary -> verify job
                                                       └─ Phase 3: 100% Stable
                                                                |
                                                     (If verify fails -> Automation Rule
                                                      auto-rolls back to rel-107 in <60s!)
```

### Detailed Production Solution
1. **Decouple CI from CD**: Strip all `kubectl` and `gcloud run deploy` steps out of `cloudbuild.yaml`. Cloud Build's final step creates an immutable **Cloud Deploy Release** pointing to the exact signed `@sha256:` image digest.
2. **Multi-Stage Canary Pipeline**: Define a `DeliveryPipeline` progressing from `dev` → `staging` → `prod-multi-region` (`multiTarget` containing `prod-us-central1` and `prod-europe-west4` with `requireApproval: true`). Configure a Canary strategy (`percentages: [10, 50]`) with `verify: true`.
3. **Automated SLO Verification (`skaffold.yaml`)**: Implement a `verify` container that waits 3 minutes after traffic shifts to 10% and queries Cloud Monitoring for HTTP 5xx error rates and P99 latency; if error rate exceeds 0.5%, the container exits non-zero.
4. **Automated Advance & Auto-Rollback Rules**: Configure Cloud Deploy **Automation** (`advanceRolloutRule` + `repairRolloutRule` with `rollback`) so healthy canary stages promote cleanly to 50% → 100%, while a failed `verify` job triggers an automatic rollback to the previous immutable Release (`rel-107`) in under 60 seconds without rebuilding a single container layer.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - GitOps on GCP Cloud Deploy and ArgoCD Integration](./06-GitOps-on-GCP-Cloud-Deploy-and-ArgoCD-Integration.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
