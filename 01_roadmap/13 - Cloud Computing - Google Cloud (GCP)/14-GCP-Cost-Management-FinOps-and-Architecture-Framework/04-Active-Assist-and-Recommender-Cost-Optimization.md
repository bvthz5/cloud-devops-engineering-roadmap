# Active Assist and Recommender Cost Optimization

Rate optimization (CUDs/Spot) lowers *what you pay per unit*, while usage optimization lowers *how many units you consume*. Manually hunting down orphaned Persistent Disks, overprovisioned Cloud SQL instances, idle static IPs, and oversized Compute Engine VMs across hundreds of GCP projects does not scale. **Active Assist** — powered under the hood by the **Cloud Recommender API** and surfaced visually in **GCP FinOps Hub** — continuously analyzes your cloud telemetry using Google ML heuristics to pinpoint concrete cost, security, reliability, and sustainability optimizations.

---

## 1. Active Assist & Cloud Recommender Architecture

Active Assist operates as a three-stage closed-loop intelligence pipeline separating raw diagnostics (**Insights**) from actionable fixes (**Recommendations**) and programmatic workflows (**Actions**):

```
+------------------------------------------------------------------------------+
|                       GCP TELEMETRY & SIGNAL SOURCES                         |
|  Cloud Monitoring (Ops Agent CPU/RAM) | Cloud Billing | Cloud Asset Inv. |   |
|  Cloud Audit Logs | GKE Control Plane | VPC Flow Logs | BigQuery Jobs        |
+--------------------------------------+---------------------------------------+
                                       | Continuous ML Analysis (8–30 day windows)
                                       v
+------------------------------------------------------------------------------+
|                        CLOUD RECOMMENDER ENGINE                              |
|                                                                              |
|  [1. INSIGHTS]  (Diagnostic findings, e.g., "VM CPU < 4% & RAM < 12% for 8d")|
|        |                                                                     |
|        v                                                                     |
|  [2. RECOMMENDATIONS] (Actionable change + Priority P1-P4 + Impact USD/mo)   |
|        |  - Primary Impact: COST (-$412/mo)                                  |
|        |  - Secondary Impact: SUSTAINABILITY (-18 kg CO2e/mo)                |
+--------+-----------------------------------+---------------------------------+
         |                                   |
         v                                   v
+-----------------------------+     +------------------------------------------+
| GCP FINOPS HUB / CONSOLE UI |     | AUTOMATED ENTERPRISE FINOPS PIPELINE     |
| - Org-wide FinOps Score     |     | - Recommender BigQuery Export (Daily)    |
| - 1-click Apply / Dismiss   |     | - Scheduled Query -> Jira / Slack Bot    |
| - CUD Utilization & Savings |     | - GitOps PR updating Terraform tfvars    |
+-----------------------------+     +------------------------------------------+
```

### Recommendation Lifecycle States
Every recommendation tracks an explicit state machine via API/CLI so engineering teams and automation scripts never duplicate work:
* `ACTIVE`: Newly generated optimization awaiting triage.
* `CLAIMED`: Assigned to an engineer or automated GitOps pipeline (prevents two teams from acting on the same resource).
* `SUCCEEDED`: Action applied (either automatically detected by GCP or marked explicitly via API).
* `DISMISSED`: Intentionally rejected (e.g., an active-passive DR standby VM that is *supposed* to stay idle until failover — dismissing prevents alert fatigue!).

---

## 2. High-Impact Cost Recommenders Catalog

Knowing the exact **Recommender IDs** is essential for automating `gcloud recommender` queries, BigQuery filters, and IAM scoping.

| Recommender | Exact Recommender ID | Observation Window & Signal | Typical Savings & Action |
| :--- | :--- | :--- | :--- |
| **Idle VM** | `google.compute.instance.IdleResourceRecommender` | 14 days of near-zero CPU, network I/O, and disk I/O | Stop or snapshot & delete abandoned dev/staging VMs (100% savings) |
| **VM Right-Sizing** | `google.compute.instance.MachineTypeRecommender` | **8 days** of Cloud Monitoring CPU + **Ops Agent RAM** telemetry | Downsize `n2-standard-16` → `n2-custom-6-24576` (30–60% savings) |
| **Idle Persistent Disk** | `google.compute.disk.IdleResourceRecommender` | Unattached disks OR attached disks with zero read/write IOPS for 14+ days | Take incremental snapshot (`$0.026/GB`) & delete unattached SSD (`$0.17/GB`) |
| **Idle Static External IP** | `google.compute.address.IdleResourceRecommender` | Reserved external IPv4 addresses not attached to any running VM/LB/NAT | Release orphaned static IPs (GCP charges ~$7.30/mo per unused IPv4!) |
| **Cloud SQL Idle** | `google.cloudsql.instance.IdleRecommender` | 14+ days with zero active SQL connections & negligible CPU | Stop or export-to-GCS & delete forgotten staging databases |
| **Cloud SQL Overprovisioned** | `google.cloudsql.instance.OverprovisionedRecommender` | 30 days of peak CPU/RAM utilization well below provisioned tier | Reduce vCPU/RAM tier during maintenance window (25–50% savings) |
| **GKE Cost Optimization & VPA** | `google.container.DiagnosisRecommender` & GKE VPA Insights | Container CPU/memory requests vs. p95 actual usage over 7–30 days | Right-size Deployment `requests`/`limits`, enable GKE Autopilot or Nap/VPA |
| **Unattended Project** | `google.resourcemanager.projectUtilization.Recommender` | 30+ days of zero API activity, console logins, or meaningful traffic | Reclaim/shut down zombie hackathon & departed-employee projects |
| **CUD Purchase** | `google.compute.commitment.UsageCommitmentRecommender` (and Spend-Based CUD Recommender) | 30 days of stable on-demand compute/SQL/BigQuery spend history | Exact vCPU/RAM or $/hr Flexible CUD size & projected 1-yr/3-yr ROI |
| **BigQuery Partition/Cluster & Slots** | `google.bigquery.table.PartitionClusterRecommender` & `google.bigquery.capacityCommitments.Recommender` | Repeated full-table scan patterns & slot utilization bursts | Add `PARTITION BY` / `CLUSTER BY` (up to 90% query cost cut) or BigQuery Editions slots |

### CRITICAL Operational Trap: VM Right-Sizing Needs the Cloud Monitoring Ops Agent!
By default, Google's hypervisor can observe **CPU utilization**, **network throughput**, and **disk I/O**, *but it cannot inspect guest OS memory consumption* (the hypervisor only sees allocated pages, not OS page cache vs. active application heap).
* **Without Ops Agent**: The `MachineTypeRecommender` generates **CPU-only** recommendations, which can dangerously recommend downsizing a memory-heavy Redis/JVM VM and triggering Linux OOM-kills!
* **With Ops Agent Installed** (`google-cloud-ops-agent` writing `agent.googleapis.com/memory/percent_used`): Recommender factors in **both p99 CPU and p99 Memory utilization** across the last 8 days, producing safe, production-ready Custom Machine Type recommendations.

### Bonus Active Assist Pillars Beyond Cost
Active Assist also exposes Security & Reliability recommenders using the identical API:
* **IAM Policy Recommender (`google.iam.policy.Recommender`)**: Uses 90 days of Cloud Audit Logs to identify over-privileged principals (e.g., replacing `roles/editor` with minimal custom roles).
* **Firewall Insights**: Detects shadowed rules, overly permissive `0.0.0.0/0` allow rules, and unused firewall rules.
* **Carbon Footprint Telemetry**: Links gross electricity consumption and regional grid carbon intensity (`gCO2eq/kWh`) to every cost-saving recommendation, allowing ESG teams to track both dollars and metric tons of `CO2e` eliminated.

---

## 3. GCP FinOps Hub: Unified Command Center

**GCP FinOps Hub** (*Google Cloud Console → Billing → FinOps Hub*) aggregates Active Assist recommendations, CUD telemetry, and Billing trends across an entire Cloud Billing Account into a single executive FinOps pane:

1. **FinOps Score & Maturity Assessment**: Benchmarks your Billing Account across four pillars (Visibility & Allocation, Optimization & Efficiency, Automation, and Governance) and surfaces actionable next steps.
2. **Monthly Potential Savings Summary**: Separates **Waste Reduction** (idle VMs, disks, Cloud SQL, right-sizing) from **Rate Optimization** (recommended Flexible & Resource-Based CUDs) so FinOps leads can assign waste to engineering teams and rate purchases to Finance.
3. **CUD Utilization & Coverage Gauges**: Displays real-time percentage of purchased commitments actually consumed (Utilization) vs. total eligible spend covered (Coverage), flagging expiring commitments 30–60 days ahead.
4. **Top Saving Projects & Recommendations**: Ranked drill-down directly into the highest-dollar projects with one-click navigation or Terraform/gcloud remediation snippets.

---

## 4. Exporting Recommendations to BigQuery for Org-Wide Governance

Viewing recommendations project-by-project in the Console fails when an enterprise operates 200+ projects. Enable **Recommender BigQuery Export** at the Organization level to land a daily snapshot of *all* Insights and Recommendations across every folder and project into a single BigQuery table (`recommendations_export`).

### Architecture: Automated FinOps Ticket Bot
1. Configure daily **BigQuery Data Transfer Service** export for Cloud Recommender (`Organization → FinOps BigQuery Dataset`).
2. Join `recommendations_export` with `gcp_billing_export_resource_v1_*` (or Cloud Asset Inventory) on `project_id` to enrich every recommendation with the owning `team`, `cost_center`, and `owner` tags.
3. Run a scheduled BigQuery query filtering `state = 'ACTIVE' AND primary_impact.cost_projection.cost.units <= -50` (savings ≥ $50/month) and push weekly digests to each team's Slack channel or auto-open a Jira ticket!

### Example BigQuery SQL: Org-Wide Top Cost Recommendations by Team

```sql
SELECT
  cloud_entity_id AS project_id,
  recommender,
  recommender_subtype,
  priority,
  description,
  ROUND(
    ABS(
      CAST(primary_impact.cost_projection.cost.units AS FLOAT64) +
      IFNULL(primary_impact.cost_projection.cost.nanos, 0) / 1e9
    ),
    2
  ) AS estimated_monthly_savings_usd
FROM
  `prj-finops-billing-prod.recommender_export.recommendations_export`
WHERE
  _PARTITIONDATE = DATE_SUB(CURRENT_DATE(), INTERVAL 1 DAY)
  AND state = 'ACTIVE'
  AND primary_impact.category = 'COST'
ORDER BY
  estimated_monthly_savings_usd DESC
LIMIT 50;
```

---

## 5. CLI (`gcloud recommender`) & Terraform IAM Configuration

### Operational `gcloud recommender` Commands

```bash
# 1. List all VM Right-Sizing recommendations in a zone
gcloud recommender recommendations list \
  --project=prj-checkout-prod-01 \
  --location=us-central1-a \
  --recommender=google.compute.instance.MachineTypeRecommender \
  --format="table(name.basename(), priority, description, primaryImpact.costProjection.cost.units)"

# 2. List Idle Persistent Disks across a zone
gcloud recommender recommendations list \
  --project=prj-checkout-prod-01 \
  --location=us-central1-a \
  --recommender=google.compute.disk.IdleResourceRecommender

# 3. Inspect full JSON payload (exact current vs. recommended machine type & ops)
gcloud recommender recommendations describe RECOMMENDATION_ID \
  --project=prj-checkout-prod-01 \
  --location=us-central1-a \
  --recommender=google.compute.instance.MachineTypeRecommender \
  --format=json

# 4. Dismiss an intentional DR standby VM recommendation (requires etag)
gcloud recommender recommendations mark-dismissed RECOMMENDATION_ID \
  --project=prj-checkout-prod-01 \
  --location=us-central1-a \
  --recommender=google.compute.instance.IdleResourceRecommender \
  --etag="ETAG_VALUE" \
  --state-metadata="reason=warm-dr-standby-required-for-rto"

# 5. Claim a recommendation when opening an IaC PR
gcloud recommender recommendations mark-claimed RECOMMENDATION_ID \
  --project=prj-checkout-prod-01 \
  --location=us-central1-a \
  --recommender=google.compute.instance.MachineTypeRecommender \
  --etag="ETAG_VALUE" \
  --state-metadata="jira=FINOPS-412,pr=github.com/org/infra/pull/88"
```

### Terraform HCL: Organization-Level Recommender Viewer & BigQuery Exporter IAM

```hcl
# Grant FinOps Analysts read-only access to all Recommenders across the Organization
resource "google_organization_iam_member" "finops_recommender_viewer" {
  org_id = var.org_id
  role   = "roles/recommender.viewer"
  member = "group:gcp-finops-analysts@example.com"
}

# Grant automated FinOps audit service account permission to export recommendations
resource "google_organization_iam_member" "finops_recommender_exporter" {
  org_id = var.org_id
  role   = "roles/recommender.exporter"
  member = "serviceAccount:sa-finops-recommender@prj-finops-billing-prod.iam.gserviceaccount.com"
}

# Enable Recommender API on the FinOps hub project
resource "google_project_service" "recommender_api" {
  project            = var.finops_project_id
  service            = "recommender.googleapis.com"
  disable_on_destroy = false
}
```

> **IaC Anti-Pattern Warning**: If your infrastructure is managed via **Terraform**, NEVER click the Console **"Apply Recommendation"** button directly on production VMs or Cloud SQL instances! Clicking Apply mutates live infrastructure out-of-band, creating immediate Terraform state drift — your next CI/CD `terraform apply` will silently revert the VM right back to the oversized machine type. Instead, translate Active Assist recommendations into **GitOps Terraform Pull Requests**.

---

## Key Takeaways

1. **Install the Cloud Monitoring Ops Agent Everywhere**: Without guest memory metrics from the Ops Agent, Compute Engine Right-Sizing recommendations rely exclusively on CPU and risk under-sizing RAM.
2. **Use FinOps Hub + BigQuery Recommender Export Together**: Use FinOps Hub for quick Billing Account triage and BigQuery Export for Org-wide SQL joins with `team`/`cost_center` tags and automated Jira/Slack ticketing.
3. **Respect IaC Workflows**: Treat Active Assist as an advisory signal — feed recommendations into Terraform PRs rather than mutating production resources via Console 1-click Apply.
4. **Actively Dismiss Intentional Standby Resources**: Mark DR standby VMs or seasonal capacity as `DISMISSED` with metadata so FinOps waste KPIs stay clean and trustworthy.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - Committed Use Discounts CUDs and Sustained Use Discounts SUDs](./03-Committed-Use-Discounts-CUDs-and-Sustained-Use-Discounts-SUDs.md) | [Index](../../../README.md) | [05 - Google Cloud Architecture Framework 5 Pillars →](./05-Google-Cloud-Architecture-Framework-5-Pillars.md) |
