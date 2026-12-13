# AZ-900 Domain 3: Managing & Deploying Azure Resources (Portal, CLI, Arc, ARM, Bicep)

> **Certification Classification:** **Exam AZ-900: Microsoft Azure Fundamentals** — **Domain 3: Describe Azure management and governance (30–35%)**, *Describe features and tools for managing and deploying Azure resources*.

---

## 1. Tools for Interacting with Azure

Every request — whether clicked in the Portal or run in code — flows through **Azure Resource Manager (ARM)**, so capabilities stay consistent across every tool:

| Tool | What It Is in Simple Words | Best When You Want... |
|---|---|---|
| **Azure Portal** | Unified web GUI console (`portal.azure.com`) running across every datacenter for resiliency & zero-downtime updates | Visual management, building custom dashboards, accessibility options, quick one-off exploration |
| **Azure Cloud Shell** | **Browser-based terminal** built right into Azure Portal (no local install needed; auto-authenticated to your login!) | Quick CLI/PowerShell commands from any browser with **both Bash (`az`) and PowerShell** available |
| **Azure PowerShell** | Object-oriented shell using **cmdlets** (`New-AzVM`) on Windows, macOS, Linux, or Cloud Shell | Admins already fluent in PowerShell scripting Windows/Azure automation |
| **Azure CLI** | **Bash-style command-line** (`az vm create`) on Windows, macOS, Linux, or Cloud Shell | Linux/DevOps engineers automating pipelines and cross-platform scripts |
| **Copilot in Azure** | AI assistant providing natural-language guidance, drafting scripts, and helping coordinate multi-step tasks | Faster discovery & drafting — **admins must still validate permissions, commands, and changes before production!** |

---

## 2. Azure Arc *(Managing Non-Azure & Multicloud Environments)*

**In simple words:** What if half your servers live in your office datacenter or AWS/GCP, and the rest live in Azure? **Azure Arc** projects external resources right into **Azure Resource Manager (ARM)** so you govern everything from **one single dashboard**.

- **Simple Scenario:** Keep servers on-premises + AWS + Azure, and apply the same **Azure Policy, RBAC, inventory, and monitoring** everywhere instead of juggling disconnected tools.
- **What Azure Arc Manages Outside Azure:**
  1. **Servers** (Windows & Linux)
  2. **Kubernetes clusters** (plus custom locations & cluster extensions)
  3. **Azure data services**
  4. **SQL Server**
  5. **Virtual machines**

---

## 3. Azure Resource Manager (ARM), Templates & Bicep *(Infrastructure as Code)*

### What is Azure Resource Manager (ARM)?
Think of **ARM** as the **single front door / traffic controller** of Azure. Anytime you click in the Portal, run Azure CLI, PowerShell, REST API, or SDKs, **ARM receives, authenticates, authorizes (RBAC), and forwards your request** to the underlying Azure service.

### Why ARM Benefits Your Team
- Group and deploy all solution resources together instead of one by one
- Consistently re-deploy across Dev/Test/Prod
- Enforce **RBAC** and **Tags** natively across resources
- Manage resource **dependencies** automatically

### Infrastructure as Code (IaC): ARM Templates vs Bicep
Instead of clicking buttons manually in the portal (which causes human error), **IaC** defines infrastructure in code files using **declarative syntax** (*describe WHAT end state you want, not step-by-step commands*).

| Feature | **ARM Templates (JSON)** | **Bicep** |
|---|---|---|
| **File Style** | Verbose declarative **JSON** | Clean, concise, human-friendly **Bicep** language *(compiles to ARM behind the scenes)* |
| **Key Benefits** | Declarative, repeatable, dependency orchestration & parallel creation, modular nested templates, can run Bash/PowerShell deployment scripts | Easier to read & write, **idempotent** (safe to re-run), supports current Azure resource types immediately, clean Bicep modules |
