# 08 - Troubleshooting Azure Storage Accounts, Blobs, SAS & Firewalls

> **Focus:** Diagnosing production `403 AuthorizationFailure` errors, SAS token clock-skew & revocation issues, Archive tier `BlobArchived` errors, Storage Firewall / Private Endpoint blocks, and SMB Port 445 mounting failures on Azure Files.

---

## 🔍 Quick Storage Diagnostic Triage Matrix

| HTTP Code / Error Code | Most Likely Root Cause | First Diagnostic Check |
| :--- | :--- | :--- |
| `403 AuthorizationPermissionMismatch` | Entra ID caller lacks Data Plane role (`Storage Blob Data Reader/Contributor`) | `az role assignment list --scope <STG_ID>` |
| `403 AuthorizationFailure` (`IP not authorized`) | Storage Firewall enabled (`DefaultAction=Deny`), missing client IP or Private DNS link | Check Storage **Networking** blade + `nslookup` |
| `403 AuthenticationFailed` (SAS Token) | SAS expired, clock skew (`--start` in future), missing `sp` permission, or **Key/Stored Access Policy rotated** | Decode SAS query params (`se`, `st`, `sp`, `sr`, `skoid`) |
| `403 KeyBasedAuthenticationNotPermitted` | Storage Account has `allowSharedKeyAccess = false` (Zero-Trust policy!) | Switch CLI/SDK to `--auth-mode login` (Entra ID / Managed Identity) |
| `409 BlobArchived` | Attempting to read a blob sitting in offline **Archive** tier directly | Rehydrate to Hot/Cool first via `az storage blob set-tier` |
| Azure Files SMB mount timeout | ISP/Corporate firewall blocks outbound **TCP Port 445** | Test with `nc -zv <stg>.file.core.windows.net 445` (use VPN/Private Endpoint!) |

---

## 🚨 Issue 1: `403 AuthorizationFailure` Even When VM Is Inside an Allowed VNet / Trusted Service

### Symptom
A Storage Account has **Networking → Enabled from selected virtual networks and IP addresses** configured, and you added your own office IP or allowed a VNet subnet — yet calls from an Azure VM in the **same region** still fail with `403 This request is not authorized to perform this operation`!

### Root Cause
1. **Same-Region Public IP Bypass Trap:** When an Azure VM in `East US` calls a Storage Account in `East US` via its public endpoint, Azure routes traffic over the internal backbone using **private internal Azure IPs**, NOT the VM's Public IP! Therefore, adding the VM's Public IP to the Storage Firewall **does not work**!
2. **Missing `Microsoft.Storage` Service Endpoint or Private Endpoint:** The VM's subnet lacks a **Service Endpoint (`Microsoft.Storage`)** or **Private Endpoint + Private DNS Zone**.

### Fix
```bash
# Option A (Zero-Trust Recommended): Deploy a Private Endpoint + privatelink.blob.core.windows.net DNS Zone!

# Option B (Quick VNet Firewall Fix): Enable Microsoft.Storage Service Endpoint on the VM subnet & whitelist it
az network vnet subnet update \
  --resource-group rg-net \
  --vnet-name vnet-app \
  --name snet-app \
  --service-endpoints Microsoft.Storage

az storage account network-rule add \
  --resource-group rg-storage \
  --account-name stappprod01 \
  --vnet-name vnet-app \
  --subnet snet-app
```

---

## 🚨 Issue 2: SAS Token Immediately Rejected (`403 AuthenticationFailed` / Signature Did Not Match)

### Symptom
A freshly generated Shared Access Signature (SAS) URL fails immediately with `Server failed to authenticate the request. Make sure the value of Authorization header is formed correctly including the signature.`

### Root Cause Checklist
1. **Clock Skew on `st` (Start Time):** Setting `st` (start time) to `now()` fails if client or server clocks differ by even a few seconds! **Best Practice:** Always set start time **15 minutes in the past** (or omit `st` so it activates immediately).
2. **Missing `https` (`spr=https`) or Wrong Resource Type (`srt`):** Trying to list container blobs with an Object-only SAS (`srt=o` instead of `srt=co`), or calling `http://` when Storage enforces `HTTPS only`.
3. **Revoked / Rotated Signing Key or User Delegation Key:** If using an Account/Service SAS and Account Key 1 was rotated, all SAS tokens signed by Key 1 invalidate instantly! If using a **User Delegation SAS** (signed by Entra ID), the generating user's RBAC role was removed or the User Delegation Key expired (max 7 days!).
4. **Shell URL Escaping Bug:** In Bash/PowerShell, forgetting double quotes around a SAS URL containing `&` splits the command in the background!

### Diagnostic & Fix
```bash
# Always quote SAS URLs and inspect decoded parameters!
# Good User Delegation SAS (Entra ID backed, valid 2 hours, read-only, HTTPS only):
EXPIRY=$(date -u -d "+2 hours" '+%Y-%m-%dT%H:%MZ')
az storage blob generate-sas \
  --account-name stappprod01 \
  --container-name invoices \
  --name inv-2026.pdf \
  --permissions r \
  --expiry "$EXPIRY" \
  --https-only \
  --auth-mode login \
  --as-user \
  -o tsv
```

---

## 🚨 Issue 3: `409 BlobArchived` — Cannot Download Historical Backup Immediately

### Symptom
```text
ErrorCode: BlobArchived
This operation is not permitted on an archived blob.
```

### Root Cause
Blobs in the **Archive** access tier sit offline on cold archival hardware and **cannot be read or modified directly**. They must first be **rehydrated** into an online tier (`Hot`, `Cool`, or `Cold`).

### Fix (Direct Tier Change vs. Safe Copy-Rehydration)
```bash
# Option 1: Rehydrate in-place (High priority = < 1 hr for blobs < 10 GB; Standard = up to 15 hrs)
az storage blob set-tier \
  --account-name stappprod01 \
  --container-name backups \
  --name db-2024.bak \
  --tier Cool \
  --rehydrate-priority High \
  --auth-mode login

# Check live rehydration progress ("rehydrate-pending-to-cool" -> disappears when ready!)
az storage blob show \
  --account-name stappprod01 \
  --container-name backups \
  --name db-2024.bak \
  --query "{Tier:properties.blobTier, ArchiveStatus:properties.archiveStatus}" \
  --auth-mode login

# Option 2 (Recommended if original must STAY in Archive to avoid 180-day early deletion penalty!):
# Copy the archived blob to a new online destination blob instead of changing the original's tier!
```

---

## 🚨 Issue 4: Azure Files SMB Mount Fails From On-Premises or Laptop (`Port 445 Blocked`)

### Symptom
Running `net use Z: \\stfiles.file.core.windows.net\share` (Windows) or `mount -t cifs` (Linux) hangs and times out.

### Root Cause
Most residential ISPs and corporate perimeter firewalls block outbound **TCP Port 445 (SMB)** to the public internet to prevent SMBv1/WannaCry-style worm propagation!

### Diagnostic & Fix
```bash
# Test TCP 445 connectivity directly
nc -zv stfiles.file.core.windows.net 445
# Windows PowerShell: Test-NetConnection -ComputerName stfiles.file.core.windows.net -Port 445
```
**Fix:** Never rely on public internet Port 445! Route SMB traffic over **Azure Point-to-Site VPN**, **Site-to-Site VPN**, or **ExpressRoute** to an **Azure Files Private Endpoint** (or use **Azure File Sync** which communicates over standard **HTTPS Port 443**!).

---

## 🚨 Issue 5: `403 KeyBasedAuthenticationNotPermitted` After Security Hardening

### Symptom
Legacy scripts running `az storage blob list --account-key <key>` fail after a security policy disables Shared Key authentication (`allowSharedKeyAccess: false`).

### Fix
Migrate all CLI commands, AzCopy jobs, and SDKs (`DefaultAzureCredential`) to **Microsoft Entra ID authentication**:
```bash
# Azure CLI: add --auth-mode login (requires Storage Blob Data Reader/Contributor RBAC role!)
az storage blob list --account-name stappprod01 --container-name appdata --auth-mode login

# AzCopy: authenticate via Entra ID instead of SAS/Keys!
azcopy login
azcopy copy "./local-dir/*" "https://stappprod01.blob.core.windows.net/appdata/" --recursive
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
