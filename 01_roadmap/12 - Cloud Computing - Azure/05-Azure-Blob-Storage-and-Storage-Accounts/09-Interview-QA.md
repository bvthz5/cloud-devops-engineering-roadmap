# 09 - Interview Q&A: Azure Storage Accounts, Blob Storage, Security & Files

> **Focus:** Senior Cloud/DevOps interview questions covering Storage Redundancy (LRS/ZRS/GRS/GZRS/RA-GRS), Blob Types, Access Tiers & Early Deletion Penalties, Account vs. Service vs. User Delegation SAS, Stored Access Policies, WORM Immutability, ADLS Gen2, and Azure Files vs. Blobs.

---

### Q1. Compare all 6 Azure Storage Redundancy options (LRS, ZRS, GRS, RA-GRS, GZRS, RA-GZRS). Which gives maximum durability and availability?
**Answer:**
| Option | Copies | Scope | Durability (11s–16s) | Read SLA | Survives... |
| :--- | :---: | :--- | :---: | :---: | :--- |
| **LRS** | 3 | Single datacenter | `99.999999999%` (11 nines) | `99.9%` | Server rack / drive failure |
| **ZRS** | 3 | 3 Availability Zones (1 region, sync) | `99.9999999999%` (12 nines) | `99.9%` | Full datacenter outage |
| **GRS** | 6 | 3x LRS primary + 3x LRS paired region (async) | `99.99999999999999%` (16 nines) | `99.9%` | Full regional disaster |
| **RA-GRS** | 6 | GRS + secondary **read-only endpoint** (`-secondary`) | `16 nines` | **`99.99%`** | Regional outage + continuous reads |
| **GZRS** | 6 | 3x **ZRS** primary + 3x LRS paired region (async) | `16 nines` | `99.9%` | **Both** AZ & regional disasters |
| **RA-GZRS** | 6 | GZRS + secondary **read-only endpoint** | **`16 nines`** | **`99.99%`** | **Maximum durability & read HA!** |

*(Crucial Note: Cross-region replication in GRS/GZRS is **asynchronous**, typically **RPO < 15 minutes** — check the `Last Sync Time` property before initiating customer-managed failover!)*

---

### Q2. Compare the 3 Azure Blob Types (Block, Append, Page) and give a concrete production use case for each.
**Answer:**
1. **Block Blobs (Default — 99% of workloads):** Made of individual blocks (up to 50,000 blocks, max **~190.7 TiB** per blob) uploaded in parallel and committed atomically. Best for images, videos, backups, Parquet data lakes, and static website assets.
2. **Append Blobs:** Optimized strictly for **append-only operations** (blocks can only be added to the end; existing blocks cannot be modified/deleted, max ~195 GiB). Best for **distributed audit logging and telemetry streams** where multiple writers append log lines concurrently.
3. **Page Blobs:** Collections of 512-byte pages optimized for **random read/write I/O** (max 8 TiB). Powers **Azure Virtual Machine Disks (VHDs)** and legacy unmanaged VM storage.

---

### Q3. Compare Hot, Cool, Cold, and Archive Blob Access Tiers. What hidden cost traps catch teams off guard?
**Answer:**
| Tier | Storage Cost | Access / Read Cost | Online? | Min Retention (Early Deletion Penalty!) |
| :--- | :--- | :--- | :---: | :---: |
| **Hot** | Highest | Lowest | ✅ Instant | None |
| **Cool** | Lower | Medium | ✅ Instant | **30 days** |
| **Cold** | Very Low | Higher | ✅ Instant | **90 days** |
| **Archive** | Ultra-Low | Highest + Rehydration fee | ❌ **Offline** (1–15 hr rehydrate) | **180 days** |

**Two Classic Cost Traps:**
1. **Early Deletion Penalty:** Deleting or moving a blob out of Archive after 10 days bills you for the remaining **170 days**!
2. **Transaction Costs on Cold/Cool:** Moving millions of tiny frequently accessed files to Cool/Cold can actually **increase** your Azure bill because per-10,000 read/write transaction costs are much higher than Hot!

---

### Q4. Compare the 3 types of Shared Access Signatures (SAS). Why is User Delegation SAS strongly preferred in Zero-Trust architectures?
**Answer:**
1. **Account SAS:** Signed with the **Storage Account Access Key**; can grant access across multiple services (Blob, File, Queue, Table) and account-level operations.
2. **Service SAS:** Signed with the **Storage Account Access Key**; scoped to a single service (e.g., 1 blob or container).
3. **User Delegation SAS (Best Practice for Blob & ADLS Gen2!):** Signed with **Microsoft Entra ID credentials** instead of the Storage Account Key!
   - **Zero Key Exposure:** Allows you to completely **disable Shared Key Access (`allowSharedKeyAccess = false`)** on the Storage Account!
   - **Bounded Blast Radius:** Hard maximum lifetime of **7 days**, tied to the creator's exact Entra ID RBAC permissions, and instantly revocable by revoking the User Delegation Key without breaking other applications!

---

### Q5. You accidentally leaked an ad-hoc Service SAS token valid for 30 days on a public GitHub repo. How do you revoke it — and how could you have prevented this headache?
**Answer:**
- **Immediate Revocation for Ad-Hoc Service SAS:** Because ad-hoc SAS tokens are self-contained cryptographic signatures not stored server-side, you **must rotate the Storage Account Access Key** used to sign it (using Key 1 / Key 2 dual-key rotation so production apps switch cleanly first!).
- **Prevention Best Practices:**
  1. Use **User Delegation SAS** (Entra ID backed) with short lifetimes (minutes/hours) so you can call `az storage account revoke-delegation-keys` immediately!
  2. If Service SAS is required, tie it to a **Stored Access Policy** on the container (up to 5 per container) — editing or deleting the Stored Access Policy **instantly revokes every SAS token bound to it** without rotating the Storage Account Key!

---

### Q6. How do Soft Delete, Blob Versioning, Point-in-Time Restore (PITR), and Immutable Storage (WORM) work together?
**Answer:**
- **Blob Soft Delete:** Retains deleted or overwritten blobs in a hidden recycle bin for 1–365 days (protects against accidental `rm`).
- **Blob Versioning:** Automatically preserves every previous revision of a blob as a read-only version ID on every overwrite.
- **Point-in-Time Restore (PITR):** Uses Versioning + Change Feed + Soft Delete to roll an entire container back to any exact timestamp (e.g., 2 minutes before a buggy batch job corrupted 50,000 files!).
- **Immutable Storage (WORM — Time-Based Retention or Legal Hold):** Regulatory & ransomware defense — once **Locked**, **not even a Subscription Owner** can delete or overwrite protected blobs until retention expires.

---

### Q7. When should you use Azure Blob Storage vs. Azure Files vs. Azure Managed Disks?
**Answer:**
- **Azure Blob Storage:** Unstructured object storage accessed via HTTP/HTTPS REST API (web assets, backups, streaming media, Data Lakes via ADLS Gen2). Massive scale, cheapest per GB, supports Cool/Cold/Archive tiers.
- **Azure Files:** Fully managed **shared network file shares** mounted simultaneously by multiple Windows/Linux VMs or AKS pods (`ReadWriteMany` PVC!) over **SMB 3.1.1** or **NFS v4.1** (lift-and-shift legacy file servers, shared app configs, Azure File Sync).
- **Azure Managed Disks:** High-IOPS block-level virtual hard drives attached directly to a **single VM** (OS disk, SQL/PostgreSQL databases).

---

### Q8. What happens to a Storage Account when you enable Hierarchical Namespace (ADLS Gen2)? Can you turn it on after creation?
**Answer:**
Enabling **Hierarchical Namespace (HNS)** transforms flat Blob Storage into **Azure Data Lake Storage Gen2**, introducing real directory structures (instant atomic folder renames/deletes instead of expensive blob copies) and fine-grained **POSIX ACLs** alongside Azure RBAC.
While historically only selectable at creation, Azure now supports an **in-place HNS upgrade** (with a brief write downtime window during metadata conversion); however, best practice is always to decide and set `--hns true` at account provisioning!

---

### Q9. Why does a Storage Account name have strict rules (`3–24 chars`, lowercase alphanumeric only, globally unique)?
**Answer:**
Because every Storage Account automatically generates globally routable **public DNS FQDNs** (`https://<account-name>.blob.core.windows.net`, `.file.core.windows.net`, `.queue.core.windows.net`, `.table.core.windows.net`). DNS subdomains are case-insensitive, forbid underscores, and must be unique across every Azure customer worldwide!

---

### Q10. How do you migrate 50 TB of on-premises data into Azure Blob Storage without saturating a 100 Mbps corporate WAN link?
**Answer:**
- **Online (Fast WAN / ExpressRoute):** Use **`AzCopy`** (multi-threaded parallel transfer with resume/checkpoint support and Entra ID auth) or **Azure Data Factory**.
- **Offline (Constrained WAN — 50 TB over 100 Mbps would take ~50 days saturated!):** Order **Azure Data Box** (ruggedized, tamper-resistant, AES-256 encrypted 80 TB / 120 TB / 525 TB appliance shipped by Microsoft to your datacenter; copy data over local 10/40/100 GbE LAN, ship back to Microsoft, and Azure ingests directly into your Storage Account and cryptographically wipes the appliance!).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
