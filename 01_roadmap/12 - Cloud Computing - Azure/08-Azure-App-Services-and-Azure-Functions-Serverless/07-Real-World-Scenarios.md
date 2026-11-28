# 07 - Real-World Scenarios: Serverless Order Processing

> **Focus:** Production cloud architectures combining Azure App Service, Azure Functions, Azure Service Bus, Azure Event Grid, and private networking to handle bursty workloads, zero-downtime releases, and regulated enterprise workloads.

---

## 🛒 Scenario 1: High-Throughput Serverless E-Commerce Order Engine

### Business Context & Constraints
An online retail platform experiences **100× flash-sale traffic spikes** (from 50 orders/sec normally to 5,000 orders/sec during seasonal sales). Synchronous checkout calls to payment, inventory, invoicing, and shipping microservices previously caused cascading timeouts and dropped orders.
- **Requirements:** Zero lost orders (at-least-once delivery with dead-lettering), strict FIFO ordering per customer, sub-second API acknowledgment, automatic scale-out without pre-provisioning 50 idle VMs, and idempotent database writes.

### Architecture Design
```text
┌───────────────┐   HTTPS POST   ┌───────────────────────────┐   Enqueue    ┌──────────────────────────────┐
│  Web / Mobile │ ─────────────▶ │ Azure App Service (P2v3)  │ ───────────▶ │ Azure Service Bus Premium    │
│    Clients    │ ◀── 202 Acc ── │ Checkout API (Zone Redund)│              │ Topic: orders-created        │
└───────────────┘                └───────────────────────────┘              │ (Partitioned + Sessions)     │
                                                                            └───────┬──────────────┬───────┘
                                                                                    │              │
                                                      Subscription: payments-sub    │              │ Subscription: fulfillment-sub
                                                                                    ▼              ▼
                                                           ┌─────────────────────────────┐  ┌─────────────────────────────┐
                                                           │ Azure Functions (Flex Cons) │  │ Azure Functions (Flex Cons) │
                                                           │ Payment Processor           │  │ Inventory & Warehouse Worker│
                                                           │ (Managed Identity → KV)     │  │ (Output Binding → Cosmos DB)│
                                                           └──────────────┬──────────────┘  └──────────────┬──────────────┘
                                                                          │                                │
                                                                          ▼ Event Grid: OrderPaid          ▼
                                                           ┌─────────────────────────────┐  ┌─────────────────────────────┐
                                                           │ Azure Event Grid System/    │  │ Azure Cosmos DB (Serverless │
                                                           │ Custom Topic (Fan-Out)      │  │ / Autoscale, OrderId PK)    │
                                                           └───────┬──────────────┬──────┘  └─────────────────────────────┘
                                                                   ▼              ▼
                                                           Email Receipt    Analytics Lake
                                                           (Logic App)      (Event Hubs)
```

### Key Architectural Decisions
| Component | Selected Tier / Feature | Why This Choice? |
| :--- | :--- | :--- |
| **Checkout API** | App Service **Premium v3 (P2v3)** with **Availability Zones** (`--zone-redundant`) & Staging Slot | Predictable low latency, 99.95% SLA, zero-downtime swaps, handles steady TLS termination. |
| **Order Broker** | **Service Bus Premium** with **Topics, SQL Filters & Dead-Letter Queue (DLQ)** | Enterprise messaging with lock-peek semantics, duplicate detection (`MessageId`), and VNet Private Endpoints. |
| **Async Workers** | **Azure Functions (Flex Consumption)** with `alwaysReady` instances + `maximumInstanceCount` | Near-instant burst scaling to hundreds of workers with VNet integration and zero idle VM cost outside sales. |
| **Notification Fan-Out** | **Azure Event Grid** | Lightweight reactive pub/sub pushing discrete `OrderPaid` events to downstream consumers without polling. |
| **Idempotency** | Cosmos DB `orderId` unique partition key + conditional upsert | Prevents duplicate billing if a Function retries a timed-out Service Bus message. |

### Production Outcomes
- Checkout API p99 latency dropped from **4.2s to 85ms** (`202 Accepted` async pattern).
- **Zero dropped orders** during a 4,800 orders/sec flash sale; poison messages automatically routed to Service Bus DLQ and replayed after hotfix.
- **62% lower compute spend** compared to static peak-sized VM clusters.

---

## 🏦 Scenario 2: Zero-Downtime Regulated FinTech API Modernization

### Business Context & Constraints
A financial services company hosts a customer-facing REST API on Azure App Service that must reach **99.99% availability** across releases (20+ deployments per week) while keeping database and Redis traffic strictly off the public internet (PCI-DSS compliance).

### Architecture & Traffic Flow
```text
Internet ──▶ Azure Front Door Premium (WAF + TLS)
                     │ Private Link Origin
                     ▼
             App Service (P1v3, 3 Zone-Redundant Instances)
             ├── Production Slot (app-fintech-prod)     ◀── 100% live traffic
             └── Staging Slot    (app-fintech-prod/stg) ◀── Deploy → Smoke Test → Warm Swap
                     │
                     │ Regional VNet Integration (Subnet: snet-app-outbound, /26)
                     ▼
             Private Hub/Spoke VNet (10.20.0.0/16)
             ├── Private Endpoint ──▶ Azure SQL Database (Public Access: Disabled)
             ├── Private Endpoint ──▶ Azure Cache for Redis Premium
             └── Private Endpoint ──▶ Azure Key Vault (Secrets via Key Vault References)
```

### Design Highlights
1. **Zero-Downtime Deployment Slots:** CI/CD deploys to the `staging` slot, runs automated smoke tests against the staging hostname, warms `/health/ready` via `WEBSITE_SWAP_WARMUP_PING_PATH`, and swaps VIPs atomically with zero dropped TCP connections.
2. **Slot-Sticky Configuration:** Connection strings pointing to staging vs. production databases and `ASPNETCORE_ENVIRONMENT` are marked **Deployment Slot Setting** so they never leak across slots during a swap.
3. **Zero Public Data Plane:** Inbound traffic only arrives via **Private Endpoint** from Azure Front Door Premium (`publicNetworkAccess: Disabled`), while outbound database calls route exclusively through **Regional VNet Integration** with `vnetRouteAllEnabled = true`.
4. **Passwordless Secrets:** App Service uses a **User-Assigned Managed Identity** granted `Key Vault Secrets User` RBAC role and references secrets via `@Microsoft.KeyVault(VaultName=kv-fin;SecretName=SqlConn)`.

---

## 📄 Scenario 3: Event-Driven Document OCR & Compliance Pipeline

### Business Context & Constraints
An insurance carrier ingests 250,000 PDF claim attachments daily into Azure Blob Storage. Each PDF takes 10–45 seconds for OCR extraction, PII redaction, and fraud scoring. Processing must never block uploads, must handle malformed PDFs gracefully, and must scale back to zero overnight.

### Event-Driven Pattern (Blob → Event Grid → Durable Functions)
1. **Upload:** Mobile apps upload PDFs directly to Blob Storage (`claims-incoming`) using short-lived **User Delegation SAS** tokens generated by an HTTP-triggered Azure Function.
2. **Event Trigger:** Blob Storage emits `Microsoft.Storage.BlobCreated` to **Azure Event Grid** (faster and far more scalable than the legacy Blob Storage polling trigger, which relies on storage log scanning and lags under high volume).
3. **Orchestration:** Event Grid triggers an **Azure Durable Functions** orchestrator using the **Fan-Out / Fan-In** pattern:
   - Activity 1: Azure AI Document Intelligence OCR extraction.
   - Activity 2 (Parallel): PII redaction + Virus scan + Fraud ML scoring endpoint.
   - Activity 3 (Fan-In): Merge JSON metadata into Azure SQL and move clean PDF to `claims-processed`.
4. **Resilience:** Failed activities retry with exponential backoff (`RetryOptions`); permanently corrupt PDFs emit a dead-letter event to `claims-quarantine` and alert ops via Azure Monitor.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Azure Event Grid and Azure Service Bus](./06-Azure-Event-Grid-and-Azure-Service-Bus.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
