# 11 - MCQ: Azure DevOps

> **Exam Alignment:** AZ-400 (Designing and Implementing Microsoft DevOps Solutions).

---

#### Q1. Which authentication method allows Azure Pipelines to deploy to Azure WITHOUT creating or rotating Service Principal client secrets?
- [ ] A) Personal Access Token (PAT)
- [x] B) Workload Identity Federation (OIDC)
- [ ] C) Basic Authentication
- [ ] D) SAS Token

<details><summary>Explanation</summary>**Workload Identity Federation (OIDC)** establishes a cryptographic trust between Azure DevOps and Microsoft Entra ID, issuing ephemeral JWT tokens per job with zero stored passwords or expiration outages.</details>

---

#### Q2. In Azure DevOps, which **free** User Access Level allows business stakeholders and managers to view dashboards, create work items in Azure Boards, and **approve deployment gates** without needing a paid Basic license?
- [x] A) Stakeholder
- [ ] B) Basic
- [ ] C) Basic + Test Plans
- [ ] D) Project Collection Administrator

<details><summary>Explanation</summary>The **Stakeholder** access level is completely free and unlimited per organization, permitting read/create access on Azure Boards and granting approval/rejection rights on Azure Pipelines Environment gates (while excluding Repos code access).</details>

---

#### Q3. In an Agile process template in **Azure Boards**, what is the standard top-down work item hierarchy?
- [ ] A) Feature ➔ Epic ➔ Task ➔ User Story
- [x] B) Epic ➔ Feature ➔ User Story ➔ Task / Bug
- [ ] C) Requirement ➔ Issue ➔ Sprint ➔ Epic
- [ ] D) PBI ➔ Epic ➔ Feature ➔ Bug

<details><summary>Explanation</summary>The **Agile** template organizes work top-down as **Epic ➔ Feature ➔ User Story ➔ Task / Bug** (Scrum uses *Product Backlog Item (PBI)* instead of *User Story*; Basic uses *Epic ➔ Issue ➔ Task*).</details>

---

#### Q4. How should you pass a secret variable (`DbPassword`) from an Azure Key Vault-linked Variable Group into a `bash:` step inside `azure-pipelines.yml`?
- [ ] A) Access `$DBPASSWORD` automatically — Azure Pipelines injects all secrets as environment variables
- [x] B) Explicitly map it in the step's `env:` block (`DB_PASS: $(DbPassword)`) and reference `"$DB_PASS"` in bash
- [ ] C) Hardcode it inside a YAML `parameters:` default value
- [ ] D) Echo `$(DbPassword)` to a file in `$(Build.ArtifactStagingDirectory)`

<details><summary>Explanation</summary>For security, Azure Pipelines **does not** automatically map secret variables into OS environment variables for script tasks. Explicitly binding them via the task's `env:` block safely passes them while keeping values masked (`***`) in logs and avoiding shell-injection bugs.</details>

---

#### Q5. Which Azure Pipelines Environment check guarantees that an application team CANNOT bypass corporate security scanning stages by modifying their repository's `azure-pipelines.yml`?
- [ ] A) Business Hours check
- [ ] B) Manual Approval check
- [x] C) Required Template check (paired with `extends: template:`)
- [ ] D) Exclusive Lock check

<details><summary>Explanation</summary>A **Required Template** check on a protected Environment or Service Connection rejects any pipeline run unless the YAML extends a centrally managed, locked security template repository (`extends: template:`). </details>

---

#### Q6. You need to deploy database migrations to an Azure SQL Database that has **Public Network Access Disabled** (Private Endpoint only). Which agent option will succeed?
- [ ] A) Microsoft-Hosted Agent (`vmImage: 'ubuntu-latest'`)
- [x] B) Self-Hosted Agent Pool or **Managed DevOps Pool** deployed inside the corporate VNet
- [ ] C) Enabling `system.debug: true` on a Microsoft-Hosted Agent
- [ ] D) Adding a Variable Group linked to Key Vault

<details><summary>Explanation</summary>Microsoft-Hosted Agents run on Microsoft's public internet pool and cannot route into private VNets. **Self-Hosted Agents** or **Managed DevOps Pools** deployed inside a VNet subnet reach Private Endpoints privately with zero inbound firewall ports required.</details>

---

#### Q7. What is the key difference between YAML `parameters` (`${{ parameters.x }}`) and `variables` (`$(x)`)?
- [x] A) Parameters are strongly typed and evaluated at **compile-time** (able to conditionally include/exclude stages/steps); variables are string-only and available at **runtime**
- [ ] B) Variables can only be defined in Classic UI pipelines
- [ ] C) Parameters are encrypted like Key Vault secrets while variables cannot be secret
- [ ] D) Parameters can be dynamically updated mid-job via `##vso[task.setvariable]`

<details><summary>Explanation</summary>Template `parameters` are expanded at compile-time before jobs start (enabling `${{ if ... }}` conditional stage/step generation), whereas `variables` are evaluated at runtime and can be mutated mid-run via logging commands.</details>

---

#### Q8. Which Azure Repos Branch Policy ensures that every Pull Request merged into `main` compiles cleanly and passes unit tests BEFORE merging?
- [ ] A) Check for comment resolution
- [ ] B) Limit merge types (Squash only)
- [x] C) Build Validation policy
- [ ] D) Automatically included reviewers

<details><summary>Explanation</summary>**Build Validation** automatically triggers a designated CI pipeline on every PR update and blocks the **Complete** button until the validation pipeline passes.</details>

---

#### Q9. In **Azure Artifacts**, how do you protect CI pipelines from breaking when a public npm or PyPI package registry suffers an outage or an author deletes a package version?
- [ ] A) Disable Feed Retention Policies
- [x] B) Configure **Upstream Sources** on your private Azure Artifacts feed
- [ ] C) Switch from Project-scoped to User-scoped feeds
- [ ] D) Store `node_modules/` directly inside Azure Repos Git

<details><summary>Explanation</summary>Enabling **Upstream Sources** makes Azure Artifacts cache a permanent local copy of every public package version fetched by your team, shielding builds from external outages, unpublishing, and dependency confusion.</details>

---

#### Q10. What syntax in a Git commit message automatically links the commit to Work Item `418` in Azure Boards?
- [ ] A) `JIRA-418`
- [x] B) `AB#418` (e.g., `Fixes AB#418`)
- [ ] C) `ADO@418`
- [ ] D) `WI:418`

<details><summary>Explanation</summary>Azure DevOps recognizes `#418` inside Azure Repos (and **`AB#418`** across both Azure Repos and connected GitHub repositories) to automatically establish bidirectional traceability between Git commits/PRs and Azure Boards Work Items.</details>

---

#### Q11. Which Azure Pipelines job type unlocks **Environment Manual Approvals**, deployment history tracking, and `canary`/`rolling` deployment strategies?
- [ ] A) Standard `job:`
- [x] B) `deployment:` job targeting an `environment:`
- [ ] C) `pool: server` agentless job
- [ ] D) Matrix strategy `job:`

<details><summary>Explanation</summary>Only a **`deployment:`** job referencing an `environment:` triggers Azure Pipelines' protected Environment checks (Approvals, Branch Control, Business Hours), records deployment history, and supports `runOnce`, `rolling`, and `canary` hooks.</details>

---

#### Q12. A developer wants to publish an internal library package from CI without immediately exposing untested builds to production consumers subscribed to the same Azure Artifacts feed. What feature solves this?
- [ ] A) Creating 3 separate Azure DevOps Organizations
- [x] B) **Feed Views** (`@Local` ➔ `@Prerelease` ➔ `@Release`)
- [ ] C) Variable Groups
- [ ] D) Service Hooks

<details><summary>Explanation</summary>**Feed Views** partition versions inside a single feed by promotion quality: CI pushes to `@Local`, QA tests `@Prerelease`, and release pipelines promote verified versions to `@Release` for production consumption.</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
