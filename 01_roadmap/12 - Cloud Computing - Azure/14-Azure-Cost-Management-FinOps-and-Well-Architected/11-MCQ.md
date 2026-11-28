# 11 - MCQ: Azure Cost Management, FinOps & Well-Architected Framework

> **Exam Alignment:** AZ-900, AZ-104, and AZ-305 (Azure Solutions Architect Expert).

---

#### Q1. Which Azure service analyzes live telemetry to recommend shutting down underutilized VMs, right-sizing over-provisioned resources, or purchasing Reserved Instances?
- [ ] A) Azure Monitor
- [x] B) Azure Advisor
- [ ] C) Azure Policy
- [ ] D) Azure Service Health

<details><summary>Explanation</summary>**Azure Advisor** continuously analyzes resource configuration and utilization telemetry across all 5 Well-Architected pillars to surface actionable Cost, Reliability, Security, Performance, and Operational recommendations.</details>

---

#### Q2. Which compute discount commitment allows you to commit to a **fixed hourly dollar amount** (e.g., `$15/hr`) for 1 or 3 years that automatically applies across **ANY Azure region, ANY VM family, App Service Premium v3, and Azure Functions Premium**?
- [ ] A) Azure Reserved VM Instances
- [x] B) **Azure Savings Plan for Compute**
- [ ] C) Azure Spot VMs
- [ ] D) Azure Hybrid Benefit

<details><summary>Explanation</summary>**Azure Savings Plan for Compute** trades a slightly smaller maximum discount (~65% vs. ~72%) for maximum flexibility—automatically covering compute across regions, VM series, App Service, Functions Premium, and Container Instances.</details>

---

#### Q3. What happens automatically when an Azure Subscription crosses **100% of a configured Azure Budget** if you only added email recipients?
- [ ] A) Azure immediately deallocates all VMs in the subscription
- [ ] B) Azure puts a `ReadOnly` lock on all Resource Groups
- [x] C) **Azure sends alert notifications ONLY** — it does NOT stop or throttle resources unless you wire an **Action Group** (Logic App / Automation Runbook / Function) to automate shutdown
- [ ] D) Azure converts the subscription to Spot pricing

<details><summary>Explanation</summary>Azure Budgets never automatically halt production workloads on their own. To enforce automated sandbox shutdowns at 100% budget, connect an **Action Group** invoking an Automation Runbook, Function, or Logic App.</details>

---

#### Q4. A developer runs `sudo shutdown -h now` inside an Ubuntu Azure VM every evening at 6 PM. At the end of the month, why was the VM billed for **100% of compute hours**?
- [ ] A) Linux VMs do not support shutdown billing discounts
- [x] B) Guest-OS shutdown puts the VM in **`Stopped`** state (keeping hardware allocated & billed); you must **`Deallocate`** (`az vm deallocate`) to stop compute billing
- [ ] C) Azure Advisor disabled auto-shutdown
- [ ] D) Standard_LRS disks double compute rates

<details><summary>Explanation</summary>Only transitioning a VM to **`Stopped (deallocated)`** releases the physical host allocation and stops compute billing (storage charges for attached Managed Disks still apply).</details>

---

#### Q5. Which Cost Analysis view should FinOps teams use for accurate monthly departmental **Chargeback** when the organization purchases upfront 1-Year or 3-Year Reserved Instances?
- [ ] A) Actual Cost
- [x] B) **Amortized Cost**
- [ ] C) Retail PAYG List Cost
- [ ] D) Invoice Summary Only

<details><summary>Explanation</summary>**Amortized Cost** spreads upfront Reservation/Savings Plan purchases evenly across every day of the term and allocates that daily effective cost directly to the specific resources consuming the commitment—preventing huge month-1 invoice spikes.</details>

---

#### Q6. Which licensing benefit allows an enterprise with existing on-premises **Windows Server or SQL Server Software Assurance** licenses to eliminate OS/DB licensing surcharges on Azure VMs and Azure SQL, stacking with Reserved Instances for up to **80% savings**?
- [ ] A) Azure Spot Discount
- [x] B) **Azure Hybrid Benefit (AHB)**
- [ ] C) Azure Dev/Test Offer
- [ ] D) Azure Credits for Nonprofits

<details><summary>Explanation</summary>**Azure Hybrid Benefit (AHB)** applies existing Windows Server, SQL Server, RHEL, and SUSE licenses to Azure resources so you pay strictly for underlying compute hardware, stacking cleanly with RIs and Savings Plans.</details>

---

#### Q7. Which Azure service pricing option offers up to **90% discounts** for stateless batch processing, CI/CD build runners, or fault-tolerant rendering jobs that can survive **30-second eviction notices**?
- [ ] A) Azure Dedicated Hosts
- [ ] B) 3-Year Reserved Instances
- [x] C) **Azure Spot Virtual Machines**
- [ ] D) Confidential VMs

<details><summary>Explanation</summary>**Azure Spot VMs** leverage unused Azure datacenter capacity at deep discounts (up to 90%) with zero SLA and 30-second eviction notifications via Scheduled Events—ideal for interruptible workloads.</details>

---

#### Q8. You tagged every Resource Group with `CostCenter=FIN-402`, but Cost Analysis still shows individual VMs and Storage Accounts as `(untagged)`. What is the FASTEST way to fix historical & future billing attribution in Cost Management?
- [ ] A) Delete and recreate every VM in the subscription
- [x] B) Enable **Tag Inheritance** in Cost Management Configuration AND assign an Azure Policy (`Modify`) to inherit tags from Resource Groups
- [ ] C) Move all resources into a single Management Group
- [ ] D) Purchase a Savings Plan

<details><summary>Explanation</summary>Resource Group tags do not automatically propagate to child resources in ARM. Enabling **Cost Management Tag Inheritance** immediately enriches usage records with parent RG/Subscription tags, while Azure Policy enforces tagging on new resources.</details>

---

#### Q9. What is the **correct sequence** of steps when executing an enterprise FinOps optimization campaign?
- [ ] A) Purchase 3-Year Reservations first, then audit unused VMs later
- [x] B) **Inform (Tagging/Visibility) ➔ Optimize Usage (Eliminate waste & right-size first!) ➔ Optimize Rate (AHB, RIs, Savings Plans)**
- [ ] C) Disable all Azure Monitor logs first, then deploy Spot VMs for production SQL
- [ ] D) Move all production databases into a Sandbox Management Group

<details><summary>Explanation</summary>Always gain visibility and **eliminate waste / right-size workloads BEFORE committing to 1- or 3-year RIs/Savings Plans**, otherwise you lock in multi-year payments for oversized, idle compute.</details>

---

#### Q10. Which **five pillars** make up the **Azure Well-Architected Framework (WAF)**?
- [ ] A) Compute, Storage, Networking, Identity, Databases
- [x] B) **Reliability, Security, Cost Optimization, Operational Excellence, and Performance Efficiency**
- [ ] C) Strategy, Plan, Ready, Adopt, Govern
- [ ] D) Confidentiality, Integrity, Availability, Governance, Compliance

<details><summary>Explanation</summary>The 5 pillars of Azure WAF are **Reliability, Security, Cost Optimization, Operational Excellence, and Performance Efficiency** *(Strategy/Plan/Ready/Adopt/Govern are phases of the Cloud Adoption Framework — CAF!)*. </details>

---

#### Q11. In an **Azure Cloud Adoption Framework (CAF) Enterprise-Scale Landing Zone**, which core **Platform** subscriptions sit alongside Workload Landing Zone subscriptions?
- [ ] A) Dev, QA, and UAT
- [x] B) **Identity, Management, and Connectivity**
- [ ] C) Storage, Compute, and Containers
- [ ] D) Finance, HR, and Marketing

<details><summary>Explanation</summary>CAF Landing Zones separate shared foundational infrastructure into three dedicated **Platform** subscriptions—**Identity** (AD/Entra), **Management** (Log Analytics/Sentinel/Automation), and **Connectivity** (Hub VNet/Firewall/ExpressRoute)—isolated from application **Landing Zone** subscriptions.</details>

---

#### Q12. Which open-source billing schema supported natively by **Azure Cost Management Exports** normalizes cost data across Azure, AWS, and GCP into one identical column format for unified multi-cloud FinOps reporting?
- [ ] A) OpenTelemetry
- [x] B) **FOCUS (FinOps Open Cost and Usage Specification)**
- [ ] C) SBOM
- [ ] D) ARM JSON

<details><summary>Explanation</summary>**FOCUS** is the open industry standard (backed by the FinOps Foundation) supported natively by Azure Cost Exports, AWS, and GCP to unify multi-cloud cost ingestion into Power BI, Microsoft Fabric, and FinOps Hubs.</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
