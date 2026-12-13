# Chapter 37 — CI/CD and Pipeline Engineering

---

## ⚡ Chapter 37: Core Questions & Answers

### Q1. What is CI/CD?

**Difficulty:** Beginner | **Answer:** **CI/CD** stands for **Continuous Integration** and **Continuous Delivery / Continuous Deployment**—a set of software engineering practices and automated pipelines that continuously build, test, package, and safely release code changes from version control to production.

- **Core Problems CI/CD Solves:**
  - Eliminates "integration hell" (painful, risky big-bang merges after weeks of isolated work).
  - Replaces error-prone manual deployments ("works on my machine" / SSH-and-restart) with repeatable, auditable automation.
  - Shortens feedback loops from days/weeks to minutes—catching bugs, security issues, and regressions immediately after every commit.

```text
Developer Push ──► [ CI: Build + Unit Tests + Lint/SAST ] ──► [ Artifact Registry ]
                                                                        │
                        ┌───────────────────────────────────────────────┘
                        ▼
               [ CD: Deploy Staging ──► Integration/E2E Tests ──► Deploy Production ]
```

---

### Q2. What is Continuous Integration (CI)?

**Difficulty:** Beginner | **Answer:** **Continuous Integration (CI)** is the practice where developers frequently merge code changes into a shared mainline branch (at least daily), with every commit automatically triggering a pipeline that compiles the code, runs automated tests, and performs static quality/security checks.

- **Core Principles of Effective CI:**
  1. **Trunk-Based / Short-Lived Branches:** Small, frequent pull requests reduce merge conflicts and isolate defects to small diffs.
  2. **Automated Build & Test Gate:** Every PR and mainline push must pass linting, compilation, unit tests, and static analysis before merging.
  3. **Fast Feedback (< 10 minutes):** Keep CI fast via dependency caching, parallel test execution, and incremental builds so developers don't context-switch.
  4. **Fix Broken Mainline Immediately:** If `main` breaks, restoring a green build takes top priority over new features.

---

### Q3. What is Continuous Delivery?

**Difficulty:** Beginner | **Answer:** **Continuous Delivery** extends CI by automatically packaging validated builds into release-ready artifacts and deploying them through non-production environments (Dev, QA, Staging), ensuring the software is **always in a deployable state**—with production release triggered by a **manual human approval gate**.

- **Why Teams Choose Continuous Delivery:**
  - Regulated industries (finance, healthcare) or B2B SaaS teams often require change-advisory sign-off, release notes coordination, or business-hour release windows.
  - Even with a manual approval click, the deployment mechanics themselves are 100% automated, repeatable, and tested in staging.

---

### Q4. What is Continuous Deployment and how does it differ from Continuous Delivery?

**Difficulty:** Beginner | **Answer:** **Continuous Deployment** removes the final manual approval gate of Continuous Delivery: **every commit that passes all automated pipeline gates (tests, security scans, canary checks) is automatically deployed straight to production** without human intervention.

- **Prerequisites for Safe Continuous Deployment:**
  - High test coverage and confidence across unit, integration, contract, and E2E suites.
  - **Feature Flags / Toggles** (decoupling *deployment* of code from *release* of features to users).
  - Automated **progressive delivery** (canary/blue-green) + **observability-driven auto-rollback** when error rates or latency spike.

| Dimension | Continuous Integration (CI) | Continuous Delivery (CD) | Continuous Deployment (CD) |
| :--- | :--- | :--- | :--- |
| **Scope** | Merge → Build → Unit Test → Package | CI + Deploy to Staging + Prod-ready release | CI + Auto-deploy every passing commit to Prod |
| **Production Trigger** | N/A (produces tested artifact) | **Manual approval** button/gate | **Fully automated** (no human gate) |
| **Release Cadence** | Multiple merges per day | On-demand (daily/weekly/business hours) | Dozens to hundreds of prod releases per day |
| **Key Requirement** | Fast automated tests & linting | Production-like staging & IaC | Mature observability, feature flags, auto-rollback |

---

### Q5. What is standard CI/CD pipeline architecture?

**Difficulty:** Intermediate | **Answer:** A standard **CI/CD pipeline architecture** is a **Directed Acyclic Graph (DAG)** of ordered stages—**Source → Build → Test → Security Scan → Publish Artifact → Deploy Staging → Verify → Deploy Production**—where each stage acts as a quality gate and runs inside ephemeral, reproducible runners.

```text
┌─────────┐   ┌──────────┐   ┌───────────┐   ┌────────────┐   ┌───────────┐
│  1. Git │──►│ 2. Build │──►│ 3. Test   │──►│ 4. Scan &  │──►│ 5. Publish│
│ Trigger │   │ & Cache  │   │ Unit/Lint │   │ SAST / SCA │   │ Artifact  │
└─────────┘   └──────────┘   └───────────┘   └────────────┘   └─────┬─────┘
                                                                    │
   ┌────────────────────────────────────────────────────────────────┘
   ▼
┌────────────────┐   ┌───────────────────┐   ┌──────────────┐   ┌───────────────┐
│ 6. Deploy Dev/ │──►│ 7. Integration &  │──►│ 8. Approval  │──►│ 9. Deploy Prod│
│    Staging     │   │    E2E / DAST     │   │ (if Delivery)│   │ + Smoke Check │
└────────────────┘   └───────────────────┘   └──────────────┘   └───────────────┘
```

- **Architectural Best Practices:**
  - **Fail Fast:** Run sub-minute checks (linting, formatting, unit tests) *before* slow 15-minute E2E tests or multi-arch container builds.
  - **Build Once, Deploy Everywhere:** Compile and package the artifact *once* in CI; promote that exact immutable binary/image across Dev → Staging → Prod using environment-specific runtime configuration (never rebuild per environment).
  - **Ephemeral Runners:** Execute every job in a fresh container or VM so leftover state never leaks between builds.

---

### Q6. How does build automation work in pipelines?

**Difficulty:** Intermediate | **Answer:** **Build automation** transforms raw source code into deterministic, executable deliverables (binaries, JARs, bundles, or OCI container images) inside clean pipeline runners using locked dependencies, build caches, and standardized build definitions (`Makefile`, `package-lock.json`, `Dockerfile`).

- **Core Mechanics:**
  1. **Reproducible Dependency Resolution:** Always use strict lockfile installs (`npm ci`, `pip install --require-hashes`, `go mod download`, `cargo build --locked`) rather than unpinned `install` commands.
  2. **Dependency & Layer Caching:** Cache package directories (`~/.npm`, `~/.cache/pip`, `~/.m2`) keyed by lockfile hash (e.g., `hashFiles('**/package-lock.json')`) and leverage BuildKit cache for Docker layers.
  3. **Build Metadata Injection:** Embed Git commit SHA, build timestamp, and version tag into the binary or OCI image labels (`org.opencontainers.image.revision`) for traceability.

---

### Q7. How is automated testing structured across pipeline stages (unit, integration, E2E)?

**Difficulty:** Intermediate | **Answer:** Automated testing follows the **Testing Pyramid**, placing fast, isolated **unit tests** early on every commit, **integration/contract tests** against real or containerized dependencies post-build, and slower **end-to-end (E2E) & performance tests** in staging before production rollout.

| Test Tier | Execution Stage | Dependencies | Runtime Budget | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **Static Analysis / Lint / SAST** | Pre-build / CI | None (source code only) | Seconds | Catch syntax issues, style drift, hardcoded secrets, code smells |
| **Unit Tests** | CI (every PR & push) | Mocked/stubbed external I/O | 1–3 minutes | Verify individual functions, classes, and business logic |
| **Integration & Contract Tests** | CI / Post-build | Ephemeral DB/Redis (e.g., Testcontainers) | 3–10 minutes | Verify API routes, SQL queries, schema contracts, service boundaries |
| **End-to-End (E2E) / Smoke** | Staging CD stage | Full deployed environment | 5–20 minutes | Validate critical user journeys (login, checkout) & post-deploy health |
| **Load / DAST Security** | Nightly or pre-prod gate | Isolated staging/perf env | 15–60 minutes | Catch latency bottlenecks, memory leaks, OWASP runtime flaws |

- **Handling Flaky Tests:** Quarantine flaky E2E tests immediately, track flakiness metrics, and avoid blindly re-running failing pipelines without investigating root causes (race conditions, shared test DB state, external API timeouts).

---

### Q8. How does artifact management & immutable versioning work?

**Difficulty:** Intermediate | **Answer:** **Artifact management** stores compiled packages, binaries, and container images in dedicated registries (ACR, ECR, Artifactory, Nexus, GHCR) using **immutable version identifiers**—ensuring that every environment runs the exact same byte-for-byte tested artifact and rollbacks remain deterministic.

- **Immutable Versioning Standards:**
  - **Semantic Versioning (`SemVer`):** `MAJOR.MINOR.PATCH` (e.g., `2.4.1`) for library/API releases.
  - **Commit SHA + Build Metadata:** Tagging container images with both Git SHA (`billing-api:sha-a1b2c3d`) and SemVer (`billing-api:2.4.1`), and deploying via cryptographic **digest** (`@sha256:...`).
  - **Never Deploy `:latest`:** Using mutable tags like `:latest` or `:dev` makes rollbacks impossible and causes node-to-node version drift when Kubernetes pulls a newly overwritten tag.
- **Artifact Retention & Promotion:**
  - Enforce retention policies (e.g., delete untagged/PR preview images after 14 days; keep release/prod images indefinitely).
  - Attach **SBOMs** (Software Bill of Materials) and cryptographic **attestations/signatures** to promoted artifacts.

---

### Q9. What are the main deployment strategies (recreate, rolling, blue-green, canary)?

**Difficulty:** Intermediate | **Answer:** Deployment strategies define how traffic transitions from an old application version (`v1`) to a new version (`v2`), balancing **downtime**, **infrastructure cost**, **blast radius**, and **rollback speed**.

```text
Recreate:    [v1 x100%] ──(stop all, downtime)──► [v2 x100%]
Rolling:     [v1 v1 v1 v1] ──► [v2 v1 v1 v1] ──► [v2 v2 v1 v1] ──► [v2 v2 v2 v2]
Blue-Green:  LB ──100%──► [Blue v1]   |   Warmup [Green v2] ──► Flip LB 100% to Green
Canary:      LB ──95%──► [v1]  &  5%──► [v2] ──(metrics OK)──► 25% ──► 50% ──► 100% [v2]
```

| Strategy | Downtime | Extra Infra Cost | Rollback Speed | Blast Radius | Best Use Case |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Recreate** | Yes (full outage during swap) | None | Slow (redeploy `v1`) | 100% | Non-critical dev/test, apps that cannot run two versions concurrently |
| **Rolling Update** | Zero | Minimal (1 extra pod/node burst) | Moderate (roll back pods) | Incremental | Stateless microservices (default Kubernetes Deployment strategy) |
| **Blue-Green** | Zero | 2x compute during cutover | Instant (flip LB back to Blue) | 100% at switchover | Apps needing instant rollback & pre-cutover smoke testing on Green |
| **Canary** | Zero | Low (small canary slice) | Instant (route 0% to canary) | Tiny (e.g., 1%–5% users) | High-traffic production APIs using progressive metrics-based validation |

- **Database Compatibility Note:** Zero-downtime Rolling, Blue-Green, and Canary deployments require **backward-compatible schema migrations** (the **Expand-and-Contract** pattern) so both `v1` and `v2` work cleanly against the shared database simultaneously.

---

### Q10. How do you troubleshoot failing CI/CD pipelines?

**Difficulty:** Intermediate | **Answer:** Troubleshooting failing CI/CD pipelines requires **isolating which stage failed** (code, dependencies, environment, permissions, or infra), **comparing the failure against the last green run**, and **reproducing the exact step locally or in an identical container**.

- **Systematic Triage Workflow:**
  1. **Read the First Error, Not the Last:** Downstream summary messages (`Process completed with exit code 1`) often hide the root exception 200 lines earlier in the build log.
  2. **Diff Against Last Green Build:** Check `git diff` *and* whether unpinned dependencies, base images (`:latest`), runner OS images, or expired secrets changed since the last successful run.
  3. **Classify the Failure Domain:**
     - **Build/Test Failure:** Reproduce locally using the exact container image (`docker run --rm -it ...`) or `act` for GitHub Actions.
     - **Auth / Permission / Secret Error:** Verify OIDC trust policies, expired PATs/certificates, or branch-protection restrictions blocking secrets on forked PRs.
     - **Flaky / Resource Exhaustion:** Check for `OOMKilled` (exit code `137`), disk space full on self-hosted runners, or API rate limits (Docker Hub, npm, GitHub API).
     - **Network / DNS / Registry Failure:** Verify runner egress rules, private DNS resolution, or service endpoint health.
  4. **Enable Debug Logging Safely:** Use runner debug flags (`ACTIONS_STEP_DEBUG=true` in GitHub Actions, `system.debug=true` in Azure DevOps) temporarily—never print raw secrets in logs.
