# Troubleshooting Guide - GCP Cost Management, FinOps & Architecture Framework

Production FinOps and cloud architecture issues rarely trigger loud HTTP `500` alarms — instead, they surface silently as mismatched invoices, stranded CUD commitments, missing GKE chargeback rows, or surprise five-figure network egress and BigQuery bills. Use these 7 production runbooks to diagnose and resolve the most common GCP billing and optimization failures.

---

## Runbook 1: BigQuery Billing Export Total Does Not Match the Monthly GCP Invoice

### Symptoms
* Your BigQuery SQL query reports **$182,400** for October, while the official PDF Invoice in *Console → Billing → Documents* shows **$119,650** (or differs by several thousand dollars near month boundaries).

### Root Causes
1. **Omitting `credits[]` (Most Common)**: Summing `SUM(cost)` returns **gross list cost** *before* CUDs, SUDs, promotional credits, and enterprise contract discounts (all stored as negative numbers in the nested `credits` REPEATED RECORD array).
2. **Filtering by `usage_start_time` Instead of `invoice.month`**: Google Cloud invoices follow **US Pacific Time (PST/PDT)** month boundaries and include late-arriving adjustments stamped with `invoice.month = 'YYYYMM'`. Filtering by `DATE(usage_start_time)` in UTC shifts 7–8 hours of end-of-month spend into the wrong month.
3. **Filtering Out Rows Where `project.id IS NULL`**: Some account-level items (such as Spend-Based CUD fees, Enterprise Support fees, or Billing Account credits) have `project.id IS NULL`. Adding `WHERE project.id = ...` or `INNER JOIN` on project metadata silently drops them!

### Diagnostic & Resolution SQL
```sql
-- Exact Invoice Reconciliation Query (MUST match PDF Invoice subtotal to the cent)
SELECT
  invoice.month,
  ROUND(SUM(cost), 2) AS gross_cost,
  ROUND(SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)), 2) AS total_credits,
  ROUND(
    SUM(cost) + SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)),
    2
  ) AS exact_invoice_subtotal
FROM
  `prj-finops-billing-prod.billing_export.gcp_billing_export_resource_v1_XXXXXX`
WHERE
  invoice.month = '202610'
  -- Do NOT filter on usage_start_time or exclude project.id IS NULL!
GROUP BY
  1;
```

### Prevention
* Standardize all Looker Studio dashboards and chargeback views on a single curated BigQuery view (`v_net_billing_export`) that pre-computes `net_cost = cost + credits_sum` and exposes `invoice.month` explicitly.

---

## Runbook 2: Resource-Based CUD Is Under-Utilized (Stranded Spend)

### Symptoms
* **FinOps Hub** or the **CUD Analysis Report** shows CUD Utilization dropped from `99%` to `42%` after an engineering team modernized VMs from `N2` → `C3` or migrated workloads from `us-central1` → `us-east4`. You are paying full commitment fees for idle N2 vCPUs while paying full on-demand rates for the new C3 VMs.

### Root Causes
1. **Billing Account Discount Sharing Disabled**: The commitment is trapped in one project while other projects in the same Billing Account still run matching `N2` VMs in `us-central1` at on-demand rates.
2. **Machine Family or Region Lock-In**: Resource-Based CUDs strictly bind to `(region, machine_family)`. Moving to a new family or region orphans the commitment until expiration.

### Diagnostics & Resolution
```bash
# 1. Inspect active regional commitments and check expiration dates
gcloud compute commitments list \
  --format="table(name, region, plan, status, endTimestamp, resources)"
```
1. **Immediate Check — Enable Billing Account Discount Sharing**: Navigate to *Console → Billing → Commitments → Settings* and enable **Discount Sharing**. Instantly pools idle N2 capacity across *all* projects in the Billing Account.
2. **Short-Term Rebalancing**: Check if other teams in `us-central1` can run compatible `N2` workloads (e.g., staging GKE node pools or batch workers) to absorb the remaining N2 commitment until expiry.
3. **Long-Term Fix**: Never renew rigid Resource-Based CUDs for evolving platforms. Transition future commitments to **Compute Flexible CUDs** (28% 1-yr / 46% 3-yr) which float seamlessly across ALL regions, ALL machine families, GKE Autopilot, and Cloud Run.

---

## Runbook 3: Budget Alert Fired at 100%, Yet Runaway Spend Continued Unabated

### Symptoms
* A `$1,000` monthly budget was configured on a developer Sandbox project. The email alert fired at `100%`, yet by Monday morning spend had surged to **$14,200**.

### Root Causes
1. **Fundamental Misconception**: GCP Budgets are **notification-only** and **never** automatically cap spend or stop resources.
2. **Billing Ingestion Latency**: Usage reporting to Cloud Billing can lag by minutes to several hours (up to 24 hours for certain SKUs), meaning a burst of high-end GPU/BigQuery usage can blow past `$1,000` before the budget webhook even triggers.
3. **Missing Preventive Quotas**: No hard API quotas or Organization Policies prevented provisioning expensive GPUs/machines.

### Resolution & Prevention
1. **Stop the Bleeding Immediately**:
   ```bash
   # List running VMs in the runaway sandbox project and stop them
   gcloud compute instances list --project=prj-sandbox-dev-01
   gcloud compute instances stop INSTANCE_NAME --zone=us-central1-a --project=prj-sandbox-dev-01
   ```
2. **Enforce Hard Preventive Quotas**: Lower **Cloud Quotas** in Sandbox projects (e.g., `GPUS_ALL_REGIONS = 0`, `CPUS = 16`, BigQuery `QueryUsagePerDay = 500 GB`). Quotas enforce **synchronously in real time** before spend occurs!
3. **Wire Budget Pub/Sub Automation (Sandbox Only)**: Attach the Budget to a **Pub/Sub → Cloud Run Function** that automatically stops VMs or unlinks billing *exclusively* for projects in the `Sandbox` folder (never Production!).

---

## Runbook 4: Missing GKE Namespace and Pod-Label Costs in BigQuery Export

### Symptoms
* Your FinOps SQL query filtering on `k8s-namespace` returns zero rows, and all GKE costs still appear lumped under generic `Compute Engine` VM SKUs.

### Root Causes
1. **Standard Export Instead of Detailed Export**: Only **Detailed Usage Cost Export** (`gcp_billing_export_resource_v1_*`) receives GKE Cost Allocation breakdowns — Standard Export (`gcp_billing_export_v1_*`) does *not*.
2. **`--enable-cost-allocation` Not Enabled**: Standard GKE clusters have GKE Cost Allocation disabled by default (Autopilot enables it automatically).
3. **Insufficient Propagation Time**: After enabling GKE Cost Allocation, it takes up to **24–72 hours** for Kubernetes namespace/label breakdowns to appear in BigQuery (and it is not retroactive).

### Diagnostic & Resolution Commands
```bash
# 1. Verify if Cost Allocation is enabled on the GKE cluster
gcloud container clusters describe prod-gke-cluster \
  --region=us-central1 \
  --format="value(costManagementConfig.enabled)"

# 2. Enable GKE Cost Allocation (zero cluster downtime)
gcloud container clusters update prod-gke-cluster \
  --region=us-central1 \
  --enable-cost-allocation
```
* Confirm *Console → Billing → Billing export* has **Detailed usage cost** active, and query `gcp_billing_export_resource_v1_*` using `UNNEST(labels)` for `k8s-namespace` and `goog-k8s-cluster-name`.

---

## Runbook 5: Unexplained Network Egress Bill Spike

### Symptoms
* Monthly **Compute Engine Network** / **Cloud Storage Networking** SKUs jumped by `$18,000/month`, dominated by `Network Inter Zone Data Transfer Out`, `Network Internet Egress`, or `Cloud NAT Data Processing`.

### Root Causes
1. **Cross-Zone Chatty Microservices (`$0.01/GB`)**: GKE pods in `us-central1-a` constantly calling Services backed by pods in `us-central1-b` and `us-central1-c` (especially Kafka/gRPC/Redis meshes).
2. **Hitting Google APIs Over Cloud NAT / Public Internet (`$0.045/GB + Egress`)**: Private VMs without **Private Google Access (PGA)** or **Private Service Connect (PSC)** route GCS/BigQuery/Artifact Registry pulls out through Cloud NAT!
3. **Un-Cached Public Media Downloads**: Serving public images/videos directly from Cloud Storage or GCE over Internet Egress (`$0.08–$0.12/GB`) instead of **Cloud CDN** (`$0.02–$0.08/GB` with cache offload).

### Diagnostic SQL & Resolution
```sql
-- Identify exact Network Egress SKUs and responsible projects
SELECT
  project.id,
  sku.description,
  ROUND(SUM(usage.amount_in_pricing_units), 2) AS gb_transferred,
  ROUND(SUM(cost) + SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)), 2) AS net_cost_usd
FROM
  `prj-finops-billing-prod.billing_export.gcp_billing_export_resource_v1_XXXXXX`
WHERE
  invoice.month = FORMAT_DATE('%Y%m', CURRENT_DATE())
  AND (LOWER(sku.description) LIKE '%egress%' OR LOWER(sku.description) LIKE '%inter zone%' OR LOWER(sku.description) LIKE '%nat%')
GROUP BY 1, 2
ORDER BY net_cost_usd DESC
LIMIT 20;
```
* **Fixes**:
  1. Enable **Private Google Access** (`--enable-private-ip-google-access`) on all VPC subnets so GCS/Artifact Registry/BigQuery traffic stays free inside Google's internal network.
  2. Enable **GKE Topology Aware Routing** (`service.kubernetes.io/topology-mode: Auto`) on high-throughput internal Kubernetes Services to keep traffic in-zone.
  3. Place **Cloud CDN** in front of GCS public buckets and External Load Balancers, and co-locate GCS/BigQuery datasets in the **same region** as compute.

---

## Runbook 6: BigQuery Unexpected On-Demand Scan Cost Spike

### Symptoms
* BigQuery `Analysis` SKU (`$6.25 per TiB` on-demand in US) spiked 10x overnight without any increase in data volume.

### Root Causes
1. **Unpartitioned / Unclustered Full-Table Scans**: `SELECT *` queries (or BI tools refreshing every 5 minutes) scanning entire multi-TB historical tables instead of pruning to 1 day.
2. **Missing `maximum_bytes_billed` & Partition Filter Enforcement**: Developers running exploratory queries without query cost guardrails.
3. **Streaming `SELECT` Instead of `Table Preview` / `LIMIT` Myth**: Remember that `SELECT * FROM huge_table LIMIT 10` in BigQuery **still bills you for scanning the entire table!**

### Diagnostic SQL (`INFORMATION_SCHEMA.JOBS`) & Resolution
```sql
-- Find the top 10 most expensive BigQuery queries in the past 7 days
SELECT
  user_email,
  job_id,
  ROUND(total_bytes_billed / POW(1024, 4), 3) AS tib_billed,
  ROUND((total_bytes_billed / POW(1024, 4)) * 6.25, 2) AS est_cost_usd,
  SUBSTR(query, 1, 200) AS query_snippet
FROM
  `region-us`.INFORMATION_SCHEMA.JOBS_BY_PROJECT
WHERE
  creation_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)
  AND job_type = 'QUERY'
  AND state = 'DONE'
ORDER BY
  total_bytes_billed DESC
LIMIT 10;
```
* **Fixes**: Partition large tables by date + set `require_partition_filter = TRUE`, cluster by high-cardinality filter columns, enforce project/user custom daily TB quotas, enable **BI Engine** for Looker Studio dashboards, or migrate predictable heavy query pools to **BigQuery Editions Autoscaling Slots**.

---

## Runbook 7: Active Assist Recommender Not Generating Memory Right-Sizing Tips

### Symptoms
* `google.compute.instance.MachineTypeRecommender` either produces zero recommendations for your GCE fleet or generates CPU-only downsizing tips that ignore guest RAM consumption.

### Root Causes
1. **Cloud Monitoring Ops Agent Not Installed**: Google's hypervisor cannot see guest OS RAM utilization without the **Ops Agent** (`google-cloud-ops-agent`) streaming `agent.googleapis.com/memory/percent_used`.
2. **Missing IAM or Scope on VM Service Account**: The Ops Agent is installed, but the VM's Service Account lacks `roles/monitoring.metricWriter` (or legacy OAuth access scopes block Cloud Monitoring writes).
3. **Insufficient Telemetry History**: The VM has been running for fewer than **8 consecutive days** (minimum observation window for ML right-sizing).

### Diagnostic & Resolution Commands
```bash
# 1. Verify Ops Agent status on a Linux GCE VM
gcloud compute ssh prod-app-vm-01 --zone=us-central1-a \
  --command="sudo systemctl status google-cloud-ops-agent --no-pager"

# 2. Install Ops Agent across all VMs declaratively via OS Config Agent Policy (Recommended)
gcloud compute instances ops-agents policies create ops-agents-policy-prod \
  --agent-rules="type=ops-agent,version=current-major,package-state=installed,enable-autoupgrade=true" \
  --os-types="short-name=debian,version=12" \
  --project=prj-checkout-prod-01

# 3. Verify the VM Service Account has roles/monitoring.metricWriter
gcloud projects get-iam-policy prj-checkout-prod-01 \
  --flatten="bindings[].members" \
  --filter="bindings.role:roles/monitoring.metricWriter"
```
* Once metrics flow continuously for 8 days, Active Assist automatically switches from CPU-only heuristics to **CPU + Memory-aware Custom Machine Type recommendations**.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
