# 07 - Real-World Scenarios: Google Cloud Run, Eventarc & Pub/Sub

> **Module**: Google Cloud Run & Cloud Functions  
> **Focus**: Production enterprise architectures solving cold starts, bursty traffic, zero-trust private networking, event-driven document pipelines, and database protection at scale.

---

## 🛒 Scenario 1: Global Flash-Sale E-Commerce Checkout API Without Over-Provisioning

### Problem Statement
An online retailer handles **80 RPS** on normal weekdays but surges to **18,000 RPS** during Black Friday flash sales lasting 90 minutes. Their existing GKE Standard cluster required maintaining oversized node pools 24/7 (wasting $14,000/month), suffered 3-minute node scale-out delays during traffic bursts, and once crashed their Cloud SQL PostgreSQL primary when autoscaled pods opened 2,500 simultaneous connections.

### Production Architecture Solution

```text
                       [ Global Users (18,000 RPS Burst) ]
                                       │
                                       ▼
          ┌─────────────────────────────────────────────────────────┐
          │ Global External Application LB + Cloud Armor WAF + CDN  │
          │ (Anycast IP — routes to nearest healthy regional NEG)   │
          └──────────────┬──────────────────────────┬───────────────┘
                         │ us-central1              │ europe-west1
                         ▼                          ▼
          ┌───────────────────────────┐  ┌───────────────────────────┐
          │ Cloud Run: checkout-api   │  │ Cloud Run: checkout-api   │
          │ • min-instances: 3 (warm) │  │ • min-instances: 3 (warm) │
          │ • max-instances: 120      │  │ • max-instances: 120      │
          │ • concurrency: 100        │  │ • concurrency: 100        │
          │ • startup-cpu-boost: true │  │ • startup-cpu-boost: true │
          │ • Direct VPC Egress       │  │ • Direct VPC Egress       │
          └─────────────┬─────────────┘  └─────────────┬─────────────┘
                        │                              │
                        ▼ (Sync Fast Path)             ▼ (Async Decoupling!)
          ┌───────────────────────────┐  ┌───────────────────────────────────────┐
          │ Memorystore Redis (Carts) │  │ Cloud Pub/Sub Topic: orders-placed    │
          │ + PgBouncer / AlloyDB     │  │ ├── Push Sub -> Cloud Run: payment-svc│
          └───────────────────────────┘  │ ├── Push Sub -> Cloud Run: notify-svc │
                                         │ └── BQ Sub   -> BigQuery Live Orders  │
                                         └───────────────────────────────────────┘
```

### Why This Design Works
1. **Sub-Second Flash-Sale Scaling:** With `min-instances=3` per region, `concurrency=100`, and `startup-cpu-boost=true`, normal traffic incurs **zero cold starts**, while 18,000 RPS scales smoothly across ~180 container instances in seconds and scales right back down after 90 minutes—slashing monthly compute bills by **74%**.
2. **Database Protection via `max-instances` + Pub/Sub Shock Absorber:** Synchronous checkout validates inventory in Memorystore Redis and publishes `order.placed` to **Cloud Pub/Sub** (absorbing 18,000 writes/sec effortlessly). Downstream `payment-svc` runs on Cloud Run capped at `--max-instances=25` with a PgBouncer pool, guaranteeing PostgreSQL never exceeds its `max_connections` ceiling even during a 200× burst.
3. **Zero-Code Real-Time Analytics:** A Pub/Sub **BigQuery Subscription** streams live order metrics into executive Black Friday dashboards with zero Dataflow compute spend.

---

## 📄 Scenario 2: Event-Driven Medical Document & Invoice OCR Pipeline

### Problem Statement
A healthcare SaaS platform ingests 500,000 multi-page PDF claims daily uploaded by clinics into Cloud Storage. Previously, a cron job on a GCE VM polled the bucket every 5 minutes, repeatedly missed retries on corrupted files, timed out on 400-page PDFs, and accidentally triggered an infinite processing loop when outputs were written back to the same bucket.

### Production Architecture Solution

```text
  [ Clinics Upload PDFs ]
             │  (Signed GCS Upload URL)
             ▼
  ┌─────────────────────────────────────────┐
  │ GCS Bucket: claims-raw-us-central1      │  (Separate bucket prevents recursion!)
  └───────────────────┬─────────────────────┘
                      │  Direct Event: google.cloud.storage.object.v1.finalized
                      ▼
  ┌─────────────────────────────────────────┐
  │ Eventarc Trigger (Path Filter: *.pdf)   │
  │ • Trigger SA: roles/run.invoker         │
  │ • Transport Pub/Sub -> DLT enabled      │
  └───────────────────┬─────────────────────┘
                      │  CloudEvent 1.0 (ce-id used for idempotency)
                      ▼
  ┌─────────────────────────────────────────┐
  │ Cloud Run Service: pdf-router-svc       │  (Gen2, 2 vCPU, 2 GiB, concurrency=10)
  │ • Checks Firestore for ce-id dedup      │
  │ • Small PDF (<20 pages): OCR inline     │
  │ • Huge PDF (≥20 pages): launches ───────┼──► Cloud Run Job: heavy-ocr-job
  └───────────────────┬─────────────────────┘    (8 vCPU, 16 GiB, 60m timeout)
                      │                                    │
                      ▼                                    ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │ GCS Bucket: claims-processed-us-central1  +  Firestore Claim Record │
  └─────────────────────────────────────────────────────────────────────┘
```

### Why This Design Works
1. **Zero Polling & Instant Processing:** Direct Cloud Storage → Eventarc triggers eliminate the 5-minute polling lag and scale dynamically with clinic upload spikes.
2. **Eliminates Recursive Loops:** Strict separation between `claims-raw-*` (input) and `claims-processed-*` (output) guarantees processed artifacts can never re-trigger the pipeline.
3. **Hybrid Service + Cloud Run Job Routing:** Lightweight PDFs complete in 3 seconds inside the Cloud Run Service, while massive 400-page scans are handed off to a **Cloud Run Job** with 16 GiB RAM and a 1-hour timeout—preventing HTTP timeouts and OOM crashes.
4. **Idempotency & Poison-Pill Isolation:** Deduplicating on `ce-id` in Firestore ensures at-least-once retries never create duplicate claim records, while unparseable encrypted PDFs fail cleanly into a **Dead-Letter Topic** for human triage.

---

## 🔒 Scenario 3: Regulated FinTech Microservices with Zero Public Exposure & Static Partner Egress IP

### Problem Statement
A regulated banking startup deploys 15 microservices on Cloud Run that must:
1. Never be directly accessible from the public internet (except one API Gateway behind Cloud Armor).
2. Connect privately to an internal **Cloud SQL PostgreSQL (Private IP only)** and **on-premises core banking ledger** via Cloud Interconnect.
3. Call an external SWIFT/payment partner API that strictly requires a **single static IPv4 allowlist address**.
4. Enforce cryptographic mutual service authentication with zero API keys or static secrets.

### Production Architecture Solution

```text
  [ Internet ] ──► Global External ALB + Cloud Armor ──► Cloud Run: public-gateway
                                                         (ingress: internal-and-cloud-load-balancing,
                                                          --no-default-url)
                                                                │
                                 OIDC JWT (roles/run.invoker)   │  via Private Google Access
                                                                ▼
                                                    Cloud Run: ledger-service
                                                    (ingress: internal, --no-allow-unauthenticated)
                                                    (Direct VPC Egress: vpc-egress=all-traffic)
                                                                │
                   ┌────────────────────────────────────────────┼──────────────────────────────┐
                   ▼                                            ▼                              ▼
        Cloud SQL Private IP                         Cloud Interconnect                 Cloud Router +
        (10.40.0.12 via PSA)                         -> On-Prem Mainframe               Cloud NAT (Static IP
                                                                                        34.120.44.10 -> Partner API)
```

### Why This Design Works
1. **No Shadow Endpoints:** Setting `--ingress=internal-and-cloud-load-balancing` + `--no-default-url` on `public-gateway` forces 100% of external requests through Cloud Armor WAF, while internal services use `--ingress=internal`.
2. **Direct VPC Egress (`all-traffic`) + Cloud NAT:** Gives `ledger-service` direct RFC 1918 routing to Cloud SQL Private IP and Cloud Interconnect *without* paying for legacy Serverless VPC Connector proxy VMs, while routing internet-bound partner API calls cleanly through a **reserved static Cloud NAT IP**.
3. **Zero-Secret Service-to-Service Auth:** `public-gateway` fetches a short-lived Google OIDC token from the Metadata Server to call `ledger-service`. GFE validates `roles/run.invoker` at the network layer before waking any container.

---

## 🛡️ Scenario 4: Real-Time Security Auto-Remediation Using Eventarc Audit Logs

### Problem Statement
A SecOps team managing 60 GCP projects discovered that developers occasionally open overly permissive firewall rules (`0.0.0.0/0` on port `22`) or grant `allUsers` on Cloud Storage buckets. Waiting for nightly compliance scans left a 24-hour vulnerability window.

### Production Architecture Solution
1. Create an **Eventarc Audit Log trigger** matching `google.cloud.audit.log.v1.written` for:
   - `serviceName=compute.googleapis.com`, `methodName=v1.compute.firewalls.insert`
   - `serviceName=storage.googleapis.com`, `methodName=storage.setIamPermissions`
2. Target a **Cloud Run Function (Gen 2)** (`secops-auto-remediate`) running with a dedicated least-privilege remediation SA.
3. Within **3 seconds** of a non-compliant change, the function inspects `protoPayload.request`, immediately revokes the public `0.0.0.0/0` SSH rule (or strips `allUsers`), tags the incident in Security Command Center, and posts the offending `principalEmail` to the `#secops-alerts` Slack channel.

### Why This Design Works
- Admin Activity Audit Logs are **always on and free**, meaning Eventarc catches dangerous infrastructure mutations in near real-time with **zero continuous polling cost** and **scale-to-zero** execution (costs pennies per month!).

---

## 🔀 Scenario 5: Strict Per-Account Financial Ledger Ordering with Pub/Sub Ordering Keys & Replay

### Problem Statement
A digital wallet platform processes rapid balance mutations (`CREDIT $500` followed 40ms later by `DEBIT $400`) on the same user account. Under standard unordered Pub/Sub delivery, `DEBIT $400` occasionally arrived before `CREDIT $500`, falsely failing with `INSUFFICIENT_FUNDS`. Furthermore, a bug in release `v4.2` miscalculated currency rounding for 20 minutes and needed exact historical event replay.

### Production Architecture Solution
1. **Per-Account Ordering Keys:** Wallet producers publish to the regional endpoint (`us-central1-pubsub.googleapis.com`) with `ordering_key = account_id` (e.g., `acct-88321`).
2. **Pull Subscription with Ordering + Exactly-Once + Retention:** Configure the ledger worker subscription with `--enable-message-ordering`, `--enable-exactly-once-delivery`, `--retain-acked-messages`, and `--message-retention-duration=7d`, plus a **Dead-Letter Topic** (`max-delivery-attempts=5`) so one malformed message on `acct-88321` never blocks `acct-88321` indefinitely.
3. **Point-in-Time Replay Recovery:** Before deploying `v4.2`, CI/CD creates a Pub/Sub **Snapshot** (`pre-v4-2-deploy`). After rolling back to `v4.1` and fixing the rounding bug in `v4.3`, engineers run `gcloud pubsub subscriptions seek ledger-sub --snapshot=pre-v4-2-deploy` to re-process the exact 20-minute window cleanly with idempotent transaction IDs.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Cloud Pub Sub Messaging Decoupling and Event Streams](./06-Cloud-Pub-Sub-Messaging-Decoupling-and-Event-Streams.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
