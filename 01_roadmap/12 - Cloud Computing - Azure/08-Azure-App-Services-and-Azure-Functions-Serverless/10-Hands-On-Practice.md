# 10 - Hands-On Practice: End-to-End App Service Slots & Serverless Functions Demo Project

> **Demo Goal:** Build a production-style two-component cloud demo:
> 1. **Azure App Service (Linux P0v3/S1)** with a `production` + `staging` Deployment Slot, Slot-Sticky environment variables, Health Check warmup, and a **Zero-Downtime Slot Swap** (`v1` ➔ `v2`).
> 2. **Azure Functions (Python v2)** featuring an **HTTP Trigger** that enqueues orders into an **Azure Storage Queue** and a **Queue Trigger** that asynchronously processes them.

---

## 🏗️ Lab Architecture
```text
Developer / CLI
   │
   ├──▶ Part A: App Service Plan (Linux S1/P0v3)
   │      ├── Production Slot: https://app-demo-<rand>.azurewebsites.net   (v1 -> v2 after swap)
   │      └── Staging Slot:    https://app-demo-<rand>-staging.azurewebsites.net (v2 warmup & verify)
   │
   └──▶ Part B: Serverless Order Processor
          HTTP POST /api/submit-order ──▶ [Azure Function: HTTP Trigger]
                                                  │ Enqueue JSON
                                                  ▼
                                        [Azure Storage Queue: orders-queue]
                                                  │ Auto-Trigger
                                                  ▼
                                        [Azure Function: Queue Trigger] ──▶ Application Insights Logs
```

---

## 📋 Prerequisites
- Active Azure Subscription with Contributor permissions.
- **Azure CLI** (`az --version`), **Azure Functions Core Tools v4** (`func --version`), **Python 3.11+**, and **curl** (or Azure Cloud Shell).

---

## 🖱️ Part 1: Azure Portal Walkthrough (Foundation Setup)

Before automating with CLI, inspect how these resources are wired in the **Azure Portal** (`https://portal.azure.com`):
1. **Create App Service:** Search **App Services** ➔ **+ Create** ➔ **Web App**:
   - Resource Group: `rg-appservice-demo` | Region: `East US`
   - Publish: **Code** | Runtime stack: **Python 3.11** | OS: **Linux**
   - Pricing Plan: Select **Standard S1** or **Premium v3 (P0v3)** *(Deployment Slots require Standard tier or higher!)*
2. **Add Staging Slot:** Open your Web App ➔ Left menu **Deployment** ➔ **Deployment slots** ➔ **+ Add Slot** ➔ Name: `staging` ➔ Clone settings from: production app.
3. **Configure Slot-Sticky Settings:** Open **Settings** ➔ **Environment variables** ➔ Add `SLOT_ENV=PRODUCTION` and check **Deployment slot setting** ✅. Repeat in the `staging` slot with `SLOT_ENV=STAGING` (checked ✅).
4. **Configure Health Check:** **Monitoring** ➔ **Health check** ➔ Enable ➔ Path: `/health`.

---

## 💻 Part 2: Complete CLI Implementation — App Service Zero-Downtime Slot Swap

### Step 1: Provision Resource Group, App Service Plan, Web App & Staging Slot
```bash
# 1. Set unique variables
export LOCATION="eastus"
export RG="rg-appservice-serverless-demo"
export RAND=$RANDOM
export PLAN="asp-demo-linux-$RAND"
export WEBAPP="app-orders-demo-$RAND"
export STORAGE="stfuncorders$RAND"
export FUNCAPP="func-orders-demo-$RAND"

# 2. Create Resource Group
az group create --name $RG --location $LOCATION

# 3. Create Linux App Service Plan (S1 supports Deployment Slots)
az appservice plan create \
  --name $PLAN \
  --resource-group $RG \
  --is-linux \
  --sku S1

# 4. Create Production Web App (Python 3.11)
az webapp create \
  --name $WEBAPP \
  --resource-group $RG \
  --plan $PLAN \
  --runtime "PYTHON:3.11"

# 5. Create Staging Deployment Slot
az webapp deployment slot create \
  --name $WEBAPP \
  --resource-group $RG \
  --slot staging

# 6. Enable Always On & Zero-Downtime Warmup Ping Path
az webapp config set --name $WEBAPP --resource-group $RG --always-on true
az webapp config set --name $WEBAPP --resource-group $RG --slot staging --always-on true

az webapp config appsettings set --name $WEBAPP --resource-group $RG \
  --settings WEBSITE_SWAP_WARMUP_PING_PATH="/health" WEBSITE_SWAP_WARMUP_PING_STATUSES="200" \
  --slot-settings SLOT_ENV="PRODUCTION"

az webapp config appsettings set --name $WEBAPP --resource-group $RG --slot staging \
  --settings WEBSITE_SWAP_WARMUP_PING_PATH="/health" WEBSITE_SWAP_WARMUP_PING_STATUSES="200" \
  --slot-settings SLOT_ENV="STAGING"
```

### Step 2: Create & Deploy `v1.0` to Production Slot
```bash
mkdir -p webapp-v1 && cd webapp-v1

cat << 'EOF' > requirements.txt
flask==3.0.3
gunicorn==22.0.0
EOF

cat << 'EOF' > app.py
import os
from flask import Flask, jsonify

app = Flask(__name__)

@app.route("/")
def index():
    return jsonify({
        "service": "Orders Web API",
        "version": "1.0.0-BLUE",
        "slot_environment": os.getenv("SLOT_ENV", "UNKNOWN")
    })

@app.route("/health")
def health():
    return jsonify({"status": "healthy", "version": "1.0.0-BLUE"}), 200
EOF

zip -r ../v1.zip .
cd ..

# Deploy v1.0 to Production Slot
az webapp deploy --resource-group $RG --name $WEBAPP --src-path v1.zip --type zip
```

### Step 3: Create & Deploy `v2.0` to Staging Slot
```bash
mkdir -p webapp-v2 && cd webapp-v2
cp ../webapp-v1/requirements.txt .
sed 's/1.0.0-BLUE/2.0.0-GREEN/g' ../webapp-v1/app.py > app.py
zip -r ../v2.zip .
cd ..

# Deploy v2.0 strictly to the STAGING slot
az webapp deploy --resource-group $RG --name $WEBAPP --slot staging --src-path v2.zip --type zip
```

### Step 4: Verify Both Slots & Execute Zero-Downtime Warm Swap
```bash
# 1. Verify Production returns v1.0.0-BLUE & SLOT_ENV=PRODUCTION
curl -s "https://${WEBAPP}.azurewebsites.net/" && echo ""

# 2. Verify Staging returns v2.0.0-GREEN & SLOT_ENV=STAGING
curl -s "https://${WEBAPP}-staging.azurewebsites.net/" && echo ""

# 3. Execute atomic Zero-Downtime Swap (Staging -> Production)
az webapp deployment slot swap \
  --resource-group $RG \
  --name $WEBAPP \
  --slot staging \
  --target-slot production

# 4. Verify Production NOW serves v2.0.0-GREEN while KEEPING SLOT_ENV=PRODUCTION!
curl -s "https://${WEBAPP}.azurewebsites.net/" && echo ""
# Expected: {"service":"Orders Web API","slot_environment":"PRODUCTION","version":"2.0.0-GREEN"}

# 5. Verify instant rollback option: Staging now holds warm v1.0.0-BLUE
curl -s "https://${WEBAPP}-staging.azurewebsites.net/" && echo ""
```

---

## ⚡ Part 3: Serverless Azure Functions (HTTP + Queue Trigger Pipeline)

### Step 1: Provision Storage Account, Queue & Function App
```bash
# 1. Create backing Storage Account & Queue
az storage account create \
  --name $STORAGE --resource-group $RG --location $LOCATION --sku Standard_LRS

az storage queue create \
  --name orders-queue --account-name $STORAGE --auth-mode login

# 2. Create Linux Python Consumption Function App
az functionapp create \
  --name $FUNCAPP \
  --resource-group $RG \
  --storage-account $STORAGE \
  --consumption-plan-location $LOCATION \
  --runtime python \
  --runtime-version 3.11 \
  --functions-version 4 \
  --os-type Linux
```

### Step 2: Author Python v2 Function App (HTTP Producer + Queue Consumer)
```bash
mkdir -p func-orders && cd func-orders
func init . --python -m V2
```

Replace `function_app.py` with both functions (HTTP trigger with Queue output binding + Queue trigger processor):
```python
import azure.functions as func
import json
import logging

app = func.FunctionApp(http_auth_level=func.AuthLevel.FUNCTION)

@app.route(route="submit-order", methods=["POST"])
@app.queue_output(arg_name="msg", queue_name="orders-queue", connection="AzureWebJobsStorage")
def submit_order(req: func.HttpRequest, msg: func.Out[str]) -> func.HttpResponse:
    try:
        payload = req.get_json()
        order_id = payload.get("orderId", "ORD-UNKNOWN")
        msg.set(json.dumps(payload))
        logging.info(f"Enqueued order {order_id} to orders-queue.")
        return func.HttpResponse(
            json.dumps({"status": "accepted", "orderId": order_id}),
            status_code=202,
            mimetype="application/json"
        )
    except ValueError:
        return func.HttpResponse("Invalid JSON body", status_code=400)

@app.queue_trigger(arg_name="azqueue", queue_name="orders-queue", connection="AzureWebJobsStorage")
def process_order(azqueue: func.QueueMessage):
    body = azqueue.get_body().decode("utf-8")
    logging.info(f"ASYNC WORKER PROCESSED ORDER: {body} (DequeueCount={azqueue.dequeue_count})")
```

### Step 3: Publish & Test End-to-End Flow
```bash
# 1. Publish Function App to Azure
func azure functionapp publish $FUNCAPP

# 2. Fetch Function Key and invoke HTTP Producer
FUNC_KEY=$(az functionapp keys list --name $FUNCAPP --resource-group $RG --query "functionKeys.default" -o tsv)

curl -i -X POST "https://${FUNCAPP}.azurewebsites.net/api/submit-order?code=${FUNC_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"orderId":"ORD-9001","customer":"Contoso","amount":249.99}'
# Expected: HTTP 202 Accepted {"status": "accepted", "orderId": "ORD-9001"}

# 3. Verify asynchronous Queue Trigger execution in live logs
az functionapp log tail --name $FUNCAPP --resource-group $RG
```

---

## 🧹 Part 4: Cleanup Resources
Delete the entire Resource Group when finished so you incur **$0 ongoing charges**:
```bash
az group delete --name $RG --yes --no-wait
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
