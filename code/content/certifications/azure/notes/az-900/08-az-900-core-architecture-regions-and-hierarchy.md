# AZ-900 Domain 2: Core Azure Architecture, Regions & Management Hierarchy

> **Certification Classification:** **Exam AZ-900: Microsoft Azure Fundamentals** — **Domain 2: Describe Azure architecture and services (35–40%)**, *Describe the core architectural components of Azure*.

---

## 1. Azure Account Types & Starting Free

To create resources in Azure, you need a **Subscription** linked to an Azure account:
- **Azure Free Account:** Popular services free for **12 months** + initial credit for the **first 30 days** + **65+ always-free services**. Requires phone number, credit card *(identity verification only — no auto-charge unless you upgrade)*, and Microsoft/GitHub account.
- **Azure Free Student Account:** **\$100 credit** for 12 months + free student services & dev tools — **no credit card required**!

*(Tip: A single account can hold multiple subscriptions—for example separating Dev, Test, and Prod.)*

---

## 2. Azure Physical Infrastructure *(Where Hardware Lives)*

| Component | Simple Explanation | Key AZ-900 Exam Facts |
|---|---|---|
| **Datacenters** | Giant buildings full of servers with dedicated power, cooling & networking | You never pick a specific datacenter directly—you deploy to **Regions** & **Availability Zones** |
| **Azure Regions** | A geographical area containing one or more nearby datacenters linked by low-latency fiber | Some VM sizes/features vary by region. **Global services** like **Microsoft Entra ID, Azure DNS, and Traffic Manager** don't ask you to pick a region |
| **Availability Zones (AZs)** | **Physically separate datacenters inside ONE region**, each with independent power, cooling & fiber | Protected region = **minimum 3 Availability Zones**. Three support categories:<br>- **Zonal:** pin resource to Zone 1/2/3 (VMs, disks, IPs)<br>- **Zone-redundant:** auto-replicated across zones (ZRS storage, SQL)<br>- **Non-regional:** always resilient to zone & region outages |
| **Region Pairs** | Two regions inside the **same geography**, usually **300+ miles apart**, connected directly (e.g., East US <-> West US, SE Asia <-> East Asia) | **Why pairs matter:**<br>1. One region prioritized in outages<br>2. Planned updates roll out **one region at a time**<br>3. Data stays inside the geography.<br>*(Exceptions: **Brazil South** pairs one-way with South Central US outside Brazil; newer regions like Italy North, Poland Central, Israel Central use AZs + GRS without pairs; auto-failover isn't automatic for every service!)* |
| **Sovereign Regions** | Isolated Azure clouds separate from public Azure for strict government/legal laws | **US Government / DoD** (screened US personnel: US Gov Virginia, US DoD Central, etc.) and **Azure China** (operated independently with **21Vianet**: China East, China North) |

---

## 3. Azure Management Hierarchy *(4 Organizing Levels)*

```
Tenant Root Group
 └── Management Groups (up to 6 levels deep; max 10,000 per directory)
      └── Subscriptions (Billing boundary & Access control boundary)
           └── Resource Groups (Logical containers; NO nesting, NO rename!)
                └── Resources (VMs, VNets, Databases, Storage, AI)
```

### Critical Exam Rules for Each Level

1. **Resources:** Individual items you deploy (VM, Disk, Database, VNet).
2. **Resource Groups (RGs):**
   - Every resource belongs to **exactly ONE** resource group at a time *(you can move many resources between groups, though)*.
   - Resource Groups **CANNOT be nested** and **CANNOT be renamed** after creation.
   - **Deleting a Resource Group deletes EVERY resource inside it.**
   - Settings/RBAC applied to an RG apply to **both current and future resources** inside it.
3. **Subscriptions:** Act as **two boundaries**:
   - **Billing Boundary:** Separate invoices & billing reports per subscription.
   - **Access Control Boundary:** Separate RBAC, spending limits & policies for Dev vs Test vs Prod or different teams.
4. **Management Groups:**
   - Sit **above subscriptions**; RBAC and Azure Policies assigned here **inherit downward** to all child management groups, subscriptions, RGs, and resources.
   - **Up to 6 levels deep** (not counting Tenant Root Group or Subscription level), **max 10,000 management groups** per directory, and **every group/subscription has only ONE parent**.
