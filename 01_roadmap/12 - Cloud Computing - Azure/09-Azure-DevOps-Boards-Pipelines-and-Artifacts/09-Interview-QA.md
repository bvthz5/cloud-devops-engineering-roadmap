# 09 - Interview Q&A: Azure DevOps

> **Focus:** Senior DevOps Engineer, Platform Engineer, and AZ-400 interview questions covering Azure Boards, Azure Repos, Multi-Stage YAML Pipelines, Workload Identity Federation, Agent Pools, Environments, and Azure Artifacts.

---

### Q1: How do Service Connections authenticate to Azure securely without client secrets?
**Answer:** Using **Workload Identity Federation (WIF)** powered by **OpenID Connect (OIDC)**.
Instead of storing a long-lived Service Principal client secret in Azure DevOps (which expires and can be stolen), the pipeline agent requests a short-lived, cryptographically signed **OIDC JWT token** from Azure DevOps (`https://vstoken.dev.azure.com/<org-id>`). It exchanges that JWT directly with **Microsoft Entra ID**, which verifies the issuer, audience (`api://AzureADTokenExchange`), and subject (`sc://<org>/<project>/<connection-name>`) against a configured **Federated Credential** on an App Registration or User-Assigned Managed Identity, returning an ephemeral Azure Resource Manager access token.
- **Benefits:** Zero secrets stored, zero rotation outages, strict per-service-connection identity scoping.

---

### Q2: Explain the 4-tier structural hierarchy of an Azure Pipelines YAML file (`Stages` ➔ `Jobs` ➔ `Steps` ➔ `Tasks/Scripts`).
**Answer:**
1. **Stage:** Major logical boundary in the pipeline (e.g., `Build`, `SecurityScan`, `DeployStaging`, `DeployProd`). Stages run sequentially by default (or in parallel via `dependsOn: []`) and support Environment approval gates.
2. **Job:** Unit of execution assigned to a **single agent** (`pool:`). Multiple jobs in a stage run in **parallel** across separate agents (e.g., `UnitTests_Linux` and `UnitTests_Windows`), or can be **Deployment Jobs** (`deployment:`) targeting an Environment with `runOnce`, `rolling`, or `canary` strategies.
3. **Step:** Sequential execution unit running on the same agent workspace inside a job.
4. **Task / Script:** Atomic action within a step—either a pre-packaged marketplace task (`AzureCLI@2`, `Docker@2`, `PublishTestResults@2`) or inline shell (`bash:`, `pwsh:`, `script:`).

---

### Q3: What is the difference between a regular `job:` and a `deployment:` job in Azure Pipelines YAML?
**Answer:** A **`deployment:`** job is a specialized job type designed for releasing workloads into an **Azure Pipelines Environment** (e.g., `staging`, `production`). Compared to a regular `job:`, a `deployment:` job unlocks:
1. **Environment Approvals & Checks:** Manual approvals, Branch Control, Business Hours, Azure Monitor health gates, and Required Templates.
2. **Deployment History & Traceability:** Records exactly which commits, work items (`AB#ID`), and pipeline runs are currently deployed to each environment.
3. **Release Strategies:** Supports `runOnce`, `rolling` (for VM resources), and `canary` (staged traffic percentage rollout) with lifecycle hooks (`preDeploy`, `deploy`, `routeTraffic`, `postRouteTraffic`, `on: failure` / `on: success`).
4. **Automatic Artifact Download:** Automatically downloads published pipeline artifacts (`download: current`) into `$(Pipeline.Workspace)`.

---

### Q4: How do `extends` YAML Templates enforce enterprise security compliance across 100+ repositories?
**Answer:** With standard `template:` includes, a developer could simply delete the Trivy security scan step from their repo's `azure-pipelines.yml` and deploy vulnerable code.
By using **`extends` Templates** combined with a **Required Template Check** on the Production Environment / Service Connection:
1. The Security/Platform team hosts a locked central repository (`platform-pipeline-templates`) containing `golden-deploy-template.yml` with mandatory SAST, Trivy, and signing stages.
2. Application teams' `azure-pipelines.yml` MUST start with `extends: template: golden-deploy-template.yml@platform-templates` and only pass safe typed `parameters:`.
3. The Production Environment's **Required Template Check** refuses to run any deployment that did not extend that exact verified template repository and git ref!

---

### Q5: How do `parameters` differ from `variables` in Azure Pipelines YAML?
**Answer:**
- **Parameters (`${{ parameters.env }}`):** Strictly **compile-time** typed inputs (`string`, `boolean`, `number`, `object`, `stepList`) evaluated **before** the pipeline runs. They can conditionally add or remove entire stages, jobs, or steps (`${{ if eq(parameters.deployProd, true) }}:`) and allow users to pick dropdown values when manually triggering a run. Cannot be modified during runtime.
- **Variables (`$(myVar)` / `$[variables.myVar]`):** **Runtime** key-value strings (from YAML, Variable Groups, Key Vault, or dynamically set mid-job via `##vso[task.setvariable variable=imageTag;isOutput=true]v1.2`). Used inside scripts, task inputs, and runtime `condition:` expressions.

---

### Q6: Compare Microsoft-Hosted Agents vs. Self-Hosted Agents vs. Managed DevOps Pools.
**Answer:**
- **Microsoft-Hosted Agents:** Fresh ephemeral VM per job managed by Microsoft (`ubuntu-latest`, `windows-latest`, `macos-latest`). Zero OS maintenance, 10GB disk, 60-min timeout (private repos), public internet IPs only.
- **Self-Hosted Agents:** Customer-managed VMs/containers/VMSS inside your own VNet. Access to Private Endpoints (Private AKS/SQL/ACR), custom hardware/GPUs, persistent package caches, unlimited timeout—requires OS patching and scaling setup.
- **Managed DevOps Pools (Azure):** The modern successor to Azure VMSS Agent Pools—fully Microsoft-managed VM lifecycle and automatic scale-to-zero **inside your own Azure VNet subnet**, giving you private network access with near-zero operational overhead.

---

### Q7: How does Azure Boards integrate end-to-end with Azure Repos and Azure Pipelines?
**Answer:**
1. Work is organized in **Epics ➔ Features ➔ User Stories ➔ Tasks/Bugs** across Area Paths (teams) and Iteration Paths (Sprints).
2. Developers create branches directly from a User Story or reference `AB#<id>` in commit messages and PR titles.
3. **Branch Policies** enforce *Check for linked work items* so no PR merges without a tracked requirement.
4. When the Multi-Stage Pipeline deploys to an Environment, Azure DevOps updates the Work Item's **Deployment** panel automatically—showing stakeholders whether User Story `#418` is in `Dev`, `Staging`, or `Production`.

---

### Q8: How do you protect secrets in Azure Pipelines so a malicious Pull Request cannot steal them?
**Answer:**
1. **Never make secrets available to PR builds from forks:** Keep *"Make secrets available to builds of forks"* disabled.
2. **Use Key Vault-linked Variable Groups** + **Workload Identity Service Connections** scoped to specific Environments with **Branch Control Check** (`refs/heads/main` only) so feature/PR branches can never reach deployment stages.
3. **Explicitly map secrets via `env:`** in bash/PowerShell tasks rather than inline `$(Secret)` interpolation, and enable **GitHub Advanced Security for Azure DevOps (GHAzDO)** Secret Scanning push protection to block accidental key commits before they enter Git history.

---

### Q9: What are Upstream Sources and Feed Views in Azure Artifacts, and why do enterprises use them?
**Answer:**
- **Upstream Sources:** Allows your private Azure Artifacts feed to proxy and **permanently cache** packages from public registries (`npmjs`, `PyPI`, `NuGet.org`, `Maven Central`) or other internal feeds. This protects CI builds against public registry outages, deleted packages ("left-pad" incidents), and dependency confusion attacks.
- **Feed Views (`@Local`, `@Prerelease`, `@Release`):** Immutable quality-gate subsets of a single feed. CI builds publish every snapshot to `@Local`; QA promotes tested versions to `@Prerelease`; release pipelines promote production-vetted packages to `@Release`, allowing downstream consumers to subscribe strictly to verified versions without creating separate feeds.

---

### Q10: When would you choose Azure DevOps vs. GitHub (GitHub Actions + Issues/Projects)?
**Answer:**
- **Choose Azure DevOps when:** The organization relies heavily on structured enterprise Agile/Scrum/CMMI project management (**Azure Boards** with Sprint capacity, Burndown, WIQL Queries, Delivery Plans), formal manual/exploratory QA (**Azure Test Plans**), deep multi-stage release Environment gates & classic enterprise governance, or already has heavy Entra ID/VS Enterprise investments.
- **Choose GitHub Enterprise + GitHub Actions when:** Teams prioritize open-source ecosystem velocity, massive community Actions marketplace, native **GitHub Copilot** & **Advanced Security (Dependabot/CodeQL)**, or inner-source developer workflows.
- **Hybrid Pattern (Very Common):** Many enterprises use **Azure Boards** for portfolio/sprint management linked via the official GitHub app to **GitHub Repos + GitHub Actions** (or **GitHub Repos + Azure Pipelines**).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
