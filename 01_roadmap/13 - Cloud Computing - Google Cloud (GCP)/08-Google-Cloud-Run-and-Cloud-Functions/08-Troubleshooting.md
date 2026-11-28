# 08 - Troubleshooting Guide: Cloud Run, Cloud Functions, Eventarc & Pub/Sub

> **Module**: Google Cloud Run & Cloud Functions  
> **Focus**: Production incident response runbooks with exact error signatures, diagnostic `gcloud`/Cloud Logging commands, root causes, and battle-tested fixes.

---

## 🚨 Issue 1: Container Failed to Start and Listen on `$PORT`

### Symptom / Error Message
```text
ERROR: (gcloud.run.deploy) Revision 'orders-api-00004-xyz' is not ready and cannot serve traffic.
The user-provided container failed to start and listen on the port defined provided by the PORT=8080 environment variable within the allocated timeout.
```

### Root Causes
1. App binds to `127.0.0.1` (localhost) instead of `0.0.0.0` (all interfaces).
2. App hardcodes port `3000`/`5000` while Cloud Run expects `8080` (or `--port` flag wasn't updated).
3. Container crashes immediately during boot due to missing env var, missing Secret Manager IAM permission, invalid CPU architecture (`arm64` Mac M1/M2/M3 image deployed to `linux/amd64` Cloud Run!).
4. Slow startup (e.g., Spring Boot / ML model load) exceeds default startup probe timeout.

### Diagnostic Commands
```bash
# 1. Inspect container startup crash logs immediately
gcloud logging read \
  'resource.type="cloud_run_revision" AND resource.labels.service_name="orders-api" AND severity>=ERROR' \
  --limit=30 --format="table(timestamp, severity, textPayload, jsonPayload.message)"

# 2. Check exact revision readiness condition message
gcloud run revisions describe orders-api-00004-xyz --region=us-central1 \
  --format="yaml(status.conditions)"

# 3. Verify image architecture (MUST be linux/amd64!)
docker manifest inspect us-central1-docker.pkg.dev/${PROJECT_ID}/apps/orders-api:v1 | grep architecture
```

### Resolution
- Bind explicitly to `0.0.0.0:${PORT}` in your server code (`uvicorn app:app --host 0.0.0.0 --port ${PORT:-8080}`).
- Rebuild Apple Silicon images with `docker buildx build --platform linux/amd64 --push ...` (or build remotely with `gcloud builds submit`).
- For slow boots, enable `--cpu-boost` and configure a generous `startupProbe` (`failureThreshold: 10`, `periodSeconds: 10`).

---

## 🚨 Issue 2: `HTTP 403 Forbidden` Calling Private Cloud Run or Cloud Functions Gen 2

### Symptom / Error Message
```text
HTTP/2 403
Your client does not have permission to get URL /api/process from this server.
```
*(Or Eventarc / Pub/Sub Push retries continuously with `403` in delivery logs.)*

### Root Causes
1. Caller (or Pub/Sub Push / Eventarc Trigger SA) lacks **`roles/run.invoker`** on the target service.
2. **Gen 2 Cloud Functions Trap:** Engineer granted `roles/cloudfunctions.invoker` instead of **`roles/run.invoker`** on the underlying Cloud Run service!
3. Missing or invalid OIDC `Authorization: Bearer <token>` header, or wrong `audience` claim (must match the exact `https://service-xyz.a.run.app` URL without trailing path when invoking directly).
4. Organization Policy `constraints/iam.allowedPolicyMemberDomains` blocked `allUsers` binding during public deployment.

### Diagnostic Commands
```bash
# 1. Verify IAM policy on the Cloud Run service (works for Gen 2 Functions too!)
gcloud run services get-iam-policy orders-api --region=us-central1

# 2. Decode an OIDC token locally to verify 'email' and 'aud' claims
TOKEN=$(gcloud auth print-identity-token)
echo "${TOKEN}" | cut -d '.' -f2 | base64 -d 2>/dev/null; echo ""

# 3. Inspect GFE rejection logs in Cloud Logging
gcloud logging read \
  'resource.type="cloud_run_revision" AND httpRequest.status=403' --limit=10
```

### Resolution
```bash
# Grant roles/run.invoker specifically to the calling Service Account
gcloud run services add-iam-policy-binding orders-api \
  --region=us-central1 \
  --member="serviceAccount:sa-caller@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/run.invoker"
```

---

## 🚨 Issue 3: `HTTP 404` on `*.run.app` or Cloud Run Cannot Reach Private Cloud SQL / Redis

### Symptom / Error Message
- Calling `https://internal-svc-xyz.a.run.app` from a laptop or GCE VM returns `404 Not Found` (not `403`!).
- OR inside Cloud Run, connecting to Memorystore Redis (`10.30.0.5:6379`) or Cloud SQL Private IP (`10.40.0.3:5432`) hangs until `ETIMEDOUT`.

### Root Causes
1. **`404` from outside:** Cloud Run returns **`404` (NOT `403`)** when a request is blocked by `--ingress=internal` or `--ingress=internal-and-cloud-load-balancing`!
2. **`404` from inside a GCE VM in the same VPC:** The GCE VM's subnet does **NOT** have **Private Google Access (PGA)** enabled, or DNS is routing `*.run.app` through a NAT/public IP instead of Google's private path!
3. **`ETIMEDOUT` on outbound private IP:** Cloud Run service has no **Direct VPC Egress** (or VPC Connector) attached, OR a VPC Firewall egress/ingress rule blocks the Cloud Run subnet CIDR / network tag from reaching port `6379`/`5432`.

### Diagnostic Commands
```bash
# 1. Check ingress & VPC access settings on the service
gcloud run services describe billing-internal --region=us-central1 \
  --format="yaml(metadata.annotations, spec.template.metadata.annotations)"

# 2. Verify Private Google Access on the caller subnet
gcloud compute networks subnets describe app-subnet --region=us-central1 \
  --format="value(privateIpGoogleAccess)"

# 3. Verify firewall rules permitting traffic from Cloud Run network tag/subnet to Redis/SQL
gcloud compute firewall-rules list --filter="network:prod-vpc" \
  --format="table(name, direction, sourceRanges, sourceTags, allowed)"
```

### Resolution
- Enable Private Google Access on caller subnets: `gcloud compute networks subnets update app-subnet --region=us-central1 --enable-private-ip-google-access`.
- Attach **Direct VPC Egress** (`--network=prod-vpc --subnet=subnet-cloudrun-egress --vpc-egress=private-ranges-only`) and ensure VPC firewall allows ingress from the Cloud Run subnet CIDR or `--network-tags` to the target port.

---

## 🚨 Issue 4: Background Threads / Async Telemetry Drop or Stall Between Requests

### Symptom / Error Message
- OpenTelemetry traces, Datadog metrics, or fire-and-forget async Python `asyncio.create_task()` / Node.js promises never finish or vanish randomly after returning HTTP `200 OK`.

### Root Cause
Cloud Run defaults to **Request-Based CPU Allocation (`--cpu-throttling`)**. The millisecond your container sends the final byte of the HTTP response (and no other concurrent request is active on that instance), Cloud Run **throttles CPU to near zero**—freezing background threads, garbage collection, and async HTTP flushes until the next request arrives (or the instance is killed)!

### Resolution
1. **Option A (Best Architecture):** Never do critical work after returning an HTTP response—publish a message to **Cloud Pub/Sub** or **Cloud Tasks** *before* returning `202 Accepted`.
2. **Option B (If sidecars/background polling are required):** Switch to **Instance-Based Billing (`--no-cpu-throttling`)**:
   ```bash
   gcloud run services update orders-api --region=us-central1 --no-cpu-throttling
   ```

---

## 🚨 Issue 5: `Memory limit of 512 MiB exceeded` (`OOMKilled` / HTTP `503`)

### Symptom / Error Message
```text
Memory limit of 512 MiB exceeded with 528 MiB used. Consider increasing the memory limit.
```

### Root Causes
1. **In-Memory Filesystem Trap:** Container downloads a 300 MiB file to `/tmp/report.pdf` and forgets to delete it after processing! Because Cloud Run's writable filesystem lives **inside container RAM**, `/tmp` files accumulate across requests until the instance hits `OOMKilled`.
2. **Concurrency × Per-Request Memory Mismatch:** `concurrency=80` with each request allocating `15 MiB` peaks at `1.2 GiB` on a `512 MiB` container.

### Diagnostic Commands
```bash
# Check Cloud Run container memory utilization metrics & OOM log entries
gcloud logging read \
  'resource.type="cloud_run_revision" AND textPayload:"Memory limit"' --limit=20
```

### Resolution
- Always delete temp files inside a `finally:` block (`os.remove(tmp_path)`), OR stream directly to Cloud Storage without disk buffering, OR mount a **GCS FUSE** volume in `gen2`.
- Tune `--memory` upward AND lower `--concurrency` (`--memory=2Gi --concurrency=20`) so `base_rss + (concurrency × req_mem) < 0.75 × memory_limit`.

---

## 🚨 Issue 6: Eventarc Audit-Log Trigger Silently Never Fires

### Symptom / Error Message
You created an Eventarc trigger for BigQuery queries (`bigquery.jobs.insert`) or GCS reads (`storage.objects.get`), ran the operation, and **zero events** ever reach Cloud Run.

### Root Causes
1. **Data Access Audit Logs Are Disabled by Default!** Only Admin Activity logs are enabled out of the box.
2. **Event Filter Mismatch:** `methodName` in Audit Logs is case-sensitive and exact (e.g., `google.cloud.bigquery.v2.JobService.InsertJob` vs `jobservice.insert`).
3. **Location Mismatch:** Regional trigger (`us-central1`) watching a `global` or multi-region (`us`) resource.

### Diagnostic Commands
```bash
# 1. Inspect the EXACT protoPayload.serviceName & methodName emitted in Cloud Logging
gcloud logging read 'logName:"cloudaudit.googleapis.com" AND protoPayload.serviceName="bigquery.googleapis.com"' \
  --limit=5 --format="table(timestamp, protoPayload.serviceName, protoPayload.methodName, resource.labels.location)"

# 2. Verify Eventarc trigger state and exact filters
gcloud eventarc triggers describe trigger-bq-table-loaded --location=us-central1
```

### Resolution
- Enable **Data Read / Data Write Audit Logs** for the specific service under **IAM & Admin → Audit Logs** (or via Terraform `google_project_iam_audit_config`).
- Copy the exact `serviceName` and `methodName` strings directly from a real Cloud Audit Log entry into `--event-filters`.

---

## 🚨 Issue 7: Pub/Sub Messages Not Reaching Dead-Letter Topic & Duplicate Push Redeliveries

### Symptom / Error Message
1. A poison-pill message fails >5 times on a Push subscription yet **never appears** in the configured Dead-Letter Topic (`orders-dlt`).
2. Healthy 25-second Cloud Run handlers keep receiving the **same message 3–4 times** in parallel.

### Root Causes
1. **Missing Pub/Sub Service Agent DLT IAM Roles:** `service-PROJECT_NUMBER@gcp-sa-pubsub.iam.gserviceaccount.com` lacks `roles/pubsub.publisher` on the DLT and/or `roles/pubsub.subscriber` on the source subscription.
2. **No Subscription Attached to DLT:** Pub/Sub actually *did* forward the message to the DLT, but because no subscription existed on the DLT, Pub/Sub immediately discarded it!
3. **Ack Deadline Shorter Than Handler Duration:** Default Push `--ack-deadline=10s` expires while Cloud Run is still processing at `25s`, triggering redelivery loops.

### Diagnostic Commands
```bash
# 1. Check subscription configuration (ackDeadlineSeconds & deadLetterPolicy)
gcloud pubsub subscriptions describe orders-worker-push --format="yaml(ackDeadlineSeconds, deadLetterPolicy, retryPolicy)"

# 2. Check Pub/Sub Service Agent IAM on DLT and Source Subscription
gcloud pubsub topics get-iam-policy orders-events-dlt
gcloud pubsub subscriptions get-iam-policy orders-worker-push

# 3. Verify DLT actually has at least one attached subscription!
gcloud pubsub topics list-subscriptions orders-events-dlt
```

### Resolution
- Grant `roles/pubsub.publisher` on the DLT and `roles/pubsub.subscriber` on the source subscription to `service-PROJECT_NUMBER@gcp-sa-pubsub.iam.gserviceaccount.com`.
- Always create a Pull subscription (`orders-events-dlt-sub`) on the DLT immediately.
- Increase `--ack-deadline` above your Cloud Run p99 latency (e.g., `--ack-deadline=120`) and add exponential backoff (`--min-retry-delay=10s --max-retry-delay=600s`).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
