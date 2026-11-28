# 12 - Quick Revision: App Services & Serverless Cheat Sheet

> **Rapid Review:** Tiers, slots, networking, Azure Functions hosting plans, messaging comparisons, and essential CLI commands.

---

## 📊 1. App Service Plan Pricing Tiers Matrix

| Tier | Compute Isolation | Max Instances | Deployment Slots | Autoscale | VNet Integration / Private Endpoint | Availability Zones |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Free (F1) / Shared (D1)** | Shared multi-tenant | 1 | 0 | No | No | No |
| **Basic (B1–B3)** | Dedicated VM | 3 | 0 | Manual only | Regional VNet (Linux/Win) | No |
| **Standard (S1–S3)** | Dedicated VM | 10 | **5** | Yes | Yes (VNet Int + PE) | No |
| **Premium v3 (P0v3–P5mv3)** | Dedicated VM (Fast SSD) | 30 | **20** | Yes | Yes (VNet Int + PE) | **Yes (min 3 inst)** |
| **Isolated v2 (ASE v3)** | **Single-Tenant VNet** | **200** | **20** | Yes | Full ILB VNet Isolation | **Yes** |

---

## 🔄 2. Deployment Slots Quick Rules
- **Swapped:** App code, runtime version, non-sticky App Settings & Connection Strings, Always On, WebSockets.
- **Sticky (Never Swapped):** Custom domains, TLS bindings, Scale rules, Access Restrictions, Managed Identities, and settings marked **Deployment Slot Setting**.
- **Zero-Downtime Must-Haves:** Enable `Always On`, configure `WEBSITE_SWAP_WARMUP_PING_PATH="/health"`, and use **Swap with Preview** for high-risk schema changes.
- **Hidden Danger:** All slots share the **same App Service Plan CPU/RAM**—never load-test a staging slot on your production Plan!

---

## ⚡ 3. Azure Functions Hosting Plans & Limits

| Plan | Cold Starts | Default / Max Timeout | VNet Integration | Scale-to-Zero | Best For |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Consumption** | Yes | 5 min / 10 min | No | Yes | Simple public event scripts & low cost |
| **Flex Consumption** | Optional **Always Ready** | 30 min / Unbounded | **Yes** | Yes | Modern Linux serverless APIs & private queues |
| **Elastic Premium (EP)** | **Zero** (Pre-warmed) | 30 min / Unbounded | **Yes** | No (min 1) | Predictable zero-cold-start / Windows VNet |
| **Dedicated (ASP)** | None (Always On) | 30 min / Unbounded | **Yes** | No | Utilizing spare capacity on existing App Service Plan |

> **Hard Limit to Memorize:** Inbound synchronous **HTTP** requests across ALL plans time out at **230 seconds** (Azure Load Balancer limit). Use **Durable Functions** or **Queue/Service Bus** for longer jobs.

---

## 📨 4. Azure Messaging Decision Matrix

| Service | Type | Model | Ordering (FIFO) | Dead-Letter Queue | Typical Use Case |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Azure Service Bus** | Enterprise Message Broker | Pull (Peek-Lock) | **Yes (Sessions)** | **Yes (Built-in)** | Orders, payments, financial commands, decoupled microservices |
| **Azure Event Grid** | Reactive Event Router | Push (Webhooks) | No | Storage Blob DLQ | `BlobCreated`, Azure Resource events, pub/sub fan-out |
| **Azure Event Hubs** | Big Data Event Stream | Pull (Offsets) | Per Partition | Capture to Blob/ADLS | IoT telemetry, real-time log ingestion, Kafka replacement |
| **Storage Queues** | Simple Queue (>80GB) | Pull | No | No (Poison queue manual) | Massive cheap backlog (>80GB, up to 500TB, 64KB max msg) |

---

## 💻 5. Essential Azure CLI Commands

```bash
# Create Linux App Service Plan + Web App + Staging Slot
az appservice plan create -n asp-prod -g rg-app --is-linux --sku P1v3
az webapp create -n app-prod -g rg-app -p asp-prod --runtime "PYTHON:3.11"
az webapp deployment slot create -n app-prod -g rg-app --slot staging

# Set Slot-Sticky Setting & Execute Warm Swap
az webapp config appsettings set -n app-prod -g rg-app --slot-settings ENV=PROD
az webapp deployment slot swap -n app-prod -g rg-app --slot staging --target-slot production

# Configure VNet Integration + Route All Traffic
az webapp vnet-integration add -n app-prod -g rg-app --vnet vnet-prod --subnet snet-app
az webapp config set -n app-prod -g rg-app --vnet-route-all-enabled true

# Stream Live Logs & Force Function Trigger Sync
az webapp log tail -n app-prod -g rg-app
func azure functionapp publish func-orders-prod
```

---

## 🚨 6. Critical Exam & Production Gotchas
1. **Managed Identity per Slot:** Production and Staging slots get **different** System-Assigned Managed Identities; remember to grant Key Vault/SQL RBAC to both (or use a shared User-Assigned Managed Identity).
2. **SNAT Exhaustion:** Always pair VNet Integration with **Private Endpoints** (for Azure PaaS) and **NAT Gateway** (for external APIs) + singleton HTTP clients.
3. **ARR Affinity:** Turn **OFF** for stateless APIs so traffic distributes evenly across scaled-out instances.
4. **Durable Functions Determinism:** Never call `DateTime.Now`, `Guid.NewGuid()`, or external I/O directly inside an Orchestrator function.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (09-Azure-DevOps-Boards-Pipelines-and-Artifacts) →](../09-Azure-DevOps-Boards-Pipelines-and-Artifacts/01-Azure-DevOps-Organization-and-Project-Architecture.md) |
