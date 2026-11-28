# 07 - Real-World Scenarios: Enterprise Multi-Stage Pipeline & DevSecOps

> **Focus:** Production Azure DevOps architectures illustrating end-to-end SDLC traceability from Azure Boards to AKS/App Service, zero-secret Workload Identity deployments, and private network self-hosted agent pools.

---

## 🏢 Scenario 1: Enterprise Multi-Stage DevSecOps Pipeline (Boards ➔ Repos ➔ ACR ➔ Production)

### Business Context & Constraints
A fintech enterprise with 120 engineers deploys 15 microservices to Azure App Service and AKS across `Dev`, `Staging`, and `Production` subscriptions. Compliance (SOC 2 / ISO 27001) mandates:
- Every production change must trace back to an approved **Azure Boards User Story** and a peer-reviewed Pull Request.
- Zero static client secrets or PAT tokens allowed in pipelines.
- Automated SAST, unit testing, container vulnerability scanning (blocking `CRITICAL` CVEs), and mandatory **Release Manager manual approval** before production promotion.

### End-to-End Architecture Flow
```text
[Azure Boards]               [Azure Repos]                 [Azure Pipelines — Multi-Stage YAML]
User Story AB#418 ──link──▶ PR -> main (2 Reviewers) ──▶ Stage 1: Build, Unit Test, Code Coverage & SAST
                                                            │
                                                            ▼
                                                         Stage 2: Docker Build + Trivy Scan ➔ Push to ACR
                                                            │        (Fails build if CRITICAL CVE found!)
                                                            ▼
                                                         Stage 3: Deploy Staging (OIDC WIF -> Staging Sub)
                                                            │        + Automated Smoke & Integration Tests
                                                            ▼
                                                    ╔════════════════════════════════════╗
                                                    ║ Environment Gate: 'production'     ║
                                                    ║ • Manual Approval (2 SRE Leads)    ║
                                                    ║ • Branch Control (refs/heads/main) ║
                                                    ║ • Business Hours Check             ║
                                                    ╚════════════════════════════════════╝
                                                            │
                                                            ▼
                                                         Stage 4: Deploy Prod (OIDC WIF -> Prod Sub)
                                                                  + App Service Slot Swap / AKS Canary
```

### Key Governance Controls Implemented
| Layer | Azure DevOps Mechanism | Security / Compliance Guarantee |
| :--- | :--- | :--- |
| **Work Tracking** | Azure Boards (`AB#ID`) + PR Policy *Check for linked work items* | 100% audit trail from Jira/Boards requirement to deployed Docker SHA. |
| **Source Control** | Branch Policies on `main` (≥2 reviewers, reset votes on new push, Build Validation) | Eliminates direct pushes and unreviewed code reaching `main`. |
| **Authentication** | **Workload Identity Federation (OIDC)** Service Connections per environment | Ephemeral JWT tokens; zero expiring client secrets; strict least-privilege RBAC per subscription. |
| **Secrets** | Variable Groups linked to **Azure Key Vault** + `$(Secret)` log masking | Secrets never persisted in YAML or ADO database; rotated centrally in Key Vault. |
| **Template Enforcement** | **Required Template Check** on `production` Environment (`extends: template:`) | Guarantees app teams cannot bypass security scanning stages by editing their own YAML. |

---

## 🔒 Scenario 2: Deploying to Private VNet-Isolated AKS & Azure SQL Using Scale Set Self-Hosted Agents

### Business Context & Constraints
A healthcare provider deploys workloads into a **Private AKS Cluster** and **Private Azure SQL Database** (`publicNetworkAccess: Disabled`). Microsoft-Hosted Agents (`ubuntu-latest`) fail immediately with `dial tcp: i/o timeout` because their ephemeral public IPs cannot route into the corporate VNet.

### Architecture Design
```text
Azure DevOps Cloud Control Plane (dev.azure.com)
             ▲
             │ Outbound HTTPS (TCP 443) Long-Polling ONLY (Zero inbound firewall ports!)
             │
┌────────────┴─────────────────────────────────────────────────────────────┐
│ Corporate Hub/Spoke VNet (10.50.0.0/16)                                  │
│  ┌────────────────────────────────────┐                                  │
│  │ Subnet: snet-ado-agents (/26)      │                                  │
│  │ Azure VM Scale Set (VMSS) Agent    │  Managed DevOps Pools / VMSS     │
│  │ Pool (Auto-scales 0 -> 15 Linux)   │  (Ephemeral stateless images)    │
│  └──────────────┬─────────────────────┘                                  │
│                 │ Private Routing (10.50.x.x — Zero Public Internet)     │
│                 ├──▶ Private Endpoint: AKS API Server (kubectl / helm)   │
│                 ├──▶ Private Endpoint: Azure Container Registry (ACR)    │
│                 ├──▶ Private Endpoint: Azure Key Vault                   │
│                 └──▶ Private Endpoint: Azure SQL (Flyway/Liquibase DDL)  │
└──────────────────────────────────────────────────────────────────────────┘
```

### Why Managed DevOps Pools / VMSS Beat Static Self-Hosted VMs
1. **Zero Inbound Ports:** Agents pull jobs over outbound TLS 443—no inbound NSG holes required.
2. **Clean Ephemeral State:** Each pipeline run executes on a freshly re-imaged VM, eliminating cross-build file contamination and credential residue.
3. **FinOps Scale-to-Zero:** Scales down to `0` idle instances overnight/weekends, slashing runner VM costs by **70%+**.

---

## 📦 Scenario 3: Supply-Chain Security with Azure Artifacts Upstream Caching & Feed Views

### Business Context & Constraints
A 60-developer Node.js & .NET organization suffered two incidents: (1) an npmjs outage halted all CI builds for 4 hours, and (2) a junior developer accidentally consumed a malicious typosquatted public package.

### Solution Architecture
1. **Private Organization Feed (`contoso-enterprise-feed`)** created in **Azure Artifacts** with **Upstream Sources** enabled for `npmjs` and `NuGet.org`.
2. **Cached Resilience:** Every public package downloaded once is permanently cached inside Azure Artifacts—even if public `npmjs` goes down or an author unpublishes a version, Contoso's pipelines keep building reliably.
3. **Dependency Confusion Protection:** Internal `@contoso/*` packages are published strictly to the private feed; `.npmrc` / `NuGet.config` points exclusively to the Azure Artifacts feed URL so public registries cannot hijack private package names.
4. **Feed Views Promotion (`@Local` ➔ `@Prerelease` ➔ `@Release`):** CI publishes every commit build to `@Local`; after QA & security sign-off, a release pipeline promotes validated packages to `@Release`, which production apps exclusively consume.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Azure Artifacts and Package Management](./06-Azure-Artifacts-and-Package-Management.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
