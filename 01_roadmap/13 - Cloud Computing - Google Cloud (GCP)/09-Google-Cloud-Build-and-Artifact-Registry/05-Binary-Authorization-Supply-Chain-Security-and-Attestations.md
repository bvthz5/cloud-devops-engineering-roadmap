# Binary Authorization: Supply Chain Security and Attestations

> **Module**: Google Cloud Build & Artifact Registry  
> **Level**: Production & Deep-Dive  

---

## Executive Summary

Container registries alone do not stop a developer (or compromised credential) from deploying an unreviewed laptop build, a vulnerable base image, or a tampered third-party container straight into production GKE or Cloud Run. **Binary Authorization** is GCP's cryptographic deploy-time admission control system that enforces software supply chain integrity: before a container image is allowed to run, Binary Authorization verifies that one or more trusted **Attestors** have cryptographically signed an **Attestation** (stored as an Artifact Analysis Occurrence) for that exact **immutable SHA-256 image digest**.

Combined with **Cloud Build's native SLSA Build Level 3 provenance** and **Cloud KMS asymmetric signing keys**, Binary Authorization turns CI/CD policies (built in trusted CI, passed unit/QA tests, zero critical CVEs) into mathematically enforced production runtime gates.

---

## Software Supply Chain Security & SLSA Level 3

**SLSA (Supply-chain Levels for Software Artifacts)** is an open security framework protecting software from tampering from source commit to build artifact:

- **SLSA Build Level 1**: Provenance exists describing how the artifact was built.
- **SLSA Build Level 2**: Hosted build service generates signed provenance.
- **SLSA Build Level 3**: **Hardened, isolated, ephemeral build platform** (Cloud Build) guarantees that user build steps cannot forge or modify the provenance metadata—Google's control plane independently signs the DSSE (Dead Simple Signing Envelope) provenance attestation tying the exact Git commit SHA, `cloudbuild.yaml`, builder environment, and resulting image SHA-256 digest together.

### Enabling Native SLSA Level 3 in Cloud Build
To generate verifiable SLSA L3 provenance automatically:
1. Execute the build in a **regional** Cloud Build trigger (or specify `options.requestedVerifyOption: VERIFIED`).
2. Declare the built container image under the top-level `images:` field (or `artifacts:`) in `cloudbuild.yaml`.
3. Inspect the generated provenance in **Artifact Registry → Security Insights** or via `gcloud artifacts docker images describe <IMAGE>@sha256:<DIGEST> --show-provenance`.

---

## Binary Authorization Architecture & Cryptographic Flow

Binary Authorization decouples **Attestation Creation** (during CI/CD) from **Attestation Verification** (at deploy time via Kubernetes ValidatingAdmissionWebhook on GKE or Cloud Run admission control).

```
+-----------------------------------------------------------------------------------------+
|                   BINARY AUTHORIZATION END-TO-END CRYPTOGRAPHIC FLOW                    |
+-----------------------------------------------------------------------------------------+
|                                                                                         |
|  [BUILD & SIGN TIME (CI/CD Pipeline)]                                                   |
|                                                                                         |
|   1. Cloud Build builds & pushes image -> Artifact Registry (@sha256:9f86d0...)         |
|   2. Vulnerability Scan / QA Gate passes                                                |
|   3. Pipeline signs payload (digest) using Cloud KMS Asymmetric Private Key             |
|        (EC_SIGN_P256_SHA256 — private key NEVER leaves Cloud KMS HSM!)                  |
|   4. Signed signature stored as an OCCURRENCE linked to an Artifact Analysis NOTE       |
|                                                                                         |
|  -------------------------------------------------------------------------------------  |
|                                                                                         |
|  [DEPLOY TIME (GKE Cluster / Cloud Run Admission Enforcement)]                          |
|                                                                                         |
|   kubectl apply / Cloud Deploy -> image: us-central1-docker.pkg.dev/p/r/app@sha256:9f86 |
|                        |                                                                |
|                        v                                                                |
|   +----------------------------------------------------------------------------------+  |
|   | Binary Authorization Enforcer (Admission Controller)                             |  |
|   |  1. Evaluates Policy: Exempt Images? -> Cluster/Service Rule -> Default Rule     |  |
|   |  2. Looks up required Attestor(s) -> Retrieves Attestor's KMS Public Key         |  |
|   |  3. Queries Artifact Analysis for Occurrence matching exact @sha256:9f86...      |  |
|   |  4. Cryptographically verifies signature with Public Key                         |  |
|   +-------------------------------+--------------------------------------------------+  |
|                                   |                                                     |
|                    +--------------+--------------+                                      |
|                    |                             |                                      |
|             [Signature VALID]            [Missing / Invalid / Mutable Tag]              |
|                    |                             |                                      |
|                    v                             v                                      |
|         ADMIT Pod / Revision         BLOCK Deployment (HTTP 403 Forbidden)              |
|                                      + Write Cloud Audit Log (or Dry-Run Log)           |
+-----------------------------------------------------------------------------------------+
```

### Core Components Explained

1. **Policy (`google_binary_authorization_policy`)**: A single project-wide policy document containing:
   - **`defaultAdmissionRule`**: Fallback rule applied to all clusters/services without an override.
   - **`clusterAdmissionRules` / `kubernetesNamespaceAdmissionRules` / `kubernetesServiceAccountAdmissionRules`**: Granular rules letting you run `DRYRUN_AUDIT_LOG_ONLY` in Dev, 1 attestor in Staging, and 2 attestors (`built-by-cloud-build` + `vuln-scan-attestor`) in Production GKE clusters!
   - **`admissionWhitelistPatterns`**: Exempt image globs (e.g., `gcr.io/gke-release/*`, `us-central1-docker.pkg.dev/my-proj/third-party-approved/*`) that bypass attestation checks.
   - **`globalPolicyEvaluationMode`**: Set to `ENABLE` so Google-maintained GKE system images (`kube-proxy`, `fluentbit`, etc.) are automatically exempted without breaking cluster upgrades.
2. **Evaluation Modes**:
   - `ALWAYS_ALLOW`: Permits all images (useful for dev/sandbox namespaces).
   - `REQUIRE_ATTESTATION`: Permits only images signed by **ALL** listed Attestors (logical AND).
   - `ALWAYS_DENY`: Blocks all non-exempt images (useful as a locked-down default posture).
3. **Enforcement Modes**:
   - `ENFORCED_BLOCK_AND_AUDIT_LOG`: Actively rejects non-compliant Pods/Revisions and emits a Cloud Audit Log entry.
   - `DRYRUN_AUDIT_LOG_ONLY`: Allows the deployment to proceed while recording policy violation alerts in Cloud Logging—**mandatory** before enforcing on existing production clusters so you don't accidentally break live workloads or CronJobs.
4. **Attestor (`google_binary_authorization_attestor`)**: A logical authority (e.g., `qa-passed-attestor`, `vuln-scan-attestor`) bound to:
   - An **Artifact Analysis Note** (`google_container_analysis_note` of kind `ATTESTATION`) that acts as the metadata namespace.
   - One or more **Asymmetric Public Keys** (backed by Cloud KMS `EC_SIGN_P256_SHA256` or `RSA_SIGN_PSS_4096_SHA512`, or legacy PGP keys).
5. **Attestation (Artifact Analysis Occurrence)**: The actual cryptographically signed record binding a specific image digest (`@sha256:...`) to the Attestor's Note.
6. **Managed `built-by-cloud-build` Attestor**: Cloud Build automatically creates and signs attestations with the built-in `projects/PROJECT_ID/attestors/built-by-cloud-build` attestor whenever a build outputs images via `images:` with `requestedVerifyOption: VERIFIED`—requiring zero manual KMS signing steps just to prove an image originated from Cloud Build!

---

## Immutable Digests & Breakglass Emergency Override

### Why Mutable Tags Always Fail Binary Authorization
If a Kubernetes manifest deploys `us-central1-docker.pkg.dev/my-proj/apps/api:v1.2.0` (a mutable tag instead of `@sha256:...`), **Binary Authorization immediately rejects the pod**, even if an attestation exists for the underlying digest! Why? Because tags can be mutated between admission verification and kubelet image pull (a classic Time-of-Check-to-Time-of-Use / TOCTOU attack). Always resolve tags to digests in CI/CD (Cloud Deploy + Skaffold and Kustomize do this automatically).

### Breakglass Mechanism (Emergency Production Hotfix)
During a Sev-1 outage when CI/CD is unavailable and an SRE must deploy an unattested emergency image, GKE supports the **Breakglass Pod Annotation**:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: emergency-hotfix-pod
  annotations:
    alpha.image-policy.k8s.io/break-glass: "true"
spec:
  containers:
    - name: hotfix
      image: us-central1-docker.pkg.dev/my-proj/apps/api@sha256:...
```

When present, Binary Authorization admits the pod **but generates a high-severity Cloud Audit Log entry** (`breakglassJustification`) that Security Operations (SIEM / Cloud Monitoring Log-Based Alert) immediately pages on. Never leave breakglass unmonitored—pair it with an Organization/Gatekeeper policy restricting who can apply the annotation.

---

## Custom Attestors: Vulnerability Scanning (Kritis / Cosign / CI Script)

While `built-by-cloud-build` proves *where* an image was built, enterprises commonly require a **second attestor** proving security gates passed (e.g., zero CRITICAL fixable CVEs from Artifact Analysis or Trivy, plus integration tests passed):

- **Cloud Build + `gcloud container binauthz attestations sign-and-create`**: After querying Artifact Analysis (`gcloud artifacts docker images list-vulnerabilities`) and asserting `0 CRITICAL` CVEs, a dedicated signing step (using a separate signing SA holding `roles/cloudkms.signerVerifier` + `roles/containeranalysis.notes.attacher`) signs the digest via Cloud KMS.
- **CV (Continuous Validation) & Policy Controller**: Binary Authorization also supports **Continuous Validation (CV)** on GKE—periodically re-evaluating *already running* pods against newly disclosed CVEs or revoked attestations and logging alerts when a previously clean pod becomes non-compliant.
- **Sigstore / Cosign Interoperability**: Binary Authorization's Platform-Based Policies (Checksets) and standard KMS attestors also integrate cleanly with Sigstore/Cosign workflows storing OCI signatures inside Artifact Registry.

---

## Hands-On Configuration: Console, CLI & Terraform

### Google Cloud Console Steps
1. Enable `binaryauthorization.googleapis.com`, `containeranalysis.googleapis.com`, and `cloudkms.googleapis.com`.
2. On your GKE cluster (**Kubernetes Engine → Clusters → [Cluster] → Security**), enable **Binary Authorization** (`PROJECT_SINGLETON_POLICY_ENFORCE`). For Cloud Run, enable Binary Authorization under the Service's **Security** tab.
3. Navigate to **Security → Binary Authorization → Attestors → Create** to register an Attestor linked to a Cloud KMS asymmetric signing key.
4. Go to **Binary Authorization → Policy → Edit Policy**, start in **Dry-run mode**, attach your Attestor(s) to specific GKE cluster rules, validate zero unexpected violations in Cloud Logging (`logName:"binaryauthorization.googleapis.com"`), and then switch to **Enforce**.

### `gcloud` CLI Management
```bash
# 1. Enable Binary Authorization on an existing GKE cluster
gcloud container clusters update prod-gke-uscentral1 \
  --region=us-central1 \
  --binauthz-evaluation-mode=PROJECT_SINGLETON_POLICY_ENFORCE

# 2. Create Cloud KMS Keyring & Asymmetric Signing Key (ECDSA P-256)
gcloud kms keyrings create binauthz-keyring --location=us-central1

gcloud kms keys create qa-signer-key \
  --keyring=binauthz-keyring \
  --location=us-central1 \
  --purpose=asymmetric-signing \
  --default-algorithm=ec-sign-p256-sha256

# 3. Create Artifact Analysis Note & Binary Authorization Attestor
curl -s -X POST \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  -H "x-goog-user-project: ${PROJECT_ID}" \
  --data '{"name":"projects/'"${PROJECT_ID}"'/notes/qa-passed-note","attestation":{"hint":{"human_readable_name":"QA and Vuln Scan Attestor"}}}' \
  "https://containeranalysis.googleapis.com/v1/projects/${PROJECT_ID}/notes?noteId=qa-passed-note"

gcloud container binauthz attestors create qa-passed-attestor \
  --attestation-authority-note=qa-passed-note \
  --attestation-authority-note-project=${PROJECT_ID}

gcloud container binauthz attestors public-keys add \
  --attestor=qa-passed-attestor \
  --keyversion-project=${PROJECT_ID} \
  --keyversion-location=us-central1 \
  --keyversion-keyring=binauthz-keyring \
  --keyversion-key=qa-signer-key \
  --keyversion=1

# 4. Sign and create an Attestation for a specific image digest (run inside CI/CD)
gcloud beta container binauthz attestations sign-and-create \
  --artifact-url="us-central1-docker.pkg.dev/${PROJECT_ID}/platform-apps/billing-api@sha256:<DIGEST>" \
  --attestor="qa-passed-attestor" \
  --attestor-project="${PROJECT_ID}" \
  --keyversion-project="${PROJECT_ID}" \
  --keyversion-location="us-central1" \
  --keyversion-keyring="binauthz-keyring" \
  --keyversion-key="qa-signer-key" \
  --keyversion="1"

# 5. Export, edit, and import the Binary Authorization policy
gcloud container binauthz policy export > binauthz-policy.yaml
gcloud container binauthz policy import binauthz-policy.yaml
```

### Terraform Infrastructure as Code (KMS Key, Note, Attestor & Policy)
```hcl
# 1. Cloud KMS Keyring and Asymmetric Signing Key
resource "google_kms_key_ring" "binauthz" {
  project  = var.project_id
  name     = "binauthz-keyring"
  location = "us-central1"
}

resource "google_kms_crypto_key" "qa_signer" {
  name     = "qa-signer-key"
  key_ring = google_kms_key_ring.binauthz.id
  purpose  = "ASYMMETRIC_SIGN"

  version_template {
    algorithm        = "EC_SIGN_P256_SHA256"
    protection_level = "HSM" # Hardware-backed signing for production compliance
  }
}

data "google_kms_crypto_key_version" "qa_signer_v1" {
  crypto_key = google_kms_crypto_key.qa_signer.id
}

# 2. Container Analysis Note (stores attestation metadata schema)
resource "google_container_analysis_note" "qa_note" {
  project = var.project_id
  name    = "qa-passed-note"
  attestation_authority {
    hint {
      human_readable_name = "QA & Zero-Critical-CVE Attestor"
    }
  }
}

# 3. Binary Authorization Attestor referencing Note + KMS Public Key
resource "google_binary_authorization_attestor" "qa_attestor" {
  project = var.project_id
  name    = "qa-passed-attestor"

  attestation_authority_note {
    note_reference = google_container_analysis_note.qa_note.name
    public_keys {
      id = data.google_kms_crypto_key_version.qa_signer_v1.id
      pkix_public_key {
        public_key_pem      = data.google_kms_crypto_key_version.qa_signer_v1.public_key[0].pem
        signature_algorithm = data.google_kms_crypto_key_version.qa_signer_v1.public_key[0].algorithm
      }
    }
  }
}

# 4. Project Binary Authorization Policy (Multi-Environment Rules)
resource "google_binary_authorization_policy" "policy" {
  project                       = var.project_id
  global_policy_evaluation_mode = "ENABLE"

  admission_whitelist_patterns {
    name_pattern = "us-central1-docker.pkg.dev/${var.project_id}/vendor-approved/*"
  }

  # Strict default: deny everything unless explicitly matched by a cluster rule
  default_admission_rule {
    evaluation_mode  = "ALWAYS_DENY"
    enforcement_mode = "ENFORCED_BLOCK_AND_AUDIT_LOG"
  }

  # Staging cluster: Dry-run validation before enforcing
  cluster_admission_rules {
    cluster          = "us-central1.staging-gke-cluster"
    evaluation_mode  = "REQUIRE_ATTESTATION"
    enforcement_mode = "DRYRUN_AUDIT_LOG_ONLY"
    require_attestations_by = [
      google_binary_authorization_attestor.qa_attestor.name
    ]
  }

  # Production cluster: Enforce BOTH Cloud Build provenance AND QA/Vuln Attestor
  cluster_admission_rules {
    cluster          = "us-central1.prod-gke-cluster"
    evaluation_mode  = "REQUIRE_ATTESTATION"
    enforcement_mode = "ENFORCED_BLOCK_AND_AUDIT_LOG"
    require_attestations_by = [
      "projects/${var.project_id}/attestors/built-by-cloud-build",
      google_binary_authorization_attestor.qa_attestor.name
    ]
  }
}
```

---

## Production Best Practices

- **Always Roll Out in `DRYRUN_AUDIT_LOG_ONLY` First**: Monitor Cloud Audit Logs for at least 1–2 release cycles to discover sidecars, initContainers, Helm charts, or DaemonSets pulling untagged or third-party images before switching to `ENFORCED_BLOCK_AND_AUDIT_LOG`.
- **Enforce Separation of Duties Across Projects**: Store Cloud KMS signing keys and Binary Authorization Attestors in a dedicated **Security / Attestor GCP Project**, separate from the CI build project and production GKE runtime project—so a compromised cluster admin cannot forge attestations or alter policy rules!
- **Alert Immediately on Breakglass Usage**: Create a Cloud Monitoring log-based alert matching `protoPayload.request.metadata.annotations."alpha.image-policy.k8s.io/break-glass"="true"` routed to PagerDuty/Slack.
- **Keep `global_policy_evaluation_mode = "ENABLE"`**: Disabling this blocks Google-managed GKE control-plane and node system containers, breaking cluster autoscaling and upgrades.
- **Require Multiple Independent Attestors in Production**: Combine `built-by-cloud-build` (proves trusted CI provenance) with a custom `vuln-scan-attestor` (proves security policy compliance) so neither a raw unvetted build nor an externally built scanned image can bypass controls alone.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Private Worker Pools and VPC Service Controls in Cloud Build](./04-Private-Worker-Pools-and-VPC-Service-Controls-in-Cloud-Build.md) | [Index](../../../README.md) | [06 - GitOps on GCP Cloud Deploy and ArgoCD Integration →](./06-GitOps-on-GCP-Cloud-Deploy-and-ArgoCD-Integration.md) |
