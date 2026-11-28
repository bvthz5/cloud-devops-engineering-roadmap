# 10 - Hands-On Practice: Production Blob Storage, Lifecycle Tiering, User Delegation SAS, Static Website & Private Endpoint Demo Project

> **Demo Project Objective:** Build an enterprise-hardened Azure Storage environment from scratch — covering StorageV2 ZRS creation (Portal + CLI), Entra ID RBAC data-plane auth (Zero Account Keys!), Blob Versioning & Soft Delete, Automated Lifecycle Management Policy (Hot → Cool → Cold → Archive → Delete), short-lived **User Delegation SAS**, Static Website hosting (`$web`), and Private Endpoint lockdown!

---

## 🏗️ Demo Project Architecture

```text
Storage Account: stproddemo<rand> (StorageV2 | Standard_ZRS | TLS 1.2 | Shared Key Disabled)
 ├── Data Protection: Blob Versioning + 14-day Blob & Container Soft Delete
 ├── Lifecycle Policy: logs/* → Cool (30d) → Cold (90d) → Archive (180d) → Delete (365d)
 ├── Container: invoices (Private — accessed via Entra ID RBAC + 1-Hr User Delegation SAS)
 ├── Container: $web (Static Website hosted at https://stproddemo<rand>.z13.web.core.windows.net/)
 └── Networking: Private Endpoint (Optional lockdown via privatelink.blob.core.windows.net)
```

---

## 🖥️ Part 1: Azure Portal Walkthrough (Creating a Hardened Storage Account)

1. In **Azure Portal**, search **`Storage accounts`** → click **`+ Create`**:
   - **Basics:** Resource group `rg-storage-demo`, Storage account name `stproddemo<your-random-digits>` (3–24 lowercase alphanumeric, globally unique), Region `East US`, Performance `Standard`, Redundancy **`Zone-redundant storage (ZRS)`**.
   - **Advanced:**
     - `Require secure transfer for REST API operations`: ✅ Checked (HTTPS only)
     - `Allow enabling anonymous access on individual containers`: ❌ **Unchecked** (blocks accidental public blob leaks!)
     - `Enable storage account key access`: ❌ **Unchecked** (Zero-Trust: enforces Entra ID RBAC + User Delegation SAS!)
     - `Minimum TLS version`: **`Version 1.2`**
   - **Data protection:** Enable **Soft delete for blobs (14 days)**, **Soft delete for containers (14 days)**, and **Enable versioning for blobs**.
   - Click **Review + create** → **Create**.
2. **Assign Yourself Data-Plane RBAC:** Open the new Storage Account → **`Access control (IAM)`** → **`+ Add role assignment`** → Role **`Storage Blob Data Contributor`** → Assign to your own user account!
3. **Explore Portal Storage Blades:**
   - **`Data storage` → `Containers`**: Upload blobs using **"Microsoft Entra user account"** auth switch.
   - **`Data management` → `Lifecycle management`**: Visually configure tiering & retention rules.
   - **`Data management` → `Static website`**: Enable `$web` container and copy the Primary Endpoint URL!

---

## 💻 Part 2: Complete Azure CLI End-to-End Implementation

### Step 1: Provision a Hardened Zone-Redundant Storage Account
```bash
RG="rg-storage-demo"
LOC="eastus"
RAND=$RANDOM
STG="stproddemo${RAND}"

az group create --name "$RG" --location "$LOC" --tags Environment=Demo Module=05-Storage

# 1. Create StorageV2 Account (ZRS, TLS 1.2, No Anonymous Public Blobs, No Shared Keys!)
az storage account create \
  --name "$STG" \
  --resource-group "$RG" \
  --location "$LOC" \
  --sku Standard_ZRS \
  --kind StorageV2 \
  --https-only true \
  --min-tls-version TLS1_2 \
  --allow-blob-public-access false \
  --allow-shared-key-access false

# 2. Enable Blob Versioning & 14-Day Soft Delete for Blobs and Containers
az storage account blob-service-properties update \
  --account-name "$STG" \
  --resource-group "$RG" \
  --enable-versioning true \
  --enable-delete-retention true \
  --delete-retention-days 14 \
  --enable-container-delete-retention true \
  --container-delete-retention-days 14

# 3. Grant YOURSELF "Storage Blob Data Contributor" (Required because Shared Keys are disabled!)
STG_ID=$(az storage account show -g "$RG" -n "$STG" --query id -o tsv)
MY_OID=$(az ad signed-in-user show --query id -o tsv)
az role assignment create \
  --assignee-object-id "$MY_OID" \
  --assignee-principal-type User \
  --role "Storage Blob Data Contributor" \
  --scope "$STG_ID"

echo "Waiting 20 seconds for Entra ID RBAC propagation..."
sleep 20
```

### Step 2: Create Private Container, Upload Blobs & Prove Versioning + Soft Delete!
```bash
# 1. Create a private container authenticated purely via Microsoft Entra ID (--auth-mode login)
az storage container create \
  --account-name "$STG" \
  --name "invoices" \
  --auth-mode login

# 2. Upload Version 1 of a file, then overwrite with Version 2
echo "Invoice #1001 - Amount: \$500 (Draft)" > invoice-1001.txt
az storage blob upload --account-name "$STG" --container-name invoices --name "2026/invoice-1001.txt" --file invoice-1001.txt --auth-mode login --overwrite

echo "Invoice #1001 - Amount: \$550 (Final Approved)" > invoice-1001.txt
az storage blob upload --account-name "$STG" --container-name invoices --name "2026/invoice-1001.txt" --file invoice-1001.txt --auth-mode login --overwrite

# 3. List ALL immutable versions preserved automatically!
az storage blob list \
  --account-name "$STG" \
  --container-name invoices \
  --include v \
  --query "[].{Name:name, VersionId:versionId, IsCurrent:isCurrentVersion, Tier:properties.blobTier}" \
  --auth-mode login \
  -o table

# 4. Soft-delete the blob, then undelete it cleanly!
az storage blob delete --account-name "$STG" --container-name invoices --name "2026/invoice-1001.txt" --auth-mode login
az storage blob undelete --account-name "$STG" --container-name invoices --name "2026/invoice-1001.txt" --auth-mode login
```

### Step 3: Generate a Zero-Secret **User Delegation SAS** (Signed by Entra ID!)
Notice we NEVER touch an Account Key — this SAS token is cryptographically backed by Entra ID!

```bash
# Generate a 1-hour Read-Only, HTTPS-only User Delegation SAS (--as-user + --auth-mode login!)
EXPIRY=$(date -u -d "+1 hour" '+%Y-%m-%dT%H:%MZ')
SAS_TOKEN=$(az storage blob generate-sas \
  --account-name "$STG" \
  --container-name invoices \
  --name "2026/invoice-1001.txt" \
  --permissions r \
  --expiry "$EXPIRY" \
  --https-only \
  --auth-mode login \
  --as-user \
  -o tsv)

# Test downloading the private blob directly via curl using the short-lived SAS URL!
curl -s "https://${STG}.blob.core.windows.net/invoices/2026/invoice-1001.txt?${SAS_TOKEN}"
echo ""

# Instant Revocation Test: Revoke ALL User Delegation Keys if leaked!
# az storage account revoke-delegation-keys --name "$STG" --resource-group "$RG"
```

### Step 4: Apply an Automated Multi-Tier Lifecycle Management Policy (JSON)
```bash
cat <<'EOF' > lifecycle-policy.json
{
  "rules": [
    {
      "enabled": true,
      "name": "auto-tier-and-expire-invoices",
      "type": "Lifecycle",
      "definition": {
        "actions": {
          "baseBlob": {
            "tierToCool": { "daysAfterModificationGreaterThan": 30 },
            "tierToCold": { "daysAfterModificationGreaterThan": 90 },
            "tierToArchive": { "daysAfterModificationGreaterThan": 180 },
            "delete": { "daysAfterModificationGreaterThan": 365 }
          },
          "version": {
            "delete": { "daysAfterCreationGreaterThan": 90 }
          }
        },
        "filters": {
          "blobTypes": [ "blockBlob" ],
          "prefixMatch": [ "invoices/" ]
        }
      }
    }
  ]
}
EOF

az storage account management-policy create \
  --account-name "$STG" \
  --resource-group "$RG" \
  --policy @lifecycle-policy.json

# Verify active lifecycle policy
az storage account management-policy show --account-name "$STG" --resource-group "$RG" -o json
```

### Step 5: Host a Serverless Static Website on `$web` Container
```bash
# 1. Enable Static Website hosting (creates the special "$web" container)
az storage blob service-properties update \
  --account-name "$STG" \
  --static-website \
  --index-document index.html \
  --404-document 404.html \
  --auth-mode login

# 2. Create & upload index.html and 404.html
echo "<h1>Azure Blob Static Website Live!</h1><p>Hosted serverless on \$web container.</p>" > index.html
echo "<h1>404 - Page Not Found</h1>" > 404.html

az storage blob upload --account-name "$STG" --container-name '$web' --name index.html --file index.html --content-type text/html --auth-mode login --overwrite
az storage blob upload --account-name "$STG" --container-name '$web' --name 404.html --file 404.html --content-type text/html --auth-mode login --overwrite

# 3. Retrieve and curl the live HTTPS Static Website URL!
WEB_URL=$(az storage account show -g "$RG" -n "$STG" --query "primaryEndpoints.web" -o tsv)
echo "Static Website Endpoint: $WEB_URL"
curl -s "$WEB_URL"
```

### Step 6: Optional Production Network Lockdown (Private Endpoint)
```bash
# Create VNet + disable public network access + attach Private Endpoint for "blob"
az network vnet create -g "$RG" -n vnet-stg-demo --address-prefixes 10.50.0.0/16 --subnet-name snet-pe --subnet-prefixes 10.50.1.0/24
az storage account update -g "$RG" -n "$STG" --public-network-access Disabled
az network private-endpoint create -g "$RG" -n pe-stg-blob --vnet-name vnet-stg-demo --subnet snet-pe \
  --private-connection-resource-id "$STG_ID" --group-id blob --connection-name conn-stg-blob
```

---

## 🧹 Part 3: Cleanup

```bash
rm -f invoice-1001.txt lifecycle-policy.json index.html 404.html
az group delete --name "$RG" --yes --no-wait
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
