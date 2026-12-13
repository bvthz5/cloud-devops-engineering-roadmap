# AZ-900 Complete Gap Check: Databases, Auth vs AuthZ, TCO, Frameworks & Confusion Busters

> **Certification Classification:** **Exam AZ-900: Microsoft Azure Fundamentals** — Covers every remaining official AZ-900 exam subtopic and classic question trap across **Domains 1, 2, and 3**, ensuring **100% syllabus coverage** alongside lessons `01`–`13`.

---

## 1. Authentication vs Authorization & Managed Identities *(Domain 2)*

| Term | Simple Question It Answers | Azure Tool |
|---|---|---|
| **Authentication (`AuthN`)** | **"WHO are you?"** *(Proving your identity with password/MFA/FIDO2)* | **Microsoft Entra ID** |
| **Authorization (`AuthZ`)** | **"WHAT are you allowed to touch?"** *(Checking permissions after login)* | **Azure RBAC** (and Conditional Access) |
| **Managed Identities** | **"How do Azure apps log into Key Vault/SQL WITHOUT storing passwords?"** | **System-Assigned** *(tied to 1 VM/App; deleted with it)* or **User-Assigned** *(standalone reusable across many resources)* |

---

## 2. Azure Database Services Cheat Sheet *(Domain 2)*

Even when studying cloud infrastructure first, **AZ-900** expects you to recognize Microsoft's managed database choices:

| Database Service | Type | Simple Meaning & Best Fit |
|---|---|---|
| **Azure SQL Database** | Relational (**PaaS**) | Managed SQL Server database engine — zero OS patching, backups & high availability included (best for modern cloud apps) |
| **Azure SQL Managed Instance** | Relational (**PaaS**) | Near-100% SQL Server engine compatibility — best for lifting on-prem SQL Server apps into PaaS with minimal code change |
| **Azure Cosmos DB** | **NoSQL** (Globally Distributed) | Ultra-low-latency multi-region NoSQL database (JSON, MongoDB, Cassandra, Gremlin) — **single-digit ms response globally** |
| **Azure Database for MySQL / PostgreSQL** | Relational (**PaaS**) | Managed open-source MySQL & PostgreSQL databases on Azure without managing Linux/patching |

---

## 3. Extra Cloud Economics, Serverless & Architecture Terms *(Domains 1 & 2)*

### Pricing Calculator vs TCO Calculator
- **Azure Pricing Calculator:** Estimates monthly cost of **NEW Azure resources** before building them *(active tool)*.
- **Total Cost of Ownership (`TCO`) Calculator:** Historically estimated **cost savings of migrating on-premises datacenters into Azure** *(now **retired** by Microsoft, though legacy AZ-900 prep tests may still compare `TCO Calculator = on-prem vs cloud migration savings` vs `Pricing Calculator = estimate new Azure service cost`)*.

### Often-Tested Term Pairs
- **Agility:** Speed at which teams can spin up, test, change, and retire IT resources without procurement delays.
- **Elasticity vs Scalability:** **Scalability** is the ability to increase/decrease capacity (manually or automatically); **Elasticity** specifically means **automatically stretching & shrinking in real time** to match live demand!
- **Fault Tolerance vs Disaster Recovery:** **Fault Tolerance** keeps an app running with **zero interruption** during hardware failure (e.g., Availability Zones); **Disaster Recovery** restores service after a catastrophic outage (e.g., failing over to a Region Pair / Backup Vault).
- **Serverless Services Beyond Functions:** **Azure Functions** (event-driven code), **Azure Logic Apps** (visual no-code/low-code workflow automation across 400+ connectors), and **Azure Event Grid** (serverless event routing).

### Microsoft Azure Well-Architected Framework (`5 Pillars`)
1. **Reliability** · 2. **Security** · 3. **Cost Optimization** · 4. **Operational Excellence** · 5. **Performance Efficiency**

---

## 4. Network Security & Traffic Guards Quick Reference *(Domain 2)*

| Service | Simple Job |
|---|---|
| **NSG (Network Security Group)** | Basic Layer-3/4 allow/deny **port & IP packet filter** attached to Subnets or VM NICs |
| **Azure Firewall** | Managed cloud-native **stateful L3–L7 firewall** inspecting FQDNs, threat intel, and central Hub traffic |
| **Azure DDoS Protection** | Protects Public IPs against massive **volumetric/protocol traffic floods** (`Network` + `IP` protection tiers) |
| **Azure Bastion** | Browser/CLI **secure RDP & SSH jump host** inside your VNet — connect to VMs **without giving them Public IPs!** |
| **Azure Load Balancer** | High-speed **Layer-4 (TCP/UDP)** traffic distributor inside/across regions |
| **Azure Application Gateway** | Regional **Layer-7 (HTTP/HTTPS)** web load balancer with URL routing & **Web Application Firewall (WAF)** |

---

## 5. Additional Microsoft Compliance & Privacy Resources *(Domain 3)*

- **Microsoft Trust Center (`microsoft.com/trust-center`):** Public portal explaining Microsoft's overarching **security, privacy, compliance, and transparency commitments** *(unlike Service Trust Portal which hosts signed audit PDFs after login/NDA!)*.
- **Microsoft Privacy Statement & Product Terms / DPA:** Legal documentation defining how Microsoft processes personal customer data (**customer owns customer data**) and enterprise licensing terms.
- **Microsoft Purview Compliance Manager:** Dashboard translating complex laws (ISO 27001, GDPR, HIPAA) into an actionable **compliance score** and step-by-step improvement actions.

---

## 6. AZ-900 Exam Quick-Confusion Buster Table

| Commonly Confused Pair | Crisp 1-Line Difference |
|---|---|
| **Azure Policy** vs **Azure RBAC** | **Policy** = what properties/locations/SKUs a **resource** may have; **RBAC** = what actions a **user/identity** can perform! |
| **Resource Lock (`ReadOnly`/`Delete`)** vs **RBAC** | Locks **override even Subscription `Owner`** — you must delete the lock before modifying/deleting! |
| **Pricing Calculator** vs **Cost Management** | **Pricing Calculator** estimates **before** deploying; **Cost Management** tracks & alerts **after** deploying! |
| **Resource Tags** vs **Inheritance** | Tags are **NOT inherited** from Resource Groups/Subscriptions (unlike Policies, Locks & RBAC which DO inherit)! |
| **Azure Status** vs **Service Health** vs **Resource Health** | **Status** = global Azure; **Service Health** = your used services/regions; **Resource Health** = one specific VM/resource! |
| **AzCopy** vs **Storage Explorer** vs **File Sync** | **AzCopy** = CLI (1-way sync); **Storage Explorer** = Desktop GUI; **Azure File Sync** = Windows Server 2-way hybrid cache! |
| **B2B Collab** vs **B2B Direct Connect** | **B2B Collab** creates a **Guest account** in your directory; **B2B Direct Connect** (Teams shared channels) creates **NO guest account**! |
| **LRS** vs **ZRS** vs **GRS** vs **GZRS** | **LRS** = 1 datacenter (11-9s); **ZRS** = 3 zones (12-9s); **GRS** = primary LRS + paired region (16-9s); **GZRS** = primary ZRS + paired region (16-9s)! |
| **Reservations** vs **Savings Plan** vs **Spot** | **Reservations** = locked VM family/region (up to 72% off); **Savings Plan** = flexible hourly spend across compute; **Spot** = interruptible spare capacity! |
