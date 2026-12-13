# AZ-900 Domain 1: Cloud Concepts, Shared Responsibility & Cloud Models

> **Certification Classification:** These notes come directly from **Exam AZ-900: Microsoft Azure Fundamentals** — **Domain 1 (Describe cloud concepts · 25–30% exam weight)** and **Domain 3 (Describe Azure management and governance · 30–35% exam weight)**. Knowing these fundamentals also builds the base for **AZ-104** (Administration), **AZ-400** (DevOps), and **AZ-305** (Solutions Architect).

| Exam Code | What Your Notes Cover | Exam Weight |
|---|---|---|
| **AZ-900** *(Primary Match)* | Cloud Computing, Shared Responsibility, Private/Public/Hybrid/Multicloud, CapEx vs OpEx, Cloud Benefits, IaaS/PaaS/SaaS, Pricing & Cost Management, Tags, Reservations/Savings Plan/Spot, Microsoft Purview, Azure Policy, Resource Locks, Service Trust Portal | **~55–65%** across Domains 1 & 3 |
| **AZ-104 / AZ-305 / AZ-400** *(Next Level)* | Apply these rules in practice (RBAC vs Policy, VNet/Hybrid connectivity, Cost budgets & automation, IaC governance) | Foundation |

---

## 1. What is Microsoft Azure & Cloud Computing?

**In simple words:** **Cloud computing** means **renting IT services over the internet** (servers, storage, databases, networking, AI, IoT) instead of buying physical computers and running them in your own office room or private datacenter.

**Microsoft Azure** is Microsoft's cloud platform. Whether you need a simple website, full virtual machines, remote file storage, managed databases, or AI/IoT services, Azure delivers them on demand.

![Microsoft Azure — Your Cloud Platform](../../../../../../assets/certifications/azure/01-azure-cloud-platform.png)

### Real-Life Example: Why Use Cloud Instead of Buying Servers?
Imagine an online store expecting a huge shopping festival next month:
- **Old datacenter way:** Guess peak traffic months early -> buy expensive physical servers -> wait weeks for delivery & setup -> servers sit idle once the festival ends.
- **Cloud way:** Spin up extra compute in minutes for the festival weekend, handle the spike smoothly, then scale back down afterward and stop paying for the extra capacity.

---

## 2. The Shared Responsibility Model

**In simple words:** In your own datacenter, **you** do everything (buildings, electricity, servers, OS updates, apps, passwords). In the cloud, **you and Microsoft split the work** depending on which service type (`IaaS`, `PaaS`, or `SaaS`) you choose.

![Shared Responsibility Model across On-Premises, IaaS, PaaS, and SaaS](../../../../../../assets/certifications/azure/02-shared-responsibility-model.png)

### Easy Rule to Remember

| Who Owns It? | Exact Items |
|---|---|
| **ALWAYS stays with YOU (Customer)** | **1. Information & Data** stored in the cloud<br>**2. Devices** allowed to connect (phones, laptops)<br>**3. Accounts & Identities** (who has access) |
| **ALWAYS stays with MICROSOFT (Provider)** | **1. Physical Datacenter** (guards, buildings)<br>**2. Physical Network** (cables, routers)<br>**3. Physical Hosts** (physical servers, power, cooling) |
| **Depends on Service Type (IaaS / PaaS / SaaS)** | Operating system (OS), OS patching, network controls, applications, runtime *(shared with provider as you move from IaaS -> PaaS -> SaaS)* |

> **Practical Example (SQL Database):** If you install SQL Server inside an **Azure VM (IaaS)**, *you* must patch Windows/Linux and update SQL. If you use **Azure SQL Database (PaaS)**, *Microsoft* patches the database engine and OS, while *you* manage your tables, data, and who can log in!

---

## 3. Cloud Deployment Models (Where Resources Live)

![Cloud Deployment Models: Private, Public, Hybrid, Multicloud](../../../../../../assets/certifications/azure/03-cloud-deployment-models.png)

| Model | Simple Meaning | Best Use Case | Key Trade-off |
|---|---|---|---|
| **Private Cloud** | Cloud infrastructure dedicated to **one single organization** (on-site datacenter or dedicated off-site host) | Strict legal/compliance isolation, legacy hardware already owned | Highest control, but **highest upfront cost** and hardware maintenance stays with you |
| **Public Cloud** | Cloud owned & operated by a **3rd-party provider** (Azure, AWS, GCP) shared by anyone paying for resources | Startups, web apps, fast global scaling, paying only for what you use | Zero hardware upfront, fast elasticity, less physical control |
| **Hybrid Cloud** | **Private + Public interconnected** together as one environment | Keep sensitive data on-prem while bursting peak traffic to public cloud | Maximum flexibility, decide per workload where it runs |
| **Multicloud** | Using **2 or more public cloud providers** at the same time (e.g., Azure + AWS) | Best-of-breed services across clouds, avoiding vendor lock-in, cloud migration | Must manage tools, skills & security across multiple clouds |

### Two Key Hybrid Tools Named on AZ-900
- **Azure Arc:** A control bridge that lets you govern, secure, and monitor **on-premises servers, other clouds (AWS/GCP), and Azure** from one unified Azure control plane.
- **Azure VMware Solution (AVS):** Lets teams already running VMware vSphere on-prem **migrate VMware workloads directly into Azure** without rewriting apps or retraining admins.

---

## 4. Consumption-Based Model (CapEx vs OpEx)

Cloud uses **pay-as-you-go** pricing — just like electricity at home: you pay only for what you consume, with no penalty when you turn resources off.

| Term | Simple Meaning | Example |
|---|---|---|
| **CapEx (Capital Expenditure)** | Spending large money **up front** on physical assets whose value depreciates over time | Buying physical racks, servers, storage arrays & datacenter cooling before launching an app |
| **OpEx (Operational Expenditure)** | Ongoing spending on services **as you use them**, billed monthly/hourly | Paying Azure monthly for VM hours, storage GBs & bandwidth actually used |

### Capacity Planning Problem Solved
- **Overestimate** in a traditional datacenter -> wasted money on idle servers.
- **Underestimate** in a traditional datacenter -> slow website or outage while waiting weeks for new hardware.
- **Cloud elasticity** -> capacity tracks real user demand automatically (scale out at peak, scale in when quiet).
