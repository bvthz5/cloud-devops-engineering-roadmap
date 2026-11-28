# 10 - Hands-On Practice: End-to-End Serverless Event-Driven Architecture (Cloud Run + Pub/Sub + Eventarc)

> **Module**: Google Cloud Run & Cloud Functions  
> **Demo Project Objective**: Build a complete, production-grade serverless Order & Receipt Processing platform from scratch—featuring a **public Cloud Run Order API** (with **Canary traffic splitting & Revision Tags**), an **asynchronous Cloud Pub/Sub Topic with Dead-Letter Topic & authenticated Push Subscription**, a **private IAM-protected Cloud Run Order Worker**, and an **Eventarc Cloud Storage trigger** invoking a **Gen 2 Cloud Run Function** on receipt uploads.

---

## 🏗️ Lab Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                END-TO-END SERVERLESS DEMO PROJECT ARCHITECTURE (us-central1)             │
│                                                                                          │
│  [ Client / curl ]                                                                       │
│         │  POST /orders  (v1: 90% | v2-canary: 10% | canary--- URL: 0% dark test)        │
│         ▼                                                                                │
│  ┌───────────────────────────────────────┐                                               │
│  │ Cloud Run Service: order-api          │  SA: sa-order-api (roles/pubsub.publisher)    │
│  │ • Gen2, Startup CPU Boost, Min=0      │                                               │
│  └──────────────────┬────────────────────┘                                               │
│                     │  Publishes JSON event + attributes (tier=vip)                      │
│                     ▼                                                                    │
│  ┌───────────────────────────────────────┐                                               │
│  │ Cloud Pub/Sub Topic: orders-events    │                                               │
│  │ • Push Sub: orders-worker-push        │──── (5 failures) ──► Dead-Letter Topic:       │
│  │   (OIDC SA: sa-pubsub-invoker ->      │                      orders-events-dlt        │
│  │    roles/run.invoker)                 │                      └── Pull Sub: dlt-sub    │
│  └──────────────────┬────────────────────┘                                               │
│                     │  Authenticated HTTPS POST /pubsub                                  │
│                     ▼                                                                    │
│  ┌───────────────────────────────────────┐                                               │
│  │ Cloud Run Service: order-worker       │  SA: sa-order-worker (roles/storage.objCreate)│
│  │ • --no-allow-unauthenticated          │                                               │
│  │ • Writes receipt JSON to GCS Bucket   │                                               │
│  └──────────────────┬────────────────────┘                                               │
│                     │  Writes gs://receipts-lab-<PROJECT_ID>/receipt-<id>.json           │
│                     ▼                                                                    │
│  ┌───────────────────────────────────────┐                                               │
│  │ GCS Bucket + Eventarc Direct Trigger  │  Event: google.cloud.storage.object.v1.finalized
│  └──────────────────┬────────────────────┘                                               │
│                     │  CloudEvent 1.0 (OIDC SA: sa-eventarc-trigger -> roles/run.invoker)│
│                     ▼                                                                    │
│  ┌───────────────────────────────────────┐                                               │
│  │ Cloud Run Function (Gen2):            │  Logs structured audit summary & verifies     │
│  │ receipt-auditor-fn (Python 3.12)      │  idempotency via CloudEvent ce-id             │
│  └───────────────────────────────────────┘                                               │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## ⚙️ Part 1: Prerequisites, API Enablement & Least-Privilege Identity Setup

Run all commands in **Google Cloud Shell** or a local terminal authenticated via `gcloud auth login`.

```bash
# 1. Configure project & region variables
export PROJECT_ID=$(gcloud config get-value project)
export PROJECT_NUMBER=$(gcloud projects describe "${PROJECT_ID}" --format="value(projectNumber)")
export REGION="us-central1"
export RECEIPT_BUCKET="receipts-lab-${PROJECT_ID}"
export REPO_NAME="serverless-lab"

echo "Project: ${PROJECT_ID} (${PROJECT_NUMBER}) | Region: ${REGION}"

# 2. Enable all required Google Cloud APIs
gcloud services enable \
  run.googleapis.com \
  cloudfunctions.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  pubsub.googleapis.com \
  eventarc.googleapis.com \
  storage.googleapis.com

# 3. Create a regional Artifact Registry Docker repository
gcloud artifacts repositories create "${REPO_NAME}" \
  --repository-format=docker \
  --location="${REGION}" \
  --description="Cloud Run serverless lab containers"

# 4. Create regional GCS bucket for generated order receipts (UBLA enabled)
gcloud storage buckets create "gs://${RECEIPT_BUCKET}" \
  --location="${REGION}" \
  --uniform-bucket-level-access

# 5. Create dedicated least-privilege Service Accounts (ZERO default Compute SA!)
for SA in sa-order-api sa-order-worker sa-pubsub-invoker sa-eventarc-trigger; do
  gcloud iam service-accounts create "${SA}" --display-name="Serverless Lab ${SA}"
done

# 6. Grant GCS Service Agent Pub/Sub Publisher role (required for GCS -> Eventarc!)
GCS_SA=$(gcloud storage service-agent --project="${PROJECT_ID}")
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${GCS_SA}" \
  --role="roles/pubsub.publisher"
```

---

## 🚀 Part 2: Build & Deploy `order-api` (Cloud Run Service + Canary Traffic Split)

### Step 1: Create the `order-api` Application
```bash
mkdir -p serverless-demo/order-api && cd serverless-demo/order-api

cat <<'EOF' > main.py
import json
import os
import uuid
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from google.cloud import pubsub_v1

app = FastAPI()
publisher = pubsub_v1.PublisherClient()
TOPIC_PATH = publisher.topic_path(os.environ["PROJECT_ID"], os.environ["TOPIC_ID"])
APP_VERSION = os.environ.get("APP_VERSION", "v1")

class OrderRequest(BaseModel):
    customer_id: str
    item: str
    amount: float
    tier: str = "standard"

@app.get("/healthz")
def healthz():
    return {"status": "ok", "version": APP_VERSION}

@app.post("/orders", status_code=202)
def create_order(order: OrderRequest):
    if order.amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be positive")
    order_id = f"ORD-{uuid.uuid4().hex[:8].upper()}"
    payload = {
        "order_id": order_id,
        "customer_id": order.customer_id,
        "item": order.item,
        "amount": order.amount,
        "api_version": APP_VERSION,
    }
    future = publisher.publish(
        TOPIC_PATH,
        json.dumps(payload).encode("utf-8"),
        tier=order.tier,
    )
    msg_id = future.result(timeout=10)
    print(json.dumps({"severity": "INFO", "message": "Published order", "order_id": order_id, "msg_id": msg_id, "version": APP_VERSION}))
    return {"order_id": order_id, "pubsub_message_id": msg_id, "served_by": APP_VERSION}
EOF

cat <<'EOF' > requirements.txt
fastapi==0.115.*
uvicorn[standard]==0.32.*
google-cloud-pubsub==2.25.*
EOF

cat <<'EOF' > Dockerfile
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY main.py .
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8080}"]
EOF
```

### Step 2: Create Pub/Sub Topics (Main + Dead-Letter Topic) & Grant Publisher IAM
```bash
# Create main topic and DLT (with DLT pull subscription so messages are preserved!)
gcloud pubsub topics create orders-events --message-retention-duration=7d
gcloud pubsub topics create orders-events-dlt
gcloud pubsub subscriptions create orders-events-dlt-sub --topic=orders-events-dlt

# Grant sa-order-api permission ONLY to publish to orders-events
gcloud pubsub topics add-iam-policy-binding orders-events \
  --member="serviceAccount:sa-order-api@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/pubsub.publisher"
```

### Step 3: Build Container & Deploy `v1` + Canary `v2` (90/10 Traffic Split)
```bash
# Build image remotely via Cloud Build directly into Artifact Registry
gcloud builds submit \
  --tag="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO_NAME}/order-api:v1" .

# Deploy v1 (100% traffic)
gcloud run deploy order-api \
  --region="${REGION}" \
  --image="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO_NAME}/order-api:v1" \
  --revision-suffix="v1" \
  --execution-environment="gen2" \
  --cpu-boost \
  --concurrency="80" \
  --max-instances="10" \
  --service-account="sa-order-api@${PROJECT_ID}.iam.gserviceaccount.com" \
  --set-env-vars="PROJECT_ID=${PROJECT_ID},TOPIC_ID=orders-events,APP_VERSION=v1" \
  --allow-unauthenticated

# Deploy v2 with ZERO live traffic and a dedicated "canary" dark-launch URL!
gcloud run deploy order-api \
  --region="${REGION}" \
  --image="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO_NAME}/order-api:v1" \
  --revision-suffix="v2" \
  --tag="canary" \
  --no-traffic \
  --execution-environment="gen2" \
  --service-account="sa-order-api@${PROJECT_ID}.iam.gserviceaccount.com" \
  --set-env-vars="PROJECT_ID=${PROJECT_ID},TOPIC_ID=orders-events,APP_VERSION=v2-canary" \
  --allow-unauthenticated

# Test the dark-launch canary URL before routing any production traffic!
CANARY_URL=$(gcloud run services describe order-api --region="${REGION}" \
  --format="value(status.traffic.filter(tag:canary).url)")
curl -s "${CANARY_URL}/healthz" && echo ""

# Shift 10% live traffic to canary (90% remains on v1)
gcloud run services update-traffic order-api --region="${REGION}" --to-tags="canary=10"
```

---

## 🔐 Part 3: Deploy Private `order-worker` & Authenticated Pub/Sub Push Subscription + DLT

```bash
cd .. && mkdir -p order-worker && cd order-worker

cat <<'EOF' > main.py
import base64
import json
import os
from fastapi import FastAPI, Request, Response
from google.cloud import storage

app = FastAPI()
storage_client = storage.Client()
BUCKET_NAME = os.environ["RECEIPT_BUCKET"]

@app.post("/pubsub")
async def receive_pubsub(request: Request):
    envelope = await request.json()
    if not envelope or "message" not in envelope:
        return Response(status_code=400, content="Invalid Pub/Sub envelope")

    raw_data = base64.b64decode(envelope["message"]["data"]).decode("utf-8")
    order = json.loads(raw_data)

    # Simulate poison-pill failure when item == "POISON" to test Dead-Letter Topic!
    if order.get("item") == "POISON":
        print(json.dumps({"severity": "ERROR", "message": "Poison pill order rejected", "order": order}))
        return Response(status_code=500, content="Simulated transient/poison failure")

    receipt_name = f"receipt-{order['order_id']}.json"
    blob = storage_client.bucket(BUCKET_NAME).blob(receipt_name)
    blob.upload_from_string(json.dumps({"receipt_status": "PAID", **order}), content_type="application/json")

    print(json.dumps({"severity": "INFO", "message": "Receipt written to GCS", "object": receipt_name}))
    return Response(status_code=204)
EOF

cat <<'EOF' > requirements.txt
fastapi==0.115.*
uvicorn[standard]==0.32.*
google-cloud-storage==2.18.*
EOF

cat <<'EOF' > Dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY main.py .
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8080}"]
EOF

# Grant sa-order-worker write access ONLY to the receipt bucket
gcloud storage buckets add-iam-policy-binding "gs://${RECEIPT_BUCKET}" \
  --member="serviceAccount:sa-order-worker@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/storage.objectCreator"

# Build & deploy PRIVATE order-worker (--no-allow-unauthenticated!)
gcloud builds submit --tag="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO_NAME}/order-worker:v1" .

gcloud run deploy order-worker \
  --region="${REGION}" \
  --image="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO_NAME}/order-worker:v1" \
  --execution-environment="gen2" \
  --service-account="sa-order-worker@${PROJECT_ID}.iam.gserviceaccount.com" \
  --set-env-vars="RECEIPT_BUCKET=${RECEIPT_BUCKET}" \
  --no-allow-unauthenticated

# Authorize ONLY sa-pubsub-invoker to invoke order-worker
gcloud run services add-iam-policy-binding order-worker \
  --region="${REGION}" \
  --member="serviceAccount:sa-pubsub-invoker@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/run.invoker"

# Create Authenticated Push Subscription with Dead-Letter Topic & Exponential Backoff
WORKER_URL=$(gcloud run services describe order-worker --region="${REGION}" --format="value(status.url)")

gcloud pubsub subscriptions create orders-worker-push \
  --topic=orders-events \
  --push-endpoint="${WORKER_URL}/pubsub" \
  --push-auth-service-account="sa-pubsub-invoker@${PROJECT_ID}.iam.gserviceaccount.com" \
  --ack-deadline=60 \
  --min-retry-delay=5s \
  --max-retry-delay=60s \
  --dead-letter-topic=orders-events-dlt \
  --max-delivery-attempts=5

# Grant Pub/Sub Service Agent mandatory DLT permissions!
PUBSUB_SA="service-${PROJECT_NUMBER}@gcp-sa-pubsub.iam.gserviceaccount.com"
gcloud pubsub topics add-iam-policy-binding orders-events-dlt \
  --member="serviceAccount:${PUBSUB_SA}" --role="roles/pubsub.publisher"
gcloud pubsub subscriptions add-iam-policy-binding orders-worker-push \
  --member="serviceAccount:${PUBSUB_SA}" --role="roles/pubsub.subscriber"
```

---

## ⚡ Part 4: Deploy Gen 2 Cloud Run Function (`receipt-auditor-fn`) Triggered by Eventarc

```bash
cd .. && mkdir -p receipt-auditor && cd receipt-auditor

cat <<'EOF' > main.py
import json
import functions_framework
from cloudevents.http import CloudEvent

@functions_framework.cloud_event
def audit_receipt(cloud_event: CloudEvent) -> None:
    data = cloud_event.data
    print(json.dumps({
        "severity": "INFO",
        "message": "Eventarc GCS Receipt Audited Successfully",
        "ce_id": cloud_event["id"],
        "ce_type": cloud_event["type"],
        "bucket": data["bucket"],
        "receipt_file": data["name"],
        "size_bytes": data.get("size"),
    }))
EOF

cat <<'EOF' > requirements.txt
functions-framework==3.*
cloudevents==1.*
EOF

# Grant Eventarc Receiver role to trigger SA
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:sa-eventarc-trigger@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/eventarc.eventReceiver"

# Deploy Gen 2 Cloud Function triggered by GCS finalized event via Eventarc
gcloud functions deploy receipt-auditor-fn \
  --gen2 \
  --region="${REGION}" \
  --runtime="python312" \
  --source="." \
  --entry-point="audit_receipt" \
  --trigger-event-filters="type=google.cloud.storage.object.v1.finalized" \
  --trigger-event-filters="bucket=${RECEIPT_BUCKET}" \
  --trigger-service-account="sa-eventarc-trigger@${PROJECT_ID}.iam.gserviceaccount.com" \
  --memory="256Mi" \
  --concurrency="20"

# Ensure trigger SA holds roles/run.invoker on the underlying Gen 2 Cloud Run service
gcloud run services add-iam-policy-binding receipt-auditor-fn \
  --region="${REGION}" \
  --member="serviceAccount:sa-eventarc-trigger@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/run.invoker"
```

---

## ✅ Part 5: End-to-End Verification & Testing (Console + CLI)

```bash
API_URL=$(gcloud run services describe order-api --region="${REGION}" --format="value(status.url)")

# Test 1: Prove private order-worker rejects unauthenticated requests (Expect HTTP 403!)
echo "--- Test 1: Unauthenticated call to private order-worker (expect 403) ---"
curl -s -o /dev/null -w "HTTP Status: %{http_code}\n" "${WORKER_URL}/pubsub"

# Test 2: Submit a valid order through order-api -> Pub/Sub -> order-worker -> GCS -> Eventarc -> Function
echo "--- Test 2: End-to-End Valid Order Flow ---"
curl -s -X POST "${API_URL}/orders" \
  -H "Content-Type: application/json" \
  -d '{"customer_id":"CUST-77","item":"GCP-Architect-Book","amount":59.99,"tier":"vip"}' && echo ""

# Wait 8 seconds, then verify receipt object in GCS AND Eventarc audit log in Cloud Logging!
sleep 8
gcloud storage ls "gs://${RECEIPT_BUCKET}/"

gcloud logging read \
  'resource.type="cloud_run_revision" AND resource.labels.service_name="receipt-auditor-fn" AND jsonPayload.message="Eventarc GCS Receipt Audited Successfully"' \
  --limit=5 --format="table(timestamp, jsonPayload.ce_id, jsonPayload.receipt_file)"

# Test 3: Submit a POISON order and verify it lands safely in the Dead-Letter Topic after 5 retries!
echo "--- Test 3: Dead-Letter Topic Poison Pill Isolation ---"
curl -s -X POST "${API_URL}/orders" \
  -H "Content-Type: application/json" \
  -d '{"customer_id":"CUST-99","item":"POISON","amount":1.00}' && echo ""

echo "Wait ~60 seconds for 5 retries with backoff, then pull from DLT:"
sleep 60
gcloud pubsub subscriptions pull orders-events-dlt-sub --limit=5 --auto-ack
```

### Google Cloud Console Verification Walkthrough
1. Open **Cloud Run → `order-api` → Revisions**: Confirm `order-api-v1` (90%) and `order-api-v2` (10%, tag `canary`) live traffic distribution.
2. Open **Pub/Sub → Subscriptions → `orders-worker-push` → Metrics**: View push latency and delivery success/dead-lettered message counts.
3. Open **Eventarc → Triggers**: Inspect the auto-created GCS Eventarc trigger and verify its destination service and service account.

---

## 🧹 Part 6: Complete Cleanup (Zero Ongoing Cost)

```bash
gcloud functions delete receipt-auditor-fn --gen2 --region="${REGION}" --quiet
gcloud run services delete order-api --region="${REGION}" --quiet
gcloud run services delete order-worker --region="${REGION}" --quiet
gcloud pubsub subscriptions delete orders-worker-push orders-events-dlt-sub --quiet
gcloud pubsub topics delete orders-events orders-events-dlt --quiet
gcloud storage rm -r "gs://${RECEIPT_BUCKET}"
gcloud artifacts repositories delete "${REPO_NAME}" --location="${REGION}" --quiet

for SA in sa-order-api sa-order-worker sa-pubsub-invoker sa-eventarc-trigger; do
  gcloud iam service-accounts delete "${SA}@${PROJECT_ID}.iam.gserviceaccount.com" --quiet
done
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
