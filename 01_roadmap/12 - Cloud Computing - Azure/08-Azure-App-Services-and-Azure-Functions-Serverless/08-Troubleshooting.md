# 08 - Troubleshooting App Services & Functions

> **Focus:** Production runbook for diagnosing and fixing the most frequent Azure App Service, Deployment Slot, Azure Functions, VNet Integration, and Service Bus integration failures.

---

## 🧭 Rapid Diagnostic Triage Matrix

| Symptom / HTTP Status | Most Likely Layer | First Tool to Check |
| :--- | :--- | :--- |
| **`502 Bad Gateway` / `503 Service Unavailable`** | App crash on startup, slot swap cold worker, or SNAT exhaustion | **App Service Diagnostics** → *Availability and Performance* + Log Stream |
| **`500.30` / `500.37` (ASP.NET) or Container Exit** | Missing runtime env var, bad startup command, or port mismatch (`WEBSITES_PORT`) | `az webapp log tail` / Kudu `LogFiles/docker/` |
| **HTTP `403 Ip Forbidden`** | Access Restrictions, Private Endpoint enabled, or Front Door header mismatch | Networking → *Access Restrictions* + `X-Azure-FDID` |
| **Functions Cold Start > 10s or Timeout at 230s** | Consumption Plan cold start or App Service Front-End 230s HTTP idle timeout | Upgrade to **Flex Consumption / Premium** or switch to Async Queue/Durable pattern |
| **Outbound DB/API timeouts under load** | **SNAT Port Exhaustion** (default 128 ports/instance without NAT Gateway) | App Service Metrics → `SnatConnections` / Diagnose and Solve → *SNAT Port Exhaustion* |
| **Key Vault Reference shows raw `@Microsoft.KeyVault(...)`** | Missing Managed Identity RBAC role, firewall blocking KV, or wrong slot identity | App Service → *Environment Variables* → **Status** column (Red X details) |

---

## 🔥 1. `502 Bad Gateway` or Traffic Drops During Deployment Slot Swap

### Symptoms
- Users see intermittent `502 Bad Gateway` or `503 Service Unavailable` for 30–90 seconds immediately after executing a `staging` → `production` slot swap.

### Root Cause
During a swap, App Service applies production slot-sticky settings to the staging worker, triggering an **application recycle**. If no warmup ping path is configured, Azure swaps the virtual IP (VIP) before the recycled app finishes booting (ORM initialization, DI container build, cache warmup).

### Diagnosis & Resolution
1. Configure custom warmup App Settings on **both** Production and Staging slots:
   ```bash
   az webapp config appsettings set \
     --name app-orders-prod \
     --resource-group rg-orders \
     --settings \
       WEBSITE_SWAP_WARMUP_PING_PATH="/health/ready" \
       WEBSITE_SWAP_WARMUP_PING_STATUSES="200,202" \
       WEBSITE_WARMUP_PATH="/health/ready"
   ```
2. Ensure **Always On** (`--always-on true`) is enabled on Basic+ plans so idle staging workers are not unloaded before swap.
3. For heavy apps, use **Swap with Preview** (Phase 1 applies target settings to staging; verify manually; Phase 2 completes VIP swap).

---

## 🌐 2. SNAT Port Exhaustion (`SocketException` / Outbound Timeouts)

### Symptoms
- Outbound HTTPS calls to external APIs, SQL, or Redis intermittently hang or fail with `TaskCanceledException` / `ECONNRESET` during traffic bursts, even though CPU and Memory are below 40%.

### Root Cause
Every App Service instance shares a finite pool of **SNAT ports** (typically 128 pre-allocated per instance on multi-tenant App Service) when connecting to public endpoints. Opening a new `HttpClient` or database connection per request rapidly exhausts all SNAT ports.

### Diagnosis & Resolution
```bash
# Check outbound IP & VNet integration status
az webapp show --name app-orders-prod --resource-group rg-orders \
  --query "{outboundIps:outboundIpAddresses, vnetSubnet:virtualNetworkSubnetId}" -o json
```
1. **Application Fix:** Reuse singleton `HttpClient` (`IHttpClientFactory` in .NET, `requests.Session()` in Python, persistent `http.Agent({ keepAlive: true })` in Node.js) and enable connection pooling.
2. **Network Architecture Fix:** Route Azure PaaS traffic through **VNet Integration + Private Endpoints** (private traffic does **not** consume SNAT ports!).
3. **External Egress Fix:** Attach an **Azure NAT Gateway** to the App Service VNet integration subnet (provides **64,512 SNAT ports per public IP**, up to 16 IPs).

---

## 🐳 3. Linux Web App Container Fails to Start (`Container didn't respond to HTTP pings`)

### Symptoms
- Deployment succeeds, but browsing returns `Application Error` (`503`). Log stream shows:
  `ERROR - Container app-web_0_abc123 didn't respond to HTTP pings on port: 8000, failing site start.`

### Root Cause
1. The container listens on a different port (e.g., `3000` or `5000`) than what App Service probes (`80` by default, or `WEBSITES_PORT`).
2. The app binds to `127.0.0.1` instead of `0.0.0.0`, rejecting probes from the App Service host bridge.
3. Startup takes longer than the default **230 seconds** (`WEBSITES_CONTAINER_START_TIME_LIMIT`).

### Diagnosis & Resolution
```bash
# 1. Stream live container startup logs
az webapp log tail --name app-orders-prod --resource-group rg-orders

# 2. Explicitly map the listening port and extend startup window if needed
az webapp config appsettings set \
  --name app-orders-prod --resource-group rg-orders \
  --settings WEBSITES_PORT="8000" WEBSITES_CONTAINER_START_TIME_LIMIT="600"
```
- Verify inside the app code/CMD that the HTTP server binds to `0.0.0.0:$PORT` (e.g., `gunicorn --bind=0.0.0.0:8000 app:app`).

---

## ⚡ 4. Azure Functions Trigger Not Firing (Queue / Service Bus / Timer)

### Symptoms
- Messages pile up in Azure Service Bus or Storage Queue, yet the Function invocation count stays at `0`.

### Root Cause
1. **Sync Triggers Failure:** After deploying via ZIP/Container or ARM/Bicep without triggering the host sync API, the Azure Functions Scale Controller does not know about newly added triggers.
2. **Broken `AzureWebJobsStorage`:** Functions host requires `AzureWebJobsStorage` for trigger leases and Distributed Locks (especially Timer Triggers and Durable Functions). If Storage public access is disabled without VNet Integration + Private Endpoint, the host crashes silently.
3. **Missing Managed Identity RBAC:** When using identity-based connections (`ServiceBusConnection__fullyQualifiedNamespace`), the Function App's Managed Identity lacks `Azure Service Bus Data Receiver` role.

### Diagnosis & Resolution
```bash
# 1. Force Scale Controller to re-read function.json triggers
az rest --method POST \
  --uri "https://management.azure.com/subscriptions/<SUB_ID>/resourceGroups/rg-orders/providers/Microsoft.Web/sites/func-orders-prod/syncfunctiontriggers?api-version=2022-03-01"

# 2. Verify host health endpoint & inspect Application Insights traces
az functionapp log tail --name func-orders-prod --resource-group rg-orders
```
- Confirm `Storage Blob Data Owner` + `Storage Queue Data Contributor` + `Storage Table Data Contributor` roles are assigned if using Identity-based `AzureWebJobsStorage__accountName`.

---

## 🔐 5. Key Vault Reference Fails to Resolve in App Settings

### Symptoms
- Application throws connection-string parsing errors because it reads literal text `@Microsoft.KeyVault(SecretUri=...)` instead of the secret value.

### Root Cause & Fix Checklist
1. **Slot Identity Oversight:** Deployment slots have **separate** System-Assigned Managed Identities! Granting `Key Vault Secrets User` only to the Production slot leaves the Staging slot unauthorized. Prefer a **User-Assigned Managed Identity** shared across slots or assign RBAC to both slots (`keyVaultReferenceIdentity`).
2. **Key Vault Firewall:** If Key Vault blocks public access, enable **VNet Integration** on the App Service, configure a **Private Endpoint** for Key Vault, and set `vnetRouteAllEnabled = true` plus `keyVaultReferenceIdentity`.
3. **Verification Command:**
   ```bash
   az webapp config appsettings list --name app-orders-prod --resource-group rg-orders -o table
   # Inspect resolution status via ARM REST API:
   az rest --method POST --uri "https://management.azure.com/subscriptions/<SUB_ID>/resourceGroups/rg-orders/providers/Microsoft.Web/sites/app-orders-prod/config/configreferences/appsettings/list?api-version=2022-03-01"
   ```

---

## ⏱️ 6. HTTP Request Hard-Terminated at 230 Seconds (`500` / `504`)

### Symptoms
- Long-running HTTP API requests or HTTP-triggered Azure Functions always fail at **exactly 230 seconds**, even though `functionTimeout` in `host.json` is set to `00:10:00`.

### Root Cause
The Azure Load Balancer sitting in front of App Service and Azure Functions enforces a **non-configurable 230-second (3.83-minute) TCP idle timeout** on HTTP requests.

### Resolution
- Never process multi-minute workloads synchronously over HTTP. Refactor to the **Async Request-Reply Pattern**:
  1. HTTP endpoint enqueues a message into Service Bus / starts a **Durable Functions Orchestration** and immediately returns `202 Accepted` with a `Location` status URL.
  2. Client polls the status URL (or receives a webhook/SignalR push) until completion.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
