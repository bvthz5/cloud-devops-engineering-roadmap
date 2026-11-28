# 09 - Interview Q&A: Azure Monitor, Log Analytics & KQL

> **Focus:** SRE, Cloud Engineer, and Azure Architect interview questions covering Metrics vs. Logs, AMA & DCRs, KQL optimization, Workspace-Based Application Insights, Alerts/Action Groups, and Azure Monitor Private Link Scope (AMPLS).

---

### Q1: What is the core difference between Azure Monitor Metrics and Azure Monitor Logs?
**Answer:**
- **Azure Monitor Metrics:** Lightweight, numerical **time-series values** collected at regular intervals (every 1 minute by default) and stored in a specialized time-series database. They support **near real-time alerting** (sub-minute latency), fast charting, and multi-dimensional slicing (e.g., `Percentage CPU` split by VM or `Http5xx` split by App Service instance), retained for **93 days** free of ingestion charges for standard platform metrics.
- **Azure Monitor Logs:** Rich, structured or semi-structured **event records** (Syslog, Windows Events, JSON application traces, Audit logs, Diagnostic logs) stored inside a **Log Analytics Workspace** and queried using **Kusto Query Language (KQL)**. Ideal for deep root-cause forensics, cross-table joins, compliance auditing (retention up to **12 years** via Archive tier), and complex scheduled query alerts.

---

### Q2: Why did Microsoft retire the legacy Log Analytics Agent (MMA/OMS) in favor of the Azure Monitor Agent (AMA) and Data Collection Rules (DCR)?
**Answer:**
1. **Granular Filtering & Cost Control:** Legacy MMA configured collection at the *workspace level* ("all-or-nothing" across every attached VM). **AMA + DCRs** define fine-grained collection per VM group and run **ingestion-time KQL transformations (`transformKql`)** to drop noisy events *before* billing.
2. **Multi-Homing & Multi-Destination Routing:** A single AMA agent can route Security events to a central SOC Microsoft Sentinel workspace while sending App/Perf logs to a team's DevOps workspace—simultaneously!
3. **Zero Shared Keys (Managed Identity):** Legacy MMA required copying a static Workspace Primary Key onto every VM. AMA authenticates securely using **Microsoft Entra Managed Identity**.
4. **Unified Agent:** Replaces three legacy agents (MMA/OMS, Telegraf, and Windows Azure Diagnostics extension) with one lightweight engine across Azure VMs and **Azure Arc** hybrid servers.

---

### Q3: How does Workspace-Based Application Insights differ from Classic Application Insights?
**Answer:** Classic Application Insights (retired) stored APM data in an isolated, proprietary backend silo, preventing cross-querying with infrastructure logs.
**Workspace-Based Application Insights** stores all APM telemetry (`AppRequests`, `AppDependencies`, `AppExceptions`, `AppTraces`, `AppPageViews`) directly as tables inside a standard **Log Analytics Workspace**. This unlocks:
- Single KQL queries joining **AKS Container Logs (`ContainerLogV2`)**, **VM Perf (`Perf`)**, and **App Exceptions (`AppExceptions`)**.
- Unified RBAC, Customer-Managed Keys (CMK), Private Link (AMPLS), Commitment Tier pricing discounts, and long-term Archive retention.

---

### Q4: Explain the three Log Analytics Table Plans: Analytics vs. Basic vs. Auxiliary Logs.
**Answer:**
| Table Plan | Ingestion Cost | Interactive Retention | KQL Capabilities | Alerting Supported? | Best Use Case |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **Analytics** (Default) | Highest (Pay-as-you-go / Commitment) | 30–730 days (90d free for Sentinel) | Full KQL (`join`, `summarize`, ML) | **Yes (Full)** | Security logs, App Insights, critical alerts |
| **Basic** | ~80% cheaper | 30 days fixed (plus Archive up to 12 yrs) | Single-table filtering (`where`, `extend`, `parse`; charged per GB scanned) | Limited (Simple Alerts) | High-volume debug logs, `ContainerLogV2`, firewall flows |
| **Auxiliary** | Ultra-low (~90%+ cheaper) | 30 days (Search jobs & Summary rules) | Async Search Jobs + Summary Rules | Via Summary Rules | Massive verbose VPC/Firewall/DNS audit streams |

---

### Q5: Compare Metric Alerts, Log Search Alerts, and Activity Log Alerts in Azure Monitor.
**Answer:**
1. **Metric Alerts:** Evaluate numerical time-series metrics every 1 minute. Fastest detection (near real-time), lowest cost, supports **Static** and **ML Dynamic Thresholds** (e.g., `CPU > Dynamic High` or `HTTP 5xx > 10`).
2. **Log Search Alerts (Scheduled Query Rules):** Run a custom KQL query against Log Analytics / App Insights on a schedule (every 1–60 minutes). Essential for complex pattern matching (e.g., `>5 failed SQL logins from the same IP in 5 min` or `p95 checkout latency > 2000ms`).
3. **Activity Log Alerts:** Triggered by **Control Plane (ARM)** events (e.g., *Someone deleted a Key Vault*, *NSG rule modified*, or *Azure Service Health outage in East US*). Completely free and event-driven!

---

### Q6: What is the difference between an Action Group and an Alert Processing Rule?
**Answer:**
- **Action Group:** Defines **WHO** gets notified and **WHAT** automated action executes when an alert fires (Email, SMS, Voice, Azure Mobile Push, Webhook to PagerDuty/Slack/Teams, Logic App, Azure Function, Automation Runbook, ITSM ticket). Reusable across hundreds of alert rules.
- **Alert Processing Rule:** Modifies alerts **after they fire** across an entire Subscription or Resource Group—either to **suppress notifications** (e.g., during planned maintenance windows) or to **dynamically append an extra Action Group** (e.g., route every Sev-0 alert in the subscription to the executive escalation PagerDuty group without editing 50 individual alert rules).

---

### Q7: Explain KQL's `summarize`, `bin()`, `percentile()`, and `join` operators with an SRE example.
**Answer:**
- `bin(TimeGenerated, 5m)` buckets timestamps into fixed 5-minute windows for time-series charting.
- `summarize` aggregates rows (similar to SQL `GROUP BY`).
- `percentile(DurationMs, 95)` computes tail latency (p95/p99), which matters far more than averages in SRE SLO tracking.
```kql
AppRequests
| where TimeGenerated > ago(6h)
| summarize
    TotalReqs = count(),
    ErrorRate = round(100.0 * countif(Success == false) / count(), 2),
    P95_LatencyMs = percentile(DurationMs, 95)
    by AppRoleName, bin(TimeGenerated, 5m)
| render timechart
```

---

### Q8: How do you isolate Azure Monitor & Log Analytics ingestion strictly over Private Endpoints (Zero Public Internet)?
**Answer:** Using **Azure Monitor Private Link Scope (AMPLS)**:
1. Create an **AMPLS** resource and link your Log Analytics Workspaces, Application Insights resources, and Data Collection Endpoints (DCE) to it.
2. Deploy a **Private Endpoint** for the AMPLS inside your corporate Hub VNet and configure Private DNS zones (`privatelink.monitor.azure.com`, `privatelink.ods.opinsights.azure.com`, `privatelink.agentsvc.azure-automation.net`).
3. Choose the appropriate Access Mode (`Private Only` vs. `Open`) for Ingestion and Query paths so VMs and App Services push telemetry strictly over the Microsoft private backbone.

---

### Q9: What is the difference between Azure Dashboards, Azure Workbooks, and Azure Managed Grafana?
**Answer:**
- **Azure Dashboards:** Quick, lightweight pinned tiles directly inside the Azure Portal home screen (good for basic single-pane operational views, limited interactivity).
- **Azure Monitor Workbooks:** Rich, interactive, parameterized Markdown + KQL + Metrics + Resource Graph reports stored as JSON/ARM templates (great for troubleshooting guides, FinOps/security reports, and deep drill-down analytics).
- **Azure Managed Grafana:** Industry-standard, multi-cloud, real-time SRE visualization platform natively integrating **Azure Monitor Managed Service for Prometheus**, Log Analytics, Azure Metrics, AWS CloudWatch, and Datadog with rich alerting panels and TV wallboards.

---

### Q10: Why should you prefer `has` over `contains` in KQL queries?
**Answer:** Log Analytics builds an **inverted term index** by splitting strings into alphanumeric tokens (3+ characters). The **`has`** operator searches the inverted index directly (matching full tokens in milliseconds), whereas **`contains`** performs a full substring scan across every raw log row—often running **10×–100× slower** and risking alert query timeouts on large workspaces.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
