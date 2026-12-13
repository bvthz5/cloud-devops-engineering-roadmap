# AZ-900 Domain 2: Azure Storage, Redundancy, Tiers & Data Migration

> **Certification Classification:** **Exam AZ-900: Microsoft Azure Fundamentals** — **Domain 2: Describe Azure architecture and services (35–40%)**, *Describe Azure storage services*.

---

## 1. Azure Storage Accounts & Naming Rules

Every Azure Storage resource lives in a **Storage Account** providing a unique global HTTP/HTTPS namespace.
- **Naming Rules (`Exam Favorite!`):** **3–24 characters**, **lowercase letters and numbers ONLY** (`no uppercase, no hyphens!`), and **globally unique across all of Azure**.

| Account Type | Supported Services | Redundancy Options | Best For |
|---|---|---|---|
| **Standard General-Purpose v2 (`GPv2`)** | Blobs (incl. Data Lake Gen2), Files, Queues, Tables | `LRS, ZRS, GRS, RA-GRS, GZRS, RA-GZRS` | **Default recommendation** for almost everything |
| **Premium Block Blobs** | Block Blobs & Append Blobs | `LRS, ZRS` | High transaction rates, tiny objects, ultra-low latency |
| **Premium File Shares** | **Azure Files only (SMB + NFS)** | `LRS, ZRS` | High-performance enterprise SMB or **NFS file shares** |
| **Premium Page Blobs** | Page Blobs only | `LRS` | Specialized VM/random-write page workloads |

### Five Storage Service Endpoints
- **Blobs:** `https://<account>.blob.core.windows.net`
- **Data Lake Gen2:** `https://<account>.dfs.core.windows.net`
- **Files:** `https://<account>.file.core.windows.net`
- **Queues:** `https://<account>.queue.core.windows.net`
- **Tables:** `https://<account>.table.core.windows.net`

---

## 2. Azure Storage Redundancy (`99.999999999%` -> `16 Nines`)

Data is **always replicated 3 times** inside your primary region. Pick higher options for stronger disaster protection:

| Option | Copies & Where | Durability | Protects Against |
|---|---|---|---|
| **LRS** *(Locally Redundant)* | **3 copies** in **1 datacenter** (primary region) | **11 nines** | Rack/drive failure (cheapest; fails if whole datacenter burns) |
| **ZRS** *(Zone-Redundant)* | **3 copies synchronously** across **3 Availability Zones** | **12 nines** | Whole **datacenter/zone failure** inside same region/country |
| **GRS** *(Geo-Redundant)* | Primary **LRS** + async copy to **paired region LRS** | **16 nines** | Full **regional disaster** |
| **GZRS** *(Geo-Zone-Redundant)* | Primary **ZRS** + async copy to **paired region LRS** | **16 nines** | **Maximum resilience** (zone + region disasters) |
| **RA-GRS / RA-GZRS** | Same as GRS/GZRS + **read access to secondary BEFORE failover** | **16 nines** | Apps needing read continuity immediately during primary outage |

> **Important RPO Rule:** Geo-replication (`GRS`/`GZRS`) is **asynchronous** — **RPO is typically `<15 minutes`** (no SLA guarantee on replication lag), so recent writes not yet copied before failover may be lost!

---

## 3. Core Storage Services & Blob Access Tiers

| Service | Simple Description |
|---|---|
| **Azure Blobs** | Massively scalable unstructured **object storage** (images, videos, backups, logs, big data with Data Lake Gen2) |
| **Azure Files** | Managed cloud file shares mounted via **SMB** (Windows/Linux/macOS) or **NFS** (Linux/macOS) |
| **Azure Queues** | Async message queue holding millions of messages (**max 64 KB** each) — often triggers Azure Functions |
| **Azure Disks** | Virtual block hard drives (**Managed Disks**) attached to Azure VMs |
| **Azure Tables** | Fast NoSQL key-value/entity storage for structured non-relational data |

### Blob Access Tiers (`Cost vs Access Latency`)
- **Hot** *(account or blob)*: Frequently accessed data (website images) — highest storage cost, lowest read cost.
- **Cool** *(account or blob, min **30 days**)*: Infrequent backups/invoices — cheaper storage, higher read cost.
- **Cold** *(account or blob, min **90 days**)*: Rarely accessed data kept longer — even lower storage cost.
- **Archive** *(blob level ONLY, min **180 days**)*: Lowest storage cost, **offline!** Must be **rehydrated** (can take hours) before reading!

---

## 4. Migrating Data & Moving Files to Azure

### Large-Scale Migration Tools
- **Azure Migrate:** **Online hub** to discover, assess, and migrate on-prem VMs, databases, and web apps to Azure in real time.
- **Azure Data Box:** Microsoft ships a rugged **physical storage appliance (`up to 80 TB` usable)** to your office -> copy offline when internet bandwidth is slow -> mail back -> uploaded directly to Azure & **wiped per `NIST 800-88r1` standards!**

### Day-to-Day File Movement Tools (`Exam 3-Way Comparison!`)

| Tool | Interface & Direction | Best For |
|---|---|---|
| **AzCopy** | Fast **Command-Line** tool (**one-direction sync** only — copies Source -> Destination!) | Scripted bulk uploads/downloads & cross-cloud copies |
| **Azure Storage Explorer** | **Graphical desktop app** (Windows/macOS/Linux; uses AzCopy underneath) | Visually browsing, uploading & editing blobs/files/tables |
| **Azure File Sync** | Installed agent on **on-prem Windows Server** for **bi-directional continuous sync** + **Cloud Tiering** (keeps hot files cached locally like a mini-CDN!) | Hybrid branch file servers & rapid local server rebuild after failure |
