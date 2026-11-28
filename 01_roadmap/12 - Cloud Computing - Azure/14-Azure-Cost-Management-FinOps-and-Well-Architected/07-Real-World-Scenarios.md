# 07 - Real-World Scenarios: Enterprise FinOps Campaign & Well-Architected Transformation

> **Focus:** Real-world Azure FinOps cost-optimization campaigns, chargeback/showback governance with Azure Policy tagging, and executing Well-Architected Framework (WAF) + Cloud Adoption Framework (CAF) Landing Zone transformations.

---

## 💰 Scenario 1: Enterprise FinOps Campaign — Cutting Cloud Spend by $40,000/Month (38% Reduction)

### Business Context & Constraints
After a rapid lift-and-shift datacenter migration, a SaaS enterprise's Azure bill reached **$105,000/month** with 22% YoY growth while revenue grew only 8%. Finance had zero visibility into which product teams drove spend ("unallocated cloud blob"), dev/test VMs ran 24/7, and 100% of compute ran on full Pay-As-You-Go (PAYG) rates.

### Phased FinOps Execution Plan (Inform ➔ Optimize ➔ Operate)
```text
PHASE 1: INFORM (Visibility & Accountability — Weeks 1–2)
 ├── Enforce Mandatory Tags via Azure Policy (`CostCenter`, `Environment`, `Owner`, `Application`)
 ├── Export Daily FOCUS Cost Datasets ──▶ Blob Storage ──▶ FinOps Hub / Power BI Chargeback
 └── Configure Subscription Budgets (50% / 80% / 100% Actual & Forecasted) + Anomaly Alerts

PHASE 2: OPTIMIZE — USAGE REDUCTION FIRST! (Weeks 3–6)
 ├── Azure Advisor + Resource Graph Audit:
 │     • Deleted 142 unattached Premium Managed Disks & 38 idle Public IPs  ──▶ -$4,200/mo
 │     • Right-sized 68 over-provisioned D8s_v5 VMs (CPU < 8%) -> D2s_v5  ──▶ -$11,800/mo
 │     • Auto-Shutdown / Start-Stop VMs v2 on Dev/QA (12h/day + weekends) ──▶ -$7,500/mo
 │     • Blob Lifecycle Policy: Hot -> Cool (30d) -> Archive (180d)       ──▶ -$3,100/mo
 └── Log Analytics DCR Filtering + Basic Logs on ContainerLogV2           ──▶ -$4,400/mo

PHASE 3: OPTIMIZE — RATE REDUCTION SECOND! (Weeks 7–8)
 ├── Enabled Azure Hybrid Benefit (AHB) on existing Windows/SQL licenses  ──▶ -$4,800/mo
 ├── Purchased 3-Year Compute Savings Plan ($18/hr flexible commitment)   ──▶ -$5,200/mo
 └── Purchased 1-Year Reserved Instances (RIs) for steady Azure SQL DBs   ──▶ -$1,600/mo
                                                              TOTAL SAVED: ~$42,600/month!
```

### Golden FinOps Rule Illustrated
**Always right-size and eliminate waste *before* buying Reservations or Savings Plans!** Locking in a 3-year commitment on oversized, idle VMs permanently institutionalizes waste.

---

## 🏛️ Scenario 2: CAF Enterprise-Scale Landing Zone Migration for a Regulated Enterprise

### Business Context & Constraints
A growing healthcare fintech had 9 teams deploying everything into a single crowded Subscription ("Production + Dev + Networking + Security all mixed together"). One developer's runaway load test exhausted Subscription vCPU quotas and accidentally knocked out production autoscaling.

### Target CAF Landing Zone Architecture
```text
Tenant Root Group
 └── MG: Contoso-Root
      ├── MG: Platform
      │    ├── Sub: Identity       (Entra ID Connect / Domain Controllers)
      │    ├── Sub: Management     (Central Log Analytics, Sentinel, Automation)
      │    └── Sub: Connectivity   (Hub VNet, Azure Firewall Premium, ExpressRoute/VPN, Private DNS)
      │
      ├── MG: Landing Zones (Application Subscriptions — Subscription Democratization!)
      │    ├── MG: Corp (Internal) ──▶ Sub: Payments-Prod, Sub: Claims-Prod (Peered to Hub)
      │    └── MG: Online (Public) ──▶ Sub: Storefront-Prod (Front Door + WAF)
      │
      ├── MG: Decommissioned       (Deny-all policy before deletion)
      └── MG: Sandbox              (Isolated experimentation, $250/mo hard budget alert, NO Hub peering!)
```

### Outcomes
- **Blast-Radius & Quota Isolation:** Each workload owns a dedicated Subscription ("Subscription as a Unit of Scale & Billing") preventing noisy-neighbor quota exhaustion.
- **Automated Guardrails:** Platform Policies assigned at `MG: Landing Zones` automatically enforce Private Endpoints, Diagnostic Settings, and CostCenter tags on every newly vended subscription.

---

## ⚖️ Scenario 3: Well-Architected Review (WAR) Resolving Reliability vs. Cost Trade-Offs

### Business Context & Constraints
An e-commerce checkout platform suffered a 4-hour outage during a single-datacenter power event in `East US`, yet leadership insisted the architecture could not double its monthly hosting bill to achieve active-active multi-region redundancy.

### Well-Architected 5-Pillar Trade-Off Analysis
| WAF Pillar | Previous Weakness | Targeted Upgrade | Cost Impact |
| :--- | :--- | :--- | :--- |
| **Reliability** | Single-zone App Service + LRS SQL | **Zone-Redundant (3 AZs)** App Service P1v3 + Zone-Redundant Azure SQL + ZRS Storage (**99.99% SLA**) | **+15%** (vs. +100% for active-active multi-region!) |
| **Performance Efficiency** | Synchronous DB reads on every catalog call | Added **Azure Cache for Redis** (cache-aside) + **Azure Front Door CDN** | Allowed shrinking SQL vCores by **-40%**! |
| **Security** | Public SQL endpoint + shared storage keys | Managed Identity + Private Endpoints + WAF v2 | Minimal (+$35/mo) |
| **Operational Excellence** | Manual portal releases | Bicep IaC + Azure DevOps Multi-Stage Pipeline + Staging Slot Swap | $0 extra Azure spend |
| **Cost Optimization** | PAYG compute & uncleaned dev slots | 1-Year Savings Plan + Dev/Test Subscription pricing | **Net Total Bill: -12% LOWER than before outage!** |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Azure Cloud Adoption Framework CAF Landing Zones](./06-Azure-Cloud-Adoption-Framework-CAF-Landing-Zones.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
