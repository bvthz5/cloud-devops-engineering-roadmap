# Chapter 53 — Microservices and Distributed Systems

---

## ⚡ Chapter 53: Core Questions & Answers

### Q1. How do monolithic and microservices architectures compare?

**Difficulty:** Beginner | **Answer:** A **monolithic architecture** packages all business domains into a single deployable codebase and process (often sharing one database), whereas a **microservices architecture** decomposes the system into small, independently deployable services aligned around business capabilities that communicate over a network.

- **Practical Trade-Offs:**
  - **Monoliths (and Modular Monoliths)** excel early on: zero network hops between modules, ACID database transactions, simple debugging, and a single CI/CD pipeline.
  - **Microservices** solve organizational and scaling bottlenecks for larger teams: independent release cycles, fine-grained horizontal scaling of hot services (e.g., video transcoding vs auth), and fault isolation—at the cost of distributed-systems complexity (network latency, eventual consistency, tracing, and platform overhead).

| Dimension | Monolithic Architecture | Microservices Architecture |
| :--- | :--- | :--- |
| **Deployment Unit** | Single artifact (all-or-nothing releases) | Many independent services & pipelines |
| **Inter-Module Calls** | Fast in-memory function calls (nanoseconds) | Network RPC/HTTP/events (milliseconds + partial failures) |
| **Data Consistency** | Simple local ACID transactions | Eventual consistency (Sagas, Outbox) |
| **Scaling** | Scales the entire application together | Scales individual bottleneck services independently |
| **Operational Complexity** | Low (single app, simple logs & debugging) | High (service discovery, K8s, distributed tracing, mesh) |
| **Best Fit** | Startups, small teams, tightly coupled domains | Large multi-team orgs, distinct scaling/compliance needs |

---

### Q2. What are core microservices architecture principles (bounded contexts, database-per-service)?

**Difficulty:** Intermediate | **Answer:** Well-designed microservices follow **Domain-Driven Design (DDD) bounded contexts**, **loose coupling with high cohesion**, **database-per-service isolation**, **smart endpoints with dumb pipes**, and **design for failure** so services evolve and deploy independently without creating a fragile "distributed monolith."

- **Essential Design Principles:**
  1. **Bounded Contexts (DDD):** Service boundaries align with business domains (`Orders`, `Billing`, `Inventory`, `Shipping`) rather than technical layers (`Controllers`, `Models`). Each service owns a clear ubiquitous language and API contract.
  2. **Database-per-Service:** Every microservice owns its private schema/database; *other services must never read or write another service's tables directly*. Cross-service data access occurs strictly via versioned APIs or asynchronous domain events.
  3. **Independent Deployability:** Updating Service A must not require lockstep coordinated deploys of Services B and C (enforced via backward-compatible schemas and API versioning).
  4. **Decentralized Governance & Resilience:** Each service assumes downstream dependencies *will* fail or stall and enforces timeouts, circuit breakers, and idempotency.

```text
Anti-Pattern (Shared DB = Distributed Monolith)       Correct (Database-per-Service)
  [Service A] ──┐                                      [Service A] ──► ( DB A )
                ├──► [ Shared Monolith DB ]               │ (REST / gRPC / Events)
  [Service B] ──┘                                      [Service B] ──► ( DB B )
```

---

### Q3. What is an API Gateway and what responsibilities does it offload?

**Difficulty:** Beginner | **Answer:** An **API Gateway** is a single entry-point reverse proxy sitting at the edge of a microservices system that routes external client requests to appropriate internal services while offloading cross-cutting edge concerns—such as TLS termination, authentication, rate limiting, and protocol translation—from individual services.

- **Responsibilities Offloaded by an API Gateway:**
  1. **Routing & Path Aggregation:** Maps `/api/v1/orders/*` → `order-service` and `/api/v1/users/*` → `user-service`, hiding internal service topology and IPs.
  2. **Authentication & Authorization:** Validates JWTs/OAuth2 tokens, verifies API keys, and injects trusted identity headers (`X-User-Id`) downstream.
  3. **Traffic Protection:** Enforces per-IP/per-tenant **rate limiting**, quotas, WAF rules, and request size limits.
  4. **Protocol Translation & BFF (Backend for Frontend):** Exposes REST/JSON or GraphQL externally while calling internal **gRPC** services.
  5. **Edge Observability & TLS:** Terminates HTTPS, generates correlation/trace IDs, and emits centralized access logs.
- **Common API Gateways:** Kong, Envoy Gateway, NGINX, AWS API Gateway, Traefik, Apigee.

```text
                   ┌──────────────────────────────────────────┐
[ Mobile / Web ] ─►│               API Gateway                │
                   │ (TLS, JWT Auth, Rate Limit, Route/Trace) │
                   └───────┬──────────────────────┬───────────┘
                           ▼                      ▼
                    [Order Service]        [Payment Service]
```

---

### Q4. How does service discovery (client-side vs server-side / Kubernetes DNS) work?

**Difficulty:** Intermediate | **Answer:** **Service discovery** enables services in dynamic cloud or container environments—where pods and VMs constantly scale up, crash, and change IP addresses—to locate healthy backend instances automatically via either a **client-side** registry lookup or a **server-side** load balancer / DNS layer.

- **Two Primary Patterns:**
  1. **Client-Side Discovery:** Services register themselves on startup in a central **Service Registry** (Consul, Eureka, etcd) with health-check heartbeats. The calling client queries the registry, caches the endpoint list, and uses a client-side load balancer to pick a healthy instance directly.
  2. **Server-Side Discovery (Standard in Cloud & Kubernetes):** The caller simply sends a request to a stable **virtual IP / DNS name** (e.g., `http://orders.prod.svc.cluster.local`), and platform infrastructure (**Kubernetes `Service` + `kube-proxy`/eBPF**, AWS ALB, or Envoy) resolves the live pod endpoints and routes traffic to healthy backends.

| Aspect | Client-Side Discovery | Server-Side Discovery (e.g., Kubernetes DNS + Service) |
| :--- | :--- | :--- |
| **How Caller Connects** | Queries registry (Consul/Eureka) & picks IP directly | Calls single DNS/VIP (`orders.svc`); infra load-balances |
| **Network Hops** | Direct (1 hop) | Usually via VIP/proxy (or eBPF direct) |
| **App Coupling** | Requires discovery SDK in every language | **Language-agnostic** (standard DNS/HTTP) |
| **Health Checking** | Registry heartbeats + client filtering | Control plane (`kubelet` readinessProbes) removes unhealthy pods from `EndpointSlice` |

---

### Q5. How do synchronous (REST, gRPC) and asynchronous inter-service communication compare?

**Difficulty:** Intermediate | **Answer:** **Synchronous communication** (**REST**, **gRPC**) blocks the caller while waiting for an immediate response (ideal for real-time queries), whereas **asynchronous communication** (message queues, event buses) decouples sender and receiver in time so producers publish messages and move on without waiting for downstream completion.

- **REST vs gRPC (Synchronous):**
  - **REST (HTTP/1.1 or HTTP/2 + JSON):** Human-readable, ubiquitous, browser-friendly, easy to curl/debug, loose schema coupling—best for public/external APIs.
  - **gRPC (HTTP/2 + Protocol Buffers):** Strictly typed `.proto` contracts, binary serialization (smaller payloads, faster parsing), multiplexed streams, and bidirectional streaming—best for low-latency internal service-to-service calls.
- **Temporal Coupling Risk of Synchronous Chains:** If Service A → B → C → D are chained synchronously and each has `99.9%` availability, combined availability drops (`0.999^4 = 99.6%`), and slowness in D immediately stalls threads in A, B, and C. **Asynchronous messaging** breaks this tight coupling.

| Dimension | Synchronous (REST / gRPC) | Asynchronous (Queues / Event Brokers) |
| :--- | :--- | :--- |
| **Coupling** | High temporal coupling (both must be online) | Low temporal coupling (broker buffers if consumer is down) |
| **Latency & UX** | Immediate request–response | Eventual completion (background workflows) |
| **Load Spikes** | Sudden spikes can overwhelm downstream services | **Load leveling**—broker absorbs bursts smoothly |
| **Best Use Case** | Fetching user profile, checking auth, real-time validation | Order fulfillment, sending emails, billing events, audit logs |

---

### Q6. What are message queues and event brokers?

**Difficulty:** Beginner | **Answer:** **Message queues** (point-to-point work distribution like RabbitMQ or AWS SQS) and **event brokers** (publish-subscribe immutable event logs like Apache Kafka or AWS EventBridge) are middleware systems that buffer, route, and reliably deliver messages between decoupled producers and consumers.

- **Key Differences in Semantics:**
  - **Message Queue (Task / Command Distribution):** A producer sends a task (e.g., `GenerateInvoicePDF`). Multiple competing workers pull from the queue, each message is processed by **one consumer**, and once acknowledged (`ACK`), the message is deleted from the queue.
  - **Event Broker (Pub/Sub Event Streaming):** A producer emits a domain fact (`OrderPlaced`). Zero, one, or **many independent consumer services** (`Inventory`, `Analytics`, `Notifications`) subscribe to the event stream and react independently—often with durable replay capability.

```text
Message Queue (Competing Workers)              Event Broker (Fan-Out Pub/Sub)
[Producer] ──► [ Queue: m3, m2, m1 ]           [Producer] ──► [ Topic: OrderPlaced ]
                  ├──► Worker 1 (m1)                             ├──► Inventory Group
                  └──► Worker 2 (m2)                             ├──► Email Group
            (Deleted after ACK)                                  └──► Analytics Group
```

---

### Q7. How does RabbitMQ work (exchanges, bindings, queues, ACKs)?

**Difficulty:** Intermediate | **Answer:** **RabbitMQ** implements the **AMQP** model where producers never publish directly to queues; instead, they publish messages to an **Exchange**, which evaluates **Bindings** and routing keys to route copies into one or more **Queues**, from which consumers pull messages and return **Acknowledgements (`ACK`)** upon successful processing.

- **Core RabbitMQ Components:**
  1. **Exchange Types:**
     - **Direct:** Routes to queues whose binding key matches the message's `routing_key` exactly (e.g., `payment.failed`).
     - **Topic:** Routes using wildcard patterns (`orders.*.us`, `logs.#`).
     - **Fanout:** Broadcasts every message to *all* bound queues regardless of routing key.
     - **Headers:** Routes based on message header attributes rather than routing keys.
  2. **Bindings:** Rules connecting an Exchange to a Queue (e.g., bind `orders_exchange` to `fraud_queue` on `order.created`).
  3. **ACKs & Dead-Letter Exchanges (DLX):** With manual `ACK`s enabled, RabbitMQ keeps a message until the consumer confirms completion; if a consumer crashes or `NACK`s repeatedly, the message routes to a **Dead-Letter Queue (DLQ)** for inspection rather than blocking the queue.

```text
[Producer] ──(routing_key: "order.eu.created")──► [ Topic Exchange ]
                                                      │
                        ┌─────────────────────────────┴────────────────────────────┐
                (bind: "order.*.created")                                 (bind: "order.#")
                        ▼                                                          ▼
               [ Fulfillment Queue ] ──► Consumer (ACK)                   [ Audit Queue ] ──► Consumer (ACK)
```

---

### Q8. How does Apache Kafka work (topics, partitions, consumer groups, offsets)?

**Difficulty:** Intermediate | **Answer:** **Apache Kafka** is a distributed, append-only commit log event streaming platform that organizes streams into **Topics** split into ordered **Partitions** across broker nodes, enabling parallel high-throughput consumption via **Consumer Groups** that track their read positions using numeric **Offsets**.

- **Core Kafka Architecture:**
  1. **Topics & Partitions:** A topic (e.g., `user-events`) is divided into $N$ ordered, immutable **partitions**. Messages with the same **partition key** (e.g., `user_id`) always land in the same partition, guaranteeing **strict ordering per key**.
  2. **Brokers & Replication:** Partitions are distributed across brokers with a **Leader** (handles reads/writes) and **In-Sync Replicas (ISRs)** for fault tolerance (`acks=all`).
  3. **Offsets & Retention:** Every record in a partition gets a sequential integer **offset** (`0, 1, 2...`). Unlike RabbitMQ, Kafka does *not* delete messages after consumption—records stay until a time/size retention policy expires (allowing consumers to **replay** history).
  4. **Consumer Groups:** Consumers sharing a `group.id` split partitions among themselves (each partition assigned to at most one consumer in that group for horizontal scale), while *different* consumer groups independently read the full stream at their own offsets.

```text
Topic: "orders" (3 Partitions)
  Partition 0: [0][1][2][3] ──► Consumer Group A: Consumer 1 (offset 3)
  Partition 1: [0][1][2]    ──► Consumer Group A: Consumer 2 (offset 2)
  Partition 2: [0][1][2][3] ──► Consumer Group A: Consumer 3 (offset 3)
                                  ▲
  (Consumer Group B reads all 3 partitions independently at its own offsets)
```

---

### Q9. How are distributed transactions handled (Saga pattern, Outbox pattern, 2PC tradeoffs)?

**Difficulty:** Advanced | **Answer:** Because traditional **Two-Phase Commit (2PC)** locks resources across services and creates availability bottlenecks, microservices handle multi-service data consistency using the **Saga pattern** (sequential local transactions paired with compensating rollbacks) combined with the **Transactional Outbox pattern** for atomic database + event publishing.

- **Two-Phase Commit (2PC) Tradeoffs:**
  - *How it works:* A coordinator sends *Prepare* (acquire locks across all DBs) then *Commit*.
  - *Why avoided in microservices:* Holds locks across network calls (poor throughput), blocks if the coordinator crashes, and isn't supported across heterogeneous systems (e.g., PostgreSQL + Stripe API + Kafka).
- **The Saga Pattern (Eventual Consistency):**
  - Breaks a workflow (`Create Order → Reserve Inventory → Charge Card`) into local ACID transactions. If step 3 fails, **compensating transactions** undo prior steps (`Refund/Release Inventory → Mark Order Cancelled`).
  - **Choreography Saga:** Services react to each other's domain events (simple for 2–4 steps, harder to trace when large).
  - **Orchestration Saga:** A central orchestrator (e.g., Temporal, AWS Step Functions) explicitly commands each step and triggers compensations on failure.
- **Transactional Outbox Pattern (Solving Dual-Write Bugs):**
  - *Problem:* Updating a DB row and publishing a Kafka event are two separate operations—if the app crashes in between, state and events diverge.
  - *Solution:* Write the business update *and* an event row into an `outbox` table **inside the exact same local DB transaction**; an async relay or CDC tool (**Debezium**) reads the `outbox` table and publishes to Kafka with at-least-once delivery (consumers stay **idempotent**).

---

### Q10. What is the Circuit Breaker pattern?

**Difficulty:** Intermediate | **Answer:** The **Circuit Breaker pattern** wraps remote network calls in a stateful proxy that monitors failure rates and trips **Open** when a downstream dependency becomes unhealthy—failing fast immediately for a cooldown window instead of wasting caller threads and worsening cascading outages.

- **The Three Circuit Breaker States:**
  1. **Closed (Normal):** Requests pass through normally while tracking error/timeout rates in a sliding window. If failures cross a threshold (e.g., >50% over 20 requests), it trips to **Open**.
  2. **Open (Fail Fast):** Rejects calls *immediately* without touching the network—returning a cached fallback, degraded response, or instant error—preserving caller thread pools and giving the failing dependency breathing room to recover.
  3. **Half-Open (Recovery Probe):** After a cooldown timer expires, allows a small number of probe requests through. If they succeed, resets to **Closed**; if they fail, trips back to **Open**.

```text
                Failure Threshold Exceeded
  ┌────────┐ ─────────────────────────────────► ┌────────┐
  │ CLOSED │                                    │  OPEN  │
  └────────┘ ◄───────────────────────────────── └────────┘
       ▲       Probe Requests Succeed                │
       │                                             │ Cooldown Timer Expires
       │               ┌───────────┐                 │
       └───────────────┤ HALF-OPEN │◄────────────────┘
                       └───────────┘
                     (If probe fails → OPEN)
```

---

### Q11. What are core distributed system resilience patterns (retries with jitter, timeouts, bulkheads, rate limiting)?

**Difficulty:** Intermediate | **Answer:** Distributed systems stay stable under partial failure by combining **strict timeouts** (never wait forever), **exponential backoff retries with jitter** (recover transient blips without thundering herds), **bulkheads** (isolate resource pools), and **rate limiting / load shedding** (protect services from overload).

- **Essential Resilience Patterns:**
  1. **Timeouts (Connect + Read):** Every outbound HTTP/gRPC/DB call must have explicit timeouts; unbounded sockets exhaust worker threads and memory within seconds during downstream brownouts.
  2. **Retries with Exponential Backoff + Jitter (Idempotent Only):**
     - Wait `base * 2^attempt + random_jitter` between retries so thousands of clients do not hammer a recovering server at the exact same millisecond (**thundering herd**).
     - Only retry **idempotent** operations (or use `Idempotency-Key` headers) and cap total retry budgets to prevent **retry storms** across deep call chains.
  3. **Bulkhead Isolation:** Named after watertight ship compartments—partition thread pools, connection pools, or semaphores per downstream dependency so slow calls to Recommendations cannot starve connections needed for Checkout.
  4. **Rate Limiting & Load Shedding:** Enforce token-bucket or leaky-bucket limits at gateways and shed excess non-critical requests early (`HTTP 429` or `503`) to preserve latency for admitted traffic.

```text
Without Jitter (Thundering Herd)            With Full Jitter (Spread Smoothly)
t=2s:  |||||||||| (All retry together!)     t=1.2s..2.9s: | |  | | |  | | |  |
t=4s:  |||||||||| (Crash again!)            t=2.5s..5.8s:  |  |   |  |   |  |  |
```
