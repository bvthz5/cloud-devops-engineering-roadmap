# Chapter 44 — Microsoft Azure

---

## ⚡ Chapter 44: Core Questions & Answers

### Q1. How is Azure global infrastructure structured (Regions, AZs, Region Pairs)?

**Difficulty:** Beginner | **Answer:** Azure organizes its global footprint into **Geographies** containing **Regions** (60+ worldwide), most of which provide three physically separate **Availability Zones (AZs)** and are linked to a designated **Region Pair** within the same geography for resilient geo-replication.

- **Key Infrastructure Layers:**
  1. **Geography:** A sovereign boundary (e.g., United States, Europe, India) preserving data residency and compliance rules.
  2. **Region:** A cluster of data centers within a defined latency perimeter (e.g., `eastus`, `westeurope`, `centralindia`).
  3. **Availability Zones (AZs):** Physically isolated data centers inside a Region with independent power, cooling, and networking (`Zone 1`, `Zone 2`, `Zone 3`), connected via <2 ms fiber.
  4. **Region Pairs:** Most Azure Regions are paired with another Region at least 300 miles away inside the same geography (e.g., `East US` ↔ `West US`, `North Europe` ↔ `West Europe`). Platform updates roll out sequentially to one pair at a time, and **GRS (Geo-Redundant Storage)** replicates asynchronously to the paired Region.

```text
Geography (e.g., Europe)
├── Region Pair A: North Europe (Dublin) ───[Async Geo-Replication]───► Region Pair B: West Europe (Netherlands)
│   ├── AZ 1 (Independent Power/Cooling)
│   ├── AZ 2 (Independent Power/Cooling)
│   └── AZ 3 (Independent Power/Cooling)
```

---

### Q2. How do Management Groups, Subscriptions, and Resource Groups work in Azure?

**Difficulty:** Beginner | **Answer:** Azure enforces governance, billing, and RBAC inheritance through a four-level hierarchy: **Management Groups → Subscriptions → Resource Groups → Resources**, where permissions and policies flow downward from parent to child.

- **Hierarchy Levels:**
  1. **Management Groups:** Top-level containers under the Tenant Root Group used to organize subscriptions by business unit or environment (`Platform`, `Production`, `Sandbox`) and enforce enterprise-wide **Azure Policy** and RBAC guardrails.
  2. **Subscriptions:** The primary **billing boundary**, quota boundary, and logical isolation unit (e.g., separate subscriptions for `prod-app`, `nonprod-app`, and `connectivity`).
  3. **Resource Groups (RGs):** Logical containers inside a Subscription holding related resources that share a **common lifecycle** (deploy, manage, and delete together). Every Azure resource must belong to exactly one Resource Group.
  4. **Resources:** Individual deployable instances (VMs, VNets, Storage Accounts, AKS clusters).

```text
Tenant Root Group (Microsoft Entra ID)
 └── Management Group: "Production" (Azure Policy: Allowed Regions, Require Tags)
      └── Subscription: "prod-ecommerce-sub" (Billing & Quota Boundary)
           └── Resource Group: "rg-checkout-eus" (Lifecycle Container)
                ├── VNet: "vnet-prod-eus"
                ├── AKS: "aks-checkout-prod"
                └── Key Vault: "kv-checkout-prod"
```

- **Important Detail:** A Resource Group has a metadata location, but resources inside it can live in different Azure Regions. However, deleting a Resource Group permanently deletes every resource inside it.

---

### Q3. What is Azure Resource Manager (ARM)?

**Difficulty:** Intermediate | **Answer:** **Azure Resource Manager (ARM)** is the unified deployment and management control plane for Azure. Every Portal click, CLI command, SDK call, or Terraform operation routes through ARM's REST API, which authenticates via Microsoft Entra ID, evaluates RBAC/Azure Policy, and provisions resources idempotently.

- **Key ARM Capabilities:**
  - **Declarative & Idempotent Deployments:** Define desired state in **ARM Templates (JSON)** or **Bicep** (a cleaner, domain-specific language that compiles down to ARM JSON). Re-running the same deployment converges resources without duplicating them.
  - **Dependency Ordering & Parallelism:** ARM builds a dependency graph (`dependsOn` or implicit Bicep references) to deploy independent resources in parallel while ordering dependent ones.
  - **Consistent Governance:** Enforces **Resource Locks** (`CanNotDelete`, `ReadOnly`), **Tags**, and **Azure Policy** regardless of whether a user uses the Portal or CLI.

```bicep
// Example Bicep template compiled and executed by ARM
param location string = resourceGroup().location

resource stg 'Microsoft.Storage/storageAccounts@2023-01-01' = {
  name: 'stproddata001'
  location: location
  sku: { name: 'Standard_ZRS' }
  kind: 'StorageV2'
}
```

---

### Q4. How do Azure CLI (`az`) and Azure Cloud Shell work?

**Difficulty:** Beginner | **Answer:** **Azure CLI (`az`)** is a cross-platform command-line tool that translates terminal commands into ARM REST API calls, while **Azure Cloud Shell** is a browser-hosted, pre-authenticated interactive shell (Bash or PowerShell) running in an ephemeral container with `az`, `kubectl`, `terraform`, and `bicep` pre-installed.

- **How They Work Together:**
  - **Azure CLI (`az`):** Authenticates via interactive browser login (`az login`), Service Principal, or Managed Identity. Outputs structured JSON (`-o json`), readable tables (`-o table`), or JMESPath-filtered values (`--query`).
  - **Azure Cloud Shell:** Accessible directly inside the Azure Portal or at `shell.azure.com`. Mounts an Azure Files share (`clouddrive`) so scripts and SSH keys persist across sessions without local tooling setup.

```bash
# Authenticate, select subscription, and deploy a Resource Group + Bicep file
az login
az account set --subscription "prod-ecommerce-sub"
az group create --name rg-app-eus --location eastus
az deployment group create \
  --resource-group rg-app-eus \
  --template-file main.bicep \
  --query "properties.provisioningState" -o tsv
```

---

### Q5. How do Azure Virtual Machines and VM Scale Sets work?

**Difficulty:** Intermediate | **Answer:** **Azure Virtual Machines (VMs)** provide on-demand IaaS Linux or Windows compute instances backed by Managed Disks, while **Virtual Machine Scale Sets (VMSS)** manage a group of identical, load-balanced VMs that automatically scale out or in across Availability Zones.

- **Azure VM Core Components:**
  - **VM Size Families:** `B`-series (burstable dev/test), `D`-series (general purpose), `E`-series (memory-optimized), `F`-series (compute-optimized), and `N`-series (GPU).
  - **Storage (Managed Disks):** OS disk, optional temporary disk, and attached Data Disks (`Standard HDD`, `Standard SSD`, `Premium SSD`, `Ultra Disk`).
  - **Networking:** Attached to one or more **NICs** inside a VNet subnet, optionally assigned a **Public IP** and **NSG**.
- **VM Scale Sets (VMSS) Features:**
  - **Orchestration Modes:** *Uniform* (identical VMs from one model) vs. *Flexible* (mixes instance types/Spot + On-Demand VMs across AZs, ideal for AKS node pools and large web fleets).
  - **Autoscale & Rolling Upgrades:** Scales based on CPU, memory, or Azure Queue depth, and supports health extensions to replace unhealthy instances automatically.

---

### Q6. What is Azure Virtual Network (VNet)?

**Difficulty:** Intermediate | **Answer:** An **Azure Virtual Network (VNet)** is a logically isolated, software-defined private network within an Azure Region where Azure resources (VMs, AKS nodes, Private Endpoints, App Services) securely communicate with each other, the Internet, and on-premises networks.

- **Key VNet Concepts:**
  - **Address Space (CIDR):** Assigned one or more non-overlapping RFC 1918 CIDR blocks (e.g., `10.10.0.0/16`). A VNet is scoped to a single **Region** and **Subscription**, spanning all Availability Zones in that Region.
  - **VNet Peering:** Connects two VNets directly over Microsoft's private fiber backbone with low latency and no gateway bottleneck (supports both same-region and **Global VNet Peering** across regions). Peering is **non-transitive** unless routed via a central hub firewall/NVA.
  - **Hybrid Connectivity:** Connects to on-premises data centers via **VPN Gateway** (IPsec over Internet) or **Azure ExpressRoute** (dedicated private MPLS fiber circuit).
  - **Private Link / Private Endpoints:** Projects a PaaS service (like Azure SQL, Key Vault, or Storage) onto a private IP inside your VNet subnet, eliminating public internet exposure.

---

### Q7. How do Azure subnets and Network Security Groups (NSGs) work?

**Difficulty:** Intermediate | **Answer:** **Subnets** partition a VNet's CIDR address space into smaller network segments per workload tier, while **Network Security Groups (NSGs)** act as stateful Layer 3/4 firewalls filtering inbound and outbound traffic at the **subnet** or **NIC** level.

- **How Subnets Work in Azure:**
  - Unlike AWS, Azure subnets are **regional** (they span all AZs in the Region).
  - Azure reserves **5 IP addresses** in every subnet (first 4 and last 1: network ID, default gateway, 2 Azure DNS IPs, broadcast), so a `/24` provides `251` usable IPs.
  - Dedicated subnets are required for services like `GatewaySubnet`, `AzureBastionSubnet`, and `AzureFirewallSubnet`.
- **How NSGs Evaluate Rules:**
  - **Stateful:** If inbound traffic is allowed, the return outbound packet is automatically permitted (and vice versa).
  - **Priority Evaluation:** Custom rules are numbered `100` to `4096`; **lower numbers win first** (stop processing on first match), followed by default rules (`AllowVNetInBound`, `AllowAzureLoadBalancerInBound`, `DenyAllInBound` at priority `65500`).
  - **Service Tags & ASGs:** Use **Service Tags** (e.g., `Internet`, `VirtualNetwork`, `AzureCloud`, `Storage`) instead of volatile IP lists, and **Application Security Groups (ASGs)** to group NICs logically (e.g., `asg-web` → `asg-db`).

| Rule Priority | Direction | Source | Destination Port | Action | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `100` | Inbound | `Internet` | `443` | Allow | Permit public HTTPS to web tier |
| `200` | Inbound | `VirtualNetwork` | `22` | Allow | Permit SSH only from bastion/VNet |
| `65500` (Default) | Inbound | `Any` | `Any` | Deny | Implicit deny all unmatched traffic |

---

### Q8. How does Azure Load Balancer (L4) work?

**Difficulty:** Intermediate | **Answer:** **Azure Load Balancer** is a high-throughput, ultra-low-latency **Layer 4 (TCP/UDP)** load balancer that distributes incoming network flows across healthy backend VM or VMSS instances using a 5-tuple hash (`source IP`, `source port`, `destination IP`, `destination port`, `protocol`).

- **SKUs & Types:**
  - **Standard SKU (Production Default):** Zone-redundant across AZs, supports up to millions of flows per second, secure-by-default (requires an explicit NSG allow rule for public access), and supports **HA Ports** for load-balancing firewall NVAs. *(Basic SKU is deprecated.)*
  - **Public Load Balancer:** Maps a Public IP to backend VMs and provides **SNAT** outbound internet connectivity for backend pools.
  - **Internal Load Balancer:** Assigns a private VNet IP to distribute east-west internal traffic (e.g., between web and middleware tiers).
- **Key Limitation vs. L7:** Because it operates at Layer 4, Azure Load Balancer does **not** inspect HTTP paths, host headers, or cookies, and does **not** terminate TLS.

---

### Q9. How does Azure Application Gateway (L7 + WAF) work?

**Difficulty:** Intermediate | **Answer:** **Azure Application Gateway** is a managed **Layer 7 (HTTP/HTTPS/WebSocket)** regional load balancer and reverse proxy that routes web traffic based on URL paths, hostnames, and headers, handles **TLS termination**, and optionally enforces **Web Application Firewall (WAF)** protection.

- **Core L7 Capabilities:**
  - **Path-Based & Multi-Site Routing:** Send `/api/*` to an AKS backend pool and `/images/*` to a Blob/VM pool, or host multiple domains on one gateway.
  - **TLS Termination & End-to-End TLS:** Offloads SSL/TLS decryption using certificates stored in **Azure Key Vault**, reducing CPU load on backend servers.
  - **Session Affinity & Rewrites:** Cookie-based sticky sessions and HTTP header/URL rewrites.
  - **Integrated WAF (v2 SKU):** Protects against **OWASP Top 10** attacks (SQL injection, XSS, command injection) in *Detection* or *Prevention* mode.
  - **AGIC / ALB Controller:** Can serve as an Ingress controller for AKS clusters.

| Feature | Azure Load Balancer (L4) | Azure Application Gateway (L7) |
| :--- | :--- | :--- |
| **OSI Layer** | Layer 4 (TCP / UDP) | Layer 7 (HTTP / HTTPS / gRPC / WebSocket) |
| **Routing Logic** | 5-tuple hash (IP & Port) | URL path, host header, HTTP headers, cookies |
| **TLS Termination** | No (pass-through) | Yes (supports Key Vault integration) |
| **WAF Protection** | No | Yes (OWASP Core Rule Set) |
| **Typical Use Case** | Non-HTTP TCP/UDP, NVA firewalls, ultra-low latency | Public web apps, APIs, AKS ingress |

---

### Q10. What are Azure Storage Accounts (Blob, Files, Queue, Table, redundancy LRS/ZRS/GRS)?

**Difficulty:** Intermediate | **Answer:** An **Azure Storage Account** provides a unique namespace for durable, massively scalable cloud storage across four core services (**Blob**, **Files**, **Queue**, and **Table**), backed by selectable physical replication (**LRS**, **ZRS**, **GRS**, **GZRS**).

- **Four Storage Services:**
  1. **Blob Storage:** Unstructured object storage for images, backups, logs, static sites, and **Azure Data Lake Storage Gen2** (hierarchical namespaces). Supports *Hot*, *Cool*, *Cold*, and *Archive* access tiers.
  2. **Azure Files:** Fully managed cloud SMB and NFS file shares that can be mounted simultaneously by Windows/Linux VMs and AKS pods (`ReadWriteMany` PVCs).
  3. **Queue Storage:** Simple HTTP-based asynchronous message queues for decoupling microservices (up to 64 KB per message).
  4. **Table Storage:** Serverless NoSQL key-attribute store for structured, non-relational metadata.
- **Redundancy Options:**

| Redundancy | Copies & Placement | Protects Against | Durability SLA |
| :--- | :--- | :--- | :--- |
| **LRS** (Locally Redundant) | 3 synchronous copies in **1 AZ** | Rack/disk failure | 11 nines (`99.999999999%`) |
| **ZRS** (Zone-Redundant) | 3 synchronous copies across **3 AZs** | Entire AZ failure | 12 nines (`99.9999999999%`) |
| **GRS** (Geo-Redundant) | LRS in primary + async copy to **paired Region** | Regional disaster | 16 nines (`99.99999999999999%`) |
| **GZRS** (Geo-Zone-Redundant) | ZRS in primary + async copy to **paired Region** | AZ + Regional disaster | 16 nines |

*(Adding `RA-` like `RA-GRS` / `RA-GZRS` grants read access to the secondary region even before failover.)*

---

### Q11. How do Azure SQL Database and Azure managed databases work?

**Difficulty:** Intermediate | **Answer:** Azure offers fully managed PaaS databases—including **Azure SQL Database** (SQL Server engine), **Azure Database for PostgreSQL / MySQL Flexible Server**, and **Azure Cosmos DB**—where Microsoft handles OS patching, backups, high availability, and scaling.

- **Azure SQL Deployment Options:**
  - **Azure SQL Database (Single / Elastic Pool):** Serverless or provisioned PaaS relational database with built-in Zone Redundancy, automated point-in-time restore (PITR), and **Active Geo-Replication / Failover Groups**.
  - **Azure SQL Managed Instance:** Near-100% SQL Server engine compatibility (SQL Agent, cross-database queries, native VNet injection) for lift-and-shift enterprise migrations.
- **Open-Source & NoSQL Managed Databases:**
  - **Azure Database for PostgreSQL / MySQL (Flexible Server):** Supports Zone-Redundant HA (synchronous standby in a second AZ), custom maintenance windows, and burstable or memory-optimized compute.
  - **Azure Cosmos DB:** Globally distributed, multi-model NoSQL database (NoSQL/JSON, MongoDB, Cassandra, Gremlin) offering single-digit millisecond latency and five tunable consistency levels.

---

### Q12. How do Azure Monitor, Log Analytics, and Application Insights work?

**Difficulty:** Intermediate | **Answer:** **Azure Monitor** is Azure's unified observability platform that collects metrics, logs, and traces across infrastructure and apps—storing centralized queryable logs in **Log Analytics Workspaces** and providing deep APM telemetry via **Application Insights**.

- **Core Components:**
  - **Azure Monitor Metrics:** Lightweight, near-real-time numerical time-series data (VM CPU %, AKS pod memory, Load Balancer SNAT exhaustion) powering dashboards and **Alert Rules** + **Action Groups** (email, Slack, PagerDuty, Webhook).
  - **Log Analytics Workspace (LAW):** Central log repository aggregating **Azure Activity Logs**, resource **Diagnostic Settings**, Syslog, and AKS Container Insights—queried using **Kusto Query Language (KQL)**.
  - **Application Insights:** OpenTelemetry-compatible APM that tracks HTTP request latency, dependency calls (SQL/Redis), exceptions, live metrics, and distributed end-to-end transaction maps.

```kusto
// KQL example in Log Analytics: find top 5xx errors in Application Insights
AppRequests
| where TimeGenerated > ago(1h) and ResultCode startswith "5"
| summarize ErrorCount = count() by OperationName, ResultCode
| order by ErrorCount desc
```

---

### Q13. How do Azure RBAC and Microsoft Entra ID work together?

**Difficulty:** Intermediate | **Answer:** **Microsoft Entra ID** (formerly Azure Active Directory) handles **Authentication** (verifying *who* a user, service principal, or workload is), while **Azure RBAC** handles **Authorization** (enforcing *what* actions that identity can perform on Azure resources at a specific scope).

- **How They Connect:**
  1. **Security Principals (Entra ID):**
     - **Users & Groups:** Human operators authenticated via SSO and Conditional Access / MFA.
     - **Service Principals / App Registrations:** Non-human identities for CI/CD pipelines (or passwordless **OIDC Federated Credentials** for GitHub Actions).
     - **Managed Identities (System- or User-Assigned):** Passwordless identities attached directly to VMs, AKS pods, or App Services so code fetches tokens from the local IMDS endpoint without storing secrets.
  2. **Role Assignments (Azure RBAC):** Binds `(Security Principal) + (Role Definition) + (Scope)`—where Scope is Management Group, Subscription, Resource Group, or single Resource.
     - Built-in roles: **Owner** (full access + grant RBAC), **Contributor** (manage resources, cannot grant RBAC), **Reader** (view only), plus data-plane roles like **Storage Blob Data Reader**.
  3. **Privileged Identity Management (PIM):** Provides Just-in-Time (JIT) time-bound elevation for admin roles instead of standing permanent `Owner` access.

---

### Q14. How does Azure Key Vault protect secrets, keys, and certificates?

**Difficulty:** Intermediate | **Answer:** **Azure Key Vault** is a centralized, FIPS 140-2/3 HSM-backed cloud service for securely storing and managing **Secrets** (connection strings, API tokens), **Cryptographic Keys** (RSA/EC encryption keys), and **TLS/SSL Certificates** (automated issuance and renewal).

- **How It Works & Best Practices:**
  - **Access Model:** Use **Azure RBAC** (recommended over legacy Vault Access Policies) to grant granular permissions—for example, giving an App Service's **Managed Identity** only the `Key Vault Secrets User` role.
  - **Network Isolation:** Disable public network access and expose the vault via a **Private Endpoint** inside your VNet, plus enable **Soft Delete** (mandatory) and **Purge Protection** to prevent accidental or malicious permanent deletion.
  - **Integration:** Integrates natively with AKS (**Secrets Store CSI Driver**), App Service Key Vault references, Azure Disk Encryption, and Application Gateway TLS.

---

### Q15. How do Azure Backup and Azure Site Recovery work?

**Difficulty:** Intermediate | **Answer:** **Azure Backup** provides centralized, policy-driven **data protection and point-in-time recovery** for VMs, disks, SQL/PostgreSQL databases, and file shares, whereas **Azure Site Recovery (ASR)** provides **business continuity and disaster recovery (BCDR)** by continuously replicating live VMs to a secondary Region for rapid failover.

- **Key Differences & Use Cases:**
  - **Azure Backup (Data Recovery):** Uses a **Recovery Services Vault** (or Backup Vault) to take application-consistent snapshots and store encrypted backups with LRS/ZRS/GRS redundancy and **Immutable Vaults** (ransomware protection). Protects against accidental deletion, corruption, or ransomware.
  - **Azure Site Recovery (Availability / DR):** Continuously replicates VM disk changes asynchronously to another Azure Region (RPO ~seconds to minutes). Supports **non-disruptive DR drills** (test failover into an isolated VNet) and automated **Recovery Plans** that boot multi-tier VMs in sequence with IP/DNS updates.

| Capability | Azure Backup | Azure Site Recovery (ASR) |
| :--- | :--- | :--- |
| **Primary Goal** | Restore corrupted/deleted data & point-in-time recovery | Keep workloads running during a regional outage |
| **Typical RPO / RTO** | RPO: Hours–Days; RTO: Minutes–Hours | RPO: Seconds–Minutes; RTO: Minutes |
| **Mechanism** | Scheduled incremental snapshots to Vault | Continuous block-level replication + orchestrated failover |

---

### Q16. How do you manage and optimize costs in Azure?

**Difficulty:** Intermediate | **Answer:** Azure cost management combines **Microsoft Cost Management + Billing** (budgets, alerts, spend breakdowns) with **Azure Advisor** recommendations and rate/usage optimizations such as **Reservations**, **Savings Plans**, **Spot VMs**, and **Azure Hybrid Benefit**.

- **Practical Azure Cost Optimization Toolkit:**
  1. **Governance & Visibility:** Enforce cost-center tags via **Azure Policy**, configure **Budgets** with automated alerts at 50%/80%/100% thresholds, and review **Cost Analysis** by Resource Group or Tag.
  2. **Right-Sizing & Auto-Shutdown:** Act on **Azure Advisor** Cost recommendations to downsize low-CPU VMs, delete unattached Managed Disks and unused Public IPs, and enable auto-shutdown schedules on dev/test VMs.
  3. **Rate Optimization:**
     - **Azure Savings Plans for Compute:** Flexible 1- or 3-year hourly spend commitment across VM families, Container Apps, and App Service.
     - **Azure Reservations:** Up to 72% discount for predictable 1- or 3-year VM, Azure SQL, or Cosmos DB capacity.
     - **Azure Hybrid Benefit (AHB):** Apply existing Windows Server or SQL Server Software Assurance licenses to cut VM/SQL costs by up to 40%.
     - **Azure Spot VMs:** Up to 90% discount for interruptible AKS batch/worker node pools.

---

### Q17. Describe real-world Azure production architecture projects (hub-spoke VNet, AKS/App Service, Private Endpoints).

**Difficulty:** Advanced | **Answer:** Enterprise Azure production architectures typically adopt a **Hub-and-Spoke VNet topology** (aligned with the Azure Cloud Adoption Framework / Landing Zones), isolating shared security and hybrid connectivity in a central Hub while hosting workloads in Spoke VNets that communicate with PaaS data services exclusively over **Private Endpoints**.

- **Reference Production Architecture:**
  1. **Hub VNet (`vnet-hub-eus`, `10.0.0.0/16`):**
     - Hosts **Azure Firewall** (centralized egress/east-west inspection), **ExpressRoute / VPN Gateway** (on-prem hybrid connectivity), and **Azure Bastion** (browser-based SSH/RDP without Public IPs on VMs).
     - Enforces **User-Defined Routes (UDRs)** (`0.0.0.0/0 -> Azure Firewall Private IP`) from spokes for forced tunneling and inspection.
  2. **Workload Spoke VNet (`vnet-prod-app-eus`, `10.10.0.0/16`):**
     - **Ingress Tier:** **Azure Front Door** (global CDN + WAF) or **Application Gateway v2 (WAF)** in a public ingress subnet routing to **AKS** (Private Cluster with Azure CNI + Workload Identity) or **App Service** (VNet-integrated).
     - **Data & Secrets Tier:** **Azure SQL / PostgreSQL Flexible Server**, **Azure Cache for Redis**, **Storage Account**, and **Azure Key Vault**—all configured with `publicNetworkAccess: Disabled` and exposed via **Private Endpoints** inside a dedicated `snet-private-endpoints` subnet integrated with **Azure Private DNS Zones** (`privatelink.database.windows.net`, `privatelink.vaultcore.azure.net`).
  3. **Observability & IaC:** Provisioned modularly via **Terraform / Bicep** in GitHub Actions using OIDC Federated Credentials, with logs shipped to a centralized **Log Analytics Workspace** and **Azure Monitor** alerts.

```text
Internet Users ──► Azure Front Door (Global WAF + TLS)
                         │
                         ▼
┌─────────────── Spoke VNet (10.10.0.0/16) ────────────────┐   VNet Peering   ┌─── Hub VNet (10.0.0.0/16) ───┐
│ [ snet-ingress ]  Application Gateway (L7 + WAF)         │ ◄──────────────► │ Azure Firewall (Egress/IDS)  │
│        │                                                 │                  │ Azure Bastion                │
│        ▼                                                 │                  │ ExpressRoute / VPN Gateway   │
│ [ snet-aks     ]  Private AKS (Zone-Redundant, AZ 1/2/3) │                  └──────────────┬───────────────┘
│        │                                                 │                                 ▼
│        ▼ (Private DNS + Private Link)                    │                         On-Premises DC
│ [ snet-pe      ]  Private Endpoints:                     │
│                   Azure SQL / Key Vault / Storage / ACR  │
└──────────────────────────────────────────────────────────┘
```
