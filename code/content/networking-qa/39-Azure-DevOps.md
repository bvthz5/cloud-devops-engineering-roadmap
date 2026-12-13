# Chapter 39 — Azure DevOps

---

## ⚡ Chapter 39: Core Questions & Answers

### Q1. What is Azure DevOps architecture?

**Difficulty:** Beginner | **Answer:** **Azure DevOps (ADO)** is Microsoft's integrated Application Lifecycle Management (ALM) and DevOps suite—available as cloud-hosted **Azure DevOps Services** (`dev.azure.com`) or on-premises **Azure DevOps Server**—organized around five modular services backed by **Microsoft Entra ID** identity and a unified permission/audit layer.

- **Five Core Azure DevOps Services:**
  1. **Azure Repos:** Unlimited private Git repositories (and legacy TFVC) with pull requests and branch policies.
  2. **Azure Boards:** Agile, Scrum, and CMMI work tracking (Epics, Features, User Stories, Tasks, Bugs, Kanban boards).
  3. **Azure Pipelines:** Cross-platform CI/CD engine supporting Linux, Windows, and macOS agents (Microsoft-hosted or self-hosted).
  4. **Azure Artifacts:** Private package feeds for NuGet, npm, Python (PyPI), Maven, Gradle, Cargo, and Universal Packages.
  5. **Azure Test Plans:** Manual, exploratory, and automated test-suite management.

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    Azure DevOps Organization (Entra ID)                 │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │                          ADO Project                              │  │
│  │  ┌─────────────┐  ┌─────────────┐  ┌────────────┐  ┌───────────┐  │  │
│  │  │Azure Boards │  │ Azure Repos │  │  Azure     │  │  Azure    │  │  │
│  │  │(Work Items) │◄─┤ (Git / PRs) ├─►│ Pipelines  ├─►│ Artifacts │  │  │
│  │  └─────────────┘  └─────────────┘  └─────┬──────┘  └───────────┘  │  │
│  └──────────────────────────────────────────┼────────────────────────┘  │
└─────────────────────────────────────────────┼───────────────────────────┘
                                              ▼
                       Service Connections (OIDC / WIF) ──► Azure / AWS / K8s
```

---

### Q2. How do Organizations and Projects structure work and permissions in Azure DevOps?

**Difficulty:** Beginner | **Answer:** Azure DevOps uses a two-tier hierarchy: the **Organization** is the top-level tenant boundary for billing, Microsoft Entra ID integration, shared agent pools, and extensions, while **Projects** sit inside an Organization as logical boundaries isolating repos, boards, pipelines, service connections, and team RBAC permissions.

- **Best-Practice Structuring:**
  - **One Organization per Enterprise / Business Unit:** Centralizes Entra ID SSO, security policies, billing, and shared **Agent Pools** / **Artifact Feeds**.
  - **Projects by Product or Platform Boundary:** Avoid creating hundreds of micro-projects (which fragments cross-repo visibility and work tracking); instead, keep related microservices in one Project with multiple Git repos and scoped **Team** permissions.
- **Permission & Inheritance Model:**
  - Security groups (`Project Administrators`, `Contributors`, `Readers`, `Build Administrators`) use explicit **Allow**, **Deny** (which always overrides Allow), and **Not Set** states, scoped down from Organization → Project → Repository/Branch/Pipeline folder.

---

### Q3. How do Azure Repos work?

**Difficulty:** Beginner | **Answer:** **Azure Repos** provides enterprise Git hosting with Pull Requests (PRs), inline code reviews, semantic code search, and enforced **Branch Policies** that protect critical branches (`main`, `release/*`) from direct pushes and unreviewed code.

- **Key Branch Policy Controls:**
  - **Minimum Number of Reviewers:** Requires 1–2+ approvals (optionally resetting votes when new commits are pushed).
  - **Build Validation:** Automatically triggers an Azure Pipeline PR build; the PR cannot complete until CI passes.
  - **Check for Linked Work Items:** Enforces traceability between code changes and Azure Boards tickets.
  - **Check for Comment Resolution & Merge Type:** Blocks merging if PR comments remain unresolved, and restricts merge strategies (e.g., Squash merge only).
  - **Automatically Included Reviewers:** Routes changes in sensitive paths (`/terraform/**`, `/security/**`) to platform/security code owners.

---

### Q4. How do Azure Boards manage Agile/Scrum work items and traceability?

**Difficulty:** Beginner | **Answer:** **Azure Boards** tracks planning and delivery using hierarchical **Work Items** across **Basic**, **Agile**, **Scrum**, or **CMMI** process templates, linking commits, Pull Requests, builds, and production releases end-to-end for full audit traceability.

- **Standard Work Item Hierarchy (Agile Process):**
  - **Epic** → **Feature** → **User Story** (or Bug) → **Task**
- **End-to-End Traceability (`AB#1234`):**
  - Mentioning `AB#1234` in a Git commit message or PR description automatically links the commit, PR, CI build, and CD deployment environment directly to Work Item `#1234`.
  - Auditors can inspect any production release and trace every included commit back to the approved User Story and PR reviewer.

---

### Q5. What are Azure Pipelines?

**Difficulty:** Beginner | **Answer:** **Azure Pipelines** is Azure DevOps' cloud CI/CD automation service that builds, tests, and deploys code written in any language to any cloud or on-premises target using either **Microsoft-hosted agents** or **self-hosted agents** (VMs, Docker containers, or VMSS scale-set agents).

- **Key Capabilities:**
  - **Source Agnostic:** Builds directly from Azure Repos, GitHub, GitHub Enterprise, Bitbucket, or generic Git.
  - **Multi-OS & Container Jobs:** Run steps natively on Ubuntu, Windows, or macOS, or inside custom Docker `container:` images.
  - **Agent Pools:** Group Microsoft-hosted pools (`Azure Pipelines`) or private self-hosted pools inside private VNets for accessing firewalled databases, AKS private clusters, or internal artifact servers.

---

### Q6. How are YAML pipelines (`azure-pipelines.yml` — stages, jobs, steps) structured?

**Difficulty:** Intermediate | **Answer:** Azure YAML pipelines (`azure-pipelines.yml`) follow a strict **4-level execution hierarchy**: **Pipeline → Stages → Jobs → Steps**, enabling clean separation between CI build stages and multi-environment CD deployment stages in code under Git version control.

```yaml
trigger:
  branches:
    include: ["main"]

pr:
  branches:
    include: ["main"]

pool:
  vmImage: "ubuntu-latest"

variables:
  - group: shared-app-config

stages:
  - stage: Build
    displayName: "CI: Build & Test"
    jobs:
      - job: TestAndPackage
        steps:
          - task: UsePythonVersion@0
            inputs:
              versionSpec: "3.12"
          - script: |
              pip install -r requirements.txt
              pytest --junitxml=junit/test-results.xml
            displayName: "Run unit tests"
          - task: PublishTestResults@2
            condition: succeededOrFailed()
            inputs:
              testResultsFiles: "**/test-results.xml"
          - publish: $(Build.SourcesDirectory)/dist
            artifact: drop

  - stage: DeployProd
    displayName: "CD: Deploy Production"
    dependsOn: Build
    condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/main'))
    jobs:
      - deployment: ProdRollout
        environment: "production"
        strategy:
          runOnce:
            deploy:
              steps:
                - download: current
                  artifact: drop
                - script: echo "Deploying $(Pipeline.Workspace)/drop"
```

- **Important Distinction:** Regular `job:` runs general CI tasks, while `deployment:` jobs target an Azure DevOps **Environment**, support deployment strategies (`runOnce`, `rolling`, `canary`), auto-download pipeline artifacts, and enforce Approvals & Checks.

---

### Q7. How do Build and Release (Classic vs Multi-stage YAML) pipelines compare?

**Difficulty:** Intermediate | **Answer:** **Classic Build & Release pipelines** are legacy GUI-configured workflows separated into distinct Build and Release tabs, whereas **Multi-stage YAML pipelines** define both CI and CD as version-controlled code (`azure-pipelines.yml`) inside the repository alongside the application source.

| Dimension | Classic (UI Build + Release) | Multi-Stage YAML Pipelines |
| :--- | :--- | :--- |
| **Configuration Storage** | Stored in ADO database (GUI JSON) | Versioned in Git (`azure-pipelines.yml`) with PR reviews |
| **Branching & Rollback** | Changing pipeline affects all branches | Pipeline evolves per branch; reverts cleanly with `git revert` |
| **Reusability** | Task Groups (UI-bound) | Parameterized YAML **Templates** (`extends` / `template:`) |
| **Environments & Checks** | Release stage pre/post approvals | Unified **Environments** with Approvals, Branch Control, Business Hours, Azure Monitor checks |
| **Recommendation** | Legacy (disabled by default on new orgs) | **Microsoft-recommended standard** for all new pipelines |

---

### Q8. How do Variable Groups and Key Vault integration work?

**Difficulty:** Intermediate | **Answer:** **Variable Groups** (defined under *Pipelines → Library*) store shared configuration values and secrets across multiple pipelines, and can **link directly to an Azure Key Vault** so pipelines fetch secrets dynamically at runtime without duplicating values inside Azure DevOps.

- **How Key Vault-Linked Variable Groups Work:**
  1. Create an Azure Service Connection with `Get` and `List` secret permissions (or **Key Vault Secrets User** RBAC role) on the target Key Vault.
  2. In Azure DevOps **Library → Variable Groups**, enable *"Link secrets from an Azure key vault as variables"* and select the specific secrets to expose.
  3. Reference the group in YAML (`- group: prod-kv-secrets`). At runtime, Azure Pipelines authenticates to Key Vault, fetches the latest secret values, automatically masks them in logs (`***`), and injects them only when explicitly mapped into task/script `env:` variables.

```yaml
variables:
  - group: prod-kv-secrets   # Linked to Azure Key Vault

steps:
  - script: ./deploy.sh
    env:
      # Secret variables are NOT auto-mapped to process env; map explicitly:
      DB_CONNECTION_STRING: $(DbConnectionString)
```

---

### Q9. What are Service Connections in Azure DevOps (including Workload Identity Federation)?

**Difficulty:** Intermediate | **Answer:** **Service Connections** are secure, reusable authentication objects in Azure DevOps that allow pipelines to connect to external platforms—such as Azure Resource Manager (ARM), ACR, Kubernetes, AWS, Docker Hub, or SonarQube—without embedding credentials inside pipeline YAML.

- **Workload Identity Federation (WIF) vs. Legacy Service Principal Secrets:**
  - **Legacy ARM Service Connection:** Stored a client secret inside ADO that expired every 1–2 years and caused sudden pipeline outages when forgotten.
  - **Workload Identity Federation (Recommended):** Uses **OIDC** between Azure DevOps and Microsoft Entra ID. ADO issues a short-lived signed OIDC token, Entra ID verifies the federated identity credential on the Managed Identity / App Registration, and grants an ephemeral access token—**zero secrets stored, zero rotation required**.
- **Security Controls on Service Connections:**
  - Restrict every Service Connection with **Pipeline Permissions** (only approved pipelines can use it) and **Branch Control** checks (only `refs/heads/main` can access the Production ARM connection).

---

### Q10. How does Azure Artifacts manage packages (npm, NuGet, Python, Maven, Universal)?

**Difficulty:** Intermediate | **Answer:** **Azure Artifacts** provides private, organization- or project-scoped **package feeds** that host and distribute **NuGet, npm, Python (PyPI), Maven/Gradle, Cargo, and Universal Packages**, supporting **Upstream Sources** to safely cache public packages from npmjs.org, PyPI, and NuGet.org.

- **Key Features for Enterprise Engineering:**
  - **Upstream Sources:** Developers point `npm` or `pip` solely to the private Azure Artifacts feed; when a public package is requested, the feed fetches and caches a permanent copy—protecting builds from upstream deletions (`left-pad` incident) or public registry outages.
  - **Feed Views (`@Local`, `@Prerelease`, `@Release`):** Promote vetted packages across views without republishing binaries, guaranteeing immutable package versions.
  - **Pipeline Authentication:** Dedicated tasks (`NuGetAuthenticate@1`, `npmAuthenticate@0`, `TwineAuthenticate@1`, `PipAuthenticate@1`) inject short-lived `$(System.AccessToken)` credentials seamlessly.

---

### Q11. How do Environments, deployment strategies, and manual Approvals/Checks work?

**Difficulty:** Intermediate | **Answer:** An Azure Pipelines **Environment** represents a logical deployment target (e.g., `dev`, `staging`, `production`) that records full **deployment history** (commits, work items, Kubernetes resource status) and enforces **Approvals and Checks** before any `deployment` job is allowed to start.

- **Built-in Deployment Strategies inside `deployment:` Jobs:**
  - **`runOnce`:** Executes deployment steps once (standard for Terraform, PaaS, or Helm).
  - **`rolling`:** Deploys incrementally across VM resource batches (`maxParallel: 2`).
  - **`canary`:** Deploys to initial percentages (`increments: [10, 50]`), validates health, and promotes to 100%.
- **Available Approvals & Checks on Environments:**
  - **Approvals:** Pause pipeline for designated human/group sign-off (with optional timeout and "prevent creator from approving own run").
  - **Branch Control:** Verify the pipeline runs from allowed branches (`refs/heads/main`).
  - **Exclusive Lock:** Allow only one deployment to an environment at a time (sequential or cancel-previous).
  - **Business Hours / Invoke Azure Function / Query Azure Monitor Alerts:** Automated programmatic gates blocking rollout if active Sev-1/Sev-2 alerts exist.

---

### Q12. What are Azure DevOps security best practices?

**Difficulty:** Advanced | **Answer:** Securing Azure DevOps requires enforcing **identity & branch governance**, **secretless OIDC/WIF connections**, **least-privilege pipeline token scoping**, **protected YAML `extends` templates**, and **private self-hosted networking**.

- **Top Security Hardening Checklist:**
  1. **Use Workload Identity Federation (OIDC) & Managed Identities:** Eliminate client secrets on Azure Service Connections and link secrets via Azure Key Vault rather than plain pipeline variables.
  2. **Require `extends` Templates for Production:** Enforce **Required Template** checks on Production Environments and Service Connections so pipelines *must* wrap a security-team-owned template (preventing developers from editing YAML to skip SAST/approvals).
  3. **Limit `System.AccessToken` Job Authorization Scope:** Enable *"Limit job authorization scope to current project"* so compromised pipelines cannot access other projects' repos or feeds.
  4. **Strict Branch Policies & PR Controls:** Protect `main` with mandatory PRs, >= 2 reviewers, build validation, and never allow self-approval on production environment gates.
  5. **Segregate Self-Hosted Agent Pools:** Never run untrusted public/fork PR builds on self-hosted agents inside private corporate networks; use ephemeral containers/VMSS agents that reset after every job.
