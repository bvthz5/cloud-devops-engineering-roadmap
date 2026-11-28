# 05 - Azure Management Interfaces: Portal, CLI, PowerShell & Cloud Shell

> **Focus:** Interacting with Azure Resource Manager (ARM), complete Azure Portal navigation & foundation setup (Free/PayG signup, Tenants, Subscriptions, Quotas, Cost Management, Resource Graph Explorer), Azure CLI (`az`), Azure PowerShell (`Az` module), and browser-based Azure Cloud Shell.

---

## 🖥️ 1. The 4 Azure Management Tools

Every Azure management interface is a client layer that authenticates through **Microsoft Entra ID** and sends signed HTTPS JSON requests to the **Azure Resource Manager (ARM)** REST API (`https://management.azure.com`).

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                        AZURE MANAGEMENT INTERFACES                      │
│                                                                         │
│  1. Azure Portal ──────► Web GUI at https://portal.azure.com            │
│  2. Azure CLI (`az`) ──► Cross-platform Bash/CMD/Zsh CLI (Python-based) │
│  3. Azure PowerShell ──► PowerShell `Az` module (.NET / object pipeline)│
│  4. Azure Cloud Shell ─► Browser-based pre-auth terminal (Bash & Pwsh)  │
│  5. IaC & SDKs ────────► Bicep, ARM Templates, Terraform, Python/Go SDK │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ OAuth 2.0 Bearer Token (Entra ID)
                                    │ All call the exact same REST API
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│             Azure Resource Manager (ARM) Control Plane Engine           │
│      (RBAC Check → Policy Evaluation → Resource Locks → Providers)      │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    ▼
       Microsoft.Compute | Microsoft.Network | Microsoft.Storage | ...
```

---

## 💻 2. Tool Comparison & When to Use What

| Tool | Environment | Output Model | Best Use Case | Automation Ready? |
| :--- | :--- | :--- | :--- | :---: |
| **Azure Portal** | Web Browser | Interactive UI blades | Exploring new services, visual dashboards, cost/advisor reviews, RBAC audits, one-off admin tasks. | ❌ No |
| **Azure CLI (`az`)** | Linux, macOS, Windows | JSON, TSV, YAML, Table (`--query` JMESPath) | Linux/DevOps engineers, CI/CD pipelines (GitHub Actions, GitLab, Azure DevOps), Bash automation. | ✅ **Yes** |
| **Azure PowerShell (`Az`)** | Windows, macOS, Linux | Rich .NET Objects (pipeline chaining) | Windows/Enterprise sysadmins, complex object manipulation, Azure Automation Runbooks. | ✅ **Yes** |
| **Azure Cloud Shell** | Built into Portal (`shell.azure.com`) | Bash or PowerShell | Instant pre-authenticated shell anywhere; pre-installed with `az`, `Az`, `kubectl`, `helm`, `terraform`, `bicep`, `git`. | ✅ **Yes** |
| **Azure Mobile App** | iOS / Android | Mobile UI + Cloud Shell | Incident response on the go, restarting VMs, checking Service Health alerts. | ❌ No |

---

## 🧭 3. Complete Azure Foundation Setup & Portal Walkthrough

Before deploying production infrastructure, every Cloud/DevOps engineer needs a clean Azure account foundation and fluency across the Azure Portal blades.

### Step A: Account Creation & Subscription Tiers
1. **Azure Free Account** (`azure.microsoft.com/free`):
   - Requires a Microsoft Account (MSA) or Work/School account, phone verification, and a credit/debit card (identity verification only — **no automatic upgrade** to paid until you explicitly convert).
   - Grants **\$200 USD credit for 30 days**, 12 months of popular free services (e.g., 750 hrs/month of `B1s` Linux/Windows VM, 5 GB Blob Storage, 250 GB Azure SQL), and 55+ always-free services (e.g., 1M Azure Functions executions/month, 1000 RU/s Cosmos DB free tier).
2. **Pay-As-You-Go (PayG)**:
   - Billed monthly per second/hour/GB consumed. Ideal for startups, sandboxes, and small teams.
3. **Enterprise Agreement (EA) / Microsoft Customer Agreement (MCA)**:
   - Used by enterprises for negotiated volume discounts, multiple department/enrollment subscriptions, centralized invoicing, and Azure Landing Zones.

### Step B: Navigating the Azure Portal (`https://portal.azure.com`)

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ [☰] Microsoft Azure   [🔍 Search resources, services, and docs (G+/)]      │
│                       [>_ Cloud Shell] [⚙ Directory] [🔔 Alerts] [👤 User] │
├──────────────────┬─────────────────────────────────────────────────────────┤
│  LEFT SIDEBAR    │  MAIN CONTENT BLADE (Horizontal / Stacked Navigation)   │
│  ──────────────  │                                                         │
│  + Create a res. │  Home / Subscriptions / rg-prod-core / vm-web-01        │
│  Home            │  ┌──────────────┬─────────────────────────────────────┐ │
│  Dashboard       │  │ Resource     │ Overview Blade:                     │ │
│  All services    │  │ Menu Blade:  │ • Status, Location, Subscription ID │ │
│  All resources   │  │ • Overview   │ • Tags, Public IP, Resource Group   │ │
│  Resource groups │  │ • Activity   │ • JSON View (raw ARM payload!)      │ │
│  Subscriptions   │  │ • IAM (RBAC) │ • Monitoring charts                 │ │
│  Cost Management │  │ • Locks      │ • Export Template (ARM/Bicep!)      │ │
│  Monitor         │  │ • Properties │                                     │ │
│  Advisor         │  │ • Export Tpl │                                     │ │
│  Entra ID        │  └──────────────┴─────────────────────────────────────┘ │
└──────────────────┴─────────────────────────────────────────────────────────┘
```

### Key Portal Blades Every Engineer Must Master

| Portal Blade | Keyboard / Search Path | What You Do Here |
| :--- | :--- | :--- |
| **Global Search Bar** | Press `G + /` | Jump directly to any service (`Virtual Machines`), specific resource name (`aks-prod`), Marketplace offer, or Microsoft Docs. |
| **Directories + Subscriptions** | Top-right gear icon (`⚙`) | Switch between **Microsoft Entra ID Tenants** (e.g., personal vs. client tenant) and filter which **Subscriptions** appear across the Portal. |
| **Subscriptions → Usage + Quotas** | Search `Subscriptions` → select sub → `Usage + quotas` | View regional vCPU limits (e.g., Standard DSv5 Family vCPUs in `eastus`), public IP quotas, and submit online **Quota Increase Requests** before large deployments. |
| **Cost Management + Billing** | Search `Cost Management` | Run **Cost Analysis** (group by Resource Group, Service, or Tag), create **Budgets** with email/webhook alerts at 50%/80%/100% actual & forecasted spend, and inspect **Cost Alerts**. |
| **Resource Graph Explorer** | Search `Resource Graph Explorer` | Run sub-second **KQL (Kusto Query Language)** queries across ALL subscriptions in your tenant simultaneously (far faster than looping `az` CLI calls!). |
| **Service Health** | Search `Service Health` | Track live **Service Issues** (regional outages), **Planned Maintenance**, **Health Advisories**, and configure automated Service Health Alerts. |
| **Azure Advisor** | Search `Advisor` | Automated free recommendations across the 5 Well-Architected Pillars: **Cost** (right-sizing/idle VMs), **Security**, **Reliability**, **Operational Excellence**, and **Performance**. |
| **JSON View & Export Template** | Inside any resource → `Overview` (top-right `JSON View`) or `Automation → Export template` | Inspect the exact underlying ARM Resource ID, API version, properties, and download an ARM/Bicep template to codify Portal click-ops into IaC! |

### Essential Resource Graph Explorer KQL Queries
Paste these directly into **Portal → Resource Graph Explorer** to inventory enterprise environments in milliseconds:

```kusto
// 1. Count all resources grouped by type across all accessible subscriptions
Resources
| summarize ResourceCount = count() by type
| order by ResourceCount desc

// 2. Find all unattached (orphaned) Managed Disks wasting money!
Resources
| where type == "microsoft.compute/disks"
| where properties.diskState == "Unattached"
| project name, resourceGroup, location, sku = sku.name, sizeGB = properties.diskSizeGb

// 3. Audit all VMs missing a mandatory "CostCenter" tag
Resources
| where type == "microsoft.compute/virtualmachines"
| where isnull(tags["CostCenter"])
| project name, resourceGroup, subscriptionId, location
```

---

## ☁️ 4. Azure Cloud Shell Architecture & Storage Setup

Azure Cloud Shell runs an ephemeral container (Ubuntu Linux) managed by Microsoft, accessible via the **`>_`** icon in the top bar of the Azure Portal or at `https://shell.azure.com`.

### How Cloud Shell Persistence Works
1. **Ephemeral Container (`~` container filesystem):** Wiped after 20 minutes of inactivity. Do **not** store scripts in `/tmp` or outside persistent mounts.
2. **Persistent Storage (`$HOME/clouddrive`):** On first launch, Cloud Shell prompts you to choose **No storage account required** (ephemeral session) OR **Mount storage account** (creates or attaches an Azure Storage Account + Azure File Share, e.g., 5 GB file share mounted at `/home/<user>/clouddrive`, plus an `.img` file backing `$HOME`).
3. **Pre-installed DevOps Toolchain:** `az`, `pwsh` (`Az` module), `terraform`, `bicep`, `kubectl`, `helm`, `ansible`, `git`, `jq`, `vim`, `code .` (built-in Monaco web editor!).
4. **VNet Integration (Enterprise Security):** Cloud Shell can be deployed into a private Azure VNet subnet using a Relay namespace so admins can SSH into private VMs or query private AKS clusters directly from the browser.

```bash
# Inside Azure Cloud Shell (Bash)
# 1. Verify mounted persistent File Share
df -h $HOME/clouddrive

# 2. Open the built-in browser code editor on a Bicep/Terraform file
code $HOME/clouddrive/main.bicep

# 3. Switch seamlessly between Bash and PowerShell
pwsh     # Launch PowerShell inside Bash
exit     # Return to Bash
```

---

## 💻 5. Azure CLI (`az`) Deep Dive & Master Recipes

### Installation & Authentication Patterns
- **Windows:** `winget install -e --id Microsoft.AzureCLI`
- **macOS:** `brew update && brew install azure-cli`
- **Ubuntu/Debian:** `curl -sL https://aka.ms/InstallAzureCLIDeb | sudo bash`

```bash
# 1. Interactive browser login (supports MFA & Conditional Access)
az login

# 2. Headless server / SSH login using Device Code flow
az login --use-device-code

# 3. Login into a specific Microsoft Entra ID Tenant (critical for multi-tenant consultants!)
az login --tenant <TENANT_ID_OR_DOMAIN>

# 4. Non-interactive CI/CD login via Service Principal (or OIDC federated credential)
az login --service-principal \
  --username "$AZURE_CLIENT_ID" \
  --password "$AZURE_CLIENT_SECRET" \
  --tenant "$AZURE_TENANT_ID"

# 5. Passwordless login from an Azure VM / Container using Managed Identity
az login --identity

# 6. Inspect all subscriptions and switch active subscription context
az account list --output table
az account set --subscription "Production-Subscription"
az account show --query "{Name:name, SubId:id, TenantId:tenantId}" -o table

# 7. Set persistent defaults to avoid repeating flags on every command
az config set defaults.location=eastus defaults.group=rg-workloads-dev

# 8. Filter output with JMESPath (--query) and output formatters (json, table, tsv, yaml)
az vm list -d \
  --query "[?powerState=='VM running'].{Name:name, RG:resourceGroup, PublicIP:publicIps, Size:hardwareProfile.vmSize}" \
  --output table

# 9. Get a clean single scalar value for Bash variables using -o tsv
SUB_ID=$(az account show --query id -o tsv)
echo "Active Subscription: $SUB_ID"

# 10. Manage CLI extensions (e.g., resource-graph, containerapp, bastion)
az extension add --name resource-graph
az graph query -q "Resources | summarize count() by type" -o table
```

---

## 🔷 6. Azure PowerShell (`Az` Module) Deep Dive & Master Recipes

Azure PowerShell (`Az`) replaced the legacy `AzureRM` module and runs cross-platform on PowerShell 7+ (`pwsh`). Unlike Bash text streams, PowerShell pipelines pass strongly typed **.NET objects**.

```powershell
# 1. Install the modern Az module (CurrentUser avoids needing admin privileges)
Install-Module -Name Az -Repository PSGallery -Force -Scope CurrentUser

# 2. Authenticate interactively (or -UseDeviceAuthentication / -Identity)
Connect-AzAccount
Connect-AzAccount -Tenant "<TENANT_ID>"

# 3. List subscriptions and switch active context
Get-AzSubscription | Format-Table Name, Id, State
Set-AzContext -Subscription "Production-Subscription"

# 4. Create a Resource Group with mandatory tags
New-AzResourceGroup -Name "rg-workloads-prod" -Location "EastUS" -Tag @{
    Environment = "Production"
    Owner       = "PlatformTeam"
    CostCenter  = "CC-1042"
}

# 5. Object-pipeline power: Stop & Deallocate ALL running VMs tagged Environment=Dev
Get-AzVM -Status |
    Where-Object { $_.Tags["Environment"] -eq "Dev" -and $_.PowerState -eq "VM running" } |
    ForEach-Object {
        Write-Host "Deallocating $($_.Name) in $($_.ResourceGroupName)..."
        Stop-AzVM -ResourceGroupName $_.ResourceGroupName -Name $_.Name -Force -NoWait
    }

# 6. Inspect currently registered ARM Resource Providers
Get-AzResourceProvider -ListAvailable |
    Where-Object { $_.RegistrationState -eq "Registered" } |
    Select-Object ProviderNamespace, RegistrationState |
    Format-Table -AutoSize
```

---

## 🎯 7. Key Decision Checklist

- **Need to explore a brand-new Azure service or visualize billing graphs?** → **Azure Portal** (then click **Export Template** to turn it into Bicep/ARM!).
- **Need ad-hoc CLI access from a locked-down laptop with zero local installs?** → **Azure Cloud Shell** (`shell.azure.com`).
- **Building cross-platform CI/CD pipelines (GitHub Actions, Linux agents) or quick shell automation?** → **Azure CLI (`az`)** with `-o tsv` and `--query`.
- **Automating complex object filtering across subscriptions or Windows/.NET shops?** → **Azure PowerShell (`Az`)**.
- **Deploying repeatable production infrastructure?** → Never rely on click-ops or imperative scripts alone — use declarative **Bicep** or **Terraform**!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Azure Global Infrastructure Regions Availability Zones Geos](./04-Azure-Global-Infrastructure-Regions-Availability-Zones-Geos.md) | [Index](../../../README.md) | [06 - Azure Resource Manager ARM Engine Architecture →](./06-Azure-Resource-Manager-ARM-Engine-Architecture.md) |
