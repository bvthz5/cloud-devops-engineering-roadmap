# 10 - Hands-On Practice: Azure Budgets, Tag Governance, Advisor Right-Sizing & FinOps Audit Demo Project

> **Demo Goal:** Implement a complete **Enterprise FinOps Governance Kit** inside your Azure Subscription covering:
> 1. **Mandatory Tag Enforcement Policy (`Deny`)** guaranteeing every new resource carries `CostCenter`, `Environment`, and `Owner` tags for accurate Chargeback/Showback.
> 2. **Automated Azure Budget + Cost Alerts** triggering notifications at **50% Actual**, **80% Actual**, and **100% Forecasted** spend—wired to an **Action Group** for optional automated remediation.
> 3. **Azure Advisor Cost & Right-Sizing Audit** via Portal + CLI.
> 4. **Azure Resource Graph (ARG) FinOps Zombie-Hunting Script** identifying unattached disks, unattached public IPs, empty App Service Plans, and untagged resources across your entire tenant in <2 seconds!

---

## 🏗️ Lab FinOps Control Architecture
```text
┌───────────────────────────────────────────────────────────────────────────────┐
│ Resource Group: rg-finops-governance-demo                                     │
│                                                                               │
│  1. Azure Policy [Effect: Deny] ──▶ "Require 'CostCenter' tag on resources"   │
│     • Deploy untagged resource ──▶ ❌ BLOCKED (Zero unallocated spend!)       │
│     • Deploy tagged resource   ──▶ ✅ ALLOWED (Tracked in Cost Analysis)      │
│                                                                               │
│  2. Azure Budget ($100/mo Monthly Reset)                                      │
│     • 50% Actual ($50)     ──▶ Email Team Lead                                │
│     • 80% Actual ($80)     ──▶ Email + Action Group (Slack/Teams Webhook)     │
│     • 100% Forecasted      ──▶ Early Warning BEFORE overspend occurs!         │
│                                                                               │
│  3. Continuous Optimization Loop                                              │
│     • Azure Advisor CLI    ──▶ Right-sizing, RI & idle resource savings       │
│     • Resource Graph KQL   ──▶ Hunt orphan disks, empty plans & stopped VMs   │
└───────────────────────────────────────────────────────────────────────────────┘
```

---

## 🖱️ Part 1: Azure Portal FinOps Foundation Walkthrough

1. **Cost Analysis & Amortized View:** Search **Cost Management + Billing ➔ Cost Management ➔ Cost analysis**:
   - Switch **Cost** metric from *Actual cost* to ***Amortized cost*** (essential when evaluating Reserved Instances / Savings Plans!).
   - Group by **Tag: `CostCenter`**, **Service name**, or **Resource group**, and turn **Forecast** ON.
2. **Enable Tag Inheritance:** **Cost Management ➔ Configuration ➔ Tag inheritance** ➔ Enable so Resource Group tags automatically enrich billing records!
3. **Anomaly Detection Alert:** **Cost Management ➔ Monitoring ➔ Cost alerts ➔ + Add ➔ Anomaly alert** (Free ML alert emailing you daily if any subscription spikes abnormally vs. trailing 60-day baseline!).
4. **Azure Advisor:** Search **Advisor ➔ Cost** tab to review exact estimated monthly dollar savings and one-click right-sizing actions.
5. **Well-Architected Review:** Visit **`https://learn.microsoft.com/assessments`** ➔ Select **Azure Well-Architected Review** to benchmark your production workload across all 5 pillars.

---

## 💻 Part 2: Complete Azure CLI FinOps Implementation

### Step 1: Create Resource Group, Action Group & Enforce `CostCenter` Tag via Azure Policy
```bash
# 1. Variables
export LOCATION="eastus"
export RG="rg-finops-governance-demo"
export RAND=$RANDOM
export AG="ag-finops-alerts"
export FINOPS_EMAIL="finops-alerts@example.com" # <-- Replace with your real email
export ST_UNTAGGED="stfinopsbad$RAND"
export ST_TAGGED="stfinopsgood$RAND"

# 2. Create Resource Group with corporate FinOps tags
az group create --name $RG --location $LOCATION \
  --tags CostCenter=ENG-CLOUD-101 Environment=Demo Owner=PlatformTeam

RG_ID=$(az group show --name $RG --query id -o tsv)

# 3. Create Action Group for Cost Budget Alerts
az monitor action-group create \
  --name $AG \
  --resource-group $RG \
  --short-name "FinOpsAlert" \
  --action email finops-owner $FINOPS_EMAIL

AG_ID=$(az monitor action-group show --name $AG --resource-group $RG --query id -o tsv)

# 4. Assign Built-In Azure Policy: "Require a tag on resources" (Enforce 'CostCenter')
TAG_POLICY_ID=$(az policy definition list \
  --query "[?displayName=='Require a tag on resources'].id | [0]" -o tsv)

az policy assignment create \
  --name "require-costcenter-tag" \
  --display-name "FinOps Guardrail: Require CostCenter Tag on All Resources" \
  --scope $RG_ID \
  --policy $TAG_POLICY_ID \
  --params '{"tagName": {"value": "CostCenter"}}'

echo "Waiting 30s for Policy cache propagation..." && sleep 30

# 5. NEGATIVE TEST: Attempt creating a resource WITHOUT 'CostCenter' tag -> BLOCKED!
az storage account create \
  --name $ST_UNTAGGED --resource-group $RG --location $LOCATION --sku Standard_LRS \
  || echo "✅ SUCCESS: Untagged resource was BLOCKED by FinOps Policy!"

# 6. POSITIVE TEST: Create resource WITH mandatory FinOps tags -> ALLOWED!
az storage account create \
  --name $ST_TAGGED --resource-group $RG --location $LOCATION --sku Standard_LRS \
  --tags CostCenter=ENG-CLOUD-101 Environment=Demo Owner=PlatformTeam
```

### Step 2: Deploy an Azure Budget with 50% Actual, 80% Actual & 100% Forecasted Alerts (Bicep)
The cleanest, most repeatable way to define multi-threshold Actual + Forecasted Azure Budgets wired to an Action Group is declarative **Bicep**:

```bicep
// finops-budget.bicep
param budgetName string = 'budget-finops-demo-monthly'
param monthlyAmount int = 100
param startDate string = '${utcNow('yyyy-MM')}-01'
param alertEmail string
param actionGroupResourceId string

resource monthlyBudget 'Microsoft.Consumption/budgets@2023-11-01' = {
  name: budgetName
  properties: {
    category: 'Cost'
    amount: monthlyAmount
    timeGrain: 'Monthly'
    timePeriod: {
      startDate: startDate
    }
    notifications: {
      Actual_50_Percent: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 50
        thresholdType: 'Actual'
        contactEmails: [alertEmail]
      }
      Actual_80_Percent: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 80
        thresholdType: 'Actual'
        contactEmails: [alertEmail]
        contactGroups: [actionGroupResourceId]
      }
      Forecasted_100_Percent: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 100
        thresholdType: 'Forecasted'
        contactEmails: [alertEmail]
        contactGroups: [actionGroupResourceId]
      }
    }
  }
}
```

Deploy the Budget to your Resource Group:
```bash
az deployment group create \
  --resource-group $RG \
  --template-file finops-budget.bicep \
  --parameters alertEmail="$FINOPS_EMAIL" actionGroupResourceId="$AG_ID" monthlyAmount=100

# Verify created budget & thresholds
az consumption budget list --resource-group $RG -o table
```

### Step 3: Run Automated Azure Advisor Cost & Right-Sizing Audit
```bash
# 1. List ALL Azure Advisor Cost Recommendations (Right-sizing, Idle Resources, RIs)
az advisor recommendation list \
  --category Cost \
  --query "[].{Impact:impact, Resource:impactedValue, Problem:shortDescription.problem, Solution:shortDescription.solution, AnnualSavings:extendedProperties.annualSavingsAmount}" \
  -o table

# 2. Audit ALL 5 Well-Architected Pillars via Azure Advisor
az advisor recommendation list \
  --query "[].{Category:category, Impact:impact, Problem:shortDescription.problem}" \
  -o table
```

### Step 4: Run Tenant-Wide Zombie Resource & FinOps Hygiene Audit (Azure Resource Graph KQL)
```bash
az extension add --name resource-graph --yes

# 1. Count resources missing 'CostCenter' tag across your subscriptions
az graph query -q "
resources
| where isnull(tags['CostCenter'])
| summarize UntaggedCount = count() by type, resourceGroup
| top 15 by UntaggedCount desc
" -o table

# 2. Identify Orphaned (Unattached) Managed Disks wasting monthly storage spend
az graph query -q "
resources
| where type =~ 'microsoft.compute/disks' and properties.diskState == 'Unattached'
| project resourceGroup, name, sku=sku.name, sizeGB=properties.diskSizeGb
" -o table

# 3. Identify Empty App Service Plans (Zero Web Apps deployed, billing 24/7!)
az graph query -q "
resources
| where type =~ 'microsoft.web/serverfarms' and properties.numberOfSites == 0
| project resourceGroup, name, sku=sku.name, location
" -o table

# 4. Identify Non-Deallocated 'Stopped' VMs still incurring 100% compute charges
az graph query -q "
resources
| where type =~ 'microsoft.compute/virtualmachines'
| where properties.extended.instanceView.powerState.code == 'PowerState/stopped'
| project resourceGroup, name, vmSize=properties.hardwareProfile.vmSize
" -o table
```

---

## 🧹 Part 3: Cleanup Resources
```bash
az group delete --name $RG --yes --no-wait
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
