# 09 - Interview Q&A: App Services & Functions

> **Focus:** Cloud Engineer, DevOps, and Azure Solutions Architect interview questions covering App Service Plans, Deployment Slots, Networking, Azure Functions Hosting Plans, Durable Functions, and Event Grid vs. Service Bus.

---

### Q1: What is the benefit of App Service Deployment Slots, and what happens under the hood during a swap?
**Answer:** Deployment slots are live, separately addressable App Service instances (e.g., `myapp-staging.azurewebsites.net`) sharing the same App Service Plan (Standard tier and above) that enable **zero-downtime warm swaps** and instant rollback.

**Under the hood during a Staging ➔ Production swap:**
1. Azure applies Production's **slot-sticky settings** (App Settings / Connection Strings flagged as *Deployment Slot Setting*) onto the Staging slot worker.
2. The Staging worker restarts with production settings and Azure sends internal HTTP warmup requests (`WEBSITE_SWAP_WARMUP_PING_PATH`) to every instance of the Staging slot until it returns HTTP `200` (or configured status codes).
3. Once warm, Azure atomically switches the **Front-End Load Balancer Virtual IP (VIP) routing rules** between Staging and Production so live traffic shifts instantaneously with zero dropped connections.
4. The previous Production build now sits warm in the Staging slot — if a bug appears, swapping back rolls back production in seconds.

> **Interview Tip:** Always mention that slots **share the underlying compute (CPU/RAM)** of the App Service Plan—running load tests on a staging slot in the same Plan can starve your production app!

---

### Q2: Which settings are swapped vs. NOT swapped during an App Service slot swap?
**Answer:**
- **Swapped (follow the code):** General settings (framework version, 32/64-bit, WebSockets, Always On), non-sticky App Settings & Connection Strings, handler mappings, public certificates, and WebJobs content.
- **NOT Swapped (stay pinned to the slot):** Publishing endpoints, Custom Domain names, TLS/SSL bindings & private certificates, Scale settings, IP Access Restrictions, Managed Identities, and any App Setting / Connection String explicitly marked as **Deployment Slot Setting** (`slotSetting: true`).

---

### Q3: Compare Azure Functions Hosting Plans: Consumption vs. Flex Consumption vs. Premium vs. Dedicated (App Service Plan).
**Answer:**

| Plan | Cold Starts | Max Timeout | VNet Integration | Scale-to-Zero | Billing Model |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Consumption (Linux/Win)** | Yes (1–10s) | 10 min (5 min default) | No | Yes | Per execution + GB-s |
| **Flex Consumption (Linux)** | Mitigated via **Always Ready** instances | Unbounded (30 min default; HTTP 230s LB limit) | **Yes (Native)** | Yes | On-Demand GB-s + Always Ready baseline |
| **Elastic Premium (EP1–EP3)** | **None** (Pre-warmed instances) | Unbounded (30 min default) | **Yes** | No (min 1 instance) | vCPU/RAM per second (reserved min) |
| **Dedicated (App Service Plan)** | None (with Always On) | Unbounded | **Yes** | No | Fixed monthly App Service Plan cost |

**Recommendation:** For new Linux serverless workloads needing VNet access and low latency without paying 24/7 Premium costs, choose **Flex Consumption**; choose **Premium (EP)** for Windows VNet workloads or strict zero-cold-start predictability.

---

### Q4: How do you securely connect an Azure App Service to an Azure SQL Database or Key Vault with public internet access completely disabled?
**Answer:** Use **Regional VNet Integration** combined with **Azure Private Endpoints**:
1. Enable **Regional VNet Integration** on the App Service, delegating a dedicated subnet (`Microsoft.Web/serverFarms`, minimum `/28`, recommended `/26`) inside your VNet.
2. Enable `vnetRouteAllEnabled = true` so all outbound RFC1918 and public-bound traffic flows through the VNet.
3. Deploy **Private Endpoints** for Azure SQL and Key Vault into a separate subnet (`snet-private-endpoints`) and link the **Private DNS Zones** (`privatelink.database.windows.net`, `privatelink.vaultcore.azure.net`) to the VNet.
4. Set `publicNetworkAccess: Disabled` on SQL and Key Vault, and authenticate using the App Service's **Managed Identity** (zero passwords).

---

### Q5: Explain the difference between Azure Service Bus, Azure Event Grid, and Azure Event Hubs. When do you pick each?
**Answer:**
- **Azure Service Bus (Enterprise Messaging / Commands):** High-value transactional messages (e.g., *ProcessPayment*, *CreateOrder*). Pull-based with peek-lock, strict FIFO via **Sessions**, duplicate detection, transactions, scheduled delivery, and **Dead-Letter Queues**.
- **Azure Event Grid (Reactive Event Routing):** Lightweight discrete state-change notifications (e.g., *BlobCreated*, *ResourceDeleted*). Push-based webhook/event routing with sub-second latency, subject filtering, and massive fan-out (millions of events/sec), **not** ordered and **not** a persistent log.
- **Azure Event Hubs (Big Data Streaming Telemetry):** High-throughput append-only partitioned commit log (Kafka-compatible) for millions of IoT sensor events, clickstreams, or logs per second with replayable offsets and consumer groups.

---

### Q6: How does Regional VNet Integration differ from an App Service Environment v3 (ASE v3)?
**Answer:**
- **Regional VNet Integration** runs on **multi-tenant** App Service infrastructure (Standard/Premium v3). It only handles **outbound** traffic from your app into your VNet. Inbound traffic still uses multi-tenant front-ends (though you can restrict inbound via **Private Endpoint**). Cost-effective for 95% of workloads.
- **App Service Environment v3 (ASE v3)** is a **single-tenant, fully isolated** deployment inside your own VNet (Isolated v2 SKU: `I1v2–I6v2`). It provides dedicated hardware isolation, scales up to 200 instances, supports Internal Load Balancer (ILB) private VIPs, and satisfies strict government/banking compliance—at a significantly higher baseline cost.

---

### Q7: What is Azure Durable Functions, and what are its core orchestration patterns?
**Answer:** Durable Functions is an extension of Azure Functions that lets you write **stateful workflows** in code (C#, Python, TypeScript, PowerShell) backed by an Azure Storage / Netherite / MSSQL task hub that automatically checkpoints state and replays deterministically.
Key patterns:
1. **Function Chaining:** Output of Function A feeds Function B ➔ Function C sequentially.
2. **Fan-Out / Fan-In:** Execute 1,000 parallel activity functions and aggregate results once all complete.
3. **Async HTTP APIs:** Start a long-running operation and return `202 Accepted` + status polling URLs (bypassing the 230s HTTP timeout).
4. **Human Interaction / Approval:** Pause an orchestration for days waiting for an external event (`WaitForExternalEvent`) with a durable timeout timer.
5. **Aggregator (Stateful Entities):** Accumulate events over time per entity ID.

> **Gotcha:** Orchestrator functions MUST be **deterministic** — never call `DateTime.Now`, `Guid.NewGuid()`, or direct HTTP/DB I/O inside an orchestrator; always use `context.CurrentUtcDateTime` and Activity Functions!

---

### Q8: How do you handle high-concurrency outbound connections from App Service without hitting SNAT port exhaustion?
**Answer:**
1. **Reuse connections:** Use connection pooling and singleton HTTP clients (`IHttpClientFactory`, persistent keep-alive agents).
2. **Use Private Endpoints** for Azure services (SQL, Storage, Cosmos DB, Key Vault)—private VNet traffic never uses SNAT.
3. **Attach an Azure NAT Gateway** to the VNet Integration subnet for external internet APIs—provides 64,512 SNAT ports per static Public IP and predictable static outbound IP whitelisting for third-party partners.

---

### Q9: What is the difference between App Service Scale Up vs. Scale Out?
**Answer:**
- **Scale Up (Vertical):** Changing the **App Service Plan pricing tier** (e.g., `B1` ➔ `P1v3` ➔ `P3v3`) to get more vCPU, RAM, deployment slots, VNet features, or Availability Zones. Causes a brief worker restart.
- **Scale Out (Horizontal):** Increasing the **number of VM instances** running your app (e.g., 2 ➔ 10 instances) either manually or via **Autoscale Rules** (CPU > 70%, HTTP Queue Length, Memory, or Schedule-based). Scales seamlessly without restarting existing instances, and App Service's built-in front-end automatically load-balances across instances.

---

### Q10: Why is `ARR Affinity` often disabled in stateless modern APIs on App Service?
**Answer:** Application Request Routing (ARR) Affinity sets an `ARRAffinity` cookie pinning a client's subsequent requests to the exact same backend App Service instance. While useful for legacy apps storing in-process session state, for stateless REST APIs or microservices it creates **uneven load distribution** ("hot instances") during scale-out and breaks smooth draining during restarts. Turning ARR Affinity **Off** ensures true round-robin load balancing across all healthy instances.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
