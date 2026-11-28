# 11 - MCQ: Azure Monitor, Log Analytics & Application Insights

> **Exam Alignment:** AZ-104 (Azure Administrator), AZ-305 (Solutions Architect), and AZ-400 (DevOps Engineer).

---

#### Q1. Which query language is used to search, aggregate, and visualize logs inside an Azure Log Analytics Workspace?
- [ ] A) PromQL
- [x] B) KQL (Kusto Query Language)
- [ ] C) GraphQL
- [ ] D) T-SQL

<details><summary>Explanation</summary>Azure Monitor Logs, Log Analytics Workspaces, Application Insights, Azure Resource Graph, and Microsoft Sentinel all use **Kusto Query Language (KQL)** for fast read-only analytics over massive log datasets.</details>

---

#### Q2. What authentication mechanism does the **Azure Monitor Agent (AMA)** require on an Azure VM to send telemetry defined by a Data Collection Rule (DCR)?
- [ ] A) Log Analytics Workspace Primary Shared Key
- [x] B) System-Assigned or User-Assigned **Managed Identity**
- [ ] C) Storage Account SAS Token
- [ ] D) Personal Access Token (PAT)

<details><summary>Explanation</summary>Unlike the retired legacy MMA/OMS agent (which used static Workspace Keys), **AMA** authenticates passwordlessly via the VM's **Microsoft Entra Managed Identity**.</details>

---

#### Q3. You want to drop verbose `Debug` and `Info` syslog events **before** they are ingested and billed in your Log Analytics Workspace. Where should you configure this filter?
- [ ] A) Inside an Action Group
- [x] B) Inside a **Data Collection Rule (DCR)** using log-level filters or a KQL **ingestion-time transformation (`transformKql`)**
- [ ] C) Inside an Azure Workbook filter parameter
- [ ] D) Inside an Alert Processing Rule

<details><summary>Explanation</summary>**DCRs** filter data at collection or ingestion time (`transformKql`), preventing unwanted rows from ever being stored or billed in Log Analytics.</details>

---

#### Q4. Which KQL string operator should you prefer for searching full words/tokens in `AppTraces` or `Syslog` to achieve the fastest indexed query performance?
- [ ] A) `contains`
- [ ] B) `matches regex`
- [x] C) `has`
- [ ] D) `endswith`

<details><summary>Explanation</summary>The **`has`** operator leverages Log Analytics' inverted term index to locate whole alphanumeric tokens in milliseconds, whereas `contains` and `matches regex` require full substring scans across raw rows.</details>

---

#### Q5. Which Azure Monitor alert type is **free**, event-driven, and specifically designed to notify security admins whenever someone deletes a Key Vault or modifies a Network Security Group?
- [ ] A) Metric Alert
- [ ] B) Scheduled Log Search Alert
- [x] C) Activity Log Alert
- [ ] D) Smart Detection Alert

<details><summary>Explanation</summary>**Activity Log Alerts** monitor Azure Resource Manager (ARM) control-plane events (resource creation, deletion, RBAC changes, Service Health) in near real-time at zero cost.</details>

---

#### Q6. Your team has a scheduled maintenance window every Sunday from 02:00 to 04:00 UTC and wants to mute notifications across 30 existing alert rules in a Resource Group without disabling each rule manually. What should you create?
- [ ] A) A Data Collection Rule
- [x] B) An **Alert Processing Rule** with a recurring schedule set to *Suppress notifications*
- [ ] C) A Daily Cap on the Log Analytics Workspace
- [ ] D) A Custom Workbook

<details><summary>Explanation</summary>**Alert Processing Rules** apply at scale across subscriptions or resource groups to suppress alert notifications during planned maintenance windows (or dynamically add Action Groups) without editing individual alert rules.</details>

---

#### Q7. How long are standard Azure Monitor **Platform Metrics** retained by default?
- [ ] A) 7 days
- [ ] B) 30 days
- [x] C) 93 days
- [ ] D) 730 days

<details><summary>Explanation</summary>Standard Azure Monitor platform **Metrics** are retained for **93 days** automatically (to keep them longer, export via Diagnostic Settings to Log Analytics or Azure Storage).</details>

---

#### Q8. Which Log Analytics table plan reduces ingestion costs by roughly **80%** for high-volume container stdout or firewall logs when you only need simple single-table troubleshooting queries and 30-day interactive retention?
- [ ] A) Analytics Logs
- [x] B) Basic Logs
- [ ] C) Workspace-Based Classic
- [ ] D) Activity Logs

<details><summary>Explanation</summary>Switching high-volume troubleshooting tables (e.g., `ContainerLogV2`, `AzureDiagnostics`) to the **Basic Logs** plan cuts ingestion cost dramatically while retaining 30 days of interactive search and optional multi-year Archive storage.</details>

---

#### Q9. In **Application Insights**, what header standard correlates a single user HTTP request across an API Gateway, multiple AKS microservices, and Azure Service Bus into one unified End-to-End Transaction waterfall?
- [ ] A) `X-Forwarded-For`
- [x] B) W3C Trace Context (`traceparent` / `OperationId`)
- [ ] C) `ARRAffinity`
- [ ] D) `Authorization: Bearer`

<details><summary>Explanation</summary>Azure Monitor OpenTelemetry and Application Insights SDKs automatically propagate the W3C **`traceparent`** header across HTTP and messaging protocols to link distributed spans under one `OperationId`.</details>

---

#### Q10. A Log Analytics Workspace abruptly stops ingesting all telemetry at 16:00 UTC every day and resumes at 00:00 UTC. Which configuration is most likely responsible?
- [ ] A) Retention period expired
- [x] B) **Daily Cap (`dailyQuotaGb`)** was reached
- [ ] C) Action Group throttled
- [ ] D) AMPLS Private Link expired

<details><summary>Explanation</summary>When a Workspace hits its configured **Daily Cap**, Azure Monitor stops collecting incoming data until the daily UTC reset time, logging an event in the `Operation` table.</details>

---

#### Q11. What resource is required to route Azure Monitor, Log Analytics, and Application Insights ingestion and queries strictly over **Azure Private Endpoints** with zero public internet traversal?
- [ ] A) Azure Bastion
- [x] B) **Azure Monitor Private Link Scope (AMPLS)**
- [ ] C) Azure Front Door
- [ ] D) Azure Relay

<details><summary>Explanation</summary>**Azure Monitor Private Link Scope (AMPLS)** groups your Log Analytics Workspaces, Application Insights components, and Data Collection Endpoints behind a Private Endpoint inside your VNet.</details>

---

#### Q12. Which KQL operator groups timestamps into 5-minute intervals so you can plot p95 API latency on a time-series graph?
- [ ] A) `project`
- [ ] B) `distinct`
- [x] C) `bin(TimeGenerated, 5m)` inside `summarize`
- [ ] D) `mv-expand`

<details><summary>Explanation</summary>`summarize P95 = percentile(DurationMs, 95) by bin(TimeGenerated, 5m)` buckets continuous timestamps into uniform 5-minute intervals suitable for `render timechart`.</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
