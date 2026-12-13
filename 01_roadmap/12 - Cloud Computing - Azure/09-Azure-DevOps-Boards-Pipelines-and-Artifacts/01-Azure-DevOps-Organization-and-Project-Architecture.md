# 01 - Azure DevOps: Organization, Project Architecture & SDLC Governance

> **Focus:** Enterprise structure of Azure DevOps (ADO). Deep dive into Organizations, Projects, Process Templates (Agile, Scrum, Basic, CMMI), Microsoft Entra ID tenant binding, Service boundaries, and cross-project governance.

---

## 🏛️ 1. What, Why, and History of Azure DevOps

### What is Azure DevOps?
Azure DevOps is Microsoft's enterprise Software Development Lifecycle (SDLC) platform, providing an integrated suite of five core cloud services:
1. **Azure Boards:** Agile planning, Kanban boards, sprint backlogs, and issue tracking.
2. **Azure Repos:** Private Git repositories with branch policies, pull request code reviews, and semantic search.
3. **Azure Pipelines:** Cloud-native CI/CD supporting multi-stage YAML pipelines across Linux, macOS, and Windows.
4. **Azure Test Plans:** Manual, exploratory, and automated end-to-end quality assurance testing.
5. **Azure Artifacts:** Universal package management for NuGet, npm, Maven, Python PyPI, and Universal Packages.

### Why do Enterprises Choose Azure DevOps?
1. **Native Entra ID Identity & RBAC:** Single sign-on (SSO), Conditional Access policies, and fine-grained security groups inherited from corporate directories.
2. **End-to-End Traceability:** Work items link directly to Git commits, pull requests, CI builds, release deployments, and production bugs.
3. **Platform Agnostic:** Builds and deploys any language (Java, Python, .NET, Go, Node.js) to any target (Azure, AWS, GCP, on-premises Kubernetes, mobile app stores).

### 📜 History & Evolution:
- **2005:** Microsoft releases **Team Foundation Server (TFS)** as an on-premises enterprise version control and project tracking suite.
- **2013:** Cloud version launches under the name **Visual Studio Online (VSO)**.
- **2015:** Rebranded to **Visual Studio Team Services (VSTS)**, introducing browser-based build systems and Git support.
- **2018:** Completely overhauled and rebranded as **Azure DevOps**, introducing modern YAML multi-stage pipelines and decoupled standalone service offerings.

---

## 🏗️ 2. The 3-Tier Azure DevOps Hierarchy

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                              AZURE DEVOPS RESOURCE HIERARCHY                           │
│                                                                                        │
│   TIER 1: MICROSOFT ENTRA ID TENANT (Identity & Authentication Boundary)               │
│   (contoso.onmicrosoft.com)                                                            │
│                               │                                                        │
│                               ▼                                                        │
│   TIER 2: AZURE DEVOPS ORGANIZATION (Billing & Governance Boundary)                    │
│   (dev.azure.com/contoso-enterprise)                                                   │
│   • Global User Licensing (Basic vs. Stakeholder vs. Visual Studio Enterprise)         │
│   • Global Extension Marketplace, Organization-Level Agent Pools & Permissions         │
│                               │                                                        │
│                               ▼                                                        │
│   TIER 3: PROJECTS (Operational Collaboration Boundary)                                │
│   ┌───────────────────────────────────┬───────────────────────────────────┐            │
│   │ Project: Core-Banking-Platform    │ Project: Mobile-Banking-App       │            │
│   │ Process: Scrum                    │ Process: Agile                    │            │
│   │ • Private Git Repositories        │ • Private Git Repositories        │            │
│   │ • YAML CI/CD Pipelines            │ • YAML CI/CD Pipelines            │            │
│   │ • Service Connections to Azure    │ • Service Connections to Azure    │            │
│   │ • Package Feeds & Test Plans      │ • Package Feeds & Test Plans      │            │
│   └───────────────────────────────────┴───────────────────────────────────┘            │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 📋 3. Process Templates: Scrum vs. Agile vs. Basic vs. CMMI

When creating an Azure DevOps Project, you must choose an immutable work item process template:

| Process Template | Core Work Item Hierarchy | Best Suited For | Estimation Metric |
| :--- | :--- | :--- | :--- |
| **Basic** | Epic ➔ Issue ➔ Task | Simple projects, small teams wanting zero overhead | None (Checklist) |
| **Agile** | Epic ➔ Feature ➔ User Story ➔ Task / Bug | Standard modern software engineering teams | Story Points (Effort) |
| **Scrum** | Epic ➔ Feature ➔ Product Backlog Item (PBI) ➔ Task / Bug | Strict Scrum teams practicing 2-week sprint cadences | Story Points / Remaining Work |
| **CMMI** | Epic ➔ Feature ➔ Requirement ➔ Task / Bug / Change Request | Heavily regulated defense, aerospace, and banking orgs | Hours & Rigorous Change Audit |

---

## 🖱️ 4. Step-by-Step Azure DevOps Portal Foundation Setup (`dev.azure.com`)

Setting up an enterprise-grade Azure DevOps foundation starts in the web portal at **`https://dev.azure.com`**. Follow this complete end-to-end blueprint covering all five core services:

### Step 1: Create Organization & Connect Microsoft Entra ID
1. Navigate to **`https://dev.azure.com`** and sign in with your corporate Entra ID account (avoid personal MSA accounts for business workloads).
2. Click **+ New organization** ➔ Enter a globally unique Organization Name (e.g., `contoso-platform`) ➔ Select your **Geography/Region** (e.g., *Central US* or *West Europe* — impacts data residency for Repos/Boards/Artifacts).
3. Bind to your corporate directory: **Organization Settings** (bottom-left) ➔ **General ➔ Microsoft Entra** ➔ Click **Connect directory** ➔ Select your corporate Microsoft Entra ID tenant.
4. Configure **Billing & Licensing**: **Organization Settings ➔ General ➔ Billing** ➔ Click **Set up billing** ➔ Link an Azure Subscription (enables paid Basic seats, MS-Hosted Parallel Jobs, and Artifacts storage beyond 2 GiB free tier).

#### User Access Levels (Licensing Matrix)
| Access Level | Cost | Azure Boards | Azure Repos | Azure Pipelines | Azure Artifacts | Azure Test Plans |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Stakeholder** | **Free (Unlimited)** | View & create work items, dashboards | No | View releases / **Approve gates** | No | No |
| **Basic** | First 5 free, then ~$6/user/mo | Full Agile/Kanban/Sprints | Full Git & PRs | Full YAML authoring & runs | Full Feeds | Run basic tests |
| **Basic + Test Plans** | ~$52/user/mo | Full | Full | Full | Full | **Full manual, exploratory & UAT suites** |
| **Visual Studio Subscriber** | Included with VS license | Full | Full | Full | Full | Full (VS Enterprise) |

### Step 2: Create Project & Configure Security Boundaries
1. Click **+ New project** (top-right).
2. **Project Name:** `Payments-Modernization` | **Visibility:** `Private` (enterprise standard).
3. Expand **Advanced**:
   - **Version Control:** `Git` *(never select legacy TFVC for new projects)*.
   - **Work item process:** `Agile` (or `Scrum` for strict Scrum teams).
4. Open **Project Settings ➔ Permissions** and verify standard groups: *Project Administrators*, *Contributors* (developers), *Build Administrators*, and *Readers*. Map **Entra ID Security Groups** into these ADO groups instead of adding individual users.

---

## 📌 5. Configuring Azure Boards (Agile Planning, Sprints, Kanban & Queries)

**Azure Boards** is the work-tracking backbone connecting business goals to production deployments.

### 1. Work Item Hierarchy (Agile Process)
```text
[Epic] "Cloud-Native Checkout Platform Q3"                 (Strategic Initiative / Multi-Quarter)
  └── [Feature] "Containerized Payments API"               (Shippable Capability / Multi-Sprint)
        ├── [User Story] "As a customer, pay via Stripe"   (Sprint-sized deliverable, estimated in Story Points)
        │     ├── [Task] "Create Dockerfile & Helm chart"  (Hourly engineering sub-task)
        │     ├── [Task] "Write unit & integration tests"
        │     └── [Bug]  "Fix 502 retry timeout on webhook"
        └── [User Story] "Zero-downtime staging swap"
```

### 2. Step-by-Step Azure Boards Portal Configuration
1. **Define Area Paths & Iteration Paths (Sprints):**
   - Go to **Project Settings ➔ Boards ➔ Project configuration**.
   - **Iterations:** Create 2-week Sprint cadences (`Sprint 1`, `Sprint 2`, `Sprint 3`) with explicit Start/End dates.
   - **Areas:** Partition backlogs by microservice/team (e.g., `Payments\API`, `Payments\Frontend`, `Payments\Platform-Infra`).
2. **Configure Team Boards & Kanban WIP Limits:**
   - Go to **Boards ➔ Boards** ➔ Gear icon (**Board settings**) ➔ **Columns**: Define workflow columns (`New` ➔ `Active` ➔ `In Code Review` ➔ `QA Validation` ➔ `Resolved` ➔ `Closed`), set **WIP (Work In Progress) Limits** (e.g., max `5` in `Active`), and enable **Split Columns** (*Doing* / *Done*).
   - Add **Swimlanes** (e.g., `Expedite / P1 Incident` lane at top) and **Card Styles** (highlight blocked items in red).
3. **Run Sprint Planning & Capacity:**
   - Go to **Boards ➔ Sprints** ➔ Select active Sprint ➔ **Capacity** tab: enter each engineer's daily hours and days off.
   - Monitor the **Sprint Burndown Chart** (top-right Analytics) and **Velocity** widget on **Overview ➔ Dashboards**.
4. **Build Saved Queries (WIQL):**
   - Go to **Boards ➔ Queries ➔ + New query**: Filter e.g. `Work Item Type = Bug` AND `State <> Closed` AND `Priority = 1`. Save under **Shared Queries** to power executive dashboards and SLA alerts.
5. **Enforce End-to-End Traceability (`AB#ID`):**
   - From any User Story, click **Development ➔ Create a branch** — or include `Fixes AB#42` in any Git commit message or PR description. Azure DevOps automatically links Commit ➔ PR ➔ CI Build ➔ Production Release back to the Board card!

---

## 🔧 6. Portal Setup Checklist for Repos, Pipelines, Test Plans & Artifacts

| Azure DevOps Service | Exact Portal Click Path | Mandatory Production Configuration |
| :--- | :--- | :--- |
| **Azure Repos** | **Repos ➔ Branches ➔ `main` ➔ `⋮` ➔ Branch policies** | Require ≥2 reviewers, Check for linked work items (`AB#`), Check for comment resolution, and add a **Build Validation** YAML pipeline. |
| **Azure Pipelines (Service Connections)** | **Project Settings ➔ Pipelines ➔ Service connections ➔ + New ➔ Azure Resource Manager** | Choose **Workload Identity federation (automatic)** (passwordless OIDC — zero expiring secrets!). Scope strictly to target Subscription or Resource Group. |
| **Azure Pipelines (Variable Groups)** | **Pipelines ➔ Library ➔ + Variable group** | Toggle **Link secrets from an Azure key vault as variables**, pick your OIDC Service Connection & Key Vault, and select allowed secret names. |
| **Azure Pipelines (Environments & Gates)** | **Pipelines ➔ Environments ➔ + New environment (`production`) ➔ `⋮` ➔ Approvals and checks** | Add **Approvals** (Release Managers / Team Leads) + **Branch control** (`refs/heads/main` only) + **Business hours** check so unauthorized branches can never deploy to prod. |
| **Azure Test Plans** | **Test Plans ➔ + New Test Plan** | Create **Requirement-based Suites** linked directly to User Stories from Azure Boards, execute manual/exploratory tests via **Test & Feedback** browser extension, and publish automated CI JUnit/xUnit results via `PublishTestResults@2`. |
| **Azure Artifacts** | **Artifacts ➔ + Create Feed** | Choose **Project** or **Organization** scope, enable **Include packages from common public sources** (Upstream caching for npm/PyPI/NuGet/Maven), and set Retention Policies (e.g., keep 20 versions per package). |

---

## 💻 7. Practical CLI: Managing Azure DevOps with `az devops`

```bash
# 1. Install the Azure DevOps CLI extension
az extension add --name azure-devops

# 2. Configure default organization and login
az devops configure --defaults organization=https://dev.azure.com/contoso-cloud

# 3. Create a new private enterprise project using Agile process
az devops project create \
  --name "Payments-Modernization" \
  --description "Cloud-native microservices payments platform on AKS" \
  --process "Agile" \
  --visibility private

# 4. List projects and their current states
az devops project list --output table
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (08-Azure-App-Services-and-Azure-Functions-Serverless)](../08-Azure-App-Services-and-Azure-Functions-Serverless/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Azure Repos and Branch Policies →](./02-Azure-Repos-and-Branch-Policies.md) |
