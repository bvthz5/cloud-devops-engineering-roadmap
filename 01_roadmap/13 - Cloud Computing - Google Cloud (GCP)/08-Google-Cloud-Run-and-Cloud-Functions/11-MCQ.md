# 11 - MCQ: Google Cloud Run, Cloud Functions, Eventarc & Pub/Sub

> **Module**: Google Cloud Run & Cloud Functions  
> **Focus**: Google Cloud Professional Cloud Architect, Professional Cloud Developer & Professional Cloud DevOps Engineer certification-style scenario questions.

---

### Question 1
Your team deployed a Cloud Run microservice with default billing settings (`--cpu-throttling`). After returning `HTTP 202 Accepted` to clients, the service spawns a background goroutine to flush analytics telemetry to an external endpoint. In production, telemetry frequently stalls or vanishes completely. What is the cleanest fix if the work MUST continue asynchronously in the container?
- A) Increase `--timeout` from `300s` to `3600s`
- B) Switch CPU allocation to **Instance-Based (`--no-cpu-throttling`)** so CPU remains allocated outside active request handling
- C) Change execution environment from `gen2` to `gen1`
- D) Increase `--concurrency` to `1000`

### Question 2
A public e-commerce API runs on Cloud Run behind a **Global External Application Load Balancer** with **Cloud Armor WAF** attached. During a security audit, an attacker sends SQL injection requests directly to `https://shop-api-a8f2k-uc.a.run.app`, completely bypassing Cloud Armor. What two configurations close this gap?
- A) Enable Cloud NAT and assign `roles/run.viewer` to `allUsers`
- B) Set `--ingress=internal-and-cloud-load-balancing` and disable the default URL with `--no-default-url`
- C) Set `--ingress=internal` and attach a Serverless VPC Access Connector
- D) Move the service from Cloud Run Services to Cloud Run Jobs

### Question 3
You are migrating a legacy **Cloud Functions 1st Gen** HTTP webhook to **Cloud Functions 2nd Gen (Cloud Run Functions)**. You grant the calling service account `roles/cloudfunctions.invoker` on the new Gen 2 function, but every invocation fails with `HTTP 403 Forbidden`. Why?
- A) Gen 2 functions do not support IAM authentication
- B) Gen 2 functions require `roles/eventarc.eventReceiver` for HTTP calls
- C) Gen 2 functions run directly on Cloud Run and enforce **`roles/run.invoker`** on the underlying Cloud Run service
- D) Gen 2 functions require an API key header in addition to OIDC tokens

### Question 4
A Python FastAPI service on Cloud Run writes uploaded 250 MiB video clips to `/tmp/clip.mp4` for processing. After handling several concurrent requests on a `512 MiB` memory instance, Cloud Run terminates instances with `Memory limit of 512 MiB exceeded`. Why did writing to `/tmp` cause an Out-of-Memory (OOM) crash?
- A) `/tmp` is mounted on a slow standard persistent disk with a 250 MiB cap
- B) Cloud Run's writable container filesystem is an **in-memory overlay backed by container RAM**
- C) Python's garbage collector is disabled in Cloud Run Gen 2
- D) Cloud Run forbids writing to `/tmp` unless `--no-cpu-throttling` is set

### Question 5
You want to run a **dark-launch smoke test** on a new Cloud Run Revision `orders-api-v2` so QA engineers can hit an isolated HTTPS URL while **0% of live production users** reach `orders-api-v2`. Which command achieves this?
- A) `gcloud run deploy orders-api --image=... --tag=canary --no-traffic`
- B) `gcloud run deploy orders-api --image=... --ingress=internal --min-instances=0`
- C) `gcloud run services update-traffic orders-api --to-latest=0`
- D) `gcloud run jobs create orders-api-v2 --image=...`

### Question 6
Your Cloud Run service must connect privately to an internal **Memorystore for Redis** instance inside `prod-vpc` without paying 24/7 idle proxy VM costs, and your security team wants VPC Firewall rules applied specifically to this service using **Network Tags**. Which egress architecture should you choose?
- A) Serverless VPC Access Connector with `e2-micro` min-instances=2
- B) **Direct VPC Egress** attached to a properly sized subnet in `prod-vpc` with `--vpc-egress=private-ranges-only` and `--network-tags`
- C) Cloud VPN tunnel from inside the container
- D) Private Service Connect consumer endpoint without VPC egress

### Question 7
You create an **Eventarc** trigger to run a Cloud Run compliance checker whenever someone executes a BigQuery query (`google.cloud.bigquery.v2.JobService.InsertJob` via `google.cloud.audit.log.v1.written`). You run 20 BigQuery queries, yet the Cloud Run service is never invoked and shows zero logs. What is the most likely root cause?
- A) Eventarc does not support BigQuery as an event source
- B) Cloud Run services cannot receive CloudEvents 1.0 payloads
- C) **Data Access Audit Logs** for BigQuery are **disabled by default** and must be explicitly enabled in IAM → Audit Logs
- D) Eventarc triggers only work with Cloud Functions 1st Gen

### Question 8
A private Cloud Run **Service A** needs to call private Cloud Run **Service B** using Google IAM OIDC authentication, **AND** must simultaneously forward an end-user's Auth0 JWT inside the standard `Authorization` header to Service B. How should Service A structure the HTTP headers?
- A) Put both JWTs comma-separated inside the `Authorization` header
- B) Put the Google IAM OIDC token in **`X-Serverless-Authorization: Bearer <OIDC_JWT>`** and keep the end-user Auth0 JWT in **`Authorization`**
- C) Base64-encode the Auth0 JWT inside the URL query string
- D) Make Service B `--allow-unauthenticated` because GFE cannot handle two tokens

### Question 9
You configure a **Cloud Pub/Sub** Push subscription with a **Dead-Letter Topic (`orders-dlt`)** and `max-delivery-attempts=5`. Poison-pill messages keep retrying indefinitely and never appear in `orders-dlt`. Which two IAM permissions are most likely missing on `service-PROJECT_NUMBER@gcp-sa-pubsub.iam.gserviceaccount.com`?
- A) `roles/pubsub.admin` on the project and `roles/run.invoker` on the worker
- B) **`roles/pubsub.publisher` on `orders-dlt`** AND **`roles/pubsub.subscriber` on the source subscription**
- C) `roles/pubsub.viewer` on `orders-dlt` AND `roles/iam.serviceAccountTokenCreator`
- D) `roles/pubsub.editor` on the source topic only

### Question 10
Your analytics team wants every JSON event published to a high-volume **Cloud Pub/Sub** topic (`clickstream-events`) written raw into a **BigQuery** table for SQL analytics with the **lowest operational overhead and lowest compute cost** (no stateful windowing or transformations needed). What should you deploy?
- A) A streaming Apache Beam / Cloud Dataflow pipeline reading from Pub/Sub and writing to BigQuery
- B) A GKE Autopilot cluster running Python Pull consumers inserting rows via BigQuery streaming inserts
- C) A native **Pub/Sub BigQuery Subscription** writing directly from the topic to the BigQuery table
- D) A Cloud Run Function writing each message to GCS, followed by an hourly Cloud Scheduler load job

### Question 11
A financial ledger service requires **strict FIFO processing per customer account** (`account_id`) AND **Exactly-Once Delivery** in Cloud Pub/Sub. Which subscription configuration is valid?
- A) A **Push** subscription with `--enable-message-ordering` and `--enable-exactly-once-delivery`
- B) A **Pull** subscription with `--enable-message-ordering`, `--enable-exactly-once-delivery`, and publishers setting `ordering_key=account_id` against a regional Pub/Sub endpoint
- C) A **BigQuery** subscription with `--enable-message-ordering`
- D) Enable `--enable-exactly-once-delivery` on the Pub/Sub Topic (no subscription flag needed)

### Question 12
Your Cloud Run service connects to a Cloud SQL PostgreSQL instance configured with `max_connections = 500`. Each Cloud Run container instance initializes a connection pool of `10` connections and handles `concurrency = 80`. During a traffic spike, Cloud SQL begins rejecting connections (`too many clients already`). What Cloud Run setting directly bounds the total DB connections your service can open?
- A) Set `--min-instances=40`
- B) Set **`--max-instances=40`** (capping total pool connections at `40 × 10 = 400`, leaving 100 headroom for admin/migrations)
- C) Set `--concurrency=1` so fewer requests share connections
- D) Enable `--cpu-boost` to finish SQL queries faster

---

<details>
<summary><strong>✅ Click to Reveal Answer Key & Explanations</strong></summary>

1. **B) Switch CPU allocation to Instance-Based (`--no-cpu-throttling`)** — Under default request-based billing (`--cpu-throttling`), Cloud Run throttles CPU to near-zero immediately after the HTTP response finishes, freezing background goroutines/threads. (Alternatively, decouple via Pub/Sub before returning `202`.)
2. **B) Set `--ingress=internal-and-cloud-load-balancing` and `--no-default-url`** — `internal-and-cloud-load-balancing` blocks direct internet hits to `*.run.app` at GFE (`404`) while permitting traffic routed from the External ALB's Serverless NEG; `--no-default-url` disables the raw `*.run.app` endpoint entirely.
3. **C) Gen 2 functions run directly on Cloud Run and enforce `roles/run.invoker`** — `roles/cloudfunctions.invoker` only authorizes 1st Gen Cloud Functions.
4. **B) Cloud Run's writable container filesystem is an in-memory overlay backed by container RAM** — Files written to `/tmp` directly consume container RAM until deleted. Stream to GCS or mount a GCS FUSE volume in `gen2`.
5. **A) `gcloud run deploy orders-api --image=... --tag=canary --no-traffic`** — Deploying with `--no-traffic` keeps `0%` live production traffic on the new revision while `--tag=canary` exposes an isolated `https://canary---...run.app` endpoint for dark testing.
6. **B) Direct VPC Egress attached to a properly sized subnet with `private-ranges-only` and `--network-tags`** — Direct VPC Egress incurs `$0` idle proxy VM cost and natively supports VPC Firewall Network Tags on Cloud Run revisions.
7. **C) Data Access Audit Logs for BigQuery are disabled by default** — Admin Activity audit logs are always on, but Data Access audit logs (`bigquery.jobs.insert`) must be explicitly enabled before Eventarc can match them.
8. **B) Put the Google IAM OIDC token in `X-Serverless-Authorization` and keep the end-user Auth0 JWT in `Authorization`** — GFE validates `X-Serverless-Authorization` for Cloud Run IAM and forwards `Authorization` untouched to the application container.
9. **B) `roles/pubsub.publisher` on `orders-dlt` AND `roles/pubsub.subscriber` on the source subscription** — Both roles on the Pub/Sub Service Agent (`service-PROJECT_NUMBER@gcp-sa-pubsub.iam.gserviceaccount.com`) are required for DLT forwarding (and remember to attach a subscription to the DLT so forwarded messages aren't dropped!).
10. **C) A native Pub/Sub BigQuery Subscription** — Streams messages directly into BigQuery via the Storage Write API with zero Dataflow or custom compute infrastructure to operate or pay for.
11. **B) A Pull subscription with `--enable-message-ordering`, `--enable-exactly-once-delivery`, and publishers setting `ordering_key` to a regional endpoint** — Exactly-Once Delivery is ONLY supported on **Pull** subscriptions (not Push), and ordering keys require publishing to a regional endpoint so messages for the same key stay in one region.
12. **B) Set `--max-instances=40`** — Bounding `--max-instances` mathematically caps worst-case open connections (`max_instances × pool_size`) to protect stateful backends like Cloud SQL. Lowering `--concurrency=1` would actually make the problem *worse* by spawning more instances!

</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
