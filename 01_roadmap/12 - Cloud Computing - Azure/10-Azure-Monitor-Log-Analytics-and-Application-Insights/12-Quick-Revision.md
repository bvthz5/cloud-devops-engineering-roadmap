# 12 - Quick Revision: Azure Monitor & KQL Cheat Sheet

> **Rapid Review:** Metrics vs. Logs, AMA & DCRs, Table Plans, Alert types, Application Insights APM, and essential KQL patterns.

---

## 📊 1. Core Telemetry Stores Compared

| Store | Data Type | Retention | Query Engine | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **Azure Monitor Metrics** | Numerical time-series | **93 days** (platform) | Metrics Explorer / PromQL (Managed Prometheus) | Sub-minute alerting, autoscaling, real-time CPU/HTTP charts |
| **Log Analytics Workspace** | Structured event tables | 30–730d interactive + **up to 12 yrs Archive** | **KQL** (Kusto Query Language) | Forensics, cross-service joins, Sentinel SIEM, audit compliance |
| **Application Insights** | APM traces, requests, exceptions, dependencies | Stored inside Log Analytics (Workspace-based) | KQL + Application Map + **Live Metrics** (1s lag) | Microservice latency, distributed tracing (`traceparent`), failures |
| **Activity Log** | ARM Control Plane events | 90 days default (export via Diagnostic Settings) | Portal / KQL (when exported) | Who created/deleted/modified Azure resources + Service Health |

---

## 🧩 2. Collection Pipeline (Modern Standard)
- **Azure VMs & Arc Servers:** Install **Azure Monitor Agent (AMA)** + **Managed Identity** ➔ attach via **Data Collection Rule (DCR)** & **DCRA**. *(Legacy MMA/OMS is retired!)*
- **Azure PaaS Resources (SQL, Key Vault, App Service, Storage, NSG):** Enable **Diagnostic Settings** ➔ Route to Log Analytics, Storage Account (archive), or Event Hubs (external SIEM like Splunk/Datadog).
- **Applications:** Instrument with **Azure Monitor OpenTelemetry Distro** + `APPLICATIONINSIGHTS_CONNECTION_STRING`.
- **Private Ingestion:** Attach Workspaces & App Insights to an **Azure Monitor Private Link Scope (AMPLS)**.

---

## 💰 3. Log Analytics Cost Optimization & Table Plans

| Table Plan | Relative Ingestion Cost | Retention | Alerting | Use Case |
| :--- | :--- | :--- | :---: | :--- |
| **Analytics** | 100% (or Commitment Tier discount ≥100 GB/day) | 30–730d + Archive | Full KQL | Security, App Insights, SRE alerts |
| **Basic** | **~20%** (~80% cheaper) | 30d + Archive | Limited | Verbose app/container logs (`ContainerLogV2`) |
| **Auxiliary** | **~5–10%** | 30d + Archive | Summary Rules | Massive network/firewall/DNS audit streams |

> **FinOps Tip:** Use **DCR `transformKql`** to drop `Debug`/`200 OK` health checks *before* ingestion!

---

## 🔔 4. Alerting Components Cheat Sheet
- **Metric Alert:** Fastest, near real-time; supports **Static** and **ML Dynamic Thresholds**.
- **Log Search Alert (Scheduled Query):** Runs KQL every 1–60m for complex multi-condition detections.
- **Activity Log Alert:** Free, instant notification on ARM resource changes & Azure Service Health outages.
- **Action Group:** Reusable notification & automation target (Email, SMS, Webhook, Teams, PagerDuty, Logic App, Function, Runbook).
- **Alert Processing Rule:** Subscription/RG-wide suppression (planned maintenance windows) or dynamic Action Group injection.

---

## ⚡ 5. Essential KQL Cheat Sheet

```kql
// Core Pipeline Pattern: Filter Time FIRST -> Filter Indexed Strings -> Aggregate -> Visualize
AppRequests
| where TimeGenerated > ago(1h)              // ALWAYS filter time first!
| where Url has "checkout"                   // Prefer 'has' over 'contains' (uses inverted index)
| where ResultCode >= 500
| summarize
    Errors = count(),
    P95_ms = percentile(DurationMs, 95)
    by AppRoleName, bin(TimeGenerated, 5m)   // Bucket timestamps into 5-min intervals
| top 10 by Errors desc
| render timechart
```

| Operator | SQL Mental Model | Key Usage |
| :--- | :--- | :--- |
| `where` | `WHERE` | Filter rows (`TimeGenerated > ago(1h)`, `has`, `in`, `!=`) |
| `project` / `project-away` | `SELECT` | Keep or drop specific columns |
| `extend` | Computed column | Add calculated field (`\| extend LatencySec = DurationMs / 1000.0`) |
| `summarize ... by ...` | `GROUP BY` | `count()`, `countif()`, `dcount()`, `avg()`, `percentile(x, 95)`, `arg_max()` |
| `join kind=inner` | `INNER JOIN` | Put **smaller table on the LEFT** for performance |
| `parse` / `parse_json()` | Regex/JSON extract | Extract structured fields from raw text or JSON strings |
| `make-series` | Time-series fill | Fill missing time intervals with `0` for anomaly detection (`series_decompose_anomalies`) |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (11-Azure-Bicep-and-ARM-Templates) →](../11-Azure-Bicep-and-ARM-Templates/01-Infrastructure-as-Code-on-Azure-ARM-vs-Bicep.md) |
