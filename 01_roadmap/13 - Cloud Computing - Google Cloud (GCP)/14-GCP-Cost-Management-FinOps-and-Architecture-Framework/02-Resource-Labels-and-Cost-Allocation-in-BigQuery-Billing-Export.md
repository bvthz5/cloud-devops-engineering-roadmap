# Resource Labels and Cost Allocation in BigQuery Billing Export

Raw cloud invoices tell Finance *how much* was spent on Compute Engine or BigQuery, but they fail to answer the most critical FinOps question: **who spent it, for which product, and what business value did it generate?** Cost attribution transforms an opaque cloud bill into actionable **Showback** (visibility to engineering teams) and **Chargeback** (internal accounting transfers to cost centers). On Google Cloud, attribution relies on three interlocking layers: **Resource Hierarchy (Folders/Projects)**, **Labels & Resource Manager Tags**, and **GKE Cost Allocation**, all unified inside the **BigQuery Detailed Billing Export**.

---

## 1. Showback vs. Chargeback Cost Allocation Architecture

```
+------------------------------------------------------------------------------+
|                       COST ATTRIBUTION SOURCES                               |
|  1. Hierarchy (Folder/Project)   2. Labels & Tags   3. GKE Cost Allocation   |
+--------------------------------------+---------------------------------------+
                                       | Continuous Stream
                                       v
+------------------------------------------------------------------------------+
|         BIGQUERY DETAILED BILLING EXPORT (gcp_billing_export_resource_v1)    |
|  - project.ancestry_numbers / project.labels / labels[] / tags[]             |
|  - cost (Gross) + credits[] (CUD/SUD/Promo) = Net Effective Cost             |
+------------------+-----------------------------------+-----------------------+
                   | Direct Costs                      | Shared Infra Costs
                   | (App VMs, DBs, Buckets)           | (Shared VPC, NAT, GKE)
                   v                                   v
      +-------------------------+         +------------------------------------+
      | Direct Attribution View |         | Proportional Chargeback Engine SQL |
      | Group by cost_center,   |         | Split Shared VPC / GKE Idle across |
      | team, env, k8s-namespace|         | tenants by compute/egress ratio    |
      +------------+------------+         +-----------------+------------------+
                   |                                        |
                   +-------------------+--------------------+
                                       v
             +--------------------------------------------------+
             |  Looker Studio / FinOps Hub / ERP Chargeback API |
             |  (Executive KPIs, Unit Economics, Anomaly Alerts)|
             +--------------------------------------------------+
```

* **Showback**: Reports attributed cloud spend back to product owners and engineering leads to drive behavioral accountability without formal GL journal entries. Start here in Phase 1 of FinOps maturity.
* **Chargeback**: Debits each department's IT budget (via ERP integration) based on direct consumption plus an agreed allocation formula for shared platform services (Shared VPC, Cloud Interconnect, centralized logging, GKE control plane/idle overhead).

---

## 2. GCP Labels vs. Resource Manager Tags

One of the most frequently confused architectural distinctions in Google Cloud is **Resource Labels** versus **Resource Manager Tags**. Both now appear in the BigQuery Billing Export, yet they serve fundamentally different governance models.

| Feature | Resource Labels | Resource Manager Tags |
| :--- | :--- | :--- |
| **Primary Purpose** | Lightweight billing grouping, operational filtering, cost allocation | Enterprise IAM Conditions, Organization Policy enforcement, inherited FinOps governance |
| **Inheritance** | **None** — Labels on a Project do *not* propagate to VMs (though `project.labels` is exported separately in BigQuery) | **Automatic Inheritance** — Tags attached to an Org, Folder, or Project automatically cascade down to every child resource |
| **IAM Governance** | Any user with `*.update` permission on a resource (e.g., Compute Editor) can overwrite or delete labels | Strictly controlled by dedicated IAM roles (`roles/resourcemanager.tagAdmin`, `roles/resourcemanager.tagUser`) |
| **Schema Enforcement** | Free-form strings (`env=prod`, `env=production`, `env=prd` typos easily occur) | Predefined strict Key + Value enum catalog (`env` only accepts `prod`, `staging`, `dev`) |
| **Constraints** | Up to **64 labels** per resource; lowercase letters, digits, hyphens (`-`), underscores (`_`); max 63 chars; must start with lowercase letter | Defined at Org/Project level; bound as key-value references (`tagKeys/123` → `tagValues/456`) |
| **BigQuery Export Field** | `labels` (resource-level) and `project.labels` (project-level) | `tags` (REPEATED RECORD with `key`, `value`, `inherited`, `namespace`) |
| **IAM / Org Policy Use** | Cannot be used in IAM Conditions or Org Policies | First-class condition primitive (`resource.matchTag('123456/env', 'prod')`) |

> **Enterprise Architecture Pattern**: Use **Resource Manager Tags** for immutable, inherited governance dimensions (`env`, `cost_center`, `compliance_tier`) applied at the Folder/Project level so developers cannot tamper with chargeback ownership. Supplement with **Resource Labels** for granular workload metadata (`app`, `component`, `release_version`) inside multi-purpose projects.

---

## 3. Enterprise Cost Attribution Taxonomy

A consistent taxonomy across Folders, Projects, Labels, and Tags prevents the dreaded "Unallocated Spend" bucket from swallowing 30%+ of your monthly invoice.

| Key | Level | Example Values | Purpose |
| :--- | :--- | :--- | :--- |
| `cost_center` | Tag (Folder/Project) + Label | `cc-4010-payments`, `cc-2050-data` | Direct GL / Finance department mapping |
| `env` | Tag (Folder) | `prod`, `staging`, `dev`, `sandbox` | Non-prod spend ratio & automated shutdown targeting |
| `team` | Tag (Project) / Label | `checkout-sre`, `ml-platform` | Engineering squad accountability & Slack alerting |
| `app` | Label (Resource / K8s Pod) | `fraud-scorer`, `ledger-api` | Unit economics (cost per transaction / per active user) |
| `owner` | Label (Project/Resource) | `platform-eng`, `alice-smith` | Escalation contact for idle resources or anomalies |

---

## 4. GKE Cost Allocation

In shared, multi-tenant Google Kubernetes Engine (GKE) clusters, standard GCP billing only records the underlying Compute Engine **node VMs** and **Persistent Disks**. Without GKE Cost Allocation, 100% of a $50,000/month GKE cluster shows up as a single opaque Compute Engine lump sum belonging to the platform team.

Enabling **GKE Cost Allocation** (`--enable-cost-allocation`) instructs the GKE control plane to emit telemetry matching container CPU/Memory requests (and actual utilization) and PersistentVolumeClaims directly into the **BigQuery Detailed Usage Cost Export**:
* Exports Kubernetes namespace via the `labels` / `system_labels` key `k8s-namespace` (`goog-k8s-cluster-name`, `goog-k8s-cluster-location`).
* Exports custom Kubernetes Pod labels (e.g., `app`, `team`, `tenant`) so FinOps teams can calculate cost per microservice or per SaaS customer!
* Automatically separates **Allocated Pod Spend** from **Cluster Idle / Unallocated Capacity** (`kube:unallocated`) and **System Overhead** (`kube:system`), making cluster bin-packing inefficiency immediately visible.

```bash
# Enable GKE Cost Allocation on an existing Standard GKE cluster
gcloud container clusters update prod-shared-gke-01 \
  --region=us-central1 \
  --enable-cost-allocation

# Verify GKE Cost Allocation is enabled (enabled by default on GKE Autopilot)
gcloud container clusters describe prod-shared-gke-01 \
  --region=us-central1 \
  --format="value(costManagementConfig.enabled)"
```

---

## 5. Production-Ready BigQuery Standard SQL Queries

All queries below target the **Detailed Usage Cost Export** table (`gcp_billing_export_resource_v1_<BILLING_ACCOUNT_ID>`).

> **CRITICAL FORMULA**: Always compute **Net Cost** as `cost + credits.amount` (credits are stored as negative numbers). Summing `cost` alone reports gross list price before CUDs, SUDs, and negotiated discounts!

### Query 1: Monthly Net Cost by Project, Service, and SKU (Invoice-Reconciled)

```sql
SELECT
  invoice.month AS invoice_month,
  project.id AS project_id,
  service.description AS service_name,
  sku.description AS sku_description,
  ROUND(SUM(cost), 2) AS gross_cost_usd,
  ROUND(SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)), 2) AS total_credits_usd,
  ROUND(
    SUM(cost) + SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)),
    2
  ) AS net_cost_usd
FROM
  `prj-finops-billing-prod.billing_export.gcp_billing_export_resource_v1_01ABCD_23EF45_6789GH`
WHERE
  invoice.month = FORMAT_DATE('%Y%m', CURRENT_DATE())
GROUP BY
  1, 2, 3, 4
HAVING
  ABS(net_cost_usd) > 0.01
ORDER BY
  net_cost_usd DESC
LIMIT 100;
```

### Query 2: Top 10 Cost Drivers & Daily Spend Anomaly Detection (7-Day Rolling Baseline)

```sql
WITH daily_service_spend AS (
  SELECT
    DATE(usage_start_time, 'UTC') AS usage_date,
    project.id AS project_id,
    service.description AS service_name,
    SUM(cost) + SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)) AS daily_net_cost
  FROM
    `prj-finops-billing-prod.billing_export.gcp_billing_export_resource_v1_01ABCD_23EF45_6789GH`
  WHERE
    _PARTITIONTIME >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 DAY)
  GROUP BY
    1, 2, 3
),
rolling_baseline AS (
  SELECT
    usage_date,
    project_id,
    service_name,
    daily_net_cost,
    AVG(daily_net_cost) OVER (
      PARTITION BY project_id, service_name
      ORDER BY UNIX_DATE(usage_date)
      RANGE BETWEEN 7 PRECEDING AND 1 PRECEDING
    ) AS trailing_7d_avg
  FROM
    daily_service_spend
)
SELECT
  usage_date,
  project_id,
  service_name,
  ROUND(daily_net_cost, 2) AS daily_net_cost_usd,
  ROUND(trailing_7d_avg, 2) AS trailing_7d_avg_usd,
  ROUND(SAFE_DIVIDE(daily_net_cost - trailing_7d_avg, trailing_7d_avg) * 100, 1) AS pct_change_vs_7d
FROM
  rolling_baseline
WHERE
  usage_date = DATE_SUB(CURRENT_DATE(), INTERVAL 1 DAY)
  AND daily_net_cost > 50
  AND daily_net_cost > trailing_7d_avg * 1.35
ORDER BY
  (daily_net_cost - trailing_7d_avg) DESC
LIMIT 10;
```

### Query 3: Unlabeled / Unallocated Spend Governance Audit

```sql
SELECT
  project.id AS project_id,
  service.description AS service_name,
  resource.name AS resource_name,
  COALESCE(
    (SELECT l.value FROM UNNEST(labels) l WHERE l.key = 'cost_center'),
    (SELECT t.value FROM UNNEST(tags) t WHERE t.key = 'cost_center'),
    (SELECT pl.value FROM UNNEST(project.labels) pl WHERE pl.key = 'cost_center'),
    'UNALLOCATED'
  ) AS resolved_cost_center,
  ROUND(
    SUM(cost) + SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)),
    2
  ) AS net_cost_usd
FROM
  `prj-finops-billing-prod.billing_export.gcp_billing_export_resource_v1_01ABCD_23EF45_6789GH`
WHERE
  invoice.month = FORMAT_DATE('%Y%m', CURRENT_DATE())
GROUP BY
  1, 2, 3, 4
HAVING
  resolved_cost_center = 'UNALLOCATED'
  AND net_cost_usd > 10.00
ORDER BY
  net_cost_usd DESC
LIMIT 50;
```

### Query 4: GKE Cost Allocation per Kubernetes Namespace & Cluster Idle Overhead

```sql
SELECT
  (SELECT l.value FROM UNNEST(labels) l WHERE l.key = 'goog-k8s-cluster-name') AS cluster_name,
  COALESCE(
    (SELECT l.value FROM UNNEST(labels) l WHERE l.key = 'k8s-namespace'),
    'cluster-control-plane-or-untracked'
  ) AS k8s_namespace,
  COALESCE(
    (SELECT l.value FROM UNNEST(labels) l WHERE l.key = 'app'),
    'unlabeled-workload'
  ) AS app_label,
  ROUND(SUM(cost) + SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)), 2) AS net_cost_usd
FROM
  `prj-finops-billing-prod.billing_export.gcp_billing_export_resource_v1_01ABCD_23EF45_6789GH`
WHERE
  invoice.month = FORMAT_DATE('%Y%m', CURRENT_DATE())
  AND EXISTS (SELECT 1 FROM UNNEST(labels) l WHERE l.key = 'goog-k8s-cluster-name')
GROUP BY
  1, 2, 3
ORDER BY
  cluster_name, net_cost_usd DESC;
```

### Query 5: Shared VPC & Cloud NAT Proportional Chargeback Allocation

```sql
WITH direct_compute_egress AS (
  -- Calculate each service project's share of total workload spend
  SELECT
    project.id AS service_project,
    COALESCE(
      (SELECT t.value FROM UNNEST(tags) t WHERE t.key = 'cost_center'),
      (SELECT pl.value FROM UNNEST(project.labels) pl WHERE pl.key = 'cost_center'),
      'shared-platform'
    ) AS cost_center,
    SUM(cost) + SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)) AS direct_net_cost
  FROM
    `prj-finops-billing-prod.billing_export.gcp_billing_export_resource_v1_01ABCD_23EF45_6789GH`
  WHERE
    invoice.month = FORMAT_DATE('%Y%m', CURRENT_DATE())
    AND project.id != 'prj-shared-vpc-host-prod'
  GROUP BY
    1, 2
),
shared_network_pool AS (
  -- Total monthly net cost of the Shared VPC Host Project (NAT, Interconnect, VPN, DNS)
  SELECT
    SUM(cost) + SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)) AS total_shared_net_cost
  FROM
    `prj-finops-billing-prod.billing_export.gcp_billing_export_resource_v1_01ABCD_23EF45_6789GH`
  WHERE
    invoice.month = FORMAT_DATE('%Y%m', CURRENT_DATE())
    AND project.id = 'prj-shared-vpc-host-prod'
),
totals AS (
  SELECT SUM(direct_net_cost) AS all_direct_cost FROM direct_compute_egress
)
SELECT
  d.cost_center,
  ROUND(SUM(d.direct_net_cost), 2) AS direct_spend_usd,
  ROUND(SAFE_DIVIDE(SUM(d.direct_net_cost), t.all_direct_cost) * 100, 2) AS allocation_pct,
  ROUND(SAFE_DIVIDE(SUM(d.direct_net_cost), t.all_direct_cost) * s.total_shared_net_cost, 2) AS allocated_shared_vpc_usd,
  ROUND(
    SUM(d.direct_net_cost) + (SAFE_DIVIDE(SUM(d.direct_net_cost), t.all_direct_cost) * s.total_shared_net_cost),
    2
  ) AS total_chargeback_usd
FROM
  direct_compute_egress d
CROSS JOIN
  shared_network_pool s
CROSS JOIN
  totals t
GROUP BY
  d.cost_center, t.all_direct_cost, s.total_shared_net_cost
ORDER BY
  total_chargeback_usd DESC;
```

---

## 6. Governance with Terraform & Visualization in Looker Studio / FinOps Hub

### Terraform: Inherited Resource Manager Tags for Tamper-Proof Chargeback

```hcl
resource "google_tags_tag_key" "cost_center" {
  parent      = "organizations/${var.org_id}"
  short_name  = "cost_center"
  description = "Mandatory Finance Cost Center for Chargeback"
}

resource "google_tags_tag_value" "cc_payments" {
  parent      = google_tags_tag_key.cost_center.id
  short_name  = "cc-4010-payments"
  description = "Global Payments Engineering Business Unit"
}

# Bind tag at Folder level -> automatically inherited by every child Project & Resource!
resource "google_tags_tag_binding" "payments_folder_binding" {
  parent    = "//cloudresourcemanager.googleapis.com/folders/${var.payments_folder_id}"
  tag_value = google_tags_tag_value.cc_payments.id
}
```

### Visualization Options
1. **GCP FinOps Hub** (*Console → Billing → FinOps Hub*): Native out-of-the-box executive cockpit displaying FinOps Score, CUD utilization/coverage, active waste recommendations, and month-over-month efficiency trends without writing SQL.
2. **Looker Studio (with BigQuery BI Engine)**: Connect Google's official **Cloud Billing Looker Studio Template** directly to materialized views over `gcp_billing_export_resource_v1_*` to deliver real-time unit-economics dashboards, department chargeback scorecards, and GKE namespace breakdowns to engineering leads.

---

## Key Takeaways

1. **Use Tags for Governance, Labels for Granularity**: Bind **Resource Manager Tags** at the Folder/Project level for tamper-proof inherited `cost_center` and `env` chargeback; use **Labels** on resources and K8s pods for `app` and `component` drill-downs.
2. **Always Include `credits[]` in Billing SQL**: `SUM(cost)` without `SUM(credits.amount)` overstates spend by omitting CUDs, SUDs, and negotiated enterprise discounts.
3. **Turn On GKE Cost Allocation**: Without `--enable-cost-allocation` and **Detailed Usage Cost Export**, shared GKE cluster spend cannot be attributed back to Kubernetes namespaces or product teams.
4. **Automate Unallocated Spend Audits**: Track unlabeled spend percentage as a core FinOps KPI (target `< 2%` unallocated spend across production).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - GCP Billing Architecture Accounts Billing Projects Exports](./01-GCP-Billing-Architecture-Accounts-Billing-Projects-Exports.md) | [Index](../../../README.md) | [03 - Committed Use Discounts CUDs and Sustained Use Discounts SUDs →](./03-Committed-Use-Discounts-CUDs-and-Sustained-Use-Discounts-SUDs.md) |
