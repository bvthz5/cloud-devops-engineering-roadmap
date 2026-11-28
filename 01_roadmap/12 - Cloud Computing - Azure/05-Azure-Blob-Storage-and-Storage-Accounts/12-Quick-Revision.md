# 12 - Quick Revision: Azure Storage Cheat Sheet

> **Focus:** Rapid exam & interview recall covering Storage Account types, 6 Redundancy models, Blob Types & Access Tiers, Security (Entra ID, SAS, WORM), Networking, ADLS Gen2, and Azure Files.

---

## 📦 1. Storage Account Naming, Kinds & Redundancy Matrix

- **Naming Rule:** `3–24` chars, **lowercase letters & numbers ONLY**, **globally unique** (`https://<name>.blob.core.windows.net`).
- **Default Account Kind:** **`StorageV2`** (General Purpose v2 — supports Blobs, Files, Queues, Tables, Access Tiers, Lifecycle, Static Web, ADLS Gen2).
- **Premium Dedicated Kinds:** `BlockBlobStorage` (ultra-low latency SSD objects), `FileStorage` (high-IOPS SMB/NFSv4.1 shares), `PageBlob`.

| Redundancy | Copies | Durability | Read SLA | Primary Protection |
| :--- | :---: | :---: | :---: | :--- |
| **LRS** | 3 (1 DC) | `11 nines` | `99.9%` | Rack/disk failure |
| **ZRS** | 3 (3 AZs, sync) | `12 nines` | `99.9%` | Full datacenter (AZ) outage |
| **GRS / RA-GRS** | 6 (3+3 async) | `16 nines` | `99.9% / 99.99%` | Regional disaster (+ Secondary Read) |
| **GZRS / RA-GZRS** | 6 (3 ZRS + 3 async) | **`16 nines`** | `99.9% / 99.99%` | **Both AZ & Regional disasters!** |

---

## 🧊 2. Blob Types & Access Tier Retention Cheat Table

- **Block Blob** (up to ~190.7 TiB): Images, videos, backups, Parquet, static web (**99% of workloads**).
- **Append Blob** (up to ~195 GiB): Strictly append-only logs & audit streams.
- **Page Blob** (up to 8 TiB): Random 512-byte I/O (VM VHD disks).

| Access Tier | Online? | Min Retention (Early Deletion Penalty) | Rehydration Time |
| :--- | :---: | :---: | :--- |
| **Hot** | ✅ Instant | None | Instant |
| **Cool** | ✅ Instant | **30 days** | Instant |
| **Cold** | ✅ Instant | **90 days** | Instant |
| **Archive** | ❌ **Offline** | **180 days** | **Standard:** up to 15 hrs \| **High (< 10 GB):** < 1 hr |

---

## 🔐 3. Security, SAS, Protection & Data Services

- **Auth Priority (Best → Worst):** **1. Microsoft Entra ID RBAC** (`Storage Blob Data Contributor`, disable Shared Keys!) → **2. User Delegation SAS** (Entra ID signed, max **7 days**, works without Account Keys!) → **3. Service SAS + Stored Access Policy** (instant revocation!) → **4. Ad-hoc SAS** (must rotate Account Key to revoke!) → **5. Shared Account Keys** (avoid!).
- **Data Protection:**
  - **Soft Delete** (1–365d recycle bin) + **Versioning** + **PITR** (container timestamp rollback).
  - **Locked WORM Immutability** (Time-Based / Legal Hold): Blocks even **Subscription Owners** (SEC 17a-4 / ransomware defense!).
- **ADLS Gen2 (`--hns true`):** Adds true atomic directory operations + **POSIX ACLs** + `abfss://` + SFTP support.
- **Azure Files:** Shared **SMB 3.1.1** (TCP `445` — often blocked by ISPs; use VPN/Private Endpoint!) or **NFS v4.1** (Premium only); **Azure File Sync** caches cloud file shares on on-prem Windows Servers over HTTPS `443`.
- **Static Website:** Special **`$web`** container; supports custom index/404 pages (pair with **Azure Front Door** for custom HTTPS domain!).

---

## 💻 4. Essential Storage CLI One-Liners

```bash
# Always authenticate with Entra ID (--auth-mode login) instead of Account Keys!
az storage blob upload --account-name <STG> -c <CONT> -n app.zip -f ./app.zip --auth-mode login

# Generate 1-hour Read-Only User Delegation SAS (Zero Account Keys!)
az storage blob generate-sas --account-name <STG> -c <CONT> -n app.zip --permissions r \
  --expiry "$(date -u -d '+1 hour' '+%Y-%m-%dT%H:%MZ')" --https-only --auth-mode login --as-user -o tsv

# Rehydrate an Archived blob with High Priority
az storage blob set-tier --account-name <STG> -c backups -n old.bak --tier Cool --rehydrate-priority High --auth-mode login

# Revoke ALL User Delegation SAS tokens immediately
az storage account revoke-delegation-keys --name <STG> -g <RG>
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (06-Azure-SQL-CosmosDB-and-Managed-Databases) →](../06-Azure-SQL-CosmosDB-and-Managed-Databases/01-Azure-SQL-Database-Single-Elastic-Pool-Managed-Instance.md) |
