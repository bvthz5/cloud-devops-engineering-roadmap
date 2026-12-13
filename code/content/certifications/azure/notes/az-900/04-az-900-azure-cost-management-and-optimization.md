# AZ-900 Domain 3: Cost Management, Tags & Cost Optimization

> **Certification Classification:** **Exam AZ-900: Microsoft Azure Fundamentals** — **Domain 3: Describe Azure management and governance (30–35%)**, *Describe cost management in Azure*.

---

## 1. Factors That Affect Azure Costs

What decides how big your monthly Azure bill is? Six key factors tested on **AZ-900**:

| Factor | Simple Explanation | Practical Example |
|---|---|---|
| **1. Resource Type & Settings** | Different services, SKUs, tiers, and redundancy settings cost different amounts | A `Standard_D4s_v5` VM costs more than `B2s`; `GRS` storage costs more than `LRS` |
| **2. Consumption** | Pay-as-you-go charges scale with hours run, GB stored, and operations performed | Running 10 VMs for 2 hours costs 10x less than running them all month |
| **3. Maintenance (Orphaned Resources)** | Deleting a VM does **not** always delete its attached disks, Public IPs, or NICs automatically! | Cleaning up unattached Managed Disks stops surprise ongoing storage charges |
| **4. Geography & Billing Zones** | Power, taxes, and datacenter costs vary by Azure Region. **Network egress** (data leaving Azure datacenters) is billed by **Billing Zones** *(different from Availability Zones!)*; most **inbound data** is free | Deploying in `US East` vs `Brazil South` has different VM prices; transferring data within Europe is cheaper than Europe -> Asia |
| **5. Subscription Type** | Special accounts include free allowances | **Azure Free Trial:** 30-day credit + popular services free for 12 months + **25+ always-free** services |
| **6. Azure Marketplace** | Buying 3rd-party software (firewalls, pre-built VM images, backup suites) from vendors | You pay **Azure infra costs PLUS the 3rd-party vendor's license/usage fee** |

---

## 2. Azure Pricing Calculator *(Estimate BEFORE Buying)*

**In simple words:** The **Azure Pricing Calculator** is a free web tool where you add services (App Service, SQL DB, VMs, bandwidth, storage tiers) to estimate your expected monthly bill **before** deploying anything.

- **Important Exam Facts:**
  - It creates **estimates only** — nothing is actually provisioned and nothing is billed.
  - Helps compare regions, tiers, and redundancy costs before budget approval.
  - *(Note: The older Total Cost of Ownership (**TCO**) calculator has been **retired** by Microsoft.)*

---

## 3. Microsoft Cost Management Tool *(Monitor AFTER Deploying)*

Once resources are running, **Microsoft Cost Management** tracks real spending across three main pillars:

| Pillar | What It Does Simply |
|---|---|
| **1. Cost Analysis** | Visual charts showing exact spend broken down by **Subscription, Resource Group, Service, Region, Tag, or Billing Cycle** so you can spot sudden spikes or idle dev servers |
| **2. Budgets** | Sets a monthly/quarterly spending target (e.g., `\$500/month` on `rg-dev`) and can **trigger automation** (like stopping Dev VMs) when a threshold is crossed |
| **3. Cost Alerts** | Central place showing warning notifications before bills get out of hand *(three types below!)* |

### Three Types of Cost Alerts (`AZ-900 Exam Favorite!`)

1. **Budget Alerts:** Fire automatically when actual or forecasted spend reaches the % threshold you defined (e.g., 80% of dev budget). *(Available via Portal by cost, or Consumption API by cost/usage.)*
2. **Credit Alerts:** For **Enterprise Agreement (EA)** customers with **Azure Prepayment** (monetary commitment) — trigger automatically at **90%** and **100%** of remaining prepaid credits!
3. **Department Spending Quota Alerts:** Specific to **EA customers** — alert department owners when department spend hits a configured % quota (e.g., `50%` or `75%`).

---

## 4. Resource Tags *(Organizing & Tracking Metadata)*

**In simple words:** **Resource Tags** are simple `Name : Value` labels (like sticky notes) attached to Azure resources — for example:

| Tag Name | Example Value | Purpose |
|---|---|---|
| `Environment` | `Prod`, `Dev`, `Test` | Distinguish live production from test servers |
| `Owner` | `platform-team@corp.com` | Know immediately who to contact during incidents |
| `CostCenter` | `CC-4021` | Charge cloud costs back to the right finance department |
| `Workload` / `AppName` | `Checkout-API` | Group all resources belonging to one application |
| `Impact` | `Mission-critical` | Identify SLA priority (no tag = non-critical) |

### Six Core Tag Use Cases & One Critical Rule
Tags help with: **1. Resource Management**, **2. Cost Management**, **3. Operations Management (SLAs)**, **4. Security classification** (`Confidential` vs `Public`), **5. Governance & Compliance** (`ISO 27001`), and **6. Automation** (e.g., stop all `Environment=Dev` VMs at 8 PM).

> **CRITICAL EXAM RULE:** **Tags are NOT inherited automatically!** A tag placed on a Subscription or Resource Group does **not** automatically copy down to VMs or storage inside it. Use **Azure Policy** if you want Azure to require tags on creation or automatically copy/reapply tags!

---

## 5. Cost Optimization Options *(Choosing the Cheapest Pricing Model)*

| Pricing Option | How It Works Simply | Best Workload Fit |
|---|---|---|
| **Pay-As-You-Go** | No commitment; pay per second/hour/GB used | Unpredictable short-term testing or spiky new apps |
| **Azure Reservations** | Commit for **1 or 3 years** to a **specific VM size/region/DB/storage capacity** (deepest discount up to ~72%) | Steady, 24/7 predictable workloads (e.g., production SQL Database or always-on core VMs) |
| **Azure Savings Plan for Compute** | Commit for **1 or 3 years** to a **fixed hourly dollar spend** (e.g. `\$10/hr`) across eligible compute **any VM family, any region, VMs/AKS/App Service/Functions** | Steady overall compute usage where teams change VM families, regions, or move VMs -> containers |
| **Spot Virtual Machines** | Buy Azure's **unused spare capacity** at massive discount (up to ~90% off) — **Azure can evict your VM with short notice** when capacity is needed! | Batch jobs, rendering, dev/test experiments that can safely pause/restart |
