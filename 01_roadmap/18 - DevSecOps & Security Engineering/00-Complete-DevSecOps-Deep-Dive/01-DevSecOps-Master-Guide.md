# 01 — Complete DevSecOps & Security Engineering Deep Dive

DevSecOps embeds security controls (**Shift-Left**, **Zero-Trust**, **Supply-Chain Integrity**, and **Runtime Policy Enforcement**) directly into CI/CD pipelines and Kubernetes clusters.

---

## 1. Shift-Left CI/CD Security Gates
| Control | Purpose | Industry Tools |
|---|---|---|
| **Secrets Scanning (Pre-Commit / CI)** | Block leaked API keys, AWS credentials, private keys before merge | `gitleaks`, `trufflehog`, GitHub Secret Scanning |
| **SAST (Static App Security Testing)** | Scan source code AST for SQLi, XSS, SSRF, insecure crypto | `SonarQube` (`9000`), `Semgrep`, `CodeQL` |
| **SCA (Software Composition Analysis)** | Detect vulnerable transitive dependencies in `package.json`, `pom.xml`, `requirements.txt` | `Trivy fs`, `Snyk`, `Dependabot` |
| **Container & IaC Scanning** | Scan Docker images for OS/library CVEs + Terraform/K8s manifests for misconfigs (`0.0.0.0/0`, `privileged: true`) | `Trivy image`, `tfsec`, `Checkov`, `Kubescape` |
| **DAST (Dynamic Testing)** | Attack running staging endpoints over HTTP | `OWASP ZAP`, `Nuclei` |

---

## 2. Software Supply Chain Security (SBOM + Cosign + Distroless)
1. **Minimal Base Images:** Prefer **`distroless`** or **`alpine`** (`scratch` for Go) with **non-root `USER 10001`**, `readOnlyRootFilesystem: true`, and `allowPrivilegeEscalation: false`.
2. **SBOM (Software Bill of Materials):** Generate machine-readable inventory (`CycloneDX` / `SPDX`) using `syft` or `trivy image --format cyclonedx`.
3. **Keyless Image Signing (`Sigstore Cosign`):** Sign image digests (`@sha256:...`) via OIDC in GitHub Actions and verify signatures inside the cluster before scheduling!

---

## 3. HashiCorp Vault & Kubernetes Policy Engines (OPA / Kyverno)
- **HashiCorp Vault (`8200`):** Issues **dynamic short-lived database credentials** and cloud IAM STS tokens instead of static long-lived `.env` passwords, with full audit logging and automatic TTL revocation.
- **Admission Controllers (Policy-as-Code):**
  - **Kyverno** (YAML-native) or **OPA Gatekeeper** (Rego) intercepts every `kubectl apply` at `kube-apiserver` and **blocks** non-compliant Pods (e.g., `:latest` tags, missing memory limits, root UID 0, unsigned images).
- **Runtime eBPF Security (`Falco`):** Watches Linux kernel syscalls in real time to alert on shells spawned inside containers (`kubectl exec`), `/etc/shadow` reads, or unexpected outbound crypto-mining sockets.
