# 12 - Quick Revision: Azure DevOps Cheat Sheet

> **Rapid Review:** The 5 Azure DevOps services, Portal setup flow, Boards hierarchy, YAML Pipeline syntax, OIDC Service Connections, Agents, and Artifacts.

---

## 🏛️ 1. The 5 Core Services & Enterprise Hierarchy

```text
Entra ID Tenant ➔ Azure DevOps Organization (dev.azure.com/<org>) ➔ Projects
```

| Service | Primary Purpose | Key Production Features |
| :--- | :--- | :--- |
| **Azure Boards** | Agile Work Tracking | Epics ➔ Features ➔ User Stories ➔ Tasks/Bugs, Sprints, Kanban WIP limits, WIQL Queries, `AB#<id>` traceability |
| **Azure Repos** | Enterprise Git Hosting | Branch Policies (`main`: ≥2 reviewers, Build Validation, Linked Work Items, Squash merge), GHAzDO Secret Scanning |
| **Azure Pipelines** | Multi-Stage YAML CI/CD | Stages ➔ Jobs (`deployment:`) ➔ Steps ➔ Tasks, OIDC Service Connections, KV Variable Groups, Environment Approvals |
| **Azure Test Plans** | QA & Test Management | Requirement-based Test Suites, Exploratory Testing, Automated CI JUnit/xUnit reporting (`PublishTestResults@2`) |
| **Azure Artifacts** | Universal Package Registry | NuGet, npm, PyPI, Maven, Cargo, Universal Packages; **Upstream Caching**; **Feed Views** (`@Local` ➔ `@Release`) |

---

## 📋 2. Access Levels & Process Templates

| Access Level | Key Capability | Process Template | Work Item Hierarchy |
| :--- | :--- | :--- | :--- |
| **Stakeholder** (Free, Unlimited) | Boards + **Approve Release Gates** (No Repos) | **Basic** | Epic ➔ Issue ➔ Task |
| **Basic** (5 free, ~$6/mo) | Boards + Repos + Pipelines + Artifacts | **Agile** | Epic ➔ Feature ➔ User Story ➔ Task/Bug |
| **Basic + Test Plans** (~$52/mo) | Adds full Manual/Exploratory Test Plans | **Scrum** | Epic ➔ Feature ➔ PBI ➔ Task/Bug |
| **VS Subscriber** | Matches Visual Studio entitlement | **CMMI** | Epic ➔ Feature ➔ Requirement ➔ Change Request |

---

## ⚡ 3. YAML Pipeline Quick Syntax Reference

```yaml
trigger: [main]                 # CI trigger on push
pr: [main]                      # PR validation trigger
parameters:                     # Compile-time typed inputs: ${{ parameters.env }}
  - name: env
    type: string
    default: staging
variables:                      # Runtime strings: $(myVar)
  - group: vg-keyvault-secrets  # Linked directly to Azure Key Vault

stages:
  - stage: DeployProd
    jobs:
      - deployment: Release     # Required for Environments & Approval Gates!
        environment: production # Attach Manual Approvals + Branch Control (refs/heads/main)
        pool:
          vmImage: ubuntu-latest
        strategy:
          runOnce:
            deploy:
              steps:
                - bash: echo "Safe secret usage"
                  env:
                    API_KEY: $(SecretFromKV) # MUST map secrets via env: in scripts!
```

### Variable Expression Timing
- **`${{ expr }}`** — **Compile-time** (before pipeline starts; used for `parameters`, conditional `${{ if }}` / `${{ each }}`).
- **`$[ expr ]`** — **Runtime** (evaluated right before job/step runs; used in `condition:` and cross-job outputs `dependencies.JobA.outputs['step.var']`).
- **`$(var)`** — **Macro runtime** (substituted inside task inputs & scripts right before each step executes).

---

## 💻 4. Agents & Authentication Decision Matrix

| Need | Recommended Solution | Why? |
| :--- | :--- | :--- |
| Deploy to Azure Subscriptions securely | **Workload Identity Federation (OIDC)** Service Connection | Passwordless short-lived JWTs; zero rotating client secrets |
| Inject DB passwords / API keys | **Key Vault-linked Variable Group** + `env:` mapping | Centralized rotation, automatic `***` log masking |
| Public CI/CD builds (zero ops) | **Microsoft-Hosted Agents** (`ubuntu-latest`) | Fresh ephemeral VM per run, zero patching |
| Deploy to **Private AKS / SQL / ACR** | **Managed DevOps Pools** or **Self-Hosted VMSS Agents** | Injected into corporate VNet; outbound HTTPS 443 only |
| Enforce mandatory security scanning | **`extends` Template + Required Template Check** | Prevents app teams from deleting scan steps in YAML |
| Protect builds from npm/PyPI outages | **Azure Artifacts Upstream Sources + Feed Views** | Caches public versions & promotes `@Local` ➔ `@Release` |

---

## 🛠️ 5. Essential `az devops` CLI Commands

```bash
az extension add --name azure-devops
az devops configure --defaults organization=https://dev.azure.com/myorg project=Payments-Platform

# Create Project, Repo, Pipeline & Trigger Run
az devops project create --name "Payments-Platform" --process Agile --visibility private
az repos list -o table
az pipelines run --name "payments-ci-cd" --branch main

# Manage Azure Boards Work Items & Branch Policies
az boards work-item create --title "Enable Trivy Scan" --type "User Story"
az repos policy approver-count create --repository-id <REPO_ID> --branch main \
  --blocking true --enabled true --minimum-approver-count 2
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (10-Azure-Monitor-Log-Analytics-and-Application-Insights) →](../10-Azure-Monitor-Log-Analytics-and-Application-Insights/01-Azure-Monitor-Architecture-Metrics-and-Logs.md) |
