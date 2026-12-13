# Chapter 50 — DevSecOps

---

## ⚡ Chapter 50: Core Questions & Answers

### Q1. What are DevSecOps fundamentals?

**Difficulty:** Beginner | **Answer:** **DevSecOps** (Development, Security, and Operations) is the practice of embedding automated security controls, threat modeling, and compliance verification directly into every phase of the software development lifecycle (SDLC) rather than treating security as a manual gate at the end of delivery.

- **Core Pillars of DevSecOps:**
  1. **Shared Responsibility:** Security is owned jointly by developers, platform/DevOps engineers, and security teams—not siloed in an isolated InfoSec approval queue.
  2. **Automation First:** Vulnerability scanning, secret detection, policy checks, and container signing run automatically on every commit, pull request (PR), and deployment.
  3. **Continuous Feedback:** Developers receive actionable security findings inside their IDE or PR comments within minutes while context is still fresh.
  4. **Defense in Depth:** Multiple overlapping layers (code, dependencies, containers, IaC, CI/CD runners, and runtime) ensure a single missed flaw does not compromise production.

```text
Plan & Code ──► Build & Test ──► Package & Sign ──► Deploy ──► Runtime Monitor
 [Threat Model]  [SAST / SCA]    [Container Scan]  [IaC/OPA]   [Falco / SIEM]
 [Pre-commit]    [Secrets]       [SBOM + Cosign]   [DAST]      [Auto-remediate]
```

| Dimension | Traditional AppSec | DevSecOps |
| :--- | :--- | :--- |
| **Timing** | Late-stage manual audit before release | Continuous checks from first commit to runtime |
| **Ownership** | Security team acts as a blocker/gatekeeper | Developers empowered with guardrails; security builds tooling |
| **Execution** | Periodic spreadsheets & PDF pen-test reports | Automated pipeline gates, SARIF annotations, Policy as Code |
| **Fix Cost** | High (requires rework after code freeze) | Low (caught in IDE or PR before merge) |

---

### Q2. What does Shift-Left security mean?

**Difficulty:** Beginner | **Answer:** **Shift-Left security** means moving security testing, architecture review, and policy enforcement earlier ("left" on the SDLC timeline) into design, local development, and pull requests—where vulnerabilities are fastest, easiest, and cheapest to remediate.

- **How Shift-Left Works Across Early Stages:**
  1. **Design Phase:** Lightweight threat modeling (e.g., STRIDE) before writing code to catch architectural flaws such as missing authentication or overly broad IAM roles.
  2. **Local IDE & Pre-Commit:** IDE plugins (SonarLint, Snyk, Semgrep) and Git hooks block hardcoded API keys, insecure SQL concatenation, or misconfigured Terraform before a commit even reaches GitHub/GitLab.
  3. **Pull Request (PR) Checks:** Fast SAST, IaC scanning (Checkov/tfsec), and dependency diffs run automatically on every PR so flaws never merge to `main`.
- **Why Shift-Left Alone Is Insufficient:** Shifting left prevents known bugs from entering production, but newly disclosed zero-days (e.g., Log4Shell) require **Shift-Right** runtime detection, admission controllers, and continuous image re-scanning.

```text
Cost & Effort to Fix
  ▲
  │                                            [Production Incident] (100x)
  │                                   [QA / Staging DAST] (15x)
  │                         [CI Build / PR] (5x)
  │            [IDE / Pre-commit] (1x)
  └────────────────────────────────────────────────────────────────► SDLC Timeline
     Design        Code           Build          Deploy        Operate
     ◄─────────── Shift-Left ──────────────►   ◄──── Shift-Right ────►
```

---

### Q3. What is SAST (Static Application Security Testing)?

**Difficulty:** Beginner | **Answer:** **SAST (Static Application Security Testing)** is a white-box security testing technique that analyzes application source code, bytecode, or binaries *without executing the program* to identify security flaws such as SQL injection, cross-site scripting (XSS), insecure deserialization, and hardcoded credentials.

- **How SAST Engines Work:**
  - **AST & Pattern Matching:** Parses source code into an Abstract Syntax Tree (AST) to match known insecure API calls or anti-patterns (e.g., `eval()`, MD5 hashing, `yaml.load()` without `SafeLoader`).
  - **Taint Analysis (Data-Flow Tracking):** Traces untrusted user input (*sources*, like `req.query.id`) through function calls to sensitive operations (*sinks*, like `db.execute()`) to verify whether sanitization occurs along the path.
- **Common SAST Tools:** Semgrep, SonarQube, CodeQL (GitHub Advanced Security), Checkmarx, Bandit (Python), Gosec (Go).
- **Example Semgrep / CI Execution:**

```bash
# Run Semgrep locally with OWASP and language-specific rulesets
semgrep scan --config auto --sarif --output semgrep-results.sarif .
```

- **Strengths & Trade-Offs:**
  - *Pros:* Pinpoints exact file and line numbers early in the PR; finds flaws in code paths rarely hit during runtime tests.
  - *Cons:* Language-specific; can produce false positives if custom sanitizers are not recognized; cannot detect environment, runtime config, or authentication logic issues across external services.

---

### Q4. What is DAST (Dynamic Application Security Testing)?

**Difficulty:** Beginner | **Answer:** **DAST (Dynamic Application Security Testing)** is a black-box testing technique that probes a running application from the outside—sending crafted HTTP requests, payloads, and fuzzing inputs against live endpoints—to uncover exploitable runtime vulnerabilities without needing access to source code.

- **What DAST Detects That SAST Misses:**
  - Missing security headers (`Strict-Transport-Security`, `Content-Security-Policy`, CORS wildcards).
  - Authentication, session-cookie (`HttpOnly`/`Secure`), and broken access-control (IDOR) flaws.
  - Server/reverse-proxy misconfigurations, TLS cipher weaknesses, and exposed debug/admin endpoints.
- **Common DAST Tools:** OWASP ZAP (Zed Attack Proxy), Nuclei, Burp Suite Enterprise, StackHawk.
- **Example Automated Baseline Scan in CI (OWASP ZAP):**

```bash
# Run an automated ZAP baseline scan against a staging URL
docker run --rm -t ghcr.io/zaproxy/zaproxy:stable \
  zap-baseline.py -t https://staging.example.com -r zap-report.html
```

| Aspect | SAST (White-Box) | DAST (Black-Box) |
| :--- | :--- | :--- |
| **Requires Source Code?** | Yes | No (tests live HTTP/API endpoints) |
| **Execution Stage** | IDE, pre-commit, PR / build | Staging, preview environments, or scheduled prod checks |
| **Language Dependency** | Tied to supported languages/frameworks | Language-agnostic (tests HTTP/JSON/GraphQL behavior) |
| **Speed & Feedback** | Fast (seconds to a few minutes) | Slower (minutes to hours depending on crawl depth) |
| **Output** | Exact file & line number in code | Vulnerable URL, HTTP request/response proof |

---

### Q5. What is SCA (Software Composition Analysis)?

**Difficulty:** Beginner | **Answer:** **SCA (Software Composition Analysis)** scans project dependency manifests and lockfiles (such as `package-lock.json`, `requirements.txt`, `go.mod`, `pom.xml`) to inventory open-source libraries, detect known **CVEs** (Common Vulnerabilities and Exposures), and flag incompatible open-source software licenses.

- **Why SCA Is Critical:** Modern applications typically consist of 70%–90% third-party open-source code, including deep transitive dependencies (`A → B → C`) that developers never explicitly imported.
- **What SCA Checks:**
  1. **Known Vulnerabilities:** Matches exact library versions against NVD, GitHub Advisory Database (GHSA), and OSV.dev.
  2. **License Compliance:** Flags restrictive copyleft licenses (e.g., GPL, AGPL) that may conflict with proprietary commercial distribution.
  3. **Package Health & Typosquatting:** Identifies abandoned packages, malicious releases, or suspicious dependency confusion.
- **Common SCA Tools:** Dependabot, Snyk Open Source, Trivy (`trivy fs`), OWASP Dependency-Check, Renovate.

```bash
# Scan a repository's lockfiles and filesystem dependencies with Trivy
trivy fs --scanners vuln,license --severity HIGH,CRITICAL .
```

---

### Q6. How do you manage third-party dependency vulnerabilities?

**Difficulty:** Intermediate | **Answer:** Managing third-party vulnerabilities requires a risk-based triage workflow combining automated lockfile pinning, reachability/exploitability filtering, automated PR upgrades, and SLAs—rather than blindly attempting to fix every low-risk advisory.

- **Structured Remediation Workflow:**
  1. **Maintain Deterministic Lockfiles:** Always commit lockfiles (`package-lock.json`, `poetry.lock`, `go.sum`, `Cargo.lock`) so builds are reproducible and hash-verified.
  2. **Prioritize by Risk & Reachability:** Triage using **CVSS severity**, **EPSS** (Exploit Prediction Scoring System), **CISA KEV** (Known Exploited Vulnerabilities), and **reachability analysis** (whether your app actually calls the vulnerable function).
  3. **Automate Patching:** Use **Dependabot** or **Renovate** to open grouped PRs for minor/patch security updates, verified automatically by your CI unit/integration test suite.
  4. **Apply Mitigations When No Patch Exists:** Use dependency overrides/resolutions for transitive packages, apply WAF rules, or temporarily document a time-bound **VEX (Vulnerability Exploitability eXchange)** exception if the code path is unreachable.
  5. **Prevent Supply-Chain Poisoning:** Disable arbitrary post-install scripts when possible (`npm ci --ignore-scripts`), scope private registries to avoid dependency confusion, and verify checksums.

| Remediation Priority | Criteria | Typical SLA / Action |
| :--- | :--- | :--- |
| **P0 (Emergency)** | Critical/High + CISA KEV / active exploit + internet-exposed & reachable | Patch/mitigate within 24–48 hours |
| **P1 (High)** | High severity in reachable production runtime dependency | Upgrade within 7–14 days |
| **P2 (Medium)** | Medium severity or dev-only/test-only dependency | Bundle into scheduled sprint dependency updates |
| **Suppressed / VEX** | Vulnerability in unused function or non-applicable OS/architecture | Document with expiration date and review cadence |

---

### Q7. How does container image vulnerability scanning (Trivy, Grype) work?

**Difficulty:** Intermediate | **Answer:** Container scanners such as **Trivy** and **Grype** inspect an image's manifest and filesystem layers (without running the container) to extract installed OS packages (`dpkg`, `rpm`, `apk`) and language artifacts (Python wheels, Node modules, Go binaries, JARs), matching each version against offline vulnerability databases.

- **Step-by-Step Scanning Process:**
  1. **Unpack OCI Image Layers:** Reads the image tarball or registry layers and reconstructs the effective filesystem (accounting for whiteout/deleted files).
  2. **Detect Packages:** Queries OS package databases (`/var/lib/dpkg/status`, `/lib/apk/db/installed`, RPM SQLite DB) and parses application lockfiles or compiled Go/Rust binary metadata.
  3. **Match Advisories:** Compares exact package versions against vendor-specific security feeds (Alpine SecDB, Debian Security Tracker, Red Hat OVAL, NVD, GHSA)—important because Linux distros backport patches into older version strings.
  4. **Filter & Gate:** Filters by severity (`HIGH`, `CRITICAL`), `--ignore-unfixed`, or `.trivyignore` / VEX statements before failing a CI build or admission webhook.

```bash
# Scan a built image with Trivy, ignoring CVEs that have no upstream fix yet
trivy image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 myorg/api:1.4.2

# Scan the same OCI image using Anchore Grype
grype myorg/api:1.4.2 --fail-on high
```

- **Best Practices for Reducing Image CVEs:**
  - Use minimal base images (`distroless`, `chainguard`, `alpine`, or `scratch`) to shrink the attack surface from hundreds of OS packages to near zero.
  - Use multi-stage builds so compilers, `curl`, and build tools never enter the final runtime image.
  - Re-scan images stored in the registry daily—an image clean on Monday can become vulnerable on Tuesday when a new CVE is published.

---

### Q8. How does secret scanning (Gitleaks, TruffleHog, pre-commit hooks) protect repositories?

**Difficulty:** Intermediate | **Answer:** **Secret scanning** prevents credential leaks by inspecting staged diffs, working trees, and full Git commit history using regex patterns, vendor token prefixes, high-entropy string detection, and live API verification before or after code is pushed.

- **How Detection Works:**
  1. **Pattern & Prefix Matching:** Recognizes structured token formats such as AWS (`AKIA...`), GitHub (`ghp_...`), Slack (`xoxb-...`), Stripe (`sk_live_...`), and PEM private key headers.
  2. **Shannon Entropy Analysis:** Flags random-looking high-entropy strings assigned to variable names like `api_key`, `secret`, or `password`.
  3. **Live Verification (TruffleHog):** Optionally tests detected tokens against safe read-only provider endpoints (e.g., AWS STS `GetCallerIdentity`) to distinguish active credentials from expired or dummy test strings.
- **Defense Layers (Local + CI + History):**
  - **Pre-commit Hook (`.pre-commit-config.yaml`):** Blocks secrets on the developer's laptop *before* `git commit` records them in local history.
  - **CI Pull Request Gate + Push Protection:** Scans PR diffs and blocks pushes containing secrets at the Git server level.
  - **Full History Scrub:** Even if a commit is reverted later, the secret remains in Git history—requiring immediate **credential rotation** (the only true fix) plus history rewriting if needed.

```yaml
# .pre-commit-config.yaml using Gitleaks
repos:
  - repo: https://github.com/gitleaks/gitleaks
    rev: v8.21.2
    hooks:
      - id: gitleaks
```

```bash
# Scan entire Git commit history with TruffleHog (only verified active secrets)
trufflehog git file://. --only-verified
```

---

### Q9. What is a Software Bill of Materials (SBOM — SPDX / CycloneDX)?

**Difficulty:** Intermediate | **Answer:** A **Software Bill of Materials (SBOM)** is a formal, machine-readable inventory listing every component, library, transitive dependency, version, cryptographic hash, supplier, and license included inside a software artifact or container image—acting like a nutrition label for software.

- **Why SBOMs Matter:**
  - When a critical zero-day breaks (like Log4j or OpenSSL), organizations can query their central SBOM catalog in seconds to find every affected image or service without re-scanning every repo.
  - Increasingly required for regulatory compliance (e.g., US Executive Order 14028, EU Cyber Resilience Act, FDA medical device rules).
- **Generating & Scanning an SBOM (Syft + Grype/Trivy):**

```bash
# Generate a CycloneDX SBOM from a container image using Syft
syft myorg/api:1.4.2 -o cyclonedx-json=sbom.cdx.json

# Vulnerability-scan the SBOM directly without re-pulling the image
grype sbom:./sbom.cdx.json
```

| Standard | Steward | Primary Strength | Common Formats |
| :--- | :--- | :--- | :--- |
| **SPDX** (ISO/IEC 5962) | Linux Foundation | Strong legal/license attribution and compliance metadata | JSON, Tag-Value, RDF, YAML |
| **CycloneDX** | OWASP | Security-first design: native VEX, vulnerability, services, and ML-BOM support | JSON, XML, Protobuf |

---

### Q10. What is software supply-chain security (SLSA, Cosign image signing, provenance)?

**Difficulty:** Advanced | **Answer:** **Software supply-chain security** protects every step from source commit to production deployment against tampering, compromised dependencies, or rogue CI runners—combining **SLSA** (Supply-chain Levels for Software Artifacts) provenance attestations with cryptographic signing tools like **Sigstore Cosign**.

- **Key Concepts:**
  1. **SLSA Framework (Levels 1–3+):**
     - **SLSA Build L1:** Provenance exists describing how the artifact was built.
     - **SLSA Build L2:** Hosted build platform generates **signed provenance** (tamper-resistant metadata linking image digest to exact Git repo, commit SHA, and workflow).
     - **SLSA Build L3:** Hardened, isolated, ephemeral build environment that prevents user build scripts from forging or modifying provenance keys.
  2. **Cryptographic Signing with Sigstore Cosign:**
     - Supports **keyless signing** using short-lived X.509 certificates issued by Fulcio via CI OIDC identity (e.g., GitHub Actions OIDC token) and recorded in the immutable Rekor transparency log.
  3. **Admission Enforcement:** Kubernetes policy engines (Kyverno or OPA Gatekeeper) reject any pod whose container image lacks a valid signature and provenance attestation.

```bash
# Keyless sign an OCI image digest with Cosign inside CI (OIDC)
cosign sign --yes ghcr.io/myorg/api@sha256:9f86d081884c7d659a2feaa0c55ad015...

# Attach a signed SBOM or SLSA provenance attestation
cosign attest --predicate sbom.cdx.json --type cyclonedx \
  ghcr.io/myorg/api@sha256:9f86d081884c7d659a2feaa0c55ad015...

# Verify signature against expected GitHub Actions OIDC identity
cosign verify ghcr.io/myorg/api@sha256:9f86d081884c7d659a2feaa0c55ad015... \
  --certificate-identity="https://github.com/myorg/api/.github/workflows/release.yml@refs/heads/main" \
  --certificate-oidc-issuer="https://token.actions.githubusercontent.com"
```

---

### Q11. What is Microsoft Defender for DevOps (and cloud-native DevSecOps posture tools)?

**Difficulty:** Intermediate | **Answer:** **Microsoft Defender for DevOps** (part of Microsoft Defender for Cloud) is a Cloud Security Posture Management (CSPM) capability that aggregates security findings across multi-pipeline platforms—GitHub, Azure DevOps, and GitLab—correlating repository vulnerabilities, exposed secrets, and IaC misconfigurations directly with live cloud runtime workloads.

- **Core Capabilities of Cloud-Native DevSecOps Posture Tools:**
  1. **Unified Visibility:** Connects via OAuth/GitHub Apps across hundreds of repositories to inventory CI/CD posture, branch protection rules, and pipeline permissions in one dashboard.
  2. **Code-to-Cloud Contextualization:** Maps a vulnerable container image or IaC template in a Git repo directly to the running AKS/EKS pod, public load balancer, and IAM role in cloud production—prioritizing internet-exposed flaws first.
  3. **PR Annotations:** Posts IaC (Terraform, Bicep, ARM) and container findings directly into developer pull requests via the Microsoft Security DevOps (MSDO) CLI/action.
- **Comparable Tools Across Clouds & Platforms:**
  - **GitHub Advanced Security (GHAS):** Native CodeQL SAST, secret push protection, and Dependabot alerts.
  - **AWS Inspector + Security Hub / Wiz / Prisma Cloud / Snyk:** Unify code, CI/CD, registry, and cloud runtime posture into a single security graph.

---

### Q12. What is Compliance as Code?

**Difficulty:** Intermediate | **Answer:** **Compliance as Code (CaC)** is the practice of expressing regulatory, security, and organizational governance rules (such as CIS Benchmarks, SOC 2, PCI-DSS, or HIPAA controls) as version-controlled, machine-executable policies that automatically validate infrastructure, Kubernetes manifests, and CI/CD artifacts.

- **How Compliance as Code Works:**
  - Instead of manual auditor spreadsheets or wiki checklists, rules are written in declarative policy languages like **Rego** (OPA / Conftest / Gatekeeper), **Kyverno YAML**, or **Checkov/Terraform Sentinel** policies.
  - The *exact same policy* runs at three enforcement points: PR checks (shift-left), admission control (deploy-time), and continuous cloud posture audits (runtime).
- **Example OPA / Rego Policy (Require Non-Root Containers & Block `latest` Tags):**

```rego
package kubernetes.admission

deny[msg] {
  input.kind == "Deployment"
  container := input.spec.template.spec.containers[_]
  endswith(container.image, ":latest")
  msg := sprintf("Image '%s' must use an immutable version or digest, not :latest", [container.image])
}

deny[msg] {
  input.kind == "Deployment"
  not input.spec.template.spec.securityContext.runAsNonRoot == true
  msg := "Deployments must set spec.template.spec.securityContext.runAsNonRoot: true"
}
```

- **Key Benefits:**
  - **Auditability:** Every policy change has a Git commit history, PR review, and automated unit tests (`opa test`).
  - **Continuous Evidence:** Every CI run and cluster admission log produces timestamped compliance proof for auditors.

---

### Q13. How do security gates work inside CI/CD pipelines?

**Difficulty:** Intermediate | **Answer:** **CI/CD security gates** are automated policy checkpoints integrated into build and release pipelines that evaluate outputs from SAST, SCA, secret scanning, IaC checks, and container/DAST scanners—blocking merges or deployments when findings violate defined severity or compliance thresholds.

- **Design Principles for Effective Security Gates:**
  1. **Fast Checks on PRs, Deep Checks Async:** Run secret scanning, diff-based SAST, and IaC checks on every PR (<2–3 minutes); run full DAST or heavy image scans on merge/staging builds to avoid developer friction.
  2. **Audit Mode Before Enforce Mode:** Roll out new scanners in warning-only mode first to tune false positives before enabling hard build failures (`--exit-code 1`).
  3. **Standardized Reporting (SARIF):** Export findings in **SARIF** (Static Analysis Results Interchange Format) so results render inline on PR diffs in GitHub/Azure DevOps/GitLab.
  4. **Explicit Break-Glass Governance:** Provide a documented, time-bound, auditable exception path (approved by security/lead) for emergency hotfixes.

```yaml
# Example GitHub Actions DevSecOps Pipeline with Security Gates
name: devsecops-ci
on: [pull_request, push]

jobs:
  security-gates:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Secret Scan (Gitleaks)
        uses: gitleaks/gitleaks-action@v2

      - name: SAST Scan (Semgrep)
        run: semgrep scan --config auto --error .

      - name: Build & Container Scan (Trivy)
        run: |
          docker build -t app:${{ github.sha }} .
          trivy image --severity CRITICAL,HIGH --ignore-unfixed --exit-code 1 app:${{ github.sha }}
```
