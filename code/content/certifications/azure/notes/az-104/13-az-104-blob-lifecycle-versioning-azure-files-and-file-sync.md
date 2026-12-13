# AZ-104 Storage (`Domain 2`): Blob Lifecycle, Tiers, Versioning, Azure Files & Sync

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Domain 2: Implement and manage storage (15–20%)* — *Configure Azure Files and Azure Blob Storage* (Blob Access Tiers & Rehydration, Lifecycle Management JSON, Soft Delete/Versioning/Immutability/Object Replication, Azure Files SMB/NFS, Entra Identity Auth & Azure File Sync Cloud Tiering).

---

## 1. Azure Blob Storage: Containers, Tiers & Lifecycle Management

### Public Access & Container Settings
- **Account-level setting:** `Allow Blob anonymous access` is **Disabled by default** for security.
- Container anonymous access levels (when account allows): `Private` (auth required), `Blob` (anonymous read for blobs only), `Container` (anonymous read + container listing).

### Blob Access Tiers (`Hot -> Cool -> Cold -> Archive`)

| Access Tier | Storage Cost | Access / Read Cost | Minimum Retention (`Early Deletion Penalty!`) | Availability / Latency |
|---|---|---|---|---|
| **`Hot`** | Highest | Lowest | None (`0 days`) | Instant (`ms`) — frequently accessed data |
| **`Cool`** | Lower than Hot | Higher | **`30 days`** | Instant (`ms`) — backups, `>30` days cold storage |
| **`Cold`** | Lower than Cool | Higher than Cool | **`90 days`** | Instant (`ms`) — infrequently accessed `>90` days |
| **`Archive`** | **Lowest (`pennies/TB`)** | Highest | **`180 days`** | **OFFLINE!** Cannot read until **Rehydrated** (`Standard`: up to **`15 hours`**, `High Priority`: `< 1 hour` for `<20 GB`)! |

> **Exam Rule (`Archive Blob`):** To move an `Archive` blob back to `Hot` or `Cool` **without disturbing the archived copy during wait time**, copy the blob to another blob/tier (which rehydrates cleanly) or change its tier and wait for rehydration! Moving out of `Cool`/`Cold`/`Archive` before `30`/`90`/`180` days incurs a prorated **early deletion charge**.

### Step-by-Step: Configure Automated Blob Lifecycle Management (`JSON Rule`)
Instead of moving blobs manually, create **Lifecycle Management Rules** (`Data management -> Lifecycle management -> + Add a rule`):

```json
{
  "rules": [
    {
      "enabled": true,
      "name": "tier-and-purge-old-logs",
      "type": "Lifecycle",
      "definition": {
        "actions": {
          "baseBlob": {
            "tierToCool": { "daysAfterModificationGreaterThan": 30 },
            "tierToArchive": { "daysAfterModificationGreaterThan": 90 },
            "delete": { "daysAfterModificationGreaterThan": 365 }
          }
        },
        "filters": {
          "blobTypes": ["blockBlob"],
          "prefixMatch": ["app-logs/"]
        }
      }
    }
  ]
}
```

---

## 2. Blob Protection: Soft Delete, Versioning, Immutability & Object Replication

| Feature | Exact Behavior & Exam Constraints |
|---|---|
| **Soft Delete (`Blobs` & `Containers`)** | Keeps deleted blobs/snapshots/containers recoverable for **`1` to `365` days** (`7 days` default) |
| **Blob Versioning** | Automatically assigns a unique timestamp **version ID** on every write/overwrite (`requires storage v2`; independent of snapshots) |
| **Blob Snapshots** | Read-only point-in-time copy of a blob created **manually/on-demand**; restoring replaces base blob |
| **Immutable Storage (`WORM`)** | Write-Once, Read-Many compliance protection (`SEC 17a-4`, `HIPAA`): **Time-based retention policies** & **Legal holds** (`version-level` or `container-level`) — blocks deletion/overwrite even by Subscription Owners when locked! |
| **Object Replication** | Asynchronously copies block blobs from a **Source Storage Account -> Destination Storage Account** across regions. **REQUIRES Blob Versioning enabled on BOTH accounts AND Blob Change Feed enabled on the Source account!** |

---

## 3. Azure Files (`SMB / NFS`), Snapshots & Identity-Based Auth

**In simple words:** **Azure Files** gives you fully managed cloud network file shares mountable simultaneously by Windows (`SMB :445`), macOS, and Linux (`SMB` or `NFSv4.1` on Premium) VMs or on-premises servers.

| Azure Files Feature | Exact Configuration & Rules |
|---|---|
| **Share Tiers** | **Transaction optimized**, **Hot**, **Cool** (`Standard GPv2`), and **Premium** (`FileStorage` SSD, supports `NFS 4.1` & `SMB Multichannel`) |
| **Share Soft Delete & Snapshots** | Recover deleted entire File Shares (`1–365 days`); take read-only **Share Snapshots** to restore individual accidentally deleted files via Windows *"Previous Versions"* tab or Portal |
| **Identity-Based SMB Authentication** | Supports: (1) **On-premises AD DS** (synced via Entra Connect), (2) **Microsoft Entra Domain Services**, (3) **Microsoft Entra Kerberos** (for cloud-only / hybrid Entra joined Windows devices) |
| **Azure RBAC for Files** | `Storage File Data SMB Share Reader` / `Contributor` / `Elevated Contributor` (controls share-level + NTFS Windows ACL enforcement!) |

### Step-by-Step: Mount an Azure File Share & Take a Snapshot
1. Open Storage Account -> **Data storage -> File shares -> + File share**.
2. Choose **Tier** (`Transaction optimized` / `Hot` / `Cool`) -> click **Create**.
3. Open the share -> **Connect** -> choose `Windows`, `Linux`, or `macOS` -> copy the generated PowerShell (`New-PSDrive` with `port 445` check) or Bash `mount -t cifs` script.
4. Under **Operations -> Snapshots -> + Add snapshot** to capture a point-in-time file backup before risky app upgrades!

---

## 4. Azure File Sync (`Hybrid Cloud Tiering`)

**Azure File Sync** turns on-premises **Windows Server** (`2012 R2`–`2022`) machines into fast local caches for an **Azure File Share**, freeing up local disk space via **Cloud Tiering**.

### Architecture Components (`4` Exact Objects!)
1. **Storage Sync Service:** Top-level Azure management resource in the same region as your Storage Account.
2. **Sync Group:** Defines the sync topology consisting of **1 Cloud Endpoint** + **1 or more Server Endpoints**.
3. **Cloud Endpoint:** Points directly to an existing **Azure File Share**.
4. **Registered Server & Server Endpoint:** Your on-prem Windows Server installed with the **Azure File Sync Agent**, pointing to a local folder (`e.g., D:\CorpShares`) — *cannot sync directly onto a Server OS `C:\` system drive cleanly with Cloud Tiering!*

### Step-by-Step: Deploy Azure File Sync & Enable Cloud Tiering
1. Create a **Storage Sync Service** in the Azure Portal.
2. Download & install the **Azure File Sync Agent** on your Windows Server -> sign in with Azure credentials to **Register Server** *(disable IE Enhanced Security first on older Windows Servers!)*.
3. In Azure Portal -> open Storage Sync Service -> **+ Sync group** -> pick the **Azure File Share** (`Cloud Endpoint`).
4. Click **Add server endpoint** -> select your **Registered Server** + local path (`D:\Data`).
5. Toggle **Cloud Tiering = Enabled**:
   - **Volume Free Space Policy:** e.g., `20%` (always keep at least 20% of local NTFS disk free by stubbing least-recently-used files into Azure Files!).
   - **Date Policy:** Tier files not accessed in the last `X` days (e.g., `60` days) to the cloud — users still see the filename locally and seamlessly recall it on double-click!
