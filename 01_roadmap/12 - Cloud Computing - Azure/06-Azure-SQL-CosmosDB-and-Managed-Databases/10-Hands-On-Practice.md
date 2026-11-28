# 10 - Hands-On Practice: Multi-Database Demo Project (Azure SQL, PostgreSQL Flexible Server, Cosmos DB & Redis)

> **Demo Project Objective:** Provision and verify Azure's 4 core managed data services using both **Azure Portal** and **Azure CLI** — deploying an **Azure SQL Serverless Database + Failover Group**, **PostgreSQL Flexible Server with PgBouncer**, **Azure Cosmos DB for NoSQL (Serverless)** with proper Partition Key & Session Consistency, and **Azure Cache for Redis (TLS 6380)**!

---

## 🏗️ Demo Project Architecture

```text
Resource Group: rg-databases-demo (East US + West US DR)
 ├── 1. Azure SQL Logical Server (East US) ── Failover Group ──► Secondary Server (West US)
 │       └── DB: orders-db (Serverless GP_S_Gen5_1, Auto-Pause 60m, Entra ID Admin)
 ├── 2. Azure Database for PostgreSQL Flexible Server (PostgreSQL 16, Standard_B1ms)
 │       └── Built-in PgBouncer enabled (Port 6432) + SSL Required
 ├── 3. Azure Cosmos DB for NoSQL (Serverless, Session Consistency)
 │       └── DB: retail-db → Container: carts (Partition Key: /userId)
 └── 4. Azure Cache for Redis (Basic C0 / Standard C1, TLS 1.2 Port 6380 ONLY!)
```

---

## 🖥️ Part 1: Azure Portal Walkthrough (Visual Setup Essentials)

1. **Azure SQL Database:** Global Search **`SQL databases`** → **`+ Create`**:
   - Create logical server `sql-demo-<rand>` in `East US`, choose **`Use Microsoft Entra-only authentication`** (Zero-Trust!) or SQL + Entra ID, pick **Compute + Storage → General Purpose Serverless** (auto-pause after 60 mins to save money!), check **Networking → Private endpoint** (for prod) or **Add current client IP** (for quick lab test).
   - Explore the server blade → **`Data management` → `Failover groups`** to visualize primary/secondary DNS endpoints (`<fg>.database.windows.net`)!
2. **PostgreSQL Flexible Server:** Search **`Azure Database for PostgreSQL flexible servers`** → **`+ Create`** → Workload: `Development` (`Standard_B1ms`, PostgreSQL 16), inspect **High availability** (`Zone-redundant` toggle for prod!), and after creation visit **`Settings` → `Server parameters`** to toggle `pgbouncer.enabled = ON`.
3. **Azure Cosmos DB:** Search **`Azure Cosmos DB`** → **`+ Create`** → **`Azure Cosmos DB for NoSQL`** → Capacity mode: **`Serverless`** (pay per RU consumed — pennies for labs!). Open **`Data Explorer`** to create database `retail-db`, container `carts` (`/userId`), insert JSON items, and inspect exact **Request Charge (RUs)** on every query!
4. **Azure Cache for Redis:** Search **`Azure Cache for Redis`** → **`+ Create`** → SKU **`Basic C0`** (lab) or **`Standard C1`** (Primary+Replica HA) → verify **`Advanced` → `Non-TLS access only`** stays **UNCHECKED** (enforcing TLS Port `6380`). Open **`Console`** in Portal to run live `SET`/`GET`/`TTL` commands!

---

## 💻 Part 2: Complete Azure CLI End-to-End Implementation

### Step 0: Initialize Variables & Resource Group
```bash
RG="rg-databases-demo"
LOC="eastus"
DR_LOC="westus2"
RAND=$RANDOM
MY_IP=$(curl -s https://ifconfig.me)
SQL_ADMIN_PASS="P@ssw0rdLab!${RAND}"

az group create --name "$RG" --location "$LOC" --tags Environment=Demo Module=06-Databases
```

---

### Step 1: Azure SQL Database (Serverless) + Auto-Failover Group!
```bash
SQL_PRIMARY="sql-primary-${RAND}"
SQL_SECONDARY="sql-dr-${RAND}"

# 1. Create Primary & Secondary Logical SQL Servers
az sql server create --name "$SQL_PRIMARY" --resource-group "$RG" --location "$LOC" \
  --admin-user sqladmin --admin-password "$SQL_ADMIN_PASS" --minimal-tls-version 1.2

az sql server create --name "$SQL_SECONDARY" --resource-group "$RG" --location "$DR_LOC" \
  --admin-user sqladmin --admin-password "$SQL_ADMIN_PASS" --minimal-tls-version 1.2

# 2. Allow ONLY your workstation IP for lab verification (NEVER 0.0.0.0 in prod!)
az sql server firewall-rule create -g "$RG" -s "$SQL_PRIMARY" -n AllowMyIP --start-ip-address "$MY_IP" --end-ip-address "$MY_IP"

# 3. Provision Serverless Azure SQL Database (Auto-pauses after 60 mins idle!)
az sql db create \
  --resource-group "$RG" \
  --server "$SQL_PRIMARY" \
  --name orders-db \
  --edition GeneralPurpose \
  --compute-model Serverless \
  --family Gen5 \
  --capacity 1 \
  --min-capacity 0.5 \
  --auto-pause-delay 60 \
  --backup-storage-redundancy Local

# 4. Create Cross-Region Failover Group (Automatic failover, stable DNS listener!)
az sql failover-group create \
  --name "fg-orders-${RAND}" \
  --resource-group "$RG" \
  --server "$SQL_PRIMARY" \
  --partner-server "$SQL_SECONDARY" \
  --partner-resource-group "$RG" \
  --failover-policy Automatic \
  --grace-period 1 \
  --add-db orders-db

# 5. View the Read/Write and Read-Only Listener DNS endpoints!
echo "RW Listener: fg-orders-${RAND}.database.windows.net"
echo "RO Listener: fg-orders-${RAND}.secondary.database.windows.net"
```

---

### Step 2: Azure Database for PostgreSQL Flexible Server + Built-in PgBouncer
```bash
PG_SERVER="pg-demo-${RAND}"

# 1. Provision PostgreSQL 16 Flexible Server (Burstable B1ms for low-cost lab)
az postgres flexible-server create \
  --resource-group "$RG" \
  --name "$PG_SERVER" \
  --location "$LOC" \
  --admin-user pgadmin \
  --admin-password "$SQL_ADMIN_PASS" \
  --sku-name Standard_B1ms \
  --tier Burstable \
  --storage-size 32 \
  --version 16 \
  --public-access "$MY_IP" \
  --yes

# 2. Create an application database
az postgres flexible-server db create -g "$RG" -s "$PG_SERVER" -d erp_app

# 3. Enable built-in PgBouncer (Port 6432 connection pooling — available on General Purpose/Memory Optimized SKUs!)
# az postgres flexible-server parameter set -g "$RG" -s "$PG_SERVER" --name pgbouncer.enabled --value true

# 4. Verify server status (and test Stop/Start cost-saving feature!)
az postgres flexible-server show -g "$RG" -n "$PG_SERVER" --query "{FQDN:fullyQualifiedDomainName, Version:version, State:state}" -o table
# Cost-saver for Dev/Test: az postgres flexible-server stop -g "$RG" -n "$PG_SERVER"
```

---

### Step 3: Azure Cosmos DB for NoSQL (Serverless + Partition Key Design + Session Consistency)
```bash
COSMOS_ACCT="cosmos-retail-${RAND}"

# 1. Create Serverless Cosmos DB Account with Session Consistency
az cosmosdb create \
  --name "$COSMOS_ACCT" \
  --resource-group "$RG" \
  --locations regionName="$LOC" failoverPriority=0 isZoneRedundant=false \
  --default-consistency-level Session \
  --capabilities EnableServerless

# 2. Create SQL (NoSQL) Database "retail-db"
az cosmosdb sql database create \
  --account-name "$COSMOS_ACCT" \
  --resource-group "$RG" \
  --name retail-db

# 3. Create Container "carts" with High-Cardinality Partition Key "/userId" & 30-day TTL!
az cosmosdb sql container create \
  --account-name "$COSMOS_ACCT" \
  --resource-group "$RG" \
  --database-name retail-db \
  --name carts \
  --partition-key-path "/userId" \
  --ttl 2592000

# 4. Inspect Cosmos DB Endpoint & Consistency Settings
az cosmosdb show -g "$RG" -n "$COSMOS_ACCT" \
  --query "{Endpoint:documentEndpoint, Consistency:consistencyPolicy.defaultConsistencyLevel, Regions:locations[].locationName}" \
  -o table
```
*(Tip: Open **Azure Portal → Cosmos DB → Data Explorer → `retail-db` → `carts` → Items → New Item**, insert `{"id": "cart-101", "userId": "user-42", "items": ["laptop", "mouse"]}`, then query `SELECT * FROM c WHERE c.userId = "user-42"` and check the **Query Stats** tab — notice it consumes ~2.8 RUs as a fast single-partition query!)*

---

### Step 4: Azure Cache for Redis (TLS 1.2 Port 6380 Only!)
```bash
REDIS_NAME="redis-demo-${RAND}"

# 1. Deploy Basic C0 Redis (TLS port 6380 enabled, insecure port 6379 disabled by default!)
# Note: Redis provisioning takes ~10-15 minutes; use --no-wait if running alongside other steps!
az redis create \
  --resource-group "$RG" \
  --name "$REDIS_NAME" \
  --location "$LOC" \
  --sku Basic \
  --vm-size c0 \
  --minimum-tls-version 1.2

# 2. Verify TLS Port 6380 & Hostname
az redis show -g "$RG" -n "$REDIS_NAME" \
  --query "{Host:hostName, SSLPort:sslPort, NonSSLPortEnabled:enableNonSslPort, State:provisioningState}" \
  -o table
```
*(In Azure Portal → `redis-demo-*` → **Console**, test live caching commands: `SET product:9001 '{"name":"Keyboard","price":79}' EX 300`, `GET product:9001`, and `TTL product:9001`!)*

---

## 🧹 Part 3: Cleanup (Stop All Database & Cache Billing!)

```bash
az group delete --name "$RG" --yes --no-wait
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
