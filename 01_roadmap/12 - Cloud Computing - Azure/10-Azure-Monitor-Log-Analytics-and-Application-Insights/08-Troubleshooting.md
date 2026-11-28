# 08 - Troubleshooting Azure Monitor, AMA, KQL & Alerts

> **Focus:** Practical diagnostics for missing telemetry, broken Azure Monitor Agent (AMA) / Data Collection Rules (DCR), Application Insights sampling/connection failures, KQL query errors, and silent alerts.

---

## 🧭 Rapid Diagnostic Triage Matrix

| Symptom / Failure | Most Likely Root Cause | First Diagnostic Check |
| :--- | :--- | :--- |
| **VM missing from `Heartbeat` / `Perf` / `Syslog` tables** | AMA extension unhealthy, missing Managed Identity, or DCR not associated | VM ➔ **Extensions + applications** (`AzureMonitorLinuxAgent`) + `Heartbeat` KQL |
| **Application Insights shows zero requests/traces** | Wrong `APPLICATIONINSIGHTS_CONNECTION_STRING`, outbound TLS 443 blocked, or SDK not initialized | Verify Connection String + inspect `Usage and estimated costs` / daily cap |
| **Log Analytics suddenly stopped ingesting mid-day** | **Daily Cap** (`dailyQuotaGb`) reached! | Log Analytics ➔ **Usage and estimated costs ➔ Daily cap** + `Operation` table |
| **Log Search Alert never fires despite matching KQL** | Wrong time aggregation / evaluation window, Basic table queried by standard rule, or suppressed by Alert Processing Rule | Alerts ➔ **Alert rules ➔ History** + check **Alert processing rules** |
| **KQL query fails with `SEM0100` / Timeout / `Partial query failure`** | Missing `TimeGenerated` filter, `join` on huge unindexed tables, or >500,000 rows returned | Add `where TimeGenerated > ago(1h)` first; put smaller table on LEFT of `join` |
| **Diagnostic Settings logs missing for Storage/Key Vault/SQL** | Diagnostic Setting not created, or only `Metrics` checked without `AuditEvent` log category | Resource ➔ **Monitoring ➔ Diagnostic settings** |

---

## 🖥️ 1. VM Not Reporting Logs via Azure Monitor Agent (AMA)

### Symptoms
You deployed AMA and created a Data Collection Rule (DCR), but `Heartbeat`, `Perf`, or `Syslog` shows zero records for the target VM.

### Root Cause
1. **Missing Managed Identity:** Unlike legacy MMA (which used Workspace Keys), **AMA requires a System-Assigned or User-Assigned Managed Identity** on the Azure VM to authenticate against the Azure Monitor Ingestion Endpoint.
2. **Missing DCR Association (`DCRA`):** Creating a DCR alone does nothing until you explicitly create a **Data Collection Rule Association** linking the VM resource ID to the DCR ID.
3. **Firewall Blocking Ingestion:** Outbound HTTPS (`TCP 443`) to `*.ods.opinsights.azure.com`, `*.ingest.monitor.azure.com`, and `global.handler.control.monitor.azure.com` is blocked by an NSG/Firewall (when not using AMPLS Private Link).

### Diagnostic Commands
```bash
# 1. Verify VM has Managed Identity enabled
az vm identity show --name vm-web-01 --resource-group rg-monitor-demo

# 2. Verify AMA extension provisioning state is 'Succeeded'
az vm extension list --vm-name vm-web-01 --resource-group rg-monitor-demo \
  --query "[].{Name:name, State:provisioningState, Version:typeHandlerVersion}" -o table

# 3. Verify DCR Association exists for the VM
VM_ID=$(az vm show -n vm-web-01 -g rg-monitor-demo --query id -o tsv)
az monitor data-collection rule association list --resource $VM_ID -o table

# 4. On Linux VM itself, inspect AMA daemon status & local agent logs:
sudo systemctl status azuremonitoragent
sudo tail -n 50 /var/opt/microsoft/azuremonitoragent/log/mdsd.err
```

---

## 📉 2. Log Analytics Ingestion Halted Mid-Day (Daily Cap Hit)

### Symptoms
All VM logs, container logs, and Application Insights traces abruptly stop at 14:12 UTC and mysteriously resume at 00:00 UTC the next day.

### Root Cause
A **Daily Cap** (e.g., `5 GB/day`) was configured on the Log Analytics Workspace for cost control. Once hit, Azure Monitor **silently drops all incoming non-essential data** until the UTC daily reset!

### Diagnosis (KQL) & Resolution
```kql
// Check if the workspace hit its Daily Cap or experienced ingestion errors
Operation
| where TimeGenerated > ago(24h)
| where OperationCategory == "Data Collection Status" or OperationStatus != "Succeeded"
| project TimeGenerated, OperationCategory, OperationStatus, Detail
| order by TimeGenerated desc
```
- **Fix:** Never put an unmonitored hard Daily Cap on production security/observability workspaces. Instead, configure a **Daily Cap Alert** on the `Operation` table, or use **DCR transformations** and **Basic Logs** to cut volume safely without blind data blackouts.

---

## 🔎 3. Application Insights Missing Distributed Dependencies or Showing Disconnected Nodes

### Symptoms
Application Map shows your Web API and Azure SQL as disconnected islands, or child microservice calls don't appear under the parent request's End-to-End Transaction waterfall.

### Root Cause
1. **Deprecated Instrumentation Key vs. Connection String:** Legacy SDKs using only `APPINSIGHTS_INSTRUMENTATIONKEY` fail in newer regional endpoints. Always migrate to `APPLICATIONINSIGHTS_CONNECTION_STRING`.
2. **Broken Trace Header Propagation:** A reverse proxy, custom HTTP client, or message queue wrapper stripped the W3C `traceparent` header.
3. **Aggressive Client-Side Sampling:** Fixed-rate sampling configured inconsistently across Service A and Service B causes Service A to keep a trace while Service B drops its child spans.

### Resolution
- Standardize all services on the **Azure Monitor OpenTelemetry Distro** with `APPLICATIONINSIGHTS_CONNECTION_STRING`.
- Enable **consistent W3C Trace-ID-based sampling** across services so all spans belonging to a sampled `traceId` are either kept together or dropped together.

---

## 🐢 4. KQL Queries Timing Out or Hitting `E_LOW_MEMORY_CONDITION`

### Symptoms
Scheduled Log Alert or Workbook tile fails with `Query execution has exceeded the allowed limits (500,000 rows / 64 MB)` or times out after 3–10 minutes.

### Root Cause & KQL Optimization Fixes
1. **Always Filter Time First:** Place `| where TimeGenerated > ago(1h)` as the **very first** operator after the table name.
2. **Avoid Leading Wildcards / `contains`:** Prefer `has` or `==` (uses token inverted index — 10×–100× faster) instead of `contains` or `matches regex`.
3. **Small Table on the LEFT of `join`:** Kusto broadcasts the left side in memory — put the smaller lookup table on the left and use `hint.strategy=broadcast` if tiny.
4. **Filter Before `summarize` / `extend` / `parse_json`:** Parsing JSON across 10 million unfiltered rows burns CPU; filter on indexed string columns first!

```kql
// BAD (slow full scan):
AppTraces | where Message contains "Timeout" | where TimeGenerated > ago(1d)

// GOOD (indexed fast scan):
AppTraces
| where TimeGenerated > ago(1d)
| where SeverityLevel >= 3
| where Message has "Timeout"
| summarize ErrorCount = count() by AppRoleName, bin(TimeGenerated, 5m)
```

---

## 🔔 5. Alert Rule Condition Met, Yet No Email / Teams / PagerDuty Notification Fired

### Troubleshooting Checklist
1. **Check Alert Firing History:** Go to **Monitor ➔ Alerts** ➔ Change time range & filter `All` states. If the alert **did** fire, the issue is the **Action Group** or **Alert Processing Rule**; if it **did not** fire, the issue is the KQL query/metric dimension or evaluation window.
2. **Check Alert Processing Rules:** An active suppression rule (`Suppress notifications`) may be silently muting that Resource Group or Subscription.
3. **Test Action Group Directly:** Open **Monitor ➔ Alerts ➔ Action groups ➔ Select AG ➔ Test action group** to verify webhook HTTP 200 response or email deliverability (check spam filters & Azure unsubscribe status).
4. **Check `Auto-Resolve` / Stateless Mode:** Metric alerts won't re-notify while already in `Fired` state until the condition clears and re-triggers; for Log Search alerts needing repeated notifications, configure `Auto-mitigate` appropriately.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
