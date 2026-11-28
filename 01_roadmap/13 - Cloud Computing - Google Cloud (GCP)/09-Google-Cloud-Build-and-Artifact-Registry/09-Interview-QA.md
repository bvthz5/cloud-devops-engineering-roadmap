# Interview Q&A - Google Cloud Build & Artifact Registry

> **Module**: Google Cloud Build & Artifact Registry  
> **Level**: Senior / Staff GCP DevOps & Platform Engineer  

---

### Q1. How does Cloud Build share files and network state between build steps, and what happens to files written outside `/workspace`?

**Answer**:
Cloud Build runs each step inside an independent, ephemeral Docker container (`docker run`) on the build worker VM. Before Step 0 starts, Cloud Build fetches your source code into a persistent directory on the host VM and bind-mounts it as `/workspace` (`WORKDIR`) into **every** step container.
- **Inside `/workspace`**: Any build artifacts, compiled binaries, coverage reports, or generated configs written under `/workspace` persist from step to step.
- **Outside `/workspace`**: Files written to container-local paths like `/tmp`, `/root/.m2`, or `/go/pkg` are **destroyed immediately** when that step's container exits—unless you explicitly attach a named `volumes:` mount across specific steps in `cloudbuild.yaml`.
- **Network sharing**: Every step container attaches to a local Docker bridge network named `cloudbuild`, allowing integration test steps to talk to temporary database/Redis containers by container name during the build.

---

### Q2. Why should you declare container outputs under top-level `images:` in `cloudbuild.yaml` instead of just running `docker push` inside a build step?

**Answer**:
Running `docker push` inside a step works mechanically, but loses three critical platform guarantees that top-level `images:` provides:
1. **Native SLSA Build Level 3 Provenance**: Cloud Build's control plane only generates Google-signed DSSE provenance attestations (and automatically populates the `built-by-cloud-build` Binary Authorization attestor) for images declared in top-level `images:` (or `artifacts:`) when `requestedVerifyOption: VERIFIED` is enabled.
2. **Atomic Failure Semantics**: Top-level `images:` are pushed **only if every preceding build step succeeds**—preventing broken or untested images from accidentally landing in your registry if a later security scan fails.
3. **Structured Build Metadata**: Cloud Build automatically records exact resolved `@sha256:` digests inside the Build resource (`results.images`) and publishes them to the `cloud-builds` Pub/Sub topic for downstream CD pipelines.

---

### Q3. What changed with Cloud Build's default service account model, and why do custom service accounts often fail immediately with `INVALID_ARGUMENT`?

**Answer**:
Historically, Cloud Build ran all builds as the legacy Cloud Build Service Account (`PROJECT_NUMBER@cloudbuild.gserviceaccount.com`), which teams often over-privileged with `roles/editor` or `roles/container.admin` across the whole project. Starting in mid-2024, Google changed new projects to default to the Compute Engine default SA (`PROJECT_NUMBER-compute@developer.gserviceaccount.com`) with tighter permissions and mandated dedicated **custom user-managed service accounts** per pipeline for production least privilege.

When you specify a custom `serviceAccount` on a build or trigger, Cloud Build blocks writing logs to Google's default global logs bucket because the custom SA doesn't have automatic permissions there. To prevent `INVALID_ARGUMENT`, you must explicitly set either `options.logging: CLOUD_LOGGING_ONLY`, `options.defaultLogsBucketBehavior: REGIONAL_USER_OWNED_BUCKET`, or a custom `logsBucket`—and grant the custom SA `roles/logging.logWriter`.

---

### Q4. How do Artifact Registry Virtual and Remote repositories work together to neutralize Dependency Confusion attacks?

**Answer**:
In a **Dependency Confusion** attack, an attacker discovers internal private package names (e.g., `acme-core-utils`) and publishes a trojanized package with the same name and an artificially high version (`99.0.0`) on public npmjs or PyPI. Traditional multi-index package manager setups (`--extra-index-url`) compare versions across all registries and install the attacker's higher version.

Artifact Registry solves this using a three-repository pattern:
1. **Standard Repository**: Stores internal private packages (`acme-core-utils`).
2. **Remote Repository**: Acts as a regional caching proxy for public upstream registries (Docker Hub, npmjs, PyPI, Maven Central), insulating builds from public outages and rate limits.
3. **Virtual Repository**: Exposes a single endpoint aggregating both upstream repos with integer **priority weights** (e.g., Internal Standard = `100`, Public Remote = `10`). Artifact Registry evaluates upstreams strictly in descending priority order—once it finds `acme-core-utils` in the Priority `100` Standard repo, it serves it directly and **never queries** the public Remote repo, regardless of what higher version an attacker publishes publicly.

---

### Q5. Explain the VPC transitive peering limitation with Cloud Build Private Worker Pools and three ways to deploy to a Private GKE Cluster from a Private Pool.

**Answer**:
Cloud Build Private Worker Pools run inside a **Google-managed tenant VPC** connected to your Customer VPC via **Private Service Access** (`servicenetworking.googleapis.com` VPC peering, minimum `/24`). Private GKE clusters *also* host their control plane inside a separate Google-managed tenant VPC peered to your Customer VPC. Because **GCP VPC Network Peering is strictly non-transitive**, packets cannot route directly from `Cloud Build Tenant VPC -> Customer VPC -> GKE Control Plane Tenant VPC`.

Three production-grade ways to solve this:
1. **GKE DNS-Based Control Plane Endpoint (Recommended Modern Approach)**: Enable GKE's DNS endpoint (`--enable-dns-endpoint`) with IAM authorization, completely removing VPC peering routing dependencies.
2. **Pull-Based GitOps (ArgoCD / Config Sync)**: Keep Cloud Build strictly focused on CI (build, scan, sign, push to Artifact Registry + commit digest to GitOps repo). Let an in-cluster ArgoCD or Config Sync agent pull outbound from Git/Artifact Registry—zero inbound path to the GKE control plane is needed.
3. **Internal Proxy VM in Customer VPC**: Run a lightweight Envoy/Tinyproxy instance behind an Internal LB inside your Customer VPC and whitelist its internal IP in GKE's `masterAuthorizedNetworksConfig`, turning a 2-hop peering path into two legal 1-hop hops (`Pool -> Proxy` and `Proxy -> GKE Master`).

---

### Q6. When a Private Worker Pool uses `egressOption: NO_PUBLIC_EGRESS`, can it reach the public internet through a Cloud NAT attached to your Customer VPC?

**Answer**:
**No.** Cloud NAT only translates egress traffic originating from Compute Engine VMs, GKE nodes, or Serverless VPC Access connectors residing **directly inside the Customer VPC**—it does **not** NAT traffic forwarded across a VPC peering boundary from a Google-managed tenant VPC (like a Cloud Build Private Pool).

To supply external open-source packages (PyPI, npm, Docker Hub) to a `NO_PUBLIC_EGRESS` Private Pool without exposing raw internet access:
- **Best Practice**: Point builds to **Artifact Registry Remote Repositories** (reached privately via Private Google Access / `restricted.googleapis.com`), which pull and cache upstream packages on your behalf.
- **Alternative (if arbitrary outbound HTTPS is mandatory)**: Deploy an explicit HTTP forward proxy (e.g., Squid/Envoy) inside your Customer VPC, configure Cloud Build steps with `HTTPS_PROXY`, and let the proxy VM egress through Cloud NAT.

---

### Q7. Walk through the exact cryptographic verification flow of Binary Authorization when a Pod is scheduled on GKE.

**Answer**:
1. **Build & Sign Time**: Cloud Build pushes an image to Artifact Registry and receives an immutable `@sha256:<digest>`. After QA/vulnerability checks pass, a signing step invokes **Cloud KMS Asymmetric Signing** (e.g., `EC_SIGN_P256_SHA256`, where the private key never leaves Cloud KMS HSM) to sign a structured JSON payload containing the image's exact repository URL and SHA-256 digest. That cryptographic signature is stored in **Artifact Analysis** as an `ATTESTATION` **Occurrence** linked to the Attestor's **Note**.
2. **Deploy Time**: When `kubectl`, Cloud Deploy, or ArgoCD submits a Pod spec, GKE's Kubernetes API Server intercepts the creation via the Binary Authorization **ValidatingAdmissionWebhook**.
3. **Policy Evaluation**: The enforcer checks (a) `globalPolicyEvaluationMode` (exempting Google GKE system images), (b) `admissionWhitelistPatterns`, and (c) the matching Cluster/Namespace/Default admission rule.
4. **Verification**: If the rule is `REQUIRE_ATTESTATION`, Binary Authorization rejects mutable tags immediately (must be `@sha256:...`), retrieves each required Attestor's **Public Key** and Note reference, fetches matching Occurrences from Artifact Analysis, and verifies the cryptographic signatures against the Pod's exact image digest. Only if **every** listed Attestor verifies cleanly is the Pod admitted; otherwise, admission is denied (HTTP 403) and logged to Cloud Audit Logs.

---

### Q8. What is the difference between SLSA Build Level 3 provenance and a custom Binary Authorization Vulnerability Attestor? Do you need both?

**Answer**:
Yes—they answer **two completely different security questions**:
- **SLSA Build Level 3 Provenance (`built-by-cloud-build`)**: Answers *"Where and how was this artifact built, and was the build process tampered with?"* It cryptographically proves the container came from an isolated Cloud Build worker running a specific Git commit SHA rather than a developer's compromised laptop. However, **a SLSA L3 image can still contain 50 CRITICAL CVEs** if the developer pulled an unpatched base image!
- **Custom Vulnerability / QA Attestor (`vuln-scan-attestor`)**: Answers *"Does this artifact meet our runtime security and quality bar?"* It proves that Artifact Analysis / Trivy found zero critical fixable CVEs and integration tests passed.

Requiring **both** Attestors in a Production Binary Authorization policy enforces true defense-in-depth: an image must be built in a trusted tamper-proof CI system **and** verified free of critical vulnerabilities.

---

### Q9. How do you safely roll out Binary Authorization onto an existing Production GKE cluster without causing an outage, and how do you handle Sev-1 emergency hotfixes?

**Answer**:
1. **Zero-Downtime Rollout Strategy**:
   - First, audit all deployments/DaemonSets/CronJobs to convert mutable image tags to immutable `@sha256:` digests.
   - Keep `globalPolicyEvaluationMode: ENABLE` so Google's GKE system images aren't blocked during node upgrades.
   - Enable the cluster admission rule in **`DRYRUN_AUDIT_LOG_ONLY`** mode for at least 1–2 release cycles.
   - Query Cloud Logging (`protoPayload.serviceName="k8s.io"` + Binary Authorization dry-run violations) to catch forgotten third-party sidecars (e.g., Envoy, Prometheus exporters, Datadog agents) and either attest them or exempt them via an internal mirrored repo.
   - Only once dry-run violation logs drop to zero, flip enforcement to **`ENFORCED_BLOCK_AND_AUDIT_LOG`**.
2. **Emergency Hotfixes (Breakglass)**: Annotate the emergency Pod spec with `alpha.image-policy.k8s.io/break-glass: "true"`. Binary Authorization admits the pod while writing a high-severity Cloud Audit Log entry (`breakglassJustification`). Security teams must wire a Cloud Monitoring log-based alert to page SecOps on every breakglass invocation and require a post-incident retro.

---

### Q10. Compare Google Cloud Deploy with ArgoCD on GKE. When would you recommend each, or combine them?

**Answer**:
- **Google Cloud Deploy** is a managed, **push-based** Continuous Delivery platform built on **Skaffold**. Its core strengths are: unified support for **GKE, Cloud Run, and Anthos**; immutable point-in-time Releases (rendered once so Dev → Staging → Prod cannot drift during promotion); native Canary strategies with automated `verify` jobs and `repairRolloutRule` auto-rollbacks; turnkey IAM approvals (`roles/clouddeploy.approver`); VPC-SC support; and zero control-plane operations. Its limitation is that it does **not** run a continuous in-cluster reconciliation loop to revert manual `kubectl edit` drift.
- **ArgoCD on GKE** is a self-managed, **pull-based** GitOps controller running inside Kubernetes. Its core strengths are: continuous drift detection and self-healing (`selfHeal: true`, `prune: true`); ApplicationSets for managing hundreds of multi-cloud Kubernetes clusters from Git; and natural Private GKE compatibility (outbound pull only). Its limitations are Kubernetes-only scope (cannot deploy Cloud Run) and ongoing operational burden (HA upgrades, SSO, RBAC, Argo Rollouts add-on for canary).
- **Recommendation**: Standardize on **Cloud Deploy** for GCP-native organizations mixing Cloud Run and GKE who want low operational overhead and native compliance auditing. Choose **ArgoCD** (or GKE Config Sync) for large Kubernetes-centric/multi-cloud platform teams demanding continuous drift self-healing.

---

### Q11. What security risk arises from Pull Request triggers on public or semi-trusted repositories, and how do you architect PR triggers safely?

**Answer**:
If an untrusted external contributor opens a Pull Request modifying `cloudbuild.yaml` or a unit test script, an unrestricted PR trigger executes their arbitrary code inside Cloud Build with the full IAM permissions of the build's Service Account—risking **Secret Manager exfiltration**, **poisoning Artifact Registry**, or **cryptomining**.

**Defense-in-Depth Mitigations**:
1. Set `commentControl: COMMENTS_ENABLED_FOR_EXTERNAL_CONTRIBUTORS_ONLY` on PR triggers so external fork PRs never execute until a trusted repo maintainer inspects the diff and comments `/gcbrun`.
2. Bind PR triggers to a **dedicated, severely restricted PR Service Account** holding *only* `roles/logging.logWriter` and `roles/artifactregistry.reader`—**never** `artifactregistry.writer`, **never** production Secret Manager secrets, and **never** deployment permissions.
3. For sensitive repositories, lock the PR build config inside a separate protected repository or inline trigger definition rather than trusting the PR branch's modified `cloudbuild.yaml`.

---

### Q12. How do Artifact Registry Cleanup Policies avoid accidentally deleting an active production rollback image, and how do you roll them out safely?

**Answer**:
Artifact Registry evaluates **`KEEP` policies with strict precedence over `DELETE` policies**—an image matched by *any* `KEEP` rule is protected even if it also matches an aggressive `DELETE` rule.

To protect rollback targets safely:
1. Always combine an age-based `DELETE` policy (e.g., delete `UNTAGGED` manifests older than 7 days, and `pr-*`/`dev-*` tags older than 14 days) with a **`KEEP` policy retaining `mostRecentVersions: { keepCount: 15 }`** per package (plus an explicit `KEEP` rule matching production tag prefixes like `v*` or `prod-*`).
2. **Always deploy with `cleanup_policy_dry_run = true` first** (`--dry-run` flag). Wait 24–48 hours and inspect Cloud Audit Logs (`ArtifactRegistry.DeleteVersion` dry-run entries) to verify that zero actively running GKE/Cloud Run digests would be removed before switching dry-run off.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
