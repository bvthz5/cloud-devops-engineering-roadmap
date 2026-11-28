# 07 - Real-World Scenarios: Enterprise Full-Stack APM & Observability

> **Focus:** Designing production Azure Monitor observability architectures spanning microservices distributed tracing, centralized Log Analytics ingestion control (DCR transformations), and proactive SLO-based alerting.

---

## 🔍 Scenario 1: Full-Stack Distributed Tracing Across Microservices (App Insights + OpenTelemetry)

### Business Context & Constraints
A multi-tier SaaS e-commerce platform spans an **Angular SPA**, an **API Management Gateway**, 8 **AKS microservices**, **Azure Service Bus**, and **Azure SQL**. When checkout latency spiked from 180ms to 6.5s during peak hours, engineering teams wasted 2 hours blaming each other's services because logs were siloed with no correlation ID.

### End-to-End Observability Architecture
```text
Browser (App Insights JS SDK)
   │ HTTP Request + W3C `traceparent` Header (00-<traceId>-<spanId>-01)
   ▼
Azure API Management ──▶ AKS Microservices (OpenTelemetry Azure Monitor Distro)
   │                             │                                    │
   │ Diagnostic Settings         │ OTLP / Live Metrics / Sampling     │ Dependency Tracking
   ▼                             ▼                                    ▼
┌───────────────────────────────────────────────────────────────────────────────────────┐
│               Workspace-Based Application Insights (appinsights-prod)                 │
│                                         │                                             │
│   Application Map • End-to-End Transaction Search • Live Metrics • Smart Detection    │
│                                         ▼                                             │
│              Central Log Analytics Workspace (law-platform-prod-eus)                  │
│   Tables: AppRequests | AppDependencies | AppExceptions | AppTraces | ContainerLogV2  │
└───────────────────────────────────────────────────────────────────────────────────────┘
                                          │
                  ┌───────────────────────┼───────────────────────┐
                  ▼                       ▼                       ▼
         Azure Monitor Alerts      Azure Workbooks       Azure Managed Grafana
        (PagerDuty + Teams AG)    (Executive SLO UI)    (Real-time SRE Panels)
```

### Design & Governance Decisions
1. **W3C Trace Context Standard:** Every tier propagates `traceparent` automatically via OpenTelemetry (`.NET`, `Python`, `Node.js`, `Java` Azure Monitor OpenTelemetry Distros) — even across asynchronous **Service Bus** message headers!
2. **Adaptive & Fixed-Rate Sampling:** Ingestion volume at 20,000 req/sec was trimmed by **80%** using consistent trace-based sampling (preserving 100% of error traces while sampling healthy `200 OK` traces cleanly without breaking transaction waterfalls).
3. **Zero-Lag Live Metrics:** SREs monitor real-time CPU, request rate, and live exception streams with 1-second latency during deployments without waiting for Log Analytics indexing (~2–5 min).
4. **Outcome:** Mean Time to Resolution (**MTTR**) dropped from **115 minutes to 9 minutes** by immediately pinpointing a missing SQL index inside `AppDependencies` in the Application Map.

---

## 💰 Scenario 2: Slashing Log Analytics Ingestion Spend by 65% Using AMA & DCR Transformations

### Business Context & Constraints
An enterprise running 400 Linux/Windows VMs and 3 AKS clusters saw its monthly Log Analytics bill explode to **$38,000/month** because legacy Log Analytics Agents (MMA/OMS) collected verbose `Debug`/`Info` syslog noise and high-frequency Windows Event Logs into expensive Analytics tables.

### Solution Architecture (Azure Monitor Agent + DCR + Table Tiers)
```text
400 Hybrid VMs (Azure + Arc)
   │ Azure Monitor Agent (AMA)
   ▼
Data Collection Rule (DCR: dcr-prod-filtered)
   ├── KQL Ingestion-Time Transformation:
   │     `source | where SeverityLevel in ("err", "crit", "alert", "emerg") | project-away RawDebugBlob`
   ├── Route 1 ──▶ Analytics Table (`Syslog`)       [Interactive KQL, Alerting, 90d hot]
   └── Route 2 ──▶ Basic Logs Table (`ContainerLogV2`) [~80% cheaper ingestion for verbose app stdout]
                                  │
                                  ▼ After 30–90 days
                      Archive Tier (Up to 7–12 Years Compliance Retention @ pennies/GB)
```

### Key FinOps & Engineering Techniques
- **Ingestion-Time Filtering (`transformKql`):** Drops chatty health-check `200 OK` and `Debug` logs *before* they are billed in Log Analytics.
- **Basic & Auxiliary Logs Tiers:** High-volume diagnostic/firewall/container stdout tables switched from **Analytics** (~$2.30–$2.76/GB) to **Basic/Auxiliary** tiers (fraction of the cost) while keeping Security & Alerting tables on Analytics.
- **Commitment Tiers:** Once stabilized at ~300 GB/day, purchased a **300 GB/day Commitment Tier** for an additional **~20%–30% discount** over Pay-As-You-Go.

---

## 🚨 Scenario 3: Eliminating Alert Fatigue with Dynamic Thresholds & Alert Processing Rules

### Business Context & Constraints
An SRE on-call rotation received **140+ noisy alerts per week** from static CPU > 80% thresholds and planned Sunday 2 AM maintenance windows, causing engineers to ignore critical pages.

### Architecture Solution
1. **Dynamic Thresholds on Metric Alerts:** Replaced static CPU/latency thresholds with ML-driven **Dynamic Thresholds** (`Medium` sensitivity) that automatically learn diurnal traffic spikes (weekday business hours vs. quiet nights) and seasonal growth.
2. **Action Groups (Multi-Channel Routing):**
   - **Sev 0 / Sev 1 (Critical):** PagerDuty Webhook + SMS + Voice + Teams Incident Channel.
   - **Sev 2 / Sev 3 (Warning):** ITSM / Jira Ticket Webhook + Slack `#ops-alerts` (no night paging).
   - **Auto-Remediation Action:** Triggers an **Azure Logic App / Automation Runbook** to clear temp cache or restart stuck worker processes.
3. **Alert Processing Rules (Suppression):** Configured a scheduled **Alert Processing Rule** scoping the Resource Group during approved Sunday maintenance windows (`02:00–04:00 UTC`) to suppress notifications cleanly while still logging alerts for audit.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Azure Monitor Agent AMA and Data Collection Rules DCR](./06-Azure-Monitor-Agent-AMA-and-Data-Collection-Rules-DCR.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
