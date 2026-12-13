# AZ-104 Storage (`Domain 2`): Accounts, Redundancy, SAS, Security & AzCopy

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Domain 2: Implement and manage storage (15–20%)* — *Configure access to storage & Configure and manage data in storage accounts* (Account SKUs, Redundancy & Failover, Access Keys, SAS Types & Stored Access Policies, Firewalls/Private Endpoints, Entra Auth, AzCopy & Storage Explorer).

![AZ-104 Storage Architecture: Redundancy, SAS, Blobs and Azure Files](../../../../../../assets/certifications/azure/15-az104-storage-redundancy-sas-lifecycle-files.jpg)

---

## 1. Azure Storage Accounts & Account Naming Rules

**In simple words:** A **Storage Account** provides a unique global namespace (`https://<accountname>.blob.core.windows.net`) holding Blobs, File Shares, Queues, and Tables.

| Setting | Exact Specification & Exam Rules |
|---|---|
| **Account Name** | **`3` to `24` characters**, **lowercase letters and numbers ONLY** (`no hyphens!`), **globally unique** across all of Azure |
| **Account Kinds** | - **`Standard general-purpose v2 (GPv2)`:** Recommended default for Blobs, Files, Queues, Tables & Data Lake Gen2<br>- **`Premium block blobs`:** Ultra-low latency high-transaction block/append blobs (`LRS`/`ZRS` only)<br>- **`Premium file shares`:** High-IOPS SMB & NFS Azure File shares (`LRS`/`ZRS` only)<br>- **`Premium page blobs`:** Unmanaged VM disks / random read-write payloads |
| **Performance Tiers** | `Standard` (magnetic/HDD-backed, lower cost) vs. `Premium` (SSD-backed, **cannot change between Standard and Premium after creation!**) |

---

## 2. Storage Redundancy (`6` Options) & Customer-Managed Failover

Every stored byte is replicated at least **3 times (`LRS` / `ZRS`)** or **6 times (`GRS` / `GZRS`)**:

| Redundancy | Copies & Placement | Protects Against | Primary-Down Behavior & Exam Notes |
|---|---|---|---|
| **`LRS`** *(Locally Redundant)* | `3` copies in **1 datacenter** (1 AZ) | Disk/node/rack failures | Lowest cost; vulnerable if entire datacenter/zone fails |
| **`ZRS`** *(Zone-Redundant)* | `3` copies across **3 Availability Zones** in 1 region | Datacenter / Zone outage | **Cannot convert directly from LRS to GRS -> ZRS** in all regions without checking migration path; synchronous write across 3 zones |
| **`GRS`** *(Geo-Redundant)* | `3` in Primary region + `3` async in **Paired Secondary region** (`6` total) | Full **Region** disaster | Secondary is **dark/unreadable** until failover |
| **`RA-GRS`** | Same as `GRS` + **Read access** (`-secondary` endpoint) | Region disaster + geo-read latency | Gives apps active **read-only access** to secondary region anytime |
| **`GZRS`** *(Geo-Zone)* | `ZRS` (`3` zones) in Primary + `LRS` (`3`) in Secondary (`6` total) | Both **Zone AND Region** failure | Microsoft's **highest durability (`16 9s`)** recommendation for critical workloads |
| **`RA-GZRS`** | `GZRS` + continuous **Read access** on secondary | Zone + Region failure + read-only geo endpoint | Maximum availability + read throughput |

- **Storage Account Failover (`GRS`/`GZRS`):** If the primary region goes offline, run an **unplanned customer-managed failover** to promote the secondary region into the new primary (`becomes LRS/ZRS after failover`, then re-enable GRS — *note: because replication is async, recent uncommitted minutes of data may be lost during unplanned failover!*).

---

## 3. Securing Access: Keys, Shared Access Signatures (`SAS`) & Stored Access Policies

### Access Keys (`key1` & `key2`)
- Two **512-bit master keys** granting **full root control** over ALL data inside the Storage Account!
- **Best Practice (`Zero-Downtime Key Rotation`):** Update apps to use `key2` -> regenerate `key1` -> optionally switch back. Prefer **Microsoft Entra ID** or **User Delegation SAS** instead of account keys!

### Three Types of Shared Access Signatures (`SAS`)

| SAS Type | Signed With | Supported Services | Security Level (`AZ-104 Favorite!`) |
|---|---|---|---|
| **`User Delegation SAS`** | **Microsoft Entra ID credentials** (`no Storage Key used!`) | **Blob Storage & Data Lake Gen2 ONLY** | **MOST SECURE!** Invalidated if Entra ID user/role is revoked; max `7 days` lifetime |
| **`Service SAS`** | Storage Account Key | One service (`Blob`, `Queue`, `Table`, or `File`) | Scoped down to specific container/blob/share |
| **`Account SAS`** | Storage Account Key | Multiple services (`Blob + File + Queue + Table`) | Broadest SAS; can grant container creation/deletion |

### Stored Access Policies & SAS Troubleshooting
- **How to Revoke a SAS Early:** A regular ad-hoc SAS token **cannot be revoked individually** unless you rotate the whole Storage Account Key (breaking other apps!) — **UNLESS** you link the SAS to a **Stored Access Policy**!
  - **Stored Access Policy Rule:** Created on a container, share, queue, or table (**max `5` policies per container**). Changing its expiry or deleting the policy **instantly revokes every SAS linked to it!**
- **Common SAS Failure Traps (`Exam Check!`):**
  1. **`Clock Skew`:** Set start time (`st`) **15 minutes in the past** — if a client clock is slightly ahead of UTC, an immediate start time returns `403 AuthenticationFailed`!
  2. **`HTTPS Only (`spr=https`)`:** Enforced by Storage Account default *Secure transfer required*.
  3. **`Allowed IPs (`sip`)`:** Ensure client/NAT public IP matches `sip` filter.

### Network Access & Microsoft Entra RBAC
- **Storage Firewall (`Networking -> Public network access -> Enabled from selected VNets and IP addresses`):** Whitelist public CIDRs, attach **VNet Service Endpoints**, or **Disable Public Access completely** and connect via **Private Endpoint** (`privatelink.blob.core.windows.net`).
- **Entra ID Data-Plane Roles (`No Keys Needed!`):** Assign `Storage Blob Data Reader`, `Storage Blob Data Contributor`, or `Storage File Data SMB Share Contributor` — remember **`Contributor` at control plane does NOT allow reading blobs**; you need a `Data` role!

---

## 4. Data Movement: Azure Storage Explorer & `AzCopy`

| Tool | Use Case & Auth Modes |
|---|---|
| **Azure Storage Explorer** | Cross-platform desktop GUI (`Windows/macOS/Linux`) to browse Blobs, Files, Queues, Tables, generate SAS tokens, manage Tiers, and connect via **Entra ID**, **SAS**, or **Access Key** |
| **`AzCopy` (`CLI v10+`)** | High-speed multi-threaded command-line transfer engine for automating TB-scale copies/syncs (`local <-> Blob/Files` or **Direct Cloud-to-Cloud URL copy!**) |

### Step-by-Step: Authenticate & Copy Data with `AzCopy`
```bash
# 1. Authenticate using Microsoft Entra ID (Recommended - no keys exposed!)
azcopy login

# 2. Recursively upload a local folder into a Blob container
azcopy copy "C:\data\logs\*" "https://mystorage01.blob.core.windows.net/app-logs/" --recursive

# 3. Sync changes only (deletes/updates destination to match source) using SAS
azcopy sync "C:\backups" "https://mystorage01.blob.core.windows.net/backups?<SAS_TOKEN>" --delete-destination=true
```
