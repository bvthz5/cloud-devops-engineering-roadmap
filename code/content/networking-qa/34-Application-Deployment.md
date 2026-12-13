# Chapter 34 — Application Deployment

---

## ⚡ Chapter 34: Core Questions & Answers

### Q1. What is modern multi-tier web application architecture?

**Difficulty:** Beginner | **Answer:** A **modern multi-tier (3-tier) web architecture** separates a system into distinct, independently scalable layers—the **Presentation Tier** (CDN + SPA/Reverse Proxy), the **Application/Logic Tier** (stateless API servers/workers), and the **Data Tier** (managed relational DB, cache, and object storage).

```text
Users ──► [ CDN / WAF ] ──► [ Load Balancer / Reverse Proxy ]
                                  │                 │
                         (Static) ▼                 ▼ (Dynamic API)
                          [ S3 / Object ]   [ Stateless App Tier ] ──► [ Redis Cache ]
                                                    │
                                                    ▼
                                            [ Primary DB + Replica ]
```

- **Why Separation of Tiers Matters:**
  - **Independent Scaling:** Add more stateless API replicas behind a load balancer without duplicating database state.
  - **Security Isolation (Defense in Depth):** Only the load balancer/CDN sits in public subnets; application servers and databases reside in **private subnets** unreachable directly from the Internet.
  - **Fault Isolation & Maintainability:** Frontend UI updates deploy in seconds to a CDN without restarting backend APIs or migrating database schemas.

---

### Q2. How do frontend (SPA/CDN) and backend (API) deployments differ?

**Difficulty:** Beginner | **Answer:** **Frontend SPAs** (React, Vue, Angular) compile into **static HTML/CSS/JS bundles** served globally from object storage + a **CDN** with zero runtime compute, whereas **backend APIs** run continuously as **long-lived server processes** requiring process supervision, database connectivity, secret injection, and health checks.

| Dimension | Frontend (SPA / Static Build) | Backend (REST / GraphQL API) |
| :--- | :--- | :--- |
| **Build Output** | Static assets (`dist/` — HTML, hashed JS/CSS) | Container image or runtime package (Python, Node, Go) |
| **Hosting Runtime** | Object Storage (S3/GCS) + CDN (CloudFront/Cloudflare) | VMs (`systemd`), Containers (ECS/K8s), or Serverless |
| **Routing Gotcha** | Requires fallback rewrite to `/index.html` for client routes | Explicit API route handlers + health endpoints (`/healthz`) |
| **Caching Strategy** | Long cache (`immutable`) for hashed assets; `no-cache` for `index.html` | Response caching via Redis or `Cache-Control` per endpoint |
| **Secrets Handling** | **Never** embed secrets in frontend code (visible to every browser!) | Injected securely at runtime via env vars / secret manager |

---

### Q3. How do environment variables and `.env`/secret injection work safely?

**Difficulty:** Intermediate | **Answer:** Following the **Twelve-Factor App** methodology, applications separate **configuration** (ports, log levels, DB hosts) and **secrets** (API keys, DB passwords) from source code by injecting them via **environment variables** at runtime—never committing `.env` files with real credentials into Git.

- **Safe Secret Management Practices:**
  1. **`.gitignore` + `.env.example`:** Always ignore `.env` in `.gitignore` and commit a non-sensitive `.env.example` template documenting required keys.
  2. **Restricted File Permissions:** On VMs using `systemd` `EnvironmentFile=/etc/app/app.env`, lock permissions to `chmod 600` owned by root or the service user.
  3. **Cloud Secret Managers (Production Standard):** Fetch secrets dynamically at boot or mount them in-memory from **AWS Secrets Manager / SSM Parameter Store**, **GCP Secret Manager**, or **HashiCorp Vault** using IAM roles—eliminating long-lived static keys on disk.
  4. **Never Log Env Vars:** Redact secrets in startup logs, error tracebacks, and CI output.

---

### Q4. How do backend applications manage database connections securely and efficiently?

**Difficulty:** Intermediate | **Answer:** Backend applications connect to databases over **private networks**, authenticate with **least-privilege credentials** over **TLS**, and reuse a bounded **connection pool** rather than opening and closing a new TCP/TLS handshake on every HTTP request.

- **Best Practices for Production DB Connectivity:**
  - **Enforce TLS (`sslmode=require` / `verify-full`):** Encrypt credentials and query payloads in transit, even inside private VPCs.
  - **Application-Level Connection Pooling:** Libraries like SQLAlchemy, `pg` (Node), or `database/sql` (Go) maintain a pool (`min_size`, `max_size`) of persistent connections, avoiding the ~20–50 ms TCP+TLS+auth overhead per request.
  - **Strict Timeouts & Retries:** Set `connect_timeout`, `statement_timeout`, and `idle_in_transaction_session_timeout` so a stalled query doesn't exhaust all pool slots and freeze the API.
  - **IAM Database Auth (Where Supported):** AWS RDS IAM auth / Cloud SQL Auth Proxy replace static passwords with short-lived IAM tokens.

---

### Q5. What are application process managers and why are they needed?

**Difficulty:** Beginner | **Answer:** An **application process manager** (`systemd`, Supervisor, PM2, Gunicorn master) starts an application in the background, restarts it automatically if it crashes, manages multiple worker processes across CPU cores, captures `stdout`/`stderr` logs, and orchestrates graceful reloads.

- **Why You Cannot Just Run `node app.js` or `python app.py` in Production:**
  - If your SSH session closes or the process throws an unhandled exception/OOM, the app stays down permanently.
  - Single-threaded runtimes (Python, Node.js) only utilize **1 CPU core** unless a process manager forks multiple workers.
  - On Linux servers, **`systemd`** is the standard OS-level supervisor (`Restart=always`, `User=appuser`, `MemoryMax=`, auto-start on boot).

```ini
# /etc/systemd/system/myapp.service
[Unit]
Description=MyApp API Service
After=network.target

[Service]
User=appuser
WorkingDirectory=/opt/myapp
EnvironmentFile=/etc/myapp/prod.env
ExecStart=/opt/myapp/.venv/bin/gunicorn -w 4 -b 127.0.0.1:8000 app:app
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

---

### Q6. How do Gunicorn and Uvicorn run Python web applications in production?

**Difficulty:** Intermediate | **Answer:** Python web frameworks should never run on their built-in dev servers (`flask run`, `manage.py runserver`), which are single-threaded and insecure. Production Python uses **Gunicorn** (WSGI server for Flask/Django) or **Uvicorn** (ASGI server for FastAPI/Starlette) behind NGINX.

- **WSGI vs ASGI:**
  - **Gunicorn (WSGI — Synchronous):** Pre-forks a master process and multiple worker processes (`-w 2 * CPU + 1`). Each worker handles one synchronous request at a time; ideal for Flask and Django.
  - **Uvicorn (ASGI — Asynchronous):** Runs an `asyncio`/`uvloop` event loop capable of handling thousands of concurrent I/O-bound requests and WebSockets per process; standard for FastAPI.
- **Combining Gunicorn + Uvicorn Workers:**
  - Run `gunicorn -w 4 -k uvicorn.workers.UvicornWorker main:app` so **Gunicorn** manages multi-core process supervision and graceful reloads while **Uvicorn** handles fast async request execution inside each worker.

---

### Q7. How does PM2 manage Node.js applications in production?

**Difficulty:** Intermediate | **Answer:** **PM2** is a Node.js process manager that keeps Node applications alive forever, scales single-threaded Node.js across all CPU cores via **cluster mode**, centralizes log rotation, and supports zero-downtime reloads.

- **Key PM2 Capabilities & Commands:**
  - **Cluster Mode (`-i max`):** Forks one Node worker per CPU core behind a built-in IPC load balancer so a 4-core VM handles 4× traffic.
  - **Zero-Downtime Reload (`pm2 reload app`):** Replaces workers one by one (`SIGINT` + readiness wait), unlike `pm2 restart` which kills all workers simultaneously.
  - **Boot Persistence:** `pm2 startup` generates a `systemd` unit and `pm2 save` persists the running process list across reboots.
  - **Declarative Config (`ecosystem.config.js`):** Defines app name, `instances: "max"`, `exec_mode: "cluster"`, `max_memory_restart`, and env vars in Git.

```bash
pm2 start ecosystem.config.js --env production
pm2 reload api-server
pm2 logs api-server --lines 100
```

---

### Q8. What are best practices for application logging (structured JSON, `stdout`/`stderr`)?

**Difficulty:** Intermediate | **Answer:** Modern applications emit logs as **single-line structured JSON events to `stdout` and `stderr`** rather than writing unstructured multi-line text directly to local log files—allowing `journald`, Docker, or log agents (Fluent Bit, Promtail, CloudWatch Agent) to ship, parse, and index logs reliably.

- **Production Logging Best Practices:**
  1. **Write to `stdout`/`stderr`:** Decouples the app from file rotation and disk management (Twelve-Factor standard).
  2. **Structured JSON Format:** Include `timestamp` (ISO-8601 UTC), `level` (`INFO`/`WARN`/`ERROR`), `service`, `request_id`/`trace_id`, `status_code`, and `duration_ms` so log tools (ELK, Loki, Datadog) filter fields without fragile regexes.
  3. **Correlation IDs:** Propagate an `X-Request-ID` / W3C `traceparent` across microservices to trace a single user request end-to-end.
  4. **Never Log PII or Secrets:** Scrub passwords, JWTs, credit cards, and API keys before emitting logs.

```json
{"ts":"2026-12-13T07:35:00Z","level":"ERROR","service":"orders-api","request_id":"req-9f2a","status":502,"msg":"Payment gateway timeout","duration_ms":3002}
```

---

### Q9. How do zero-downtime deployment patterns work?

**Difficulty:** Intermediate | **Answer:** **Zero-downtime deployment** patterns release new application versions without dropping active user requests or returning `5xx` errors during rollout—using **graceful connection draining**, **health-check gating**, and strategies like **Rolling Updates**, **Blue-Green**, or **Canary**.

| Strategy | How It Works | Pros & Cons |
| :--- | :--- | :--- |
| **Rolling Update** | Replaces instances/pods incrementally (`maxUnavailable: 0`, `maxSurge: 1`); waits for `/ready` before shifting traffic | No extra infra cost; mixed old+new versions run briefly |
| **Blue-Green** | Spins up an identical **Green** environment alongside live **Blue**, runs smoke tests, then flips the LB/DNS switch | Instant cutover & instant rollback; temporarily requires 2× compute |
| **Canary** | Routes a small slice (e.g., 5% → 25% → 100%) of real traffic to the new version while watching error/latency SLOs | Smallest blast radius; requires traffic splitting + automated metrics |

- **Essential Under-the-Hood Mechanics:** Handle `SIGTERM` gracefully (stop accepting new requests, finish in-flight requests within a grace period), and ensure database migrations are **backward-compatible** (*expand-and-contract*) before shifting traffic.

---

### Q10. What are effective rollback strategies when a deployment fails?

**Difficulty:** Intermediate | **Answer:** A **rollback** restores production to the last known-good state within minutes—not by panicking and hotfixing forward, but by **re-pointing traffic or redeploying an immutable previous artifact** while preserving backward compatibility for database schemas.

- **Effective Rollback Patterns:**
  1. **Immutable Artifacts (Image Tags / Symlinks):** Roll back Kubernetes (`kubectl rollout undo deploy/api`), redeploy the prior SHA-tagged container image, or flip an atomic symlink (`/opt/app/current -> releases/v1.4.1`) and reload NGINX/Gunicorn. Never rebuild from source during an outage.
  2. **Blue-Green Traffic Switch:** Re-point the load balancer target group back to the still-warm **Blue** environment in seconds.
  3. **Feature Flags (Instant Partial Rollback):** Disable a broken feature dynamically without redeploying the entire application.
  4. **Database Safety (Expand-and-Contract Migrations):** Never drop/rename columns in the same release as code changes. Add new columns first (Phase 1), migrate code (Phase 2), and clean up old columns in a later release (Phase 3)—so rolling back code *never* breaks the database schema.