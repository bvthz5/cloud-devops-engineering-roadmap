# 11 - MCQ: App Services & Functions

> **Exam Alignment:** AZ-104 (Azure Administrator), AZ-204 (Azure Developer), and AZ-305 (Azure Solutions Architect Expert).

---

#### Q1. Which Azure Functions hosting plan eliminates cold starts using pre-warmed instances?
- [ ] A) Consumption Plan
- [x] B) Premium Plan
- [ ] C) Free Tier
- [ ] D) Shared Plan

<details><summary>Explanation</summary>The **Elastic Premium Plan** (EP1–EP3) maintains continuously pre-warmed instances ready to serve traffic instantly without cold start latency, and supports VNet integration. Consumption scales to zero (causing cold starts), while Free/Shared do not support production serverless isolation.</details>

---

#### Q2. What is the MINIMUM Azure App Service Plan tier required to create Deployment Slots?
- [ ] A) Free (F1)
- [ ] B) Basic (B1)
- [x] C) Standard (S1)
- [ ] D) Isolated v2 (I1v2)

<details><summary>Explanation</summary>Deployment Slots start at the **Standard (S1)** tier (up to 5 slots) and expand to 20 slots in **Premium v2/v3** and **Isolated v2**. Free, Shared, and Basic plans do not support deployment slots.</details>

---

#### Q3. During an App Service `staging` ➔ `production` slot swap, you want the `DB_CONNECTION_STRING` of Production to remain intact and NOT be overwritten by Staging's connection string. What must you configure?
- [ ] A) Set `WEBSITE_RUN_FROM_PACKAGE=1`
- [x] B) Mark `DB_CONNECTION_STRING` as a **Deployment Slot Setting** (slot-sticky)
- [ ] C) Disable Always On before swapping
- [ ] D) Configure ARR Affinity on both slots

<details><summary>Explanation</summary>Flagging an App Setting or Connection String as a **Deployment Slot Setting** pins it to that specific slot. During a swap, Azure applies Production's sticky settings to the Staging worker before warmup and VIP switch.</details>

---

#### Q4. Your App Service experiences intermittent outbound HTTPS timeouts under heavy traffic while CPU is only 25%. Azure Diagnostics reports SNAT port exhaustion. What is the BEST architectural fix for outbound calls to third-party public APIs?
- [ ] A) Enable ARR Affinity
- [ ] B) Switch from Linux to Windows App Service Plan
- [x] C) Configure Regional VNet Integration with an **Azure NAT Gateway** attached to the delegated subnet and reuse `HttpClient` connections
- [ ] D) Add a Custom Domain with a Managed Certificate

<details><summary>Explanation</summary>Multi-tenant App Service instances have limited pre-allocated SNAT ports (128/instance). Reusing HTTP connections and attaching an **Azure NAT Gateway** to the VNet Integration subnet provides 64,512 SNAT ports per Public IP and static outbound egress.</details>

---

#### Q5. Which Azure Functions hosting plan combines **scale-to-zero pay-per-use pricing**, **native VNet integration**, and optional **Always Ready** instances on Linux?
- [ ] A) Classic Consumption Plan
- [x] B) Flex Consumption Plan
- [ ] C) Basic B2 App Service Plan
- [ ] D) Shared D1 Plan

<details><summary>Explanation</summary>**Flex Consumption** is the modern Linux serverless plan supporting native VNet integration, per-function scaling, optional Always Ready instances to mitigate cold starts, and scale-to-zero billing.</details>

---

#### Q6. An HTTP-triggered Azure Function running on the Premium Plan has `functionTimeout` set to `00:15:00` in `host.json`, yet clients always receive a `500/504` timeout at exactly 230 seconds. Why?
- [ ] A) Premium Plan hard-caps all functions at 230 seconds
- [x] B) The Azure Load Balancer in front of App Service/Functions enforces a fixed 230-second HTTP idle timeout
- [ ] C) Application Insights drops requests after 230 seconds
- [ ] D) `AzureWebJobsStorage` lease expires at 230 seconds

<details><summary>Explanation</summary>Regardless of the hosting plan's `functionTimeout`, inbound synchronous HTTP requests through the Azure Load Balancer time out at **230 seconds**. Long-running HTTP workflows must use the **Async Request-Reply (Durable Functions)** pattern.</details>

---

#### Q7. You need to decouple an order-processing workflow requiring strict **FIFO ordering per customer**, **duplicate message detection**, and a **Dead-Letter Queue (DLQ)** for poison messages. Which Azure service should you choose?
- [ ] A) Azure Event Grid
- [x] B) Azure Service Bus (with Sessions & Duplicate Detection)
- [ ] C) Azure Storage Queue
- [ ] D) Azure Relay

<details><summary>Explanation</summary>**Azure Service Bus** supports Message Sessions (strict FIFO), built-in Duplicate Detection (`MessageId`), transactions, and a dedicated Dead-Letter sub-queue. Event Grid is for reactive push events without FIFO, and Storage Queues lack native FIFO sessions and DLQs.</details>

---

#### Q8. Which messaging service is purpose-built for reactive, push-based event notifications such as triggering a Function immediately when a file is uploaded to Azure Blob Storage?
- [x] A) Azure Event Grid
- [ ] B) Azure Service Bus Queue
- [ ] C) Azure Event Hubs
- [ ] D) Azure Queue Storage

<details><summary>Explanation</summary>**Azure Event Grid** natively integrates with Azure Resource/Blob Storage System Topics to push `BlobCreated` events in sub-second latency with topic filtering and zero polling overhead.</details>

---

#### Q9. In Azure Durable Functions, why is calling `DateTime.UtcNow` or `Guid.NewGuid()` directly inside an **Orchestrator** function considered a critical bug?
- [ ] A) Durable Functions does not support standard library classes
- [x] B) Orchestrator code is replayed from event history on every checkpoint; non-deterministic values break replay integrity
- [ ] C) It causes SNAT port exhaustion
- [ ] D) It forces the Consumption plan to scale down

<details><summary>Explanation</summary>Durable Functions implements the Event Sourcing pattern by replaying the orchestrator function from the beginning whenever an awaited activity completes. Non-deterministic operations (`DateTime.Now`, random UUIDs, direct I/O) produce different values on replay, causing `NonDeterministicOrchestrationException`. Always use `context.CurrentUtcDateTime` and Activity Functions.</details>

---

#### Q10. What is the effect of turning **ARR Affinity** OFF on a stateless REST API hosted across 5 instances in an App Service Plan?
- [ ] A) Disables HTTPS TLS 1.3 termination
- [ ] B) Prevents Azure Monitor from collecting HTTP metrics
- [x] C) Stops pinning client sessions to a single backend instance, enabling even load balancing across all 5 instances
- [ ] D) Disables Deployment Slot swaps

<details><summary>Explanation</summary>Disabling **ARR Affinity** removes the sticky `ARRAffinity` cookie so stateless API requests distribute evenly across all healthy App Service instances.</details>

---

#### Q11. An App Service Linux container starts cleanly locally on port `5000`, but fails to start on Azure App Service with `Container didn't respond to HTTP pings`. Which App Setting fixes this?
- [ ] A) `DOCKER_ENABLE_CI=true`
- [x] B) `WEBSITES_PORT=5000`
- [ ] C) `WEBSITE_VNET_ROUTE_ALL=1`
- [ ] D) `FUNCTIONS_WORKER_RUNTIME=python`

<details><summary>Explanation</summary>Azure App Service pings port `80` (or `8000` for some stacks) by default. Setting `WEBSITES_PORT=5000` instructs the App Service front-end router to send health pings and HTTP traffic to port `5000` inside your container.</details>

---

#### Q12. Which App Service deployment option provides **single-tenant hardware isolation** fully deployed inside your own Azure Virtual Network?
- [ ] A) App Service Standard S3 with VNet Integration
- [ ] B) App Service Premium v3 (P3v3) with Private Endpoint
- [x] C) App Service Environment v3 (ASE v3 / Isolated v2)
- [ ] D) Azure Functions Consumption Plan

<details><summary>Explanation</summary>**App Service Environment v3 (ASE v3)** runs on dedicated single-tenant Isolated v2 (`I1v2–I6v2`) infrastructure directly inside a customer VNet subnet, supporting up to 200 instances and Internal Load Balancer (ILB) isolation.</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
