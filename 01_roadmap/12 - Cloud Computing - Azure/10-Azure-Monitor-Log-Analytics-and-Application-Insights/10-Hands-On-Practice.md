# 10 - Hands-On Practice: Full-Stack Observability, AMA/DCR, KQL & Alerts Demo Project

> **Demo Goal:** Build an end-to-end Azure Monitor observability stack from scratch:
> 1. Provision a central **Log Analytics Workspace** and a **Workspace-Based Application Insights** instance.
> 2. Deploy a Linux VM with **Managed Identity**, install the **Azure Monitor Agent (AMA)**, and wire a **Data Collection Rule (DCR)** collecting CPU/Memory/Disk Perf metrics & Syslog (`warning`+ only).
> 3. Configure an **Action Group** (Email + Webhook) and create both a **Metric Alert** (High CPU) and a **Scheduled KQL Log Alert** (HTTP 5xx / Syslog Errors).
> 4. Run **8 production SRE KQL queries** and instrument a live Python app sending distributed traces to Application Insights.

---

## 🏗️ Lab Architecture
```text
┌────────────────────────┐   AMA + Managed Identity   ┌──────────────────────────────────────┐
│ Ubuntu VM (vm-obs-01)  │ ─────────────────────────▶ │ Data Collection Rule (dcr-linux-obs) │
│ • Perf (CPU/RAM/Disk)  │                            │ • Filter: Syslog >= Warning          │
│ • Syslog (auth/daemon) │                            └──────────────────┬───────────────────┘
└────────────────────────┘                                               │
                                                                         ▼
┌────────────────────────┐   OpenTelemetry SDK        ┌──────────────────────────────────────┐
│ Python Web API (Local  │ ─────────────────────────▶ │ Log Analytics Workspace              │
│ or App Service)        │   (Connection String)      │ + Workspace-Based App Insights       │
└────────────────────────┘                            └──────────────────┬───────────────────┘
                                                                         │
                                          ┌──────────────────────────────┼────────────────────┐
                                          ▼                              ▼                    ▼
                                   KQL Forensics                  Metric & KQL Alerts   Action Group
                                (Logs Blade / CLI)                (CPU > 80% / 5xx)    (Email/Webhook)
```

---

## 🖱️ Part 1: Azure Portal Foundation Walkthrough

Before automating via CLI, note the key Portal blades you will inspect:
1. **Log Analytics Workspaces** (`portal.azure.com`) ➔ **+ Create** ➔ Pricing Tier: *Pay-as-you-go* ➔ After creation inspect **Tables**, **Usage and estimated costs**, and **Logs** (KQL editor).
2. **Monitor ➔ Data Collection Rules** ➔ **+ Create** ➔ Platform Type: *Linux* ➔ **Resources** (select VM) ➔ **Collect and deliver** (Add *Performance Counters* + *Linux Syslog*, Destination: your Log Analytics Workspace).
3. **Application Insights** ➔ **+ Create** ➔ Resource Mode: **Workspace-based** ➔ Select your Log Analytics Workspace ➔ Copy the **Connection String** from *Overview*.
4. **Monitor ➔ Alerts ➔ Action groups ➔ + Create** ➔ Add Email/SMS/Teams Webhook ➔ Then **Alerts ➔ + Create ➔ Alert rule**.

---

## 💻 Part 2: Complete Azure CLI Deployment

### Step 1: Provision Log Analytics Workspace & Workspace-Based Application Insights
```bash
# 1. Install Azure Monitor CLI extensions
az extension add --name application-insights --yes
az extension add --name monitor-control-service --yes
az extension add --name scheduled-query --yes

# 2. Define variables
export LOCATION="eastus"
export RG="rg-monitor-obs-demo"
export RAND=$RANDOM
export LAW="law-obs-demo-$RAND"
export APPI="appi-obs-demo-$RAND"
export VM="vm-obs-linux"
export DCR="dcr-linux-perf-syslog"
export AG="ag-sre-oncall"
export ALERT_EMAIL="sre-oncall@example.com" # <-- Replace with your real email to test delivery!

# 3. Create Resource Group
az group create --name $RG --location $LOCATION

# 4. Create Log Analytics Workspace (30-day retention)
az monitor log-analytics workspace create \
  --workspace-name $LAW \
  --resource-group $RG \
  --location $LOCATION \
  --retention-time 30

LAW_ID=$(az monitor log-analytics workspace show -n $LAW -g $RG --query id -o tsv)
LAW_CUST_ID=$(az monitor log-analytics workspace show -n $LAW -g $RG --query customerId -o tsv)

# 5. Create Workspace-Based Application Insights
az monitor app-insights component create \
  --app $APPI \
  --location $LOCATION \
  --resource-group $RG \
  --workspace $LAW_ID

APPI_CONN_STR=$(az monitor app-insights component show --app $APPI -g $RG --query connectionString -o tsv)
echo "Application Insights Connection String: $APPI_CONN_STR"
```

### Step 2: Deploy Linux VM with Managed Identity, AMA Extension & Data Collection Rule (DCR)
```bash
# 1. Create Ubuntu 22.04 VM with System-Assigned Managed Identity (required by AMA!)
az vm create \
  --resource-group $RG \
  --name $VM \
  --image Ubuntu2204 \
  --size Standard_B1s \
  --admin-username azureuser \
  --generate-ssh-keys \
  --assign-identity

VM_ID=$(az vm show --name $VM --resource-group $RG --query id -o tsv)

# 2. Install Azure Monitor Agent (AMA) for Linux
az vm extension set \
  --name AzureMonitorLinuxAgent \
  --publisher Microsoft.Azure.Monitor \
  --ids $VM_ID \
  --enable-auto-upgrade true

# 3. Author DCR JSON definition (Linux Perf Counters + Syslog Warning/Error/Crit)
cat << EOF > dcr-linux.json
{
  "location": "$LOCATION",
  "kind": "Linux",
  "properties": {
    "dataSources": {
      "performanceCounters": [
        {
          "name": "perfCounterDataSource60",
          "streams": ["Microsoft-Perf"],
          "samplingFrequencyInSeconds": 60,
          "counterSpecifiers": [
            "Processor(*)\\% Processor Time",
            "Memory(*)\\Available MBytes Memory",
            "Logical Disk(*)\\% Used Space"
          ]
        }
      ],
      "syslog": [
        {
          "name": "sysLogsDataSource",
          "streams": ["Microsoft-Syslog"],
          "facilityNames": ["auth", "authpriv", "daemon", "syslog"],
          "logLevels": ["Warning", "Error", "Critical", "Alert", "Emergency"]
        }
      ]
    },
    "destinations": {
      "logAnalytics": [
        {
          "workspaceResourceId": "$LAW_ID",
          "name": "centralWorkspace"
        }
      ]
    },
    "dataFlows": [
      {
        "streams": ["Microsoft-Perf", "Microsoft-Syslog"],
        "destinations": ["centralWorkspace"]
      }
    ]
  }
}
EOF

# 4. Create the DCR and associate it with our Linux VM
az monitor data-collection rule create \
  --name $DCR \
  --resource-group $RG \
  --location $LOCATION \
  --rule-file dcr-linux.json

DCR_ID=$(az monitor data-collection rule show -n $DCR -g $RG --query id -o tsv)

az monitor data-collection rule association create \
  --name "assoc-$VM-to-dcr" \
  --resource $VM_ID \
  --rule-id $DCR_ID
```

### Step 3: Create Action Group, Metric Alert & Scheduled KQL Log Alert
```bash
# 1. Create Action Group (Email Receiver)
az monitor action-group create \
  --name $AG \
  --resource-group $RG \
  --short-name "SREOnCall" \
  --action email sre-lead $ALERT_EMAIL

AG_ID=$(az monitor action-group show -n $AG -g $RG --query id -o tsv)

# 2. Create Metric Alert (VM CPU > 80% average over 5 minutes, evaluated every 1 min)
az monitor metrics alert create \
  --name "alert-vm-high-cpu" \
  --resource-group $RG \
  --scopes $VM_ID \
  --condition "avg Percentage CPU > 80" \
  --window-size 5m \
  --evaluation-frequency 1m \
  --severity 2 \
  --action $AG_ID \
  --description "Alerts when VM CPU stays above 80% for 5 minutes."

# 3. Create Scheduled Query (KQL) Alert (3+ Critical/Error Syslog events in 5 minutes)
az monitor scheduled-query create \
  --name "alert-linux-syslog-errors" \
  --resource-group $RG \
  --scopes $LAW_ID \
  --condition "count 'LogErrors' > 3" \
  --condition-query LogErrors="Syslog | where SeverityLevel in ('err','crit','alert','emerg')" \
  --evaluation-frequency 5m \
  --window-size 5m \
  --severity 1 \
  --action-groups $AG_ID \
  --description "Triggers Sev-1 alert when >3 Linux error/critical syslog events occur in 5m."
```

---

## 🐍 Part 3: Send Real APM Telemetry to Application Insights (OpenTelemetry)

Run this lightweight Python test script locally (or on the VM) to generate live requests, dependencies, and exceptions in Application Insights:

```bash
pip install azure-monitor-opentelemetry flask requests
```

```python
# telemetry_demo.py
import os, time, logging, requests
from azure.monitor.opentelemetry import configure_azure_monitor
from flask import Flask, jsonify

configure_azure_monitor(connection_string=os.environ["APPLICATIONINSIGHTS_CONNECTION_STRING"])
app = Flask(__name__)
logger = logging.getLogger("checkout-api")

@app.route("/checkout")
def checkout():
    requests.get("https://httpbin.org/delay/1")  # Recorded automatically as AppDependency!
    logger.info("Checkout succeeded for order #1042")
    return jsonify({"status": "ok"}), 200

@app.route("/boom")
def boom():
    raise RuntimeError("Simulated payment gateway timeout!")

if __name__ == "__main__":
    app.run(port=5050)
```

```bash
export APPLICATIONINSIGHTS_CONNECTION_STRING="$APPI_CONN_STR"
python telemetry_demo.py &
curl -s http://localhost:5050/checkout
curl -s http://localhost:5050/boom  # Generates a real HTTP 500 + AppException!
```

---

## 📊 Part 4: 8 Production SRE KQL Queries to Run & Verify

Open **Azure Portal ➔ Log Analytics Workspace (`$LAW`) ➔ Logs** (or run via `az monitor log-analytics query -w $LAW_CUST_ID --analytics-query "..."`):

```kql
// 1. Verify AMA Agent Heartbeat & Detect Silent/Offline VMs (>5 min since last beat)
Heartbeat
| summarize LastHeartbeat = max(TimeGenerated) by Computer, OSType, Version
| extend MinutesOffline = datetime_diff('minute', now(), LastHeartbeat)
| project Computer, OSType, Version, LastHeartbeat, MinutesOffline

// 2. VM Average & Max CPU Utilization Chart (5-min buckets)
Perf
| where TimeGenerated > ago(2h)
| where ObjectName == "Processor" and CounterName == "% Processor Time"
| summarize AvgCPU = avg(CounterValue), MaxCPU = max(CounterValue) by Computer, bin(TimeGenerated, 5m)
| render timechart

// 3. Top Linux Syslog Errors & Warnings by Process
Syslog
| where TimeGenerated > ago(2h)
| where SeverityLevel in ("warning", "err", "crit")
| summarize EventCount = count() by Computer, ProcessName, SeverityLevel
| top 15 by EventCount desc

// 4. Application Insights: Endpoint Latency (p50, p95, p99) & Error Rate
AppRequests
| where TimeGenerated > ago(1h)
| summarize
    Requests = count(),
    ErrorPct = round(100.0 * countif(Success == false) / count(), 2),
    P50_ms = percentile(DurationMs, 50),
    P95_ms = percentile(DurationMs, 95),
    P99_ms = percentile(DurationMs, 99)
    by Name

// 5. Application Insights: Slowest External Dependencies (SQL / HTTP)
AppDependencies
| where TimeGenerated > ago(1h)
| summarize Calls = count(), Failures = countif(Success == false), P95_ms = percentile(DurationMs, 95)
    by Target, DependencyType
| order by P95_ms desc

// 6. Correlate Exceptions with Full Distributed OperationId
AppExceptions
| where TimeGenerated > ago(1h)
| project TimeGenerated, OperationId, ExceptionType, OuterMessage, ProblemId
| order by TimeGenerated desc

// 7. Workspace FinOps: Top Billable Tables by Ingestion GB (Last 24h)
Usage
| where TimeGenerated > ago(24h) and IsBillable == true
| summarize IngestedGB = round(sum(Quantity) / 1024.0, 3) by DataType
| order by IngestedGB desc

// 8. Simulate a Syslog Error on the VM to verify KQL Alert triggers!
// Run on VM via SSH:  for i in {1..5}; do logger -p daemon.err "DEMO_CRITICAL_FAILURE_$i"; done
```

---

## 🧹 Part 5: Cleanup Resources
```bash
az group delete --name $RG --yes --no-wait
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
