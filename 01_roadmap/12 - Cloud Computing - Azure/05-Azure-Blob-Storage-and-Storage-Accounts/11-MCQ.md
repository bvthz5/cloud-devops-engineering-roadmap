# 11 - MCQ: Azure Storage Accounts, Blob Storage, Security & Files

> **Focus:** AZ-104 & AZ-305 exam-calibrated scenario questions covering Redundancy tiers, Blob Types, Access Tiers & Early Deletion Penalties, SAS types, Immutability (WORM), ADLS Gen2, and Azure Files.

---

### Question 1
Your production application requires the **highest possible durability (16 nines)**, synchronous protection against a single datacenter (AZ) outage, AND **read-only access to the paired secondary region** during a primary region outage. Which Storage redundancy option must you select?
- A) `ZRS`
- B) `GRS`
- C) `GZRS`
- D) **`RA-GZRS`**

### Question 2
A team uploads 500 GB of compliance logs directly to the **Archive** access tier, then realizes 20 days later that they need to delete the files. What happens to their Azure bill?
- A) They pay only for the 20 days stored
- B) Azure charges an **early deletion penalty for the remaining 160 days** (Archive tier minimum retention is **180 days**)
- C) Deletion is completely blocked for 180 days
- D) Azure automatically refunds the Archive fee

### Question 3
Which Blob Type is specifically optimized for **distributed logging and telemetry** where multiple writers strictly append new blocks to the end of a file without modifying existing data?
- A) Block Blob
- B) **Append Blob**
- C) Page Blob
- D) Ephemeral Blob

### Question 4
Your security architect mandates **disabling Shared Account Key access (`allowSharedKeyAccess = false`)** on all Storage Accounts, yet external partners still need temporary 2-hour download links for individual invoices. Which SAS type works WITHOUT Account Keys?
- A) Account SAS
- B) Service SAS
- C) **User Delegation SAS** (signed with Microsoft Entra ID credentials!)
- D) SAS tokens cannot work when Shared Keys are disabled

### Question 5
You accidentally shared a **Service SAS token** (not bound to a Stored Access Policy) valid for 60 days on a public forum. What is the **ONLY** way to immediately invalidate that specific ad-hoc SAS token?
- A) Delete the container's soft-delete policy
- B) **Rotate/Regenerate the Storage Account Access Key** that signed the SAS token
- C) Run `az storage account revoke-delegation-keys`
- D) Change the blob's access tier from Hot to Cool

### Question 6
How does binding a Service SAS token to a **Stored Access Policy** improve security operations?
- A) It encrypts the blob with Customer-Managed Keys
- B) It lets you **modify expiry/permissions or revoke the SAS instantly** by updating/deleting the Stored Access Policy without regenerating the Storage Account Access Key!
- C) It bypasses the Storage Firewall
- D) It extends User Delegation SAS expiry beyond 7 days

### Question 7
An auditor demands **SEC 17a-4 WORM (Write-Once, Read-Many)** storage where **not even a Subscription Owner** can delete or overwrite financial records for 7 years. Which Azure Storage feature meets this requirement?
- A) A `CanNotDelete` Resource Lock on the Storage Account
- B) Blob Soft Delete set to 365 days
- C) **Locked Time-Based Immutable Storage Policy** (at container or version level)
- D) Disabling Public Blob Access

### Question 8
Why does Apache Spark / Databricks perform directory renames dramatically faster on **Azure Data Lake Storage Gen2 (HNS enabled)** compared to standard flat Blob Storage?
- A) ADLS Gen2 stores files in RAM instead of disks
- B) Flat Blob Storage simulates folders via prefixes (requiring copying & deleting every blob), whereas **HNS provides true atomic directory metadata operations** in milliseconds!
- C) ADLS Gen2 disables TLS encryption for speed
- D) Standard Blob Storage cannot store Parquet files

### Question 9
An Azure VM in `East US` accesses a Storage Account in `East US` whose firewall is set to **Selected networks**. Adding the VM's **Public IP** to the Storage Firewall still results in `403 AuthorizationFailure`. Why?
- A) Storage Firewalls only support IPv6
- B) Traffic from an Azure VM to a Storage Account in the **same region** uses internal Azure private IPs (not the VM's Public IP); you must add a **VNet Service Endpoint (`Microsoft.Storage`)** or **Private Endpoint**!
- C) Public IPs take 24 hours to propagate to Storage Firewalls
- D) VMs cannot connect to Storage Accounts in the same region

### Question 10
A client attempts to download a blob sitting in the **Archive** tier and receives HTTP `409 BlobArchived`. What must be done before the file can be read?
- A) Rotate the Storage Account Access Key
- B) **Rehydrate** the blob to an online tier (`Hot`, `Cool`, or `Cold`) via `set-tier` or copy-blob (1–15 hours depending on priority)
- C) Enable Soft Delete on the container
- D) Convert the blob from Block Blob to Page Blob

### Question 11
Remote branch employees try mounting an **Azure File Share** over SMB directly from their home/office internet and experience connection timeouts. What is the most common cause?
- A) Azure Files only supports Linux NFS, not Windows SMB
- B) ISPs and corporate firewalls commonly block outbound **TCP Port 445**; use **VPN/ExpressRoute + Private Endpoint** or **Azure File Sync** (over HTTPS 443)
- C) Azure Files requires `allowBlobPublicAccess = true`
- D) Azure Files only works on `Standard_GRS` accounts

### Question 12
You need to upload **60 TB** of historical media files from an on-premises datacenter with only a **50 Mbps** internet connection within 2 weeks. Which Azure migration option should you choose?
- A) `AzCopy` over the 50 Mbps link (would take > 110 days!)
- B) **Azure Data Box** (offline encrypted physical appliance shipped via carrier)
- C) Azure Portal browser drag-and-drop upload
- D) Azure File Sync

---

<details>
<summary><strong>✅ Click to Reveal Answer Key & Explanations</strong></summary>

1. **D) `RA-GZRS`** — Combines ZRS (3 AZs in primary region) + async replication to paired region (16 nines durability) + read-only access to the `-secondary` endpoint (`99.99%` read SLA).
2. **B) Early deletion penalty for the remaining 160 days** — Minimum retention windows: **Cool = 30d**, **Cold = 90d**, **Archive = 180d**.
3. **B) Append Blob** — Built strictly for append-only writes such as audit logs and telemetry streams.
4. **C) User Delegation SAS** — Signed using Microsoft Entra ID credentials (max 7-day expiry, works with Shared Keys completely disabled, revocable independently).
5. **B) Rotate/Regenerate the Storage Account Access Key that signed the SAS token** — Ad-hoc Account/Service SAS tokens are stateless signatures; rotating the signing key is the only instant revocation.
6. **B) Lets you modify expiry/permissions or revoke the SAS instantly without rotating the Account Key** — Up to 5 Stored Access Policies per container.
7. **C) Locked Time-Based Immutable Storage Policy** — Once locked, neither Owners nor Microsoft can delete/overwrite protected blobs until retention expires. (Resource Locks only block ARM control plane, NOT blob data-plane deletes!)
8. **B) HNS provides true atomic directory metadata operations** — Eliminates O(N) blob copy+delete overhead and adds POSIX ACLs.
9. **B) Same-region VM-to-Storage traffic routes over internal private Azure IPs** — Always use **Private Endpoints** (preferred) or **VNet Service Endpoints** for Azure-to-Storage access.
10. **B) Rehydrate the blob to an online tier (`Hot`, `Cool`, or `Cold`)** — High priority rehydrates blobs < 10 GB in < 1 hour; Standard takes up to 15 hours.
11. **B) ISPs/firewalls block outbound TCP Port 445** — Use VPN/ExpressRoute with Private Endpoints or Azure File Sync over HTTPS 443.
12. **B) Azure Data Box** — 60 TB over 50 Mbps takes ~111 days at 100% saturation; an 80 TB encrypted Azure Data Box completes offline ingestion in days!

</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
