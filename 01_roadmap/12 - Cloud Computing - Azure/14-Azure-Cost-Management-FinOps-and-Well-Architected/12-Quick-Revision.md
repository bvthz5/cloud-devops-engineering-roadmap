# 12 - Quick Revision: Azure FinOps, Cost Management & Well-Architected Cheat Sheet

> **Rapid Review:** Discount options (RIs vs. Savings Plans vs. Spot vs. AHB), Cost Governance tools, FinOps waste-hunting queries, the 5 Well-Architected Pillars, and CAF Landing Zones.

---

## 💰 1. Azure Compute & Licensing Discount Matrix

| Option | Max Discount | Commitment | Flexibility | Best Use Case |
| :--- | :---: | :---: | :--- | :--- |
| **Pay-As-You-Go (PAYG)** | 0% | None | 100% | Short-term spikes, unpredictable burst capacity |
| **Reserved Instances (RIs)** | **Up to ~72%** | 1 or 3 Years | Region + VM Family (Size Flexibility) + SQL/Cosmos/Storage | Predictable 24/7 steady-state databases & core VMs |
| **Savings Plan for Compute** | **Up to ~65%** | 1 or 3 Years (`$/hr`) | **Any Region, Any VM family, App Service P3, Functions EP, ACI** | Evolving workloads shifting regions or modernizing |
| **Spot VMs** | **Up to ~90%** | None | Evictable (30s notice, Zero SLA) | Batch processing, CI runners, ML training, load tests |
| **Azure Hybrid Benefit (AHB)** | **Up to 40–55%** | Bring existing SA licenses | Stacks with RIs & Savings Plans (**up to 80% total!**) | Windows Server, SQL Server, RHEL, SUSE workloads |
| **Dev/Test Subscriptions** | **Up to 50–55%** | Visual Studio sub | Non-prod only (Windows billed at Linux rate!) | Dev, QA, Staging, UAT environments |

> **Golden FinOps Rule:** **Right-size & delete waste FIRST ➔ Apply AHB ➔ Buy RIs / Savings Plans SECOND!**

---

## 📊 2. Cost Governance & Billing Tools Quick Guide

- **Actual vs. Amortized Cost:** Always use **Amortized Cost** for team Chargeback/Showback so upfront RI/Savings Plan purchases spread evenly across daily usage.
- **Azure Budgets:** Alerts on **Actual** (e.g., 50%/80%/100%) and **Forecasted** (100%) spend. **Never stops resources alone** — wire an **Action Group** (Runbook/Logic App/Function) for automated sandbox shutdowns!
- **Anomaly Alerts:** Free daily ML email alerting on sudden unexpected subscription spend spikes.
- **Tag Inheritance:** Enable in Cost Management Configuration + enforce `CostCenter`, `Environment`, `Owner` via Azure Policy (`Deny` / `Modify`).
- **FOCUS Exports:** Export normalized multi-cloud billing data to Blob Storage / Microsoft Fabric / FinOps Hubs.
- **Azure Advisor:** Free continuous right-sizing, idle-resource, and RI recommendation engine across all 5 WAF pillars.

---

## 🏛️ 3. Well-Architected Framework (WAF) vs. Cloud Adoption Framework (CAF)

| Framework | Scope | Core Pillars / Structure |
| :--- | :--- | :--- |
| **Well-Architected Framework (WAF)** | **Single Workload** architecture quality | **5 Pillars:** **Reliability**, **Security**, **Cost Optimization**, **Operational Excellence**, **Performance Efficiency** |
| **Cloud Adoption Framework (CAF)** | **Enterprise-Wide** cloud journey | **Phases:** Strategy ➔ Plan ➔ Ready (**Landing Zones**) ➔ Adopt (Migrate/Modernize) ➔ Govern ➔ Manage |
| **CAF Landing Zone Platform Subs** | Shared central foundation | **Identity** + **Management** (LAW/Sentinel) + **Connectivity** (Hub VNet/Firewall/ExpressRoute) + **Workload Landing Zones** + **Sandbox** |

---

## 👻 4. Top 6 Hidden Azure Cost Traps (Check Monthly!)
1. **`Stopped` vs. `Stopped (deallocated)` VMs:** OS shutdown still bills 100% compute—always **Deallocate**!
2. **Orphaned Managed Disks & Public IPs:** Deleting a VM leaves behind billed Premium SSDs and Static Public IPs.
3. **Empty App Service Plans:** You pay for the App Service Plan VM 24/7 even when `numberOfSites == 0`.
4. **Cross-Region Egress & Global VNet Peering:** Always co-locate chatty apps and databases in the **same region**.
5. **Unfiltered Log Analytics Ingestion:** Use **AMA + DCR `transformKql`** and **Basic Logs** for noisy container/firewall logs.
6. **Hot Blob Storage Bloat:** Enable **Lifecycle Management** rules (`Hot` ➔ `Cool` at 30d ➔ `Archive` at 180d ➔ `Delete`).

---

## 💻 5. Essential FinOps CLI Commands

```bash
# Audit Azure Advisor Cost Savings Recommendations
az advisor recommendation list --category Cost -o table

# Properly Deallocate Dev VM (stops 100% compute billing)
az vm deallocate -n vm-dev-01 -g rg-dev --no-wait

# Hunt Unattached Managed Disks via Azure Resource Graph
az graph query -q "resources | where type =~ 'microsoft.compute/disks' and properties.diskState == 'Unattached' | project resourceGroup, name, sku=sku.name, sizeGB=properties.diskSizeGb" -o table
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Section (13 - Cloud Computing - Google Cloud (GCP)) →](../../13%20-%20Cloud%20Computing%20-%20Google%20Cloud%20(GCP)/01-GCP-Resource-Hierarchy-Organizations-Folders-Projects/01-GCP-Resource-Hierarchy-Architecture-Org-Folders-Projects-Resources.md) |
