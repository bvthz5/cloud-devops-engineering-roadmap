# 09 - Interview Q&A: Azure FinOps, Cost Management & Well-Architected

> **Focus:** Cloud Architect, FinOps Practitioner, and AZ-305 interview questions covering the 5 Well-Architected Pillars, Cloud Adoption Framework (CAF), Savings Plans vs. Reserved Instances vs. Spot VMs, Azure Hybrid Benefit, Tagging, and Budgets.

---

### Q1: What are the 5 Pillars of the Azure Well-Architected Framework (WAF), and how do they interact?
**Answer:** The five pillars of the **Azure Well-Architected Framework (WAF)** are:
1. **Reliability:** Ensuring the workload meets availability/recovery targets (SLAs, RTO/RPO, Availability Zones, self-healing, chaos testing, tested backups).
2. **Security:** Protecting confidentiality, integrity, and availability via Zero Trust (Entra ID, Managed Identities, Least Privilege RBAC, Private Endpoints, Key Vault, Defender, WAF).
3. **Cost Optimization:** Maximizing business value per dollar spent (FinOps tagging, right-sizing, serverless/autoscale, Savings Plans/RIs, eliminating waste).
4. **Operational Excellence:** Delivering reliable deployments and deep observability (IaC via Bicep/Terraform, CI/CD, safe deployment slots, Azure Monitor/KQL, blameless postmortems).
5. **Performance Efficiency:** Scaling cleanly under load with low latency (horizontal autoscaling, caching with Redis, CDN/Front Door, async queues, database indexing/partitioning).

> **Senior Architect Insight:** The 5 pillars are **intentional trade-offs**, not absolutes! For example, chasing 99.999% active-active multi-region **Reliability** hurts **Cost Optimization** and **Operational Excellence** complexity—a strong architect explicitly negotiates the right balance against business RTO/RPO and budget.

---

### Q2: Compare **Azure Reservations (RIs)** vs. **Azure Savings Plans for Compute** vs. **Azure Spot VMs**. When do you pick each?
**Answer:**

| Commitment Model | Max Discount | Flexibility | Best Workload Fit |
| :--- | :---: | :--- | :--- |
| **Reserved Instances (1 or 3 Yr)** | **Up to ~72%** (plus AHB up to 80%) | Locked to specific **Region + VM Family** (Instance Size Flexibility within same family) + available for SQL, Cosmos DB, Storage, Synapse! | **Predictable, steady-state 24/7** workloads (databases, core VMs whose region/family won't change) |
| **Savings Plan for Compute (1 or 3 Yr)** | **Up to ~65%** | **Maximum Compute Flexibility:** Fixed hourly dollar commitment (e.g., `$20/hr`) automatically applies across **ANY Region, ANY VM series, App Service Premium v3, Functions Premium, Container Instances & Dedicated Hosts!** | **Dynamic / Modernizing** orgs migrating from VMs ➔ AKS ➔ App Service or shifting regions |
| **Azure Spot VMs** | **Up to ~90%** | **Evictable at 30 seconds notice** when Azure needs capacity back (Zero SLA!) | Stateless batch jobs, CI/CD build runners, ML training with checkpoints, dev/test load generators |

**Enterprise Blend Strategy:** Cover your unshakeable 24/7 baseline databases/VMs with **RIs**, cover dynamic multi-service compute with a **Savings Plan**, handle unpredictable peaks with **PAYG autoscale**, and run fault-tolerant batch jobs on **Spot VMs**.

---

### Q3: How does **Azure Hybrid Benefit (AHB)** work, and how much can it save?
**Answer:** **Azure Hybrid Benefit** lets organizations with existing on-premises **Windows Server**, **SQL Server** (with active Software Assurance or qualifying subscriptions), or **Red Hat Enterprise Linux (RHEL) / SUSE Linux** subscriptions bring those licenses directly into Azure so they pay only for base compute hardware—eliminating the OS/database license surcharge.
- **Savings:** Up to **40% on Windows VMs** and up to **55% on Azure SQL / SQL VMs**—and it **stacks** with Reserved Instances / Savings Plans for up to **~80% total savings**!

---

### Q4: Explain the difference between the **Azure Cloud Adoption Framework (CAF)** and the **Azure Well-Architected Framework (WAF)**.
**Answer:**
- **Cloud Adoption Framework (CAF) = Organization & Portfolio Level ("The City Plan"):** Guides **how an entire enterprise adopts Azure**—Strategy, Plan, Ready (**Enterprise-Scale Landing Zones**, Management Groups, Hub-Spoke Networking, Identity/Governance baselines), Migrate, Modernize, Govern, and Manage.
- **Well-Architected Framework (WAF) = Individual Workload Level ("Building Code for a Single Skyscraper"):** Guides **how an engineering team designs, builds, and operates one specific application/workload** inside a Landing Zone across the 5 pillars.

---

### Q5: How do **Azure Budgets** work? Can an Azure Budget automatically stop VMs when spend exceeds 100%?
**Answer:**
- **Important Gotcha:** An **Azure Budget itself does NOT hard-stop or shut down resources** (to prevent accidentally killing a mission-critical production database mid-day!). By default, Budgets send email alerts at configured **Actual** (e.g., 50%, 80%, 100%) and **Forecasted** (e.g., 100% projected end-of-month) thresholds.
- **Automated Hard Cap (When Desired for Sandboxes):** You attach an **Action Group** to the Budget threshold that triggers an **Azure Automation Runbook**, **Azure Function**, or **Logic App** to automatically deallocate non-prod VMs or apply a `ReadOnly` lock on a sandbox Resource Group when spend hits 100%!

---

### Q6: What is the difference between **Azure Advisor** and **Azure Cost Management + Billing**?
**Answer:**
- **Azure Cost Management + Billing:** Your financial ledger and FinOps analytics suite—tracks **actual & amortized spend**, daily/monthly **Cost Analysis**, **Budgets**, **Anomaly Detection**, **Exports (FOCUS format)**, and **Chargeback/Showback** by Tag/Subscription/Department.
- **Azure Advisor:** Your free, continuous AI/telemetry **best-practice consultant** aligned to all 5 WAF pillars—proactively inspects 7–30 days of VM CPU/memory, SQL DTUs, App Gateway usage, and security telemetry to output concrete **Cost recommendations** (*Right-size VM X from D8 to D2*, *Shut down idle ExpressRoute circuit*, *Buy RI*) alongside **Reliability, Security, Performance, and Operational Excellence** scores (**Advisor Score**).

---

### Q7: Explain **Showback vs. Chargeback** and how **FOCUS** standardizes multi-cloud FinOps.
**Answer:**
- **Showback:** Giving product teams transparent monthly dashboards showing *"Your team consumed $14,200 of Azure this month"* to drive cost awareness without moving money between budgets.
- **Chargeback:** Directly billing/allocating each team's cloud invoice (via mandatory `CostCenter` tags + amortized shared-service split) back against their actual departmental P&L budget.
- **FOCUS (FinOps Open Cost and Usage Specification):** An open-source, Linux Foundation FinOps standard natively supported by **Azure Cost Management Exports**, AWS, and GCP—normalizing disparate billing columns (`BilledCost`, `EffectiveCost`, `ServiceCategory`, `Tags`) into one identical schema for unified multi-cloud Power BI / FinOps Hubs analytics!

---

### Q8: What is the difference between **Actual Cost** vs. **Amortized Cost** in Azure Cost Analysis?
**Answer:**
- **Actual Cost:** Shows money **as invoiced on the exact date purchased**. If you buy a $36,000 1-Year Upfront Reservation on January 1, January shows a massive $36,000 spike and February–December show $0—distorting team unit economics!
- **Amortized Cost (Preferred for FinOps & Chargeback):** Spreads upfront Reservation and Savings Plan purchases evenly across every day of the commitment term (~$98.63/day) and attributes that exact amortized share directly to the specific VMs/teams that consumed the discount!

---

### Q9: Explain how **Azure Dev/Test Pricing** reduces non-production cloud spend.
**Answer:** Organizations with active Visual Studio subscribers can create dedicated **Azure Dev/Test Subscriptions** (under EA/MCA) that automatically discount non-production Microsoft software charges:
- **Windows VMs billed at base Linux rates** (zero Windows Server OS license fee!).
- Up to **55% off Azure SQL Database**, **50% off Azure App Service (Basic/Standard)**, and discounted Azure Logic Apps / HDInsight—strictly licensed for non-production development, QA, and staging workloads.

---

### Q10: What are the top 5 architectural quick wins to cut an Azure bill by 25–40% in 30 days without hurting production reliability?
**Answer:**
1. **Eliminate Zombies:** Delete unattached Managed Disks, empty App Service Plans, stale snapshots, and unattached Public IPs via Azure Resource Graph audit.
2. **Snooze Non-Prod:** Auto-deallocate Dev/QA VMs & scale down staging AKS/SQL outside business hours (**~65% savings** on non-prod).
3. **Right-Size via Azure Advisor:** Shrink VMs averaging <10% CPU/Memory and downgrade over-provisioned Premium SSDs to Standard SSD where high IOPS aren't needed.
4. **Tier Storage & Logs:** Configure Blob Lifecycle Management (Hot ➔ Cool ➔ Archive) and Log Analytics **DCR filtering + Basic Logs** for verbose container/debug logs.
5. **Apply Rate Discounts:** Enable **Azure Hybrid Benefit (AHB)** on eligible Windows/SQL resources, then cover steady-state compute with a **Compute Savings Plan** / **Reserved Instances**.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
