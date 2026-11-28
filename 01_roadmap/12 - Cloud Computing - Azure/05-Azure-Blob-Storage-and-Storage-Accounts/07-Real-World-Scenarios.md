# 07 - Real-World Scenarios: Enterprise Azure Storage & Data Lake Architectures

> **Focus:** Designing real-world Azure Storage solutions covering Automated Lifecycle Cost Optimization, Ransomware-Proof WORM Immutable Compliance Storage, Zero-Secret User Delegation SAS + Private Endpoints, ADLS Gen2 Enterprise Data Lakes, and Hybrid Azure File Sync.

---

## 📊 Scenario 1: Multi-Petabyte FinOps Lifecycle Tiering (Cutting Storage Costs by 82%)

### Problem Statement
A global medical imaging SaaS company stores 400 TB of DICOM diagnostic scans and audit logs in Azure Blob Storage (**Hot tier**, **RA-GZRS**), paying over **\$18,000/month**. Access telemetry reveals:
- 95% of reads happen within the first **30 days** of scan upload.
- Days 31–90: occasional physician reviews.
- Days 91–180: rare quarterly QA spot checks.
- Days 181–2,555 (7 years): strict HIPAA legal retention; almost zero reads!

### Production Lifecycle Management Architecture

```text
  Upload Day 0           Day 30                Day 90               Day 180               Day 2555 (7 yrs)
 ┌──────────────┐      ┌──────────────┐      ┌──────────────┐      ┌──────────────┐      ┌──────────────┐
 │   HOT TIER   │─────►│  COOL TIER   │─────►│  COLD TIER   │─────►│ ARCHIVE TIER │─────►│ AUTO-DELETE  │
 │ ~\$0.018/GB  │      │ ~\$0.010/GB  │      │ ~\$0.0036/GB │      │ ~\$0.00099/GB│      │  \$0.00/GB   │
 │ Instant read │      │ 30-day min   │      │ 90-day min   │      │ 180-day min  │      │ Zero manual  │
 │              │      │              │      │              │      │ Rehydrate:   │      │ scripts!     │
 │              │      │              │      │              │      │ 1–15 hours   │      │              │
 └──────────────┘      └──────────────┘      └──────────────┘      └──────────────┘      └──────────────┘
```

### Engineering Safeguards
1. **Early Deletion Penalty Awareness:** Never prematurely move or delete blobs before the tier's minimum retention window (**Cool = 30 days**, **Cold = 90 days**, **Archive = 180 days**) — Azure charges pro-rated early-deletion fees!
2. **Lifecycle Rule Filters:** Scope lifecycle rules using `prefixMatch: ["scans/"]` or **Blob Index Tags** (`tier=audit`) so active configuration blobs never accidentally archive into offline storage.
3. **High-Priority Rehydration Runbook:** Document the `az storage blob set-tier --rehydrate-priority High` procedure (rehydrates blobs < 10 GB in **< 1 hour** instead of Standard 15 hours) for emergency legal discovery requests.

---

## 🔒 Scenario 2: Ransomware-Proof Compliance Vault (WORM Immutability + Zero Shared Keys)

### Problem Statement
A financial broker must comply with **SEC Rule 17a-4(f)** and protect audit logs against both external ransomware and a compromised Subscription `Owner` attempting to delete evidence.

### Defense-in-Depth Architecture
1. **Disable Shared Account Keys Completely (`--allow-shared-key-access false`):** Forces 100% of data-plane requests to authenticate via **Microsoft Entra ID RBAC** (fully logged and governed by Conditional Access & PIM!).
2. **Enable Version-Level Immutable Storage (WORM — Write Once, Read Many):**
   - Enable **Blob Versioning** + **Time-Based Retention Policy** (e.g., 7 years) in **`Locked`** state.
   - Once **Locked**, **not even a Subscription Owner or Microsoft Support** can shorten the retention period, modify, or delete locked blobs or the parent Storage Account until the retention timer expires!
3. **Soft Delete + Private Endpoint + CMK:**
   - Enable **Blob Soft Delete** (30 days) and **Container Soft Delete** (30 days) for non-locked operational containers.
   - Disable public network access (`--public-network-access Disabled`), expose strictly via **Private Endpoint**, and encrypt with **Customer-Managed Keys (CMK)** stored in Azure Key Vault HSM.

---

## 📈 Scenario 3: Enterprise Analytics Data Lake (ADLS Gen2 + Hierarchical Namespace)

### Problem Statement
A data engineering team runs Apache Spark (Databricks / Microsoft Fabric) pipelines processing 50 million daily JSON/Parquet files. Running directory renames (`mv /staging/2026-05-01 /curated/2026-05-01`) on standard flat Blob Storage takes **45 minutes** because flat blob storage fakes directories by copying and deleting every single object!

### Solution: Azure Data Lake Storage Gen2 (HNS Enabled)
- Enable **Hierarchical Namespace (`--hns true`)** on a **StorageV2** account at creation time!
- **True Atomic Directory Operations:** Renaming or deleting a directory with 100,000 Parquet files executes as a **single atomic metadata operation in milliseconds** instead of 100,000 copy+delete API calls!
- **Dual Fine-Grained Authorization:** Combines **Azure RBAC** (container-level) with **POSIX-style Access Control Lists (ACLs)** (`rwx`) at individual directory and file granularity!
- **Multi-Protocol Access:** Access the exact same data seamlessly via `abfss://` (Hadoop/Spark driver), Blob REST API, or **SFTP on Azure Blob Storage** for legacy third-party bank file feeds.

---

## 🏢 Scenario 4: Modernizing Branch-Office File Servers with Azure File Sync

### Problem Statement
A construction firm has 15 regional offices, each running aging Windows File Servers storing 12 TB of AutoCAD blueprints. Local disks constantly fill up, WAN links are slow, and backups fail frequently.

### Solution: Azure Files (Premium/Standard SMB 3.1.1) + Azure File Sync
- Provision centralized **Azure File Shares** (with **Microsoft Entra Kerberos** / AD DS NTFS ACL integration) as the single cloud source of truth.
- Install the **Azure File Sync Agent** on each branch office Windows Server with **Cloud Tiering** enabled (e.g., keep 20% local disk free).
- **Result:** Frequently opened blueprints cache locally at Gigabit LAN speed, older files transparently tier off to Azure Files (leaving lightweight NTFS reparse pointers), and if a branch server burns down, a fresh Windows Server restores full namespace access in minutes!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Azure Files Azure Disks and Storage Sync](./06-Azure-Files-Azure-Disks-and-Storage-Sync.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
