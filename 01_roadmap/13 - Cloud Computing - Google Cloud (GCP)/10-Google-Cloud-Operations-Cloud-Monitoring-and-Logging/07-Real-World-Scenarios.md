# Real-World Scenarios - Google Cloud Operations (Cloud Monitoring & Logging)

> **Module**: Google Cloud Operations (Cloud Monitoring & Logging)  
> **Level**: Production & Enterprise Architecture  

---

## Scenario 1: Multi-Project Centralized Observability with Metrics Scope & Aggregated Log Sinks

### Problem Statement
A fintech enterprise operates **85 GCP projects** across three folders (`prod-core`, `prod-payments`, and `shared-infra`). Currently, each project has isolated dashboards, duplicated PagerDuty alert channels, and local logs that vanish after 30 days. During a cross-project outage between the Shared VPC Load Balancer and a GKE payments cluster, on-call SREs waste 25 minutes switching projects in the Console to correlate errors, while SecOps cannot audit IAM changes across the organization in one query.

### Architecture Diagram
```text
                         [ GCP Organization (org_id) ]
                                       |
      +--------------------------------+--------------------------------+
      | (Aggregated Org Sink: --include-children)                       |
      v                                                                 v
+--------------------------------------------+    +------------------------------------------+
|  CENTRAL LOGGING PROJECT (secops-logs-hub) |    | CENTRAL MONITORING HUB (prod-mon-scope)  |
|  - Custom Bucket: org-audit-365d (CMEK)    |    |  Metrics Scope (Monitors 85/375 projs)   |
|    * Log Analytics Enabled (SQL)           |    |  - Single Pan-Org PromQL Dashboards      |
|    * Log Views per Folder/Team (RBAC)      |    |  - Central PagerDuty/Slack Channels      |
|  - GCS Archive Bucket (7-yr Coldline)      |    |  - Cross-Project SLOs & Uptime Checks    |
+--------------------------------------------+    +---------------------+--------------------+
                                                                        | observes
                        +-----------------------------------------------+-----------------------+
                        v                                               v                       v
               [prod-payments-01]                              [prod-checkout-02]      [prod-shared-vpc]
               (GKE + Cloud SQL)                               (Cloud Run APIs)        (Global L7 LB)
```

### Production Solution
1. **Dedicated Empty Hub Projects**: Provision two workload-free projects: `prod-mon-scope` (Monitoring Metrics Scope) and `secops-logs-hub` (Central Logging & Audit Hub). Keep a separate `nonprod-mon-scope` for staging/dev so non-prod alerts never page production on-call.
2. **Metrics Scope Onboarding via Terraform**: Automatically register every new production project via `google_monitoring_monitored_project` inside the project-factory Terraform pipeline (supporting up to **375 monitored projects** per scope).
3. **Org-Level Aggregated Sink**: Create a single Organization Sink with `--include-children` filtering `logName:"cloudaudit.googleapis.com" OR severity>=ERROR` targeting a Log Analytics-enabled bucket in `secops-logs-hub`. Grant the Org Sink's writer identity `roles/logging.bucketWriter` on `secops-logs-hub`.
4. **Zero-Duplication RBAC with Log Views**: Create folder-scoped Log Views in `secops-logs-hub` and grant product teams `roles/logging.viewAccessor` with IAM conditions so engineers can correlate cross-project errors without viewing another business unit's sensitive logs.

---

## Scenario 2: Cutting a $40,000/Month Cloud Logging Bill by 70%

### Problem Statement
An e-commerce company's GCP Cloud Logging spend jumped from `$11,000/mo` to `$40,000/mo` (`~80 TiB/mo` ingested at `$0.50/GiB`) after migrating 40 microservices to GKE and enabling VPC Flow Logs and Cloud Load Balancer logging. Engineering wants to slash the bill below `$12,000/mo` without losing security audit logs, production error traces, or compliance archive data.

### Architecture Diagram
```text
   [ 80 TiB/mo Raw Logs: GKE stdout, LB Health Checks, DEBUG logs, VPC Flow Logs ]
                                         |
                                         v
                                 [ Log Router ]
                  +----------------------+-----------------------+
                  |                      |                       |
   Exclusion Filters on _Default    Direct GCS Sink        Direct BigQuery Sink
   - Drop 100% LB/Kube healthchecks (VPC Flow Logs ->      (HTTP 2xx LB access logs
     (saves 18 TiB/mo = -$9K)        GCS Archive Bucket)    with partitioned tables)
   - Sample 95% of DEBUG/INFO       + Exclude from _Default + Exclude from _Default
     kube-system chatter            (Bypasses $0.50/GiB    (Bypasses $0.50/GiB
     (saves 22 TiB/mo = -$11K)       Logging fee!)          Logging fee!)
                  |                  (saves 16 TiB/mo)
                  v
         [ _Default Bucket ]
     Only ~24 TiB/mo high-value
    ERROR/WARN/Audit/App logs kept!
    (Bill drops from $40K -> ~$11.8K)
```

### Production Solution
1. **Audit Top Talkers Using Log Analytics SQL**: Run a `BYTE_LENGTH` aggregation query over `_Default._AllLogs` grouped by `resource.type`, `container_name`, `log_id`, and `severity` to quantify exact GiB contributors.
2. **Apply Exclusion Filters at the Log Router (Before Billing)**:
   - Exclude 100% of synthetic probes: `httpRequest.userAgent:"GoogleHC" OR httpRequest.userAgent:"kube-probe"`.
   - Sample noisy debug/info traffic using deterministic sampling: `resource.type="k8s_container" AND severity=("DEBUG" OR "INFO") AND jsonPayload.msg:"heartbeat" AND NOT sample(insertId, 0.05)`.
3. **Bypass `_Default` Ingestion for Bulk Network Telemetry**: Route **VPC Flow Logs** and **2xx Load Balancer logs** directly via dedicated Sinks to **Cloud Storage (Nearline/Coldline)** for cold retention or **BigQuery** for analytical sampling, and add matching **Exclusion Filters on `_Default`**. Because logs excluded from Cloud Logging buckets incur **$0 Cloud Logging ingestion**, the company pays only GCS storage (`~$0.004/GiB/mo`) instead of `$0.50/GiB`.
4. **Tune VPC Flow Log Sampling**: Reduce GCE subnet Flow Log aggregation interval from `5s` to `1m` and sampling rate from `1.0` to `0.5` where forensic packet-level fidelity isn't required.
5. **Enforce Guardrails**: Add a **Billing Budget Alert** + a Cloud Monitoring alert on `logging.googleapis.com/billing/bytes_ingested` spiking `> 2x` day-over-day so runaway debug deploys are caught in 15 minutes instead of at month-end.

---

## Scenario 3: Multi-Window Multi-Burn-Rate (MWMBR) SLO Alerting for Payment APIs

### Problem Statement
A payments platform team suffers from severe **alert fatigue**: engineers receive 60+ pages per week triggered by GCE CPU utilization `> 80%`, temporary 10-second pod restarts, and single-request timeouts. Ironically, during a subtle payment gateway degradation where 0.8% of checkout requests silently returned HTTP 500 for 4 hours, **no alert fired** because CPU sat at a healthy 35%.

### Architecture Diagram
```text
   [ Checkout API Traffic (Cloud Run / GKE behind External HTTPS LB) ]
                                    |
                                    v
             [ Request-Based Availability SLI (99.9% / 28d) ]
               Good  = HTTP status != 5xx (and latency < 500ms)
               Total = All valid /v1/payments/* requests
               Error Budget = 0.1% (40.32 mins/month downtime equiv)
                                    |
          +-------------------------+-------------------------+
          v                                                   v
+-----------------------------------+       +-----------------------------------+
|  FAST-BURN ALERT (SEV-1 Page)     |       |  SLOW-BURN ALERT (SEV-3 Ticket)   |
|  - Burn Rate: 14.4x               |       |  - Burn Rate: 3x                  |
|  - Long Window:  1h  (2% budget)  |       |  - Long Window: 24h (10% budget)  |
|  - Short Window: 5m  (still bad!) |       |  - Short Window: 2h (still bad!)  |
|  -> PagerDuty Immediate Page      |       |  -> Slack #payments-sre + Jira    |
+-----------------------------------+       +-----------------------------------+
```

### Production Solution
1. **Replace Symptomless Infra Pages with User-Centric SLOs**: Demote CPU/RAM threshold alerts to Slack warnings/capacity tickets. Define two Cloud Monitoring SLOs on the Payments service:
   - **Availability SLO**: `99.9%` of requests return non-5xx over a rolling 28-day window.
   - **Latency SLO**: `99.0%` of requests complete in `< 500ms` over a rolling 28-day window.
2. **Deploy Paired Multi-Window Burn-Rate Alerts**:
   - **Critical Fast-Burn (14.4x, 1h / 5m)**: Pages PagerDuty within 2–5 minutes during a major outage (e.g., 1.44%+ error rate) and auto-resolves within 5 minutes after rollback because the short 5-minute window clears immediately.
   - **Medium-Burn (6x, 6h / 30m)**: Pages during severe partial degradations (0.6% error rate) before exhausting 5% of the monthly budget.
   - **Slow-Burn (1x–3x, 24h / 2h)**: Catches the silent 0.3%–0.8% payment degradation that previously slipped past CPU alerts, routing to Slack/Jira during business hours without waking engineers at 3 AM.
3. **Adopt Error Budget Policy**: When remaining 28-day error budget drops below `20%`, freeze non-critical feature releases and prioritize reliability hardening.

---

## Scenario 4: End-to-End Trace-to-Log Correlation Across Cloud Run & GKE Microservices

### Problem Statement
An order checkout call traverses four hops: **Global HTTPS Load Balancer -> Cloud Run (`api-gateway`, Python) -> GKE (`order-service`, Go) -> GKE (`inventory-service`, Java) -> Cloud SQL**. Intermittent 3-second latency spikes hit 1% of customers. Engineers see high latency on `api-gateway` metrics, but cannot connect the exact slow request in Cloud Run logs to the corresponding database lock warning buried in `inventory-service`'s GKE container logs.

### Architecture Diagram
```text
 [HTTPS LB] --traceparent--> [Cloud Run: api-gateway] --traceparent--> [GKE: order-svc]
                                    |                                        |
                                    | OTel Span + JSON Log                   | OTel Span + JSON Log
                                    | (trace: .../traces/4bf92f...)          | (trace: .../traces/4bf92f...)
                                    v                                        v
                          +-----------------------------------------------------+
                          |            UNIFIED TRACE WATERFALL & LOGS           |
                          |  Span 1: HTTPS LB              [=== 3120ms ===]     |
                          |   Span 2: api-gateway          [== 3100ms ==]       |
                          |    Span 3: order-service       [== 3040ms ==]       |
                          |     Span 4: inventory-svc SQL  [== 2980ms ==]  <-- Correlated WARN Log:
                          |                                                    "Lock wait timeout on sku_42"
                          +-----------------------------------------------------+
```

### Production Solution
1. **Standardize Context Propagation on W3C `traceparent`**: Instrument all three services with OpenTelemetry SDKs (`opentelemetry-instrumentation-fastapi`, `otelhttp` in Go, OpenTelemetry Java Auto-Instrumentation Agent) configured with W3C TraceContext propagators so every outbound HTTP/gRPC client injects `traceparent`.
2. **Structured JSON Trace Injection**: Update each service's logging middleware to inject `logging.googleapis.com/trace` (`projects/<PROJECT>/traces/<32-hex-trace-id>`), `logging.googleapis.com/spanId`, and `logging.googleapis.com/trace_sampled` into every JSON log line printed to `stdout`.
3. **Tail-Based Sampling via OTel Collector on GKE**: Deploy an internal OpenTelemetry Collector Gateway using the `tail_sampling` processor to retain **100% of traces with `duration > 1000ms` or `status == ERROR`** while sampling `2%` of healthy fast requests—guaranteeing every 1% latency outlier is captured without blowing the Cloud Trace span budget.
4. **One-Click Triage**: On-call engineers click a 3-second outlier dot in **Cloud Trace Explorer**, expand the waterfall to `inventory-service`, and read the correlated PostgreSQL lock-wait warning directly inside the Trace UI.

---

## Scenario 5: Compliance WORM Audit Logging with Locked Buckets, CMEK & Log Analytics SQL

### Problem Statement
A healthcare SaaS provider pursuing **HIPAA and SOC 2 Type II** certification must prove that:
1. All **Admin Activity** and **Data Access** audit logs for patient databases (Cloud SQL, Cloud Storage PHI buckets, Secret Manager) stay strictly inside the **EU (`europe-west3`)** region.
2. Logs are encrypted using customer-managed keys (**CMEK**) that the customer can rotate or revoke.
3. Logs are **tamper-proof (WORM — Write Once Read Many)** for **7 years (2,555 days)**—even a compromised Organization Admin cannot shorten retention or delete them.
4. Compliance auditors can run fast SQL queries over audit trails during annual audits without duplicating PHI logs into unmanaged BigQuery exports.

### Architecture Diagram
```text
 [Prod EU Projects: Admin Activity + Data Access (GCS, Cloud SQL, Secret Mgr)]
                                      |
                                      v
             [ Folder-Level Aggregated Sink (--include-children) ]
                                      |
                                      v
+=============================================================================+
|    CUSTOM REGIONAL LOG BUCKET: `hipaa-worm-eu` (Location: europe-west3)     |
|    - Retention: 2,555 days (7 years)                                        |
|    - Bucket Lock: LOCKED (Irreversible WORM protection!)                    |
|    - Encryption: CMEK (projects/kms-hub/locations/europe-west3/.../log-key) |
|    - Log Analytics: ENABLED (--enable-analytics)                            |
|    - IAM: Auditors granted read-only `roles/logging.viewAccessor`           |
+=============================================================================+
```

### Production Solution
1. **Enable Selective Data Access Audit Logs**: Configure `google_folder_iam_audit_config` on the Production folder for `storage.googleapis.com`, `sqladmin.googleapis.com`, and `secretmanager.googleapis.com` (`ADMIN_READ`, `DATA_READ`, `DATA_WRITE`).
2. **Create a Regional CMEK-Encrypted Log Bucket**: Provision `hipaa-worm-eu` in `europe-west3` with `retention_days = 2555`, `enable_analytics = true`, and a Cloud KMS key located in `europe-west3` (granting the Cloud Logging CMEK service agent `roles/cloudkms.cryptoKeyEncrypterDecrypter`).
3. **Validate, Then Lock**: Verify logs land cleanly in `hipaa-worm-eu` via the folder-level Aggregated Sink, then execute `gcloud logging buckets update hipaa-worm-eu --location=europe-west3 --locked`. Once locked, GCP enforces strict WORM immutability—no user or IAM role can lower retention or purge entries before 2,555 days expire.
4. **Zero-Copy Auditor Forensics**: Grant external auditors temporary `roles/logging.viewAccessor` on the bucket so they can run SQL queries directly in **Log Analytics** (`SELECT timestamp, JSON_VALUE(proto_payload.authenticationInfo.principalEmail), JSON_VALUE(proto_payload.resourceName) FROM ...`) with zero PHI data egress outside `europe-west3`.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Log Analytics with SQL in Cloud Logging](./06-Log-Analytics-with-SQL-in-Cloud-Logging.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
