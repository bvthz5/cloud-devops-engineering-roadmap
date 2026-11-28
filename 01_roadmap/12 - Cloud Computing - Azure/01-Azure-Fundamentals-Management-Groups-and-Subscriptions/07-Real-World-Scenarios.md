# 07 - Real-World Scenarios: Enterprise Multi-Subscription Design

> **Focus:** Applying Azure Management Groups, Subscriptions, Resource Groups, ARM Governance (Azure Policy, Resource Locks, Tagging), and Regional Resilience to real enterprise production architectures.

---

## 🏢 Scenario 1: Enterprise Azure Landing Zone (Multi-Subscription Isolation)

### Problem Statement
A rapidly growing FinTech company initially deployed everything (Dev, Staging, Production, Shared Networking, and Security Logging) inside a **single Azure Subscription**. They now face:
- Developers accidentally hitting ARM subscription-level API throttling (`1,200 writes/hr`) and vCPU quotas, blocking production deployments.
- Production and Dev costs blended on a single invoice with no chargeback visibility.
- Overly broad `Contributor` access allowing Dev engineers to alter Production Firewall rules.

### Production Architecture Solution (Cloud Adoption Framework Landing Zone)

```text
                      [ Tenant Root Group ]
                                │
                  ┌─────────────┴─────────────┐
                  ▼                           ▼
         [ Platform MG ]               [ Landing Zones MG ]        [ Sandbox MG ]
         ├── Identity Sub              ├── Corp (Internal)         └── Dev-Sandbox Sub
         │   (Entra DS, AD DC)         │   ├── Prod-CoreBanking        (Hard \$200 budget,
         ├── Management Sub            │   └── NonProd-CoreBanking      isolated from Corp)
         │   (Log Analytics, Sentinel) ├── Online (Public-Facing)
         └── Connectivity Sub          │   ├── Prod-WebStore
             (Hub VNet, Azure Firewall,│   └── NonProd-WebStore
              ExpressRoute, DNS)       └── Policy: Deny Public IP on Corp
```

### Why This Design Works
1. **Subscription as a Scale & Blast-Radius Boundary:** Each workload (`Prod-CoreBanking`, `Prod-WebStore`) gets dedicated ARM throttling buckets, vCPU quotas, and billing chargeback boundaries.
2. **Centralized Platform Governance:** The `Connectivity` subscription owns the Hub VNet, ExpressRoute, and Azure Firewall; application teams get **zero permissions** to edit Hub Firewall routes.
3. **Policy Inheritance at Management Group Scope:**
   - `Tenant Root Group`: Enforces Allowed Regions (`eastus2`, `centralus`) and requires `CostCenter` + `Environment` tags via **Azure Policy**.
   - `Corp MG`: Denies creation of Public IP addresses (`Deny-PublicIP`) so internal banking workloads can never accidentally expose internet endpoints.
   - `Sandbox MG`: Exempt from strict networking policies so engineers can experiment freely, while enforcing an automated monthly budget alert + SKU restriction policy (only `B`-series and `D2s` VMs allowed).

---

## 🛡️ Scenario 2: Preventing Catastrophic Accidental Deletion in Production

### Problem Statement
During a late-night cleanup script run, a Senior Engineer ran `az group delete -n rg-prod-payments --yes` instead of `rg-dev-payments`. Because the engineer held the **Owner** role on the subscription, ARM immediately deleted the production SQL Server, Key Vault, and Virtual Network.

### Production Defense-in-Depth Solution
1. **CanNotDelete Resource Locks at Resource Group Scope:**
   Apply a `CanNotDelete` lock to every Production Resource Group (`rg-prod-*`). Even a Subscription **Owner** cannot delete a locked resource or resource group until the lock is explicitly removed in a separate, audited step.
2. **Separate Lock-Removal Privileges via Custom RBAC + PIM:**
   Remove `Microsoft.Authorization/locks/delete` from standard daily operator roles. Require **Privileged Identity Management (PIM)** Just-In-Time elevation with manager approval to remove production locks.
3. **Soft-Delete & Purge Protection Enabled on Stateful Services:**
   Enable Soft Delete + Purge Protection on Key Vault (90-day retention), Blob Storage (14-day soft delete), and Azure SQL (automated PITR backups survive logical database drop on the same server).
4. **Caution with `ReadOnly` Locks:**
   Never blindly apply a `ReadOnly` lock to a Storage Account or AKS Resource Group! `ReadOnly` blocks **all `POST` operations** — including `listKeys`, SAS generation, and AKS cluster scaling/node upgrades! Use **`CanNotDelete`** for stateful production infrastructure.

---

## 💰 Scenario 3: Multi-Team FinOps Tagging Enforcement & Cost Chargeback

### Problem Statement
A SaaS organization with 18 product squads receives an \$85,000/month Azure bill. Finance cannot attribute 40% of the spend because developers create ad-hoc resources without tags, and **tags applied to a Resource Group do NOT automatically inherit down to child resources in Azure**.

### Production Governance Solution
1. **Standardized Mandatory Tag Taxonomy:**
   `Environment` (`prod|staging|dev`), `CostCenter` (`CC-xxxx`), `Owner` (`squad-email`), `Application` (`checkout-api`).
2. **Azure Policy Enforcement (2-Layer Strategy):**
   - **Deny Effect** (`Require a tag on resource groups`): Blocks creation of any new Resource Group lacking `CostCenter` or `Environment`.
   - **Modify Effect** (`Inherit a tag from the resource group`): Automatically stamps the Resource Group's `CostCenter`, `Environment`, and `Owner` tags onto every newly created child resource during ARM evaluation — solving Azure's non-inheritance behavior automatically!
   - **Remediation Tasks:** Run an Azure Policy Remediation Task to backfill tags across all existing untagged resources.
3. **Automated Cost Management Budgets & Anomaly Alerts:**
   Configure a monthly Budget per Subscription and per `CostCenter` tag with Action Groups firing Slack/Teams webhooks at **75% actual**, **90% actual**, and **100% forecasted** spend.

---

## 🌍 Scenario 4: Designing for Regional Outage Resilience (Data Residency + HA)

### Problem Statement
A European healthcare platform must guarantee:
1. Patient data **never leaves the European Union** (GDPR data residency).
2. Zero downtime during single datacenter power/cooling failure.
3. Survive a full regional catastrophe (e.g., flooding affecting an entire Azure Region) with RPO < 15 minutes and RTO < 1 hour.

### Architecture Design
- **Primary Region:** `West Europe` (Netherlands) — deployed across **3 Availability Zones (AZ 1, 2, 3)** using Zone-Redundant Storage (ZRS), Zone-Redundant AKS/VMSS, and Zone-Redundant Azure SQL.
- **Disaster Recovery Region:** `North Europe` (Ireland) — the official **Azure Paired Region** within the same **Europe Geography**, guaranteeing GDPR residency compliance and sequenced Azure platform updates (Microsoft never patches paired regions simultaneously!).
- **Geo-Redundancy & Replication:** GZRS (Geo-Zone-Redundant Storage) for blobs/backups + Azure SQL Auto-Failover Group between `West Europe` and `North Europe` + Azure Front Door global L7 routing for automated traffic failover.
- **Compliance Guardrail:** Assign built-in Azure Policy **`Allowed locations`** at the Management Group scope restricting all deployments strictly to `westeurope` and `northeurope`.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Azure Resource Manager ARM Engine Architecture](./06-Azure-Resource-Manager-ARM-Engine-Architecture.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
