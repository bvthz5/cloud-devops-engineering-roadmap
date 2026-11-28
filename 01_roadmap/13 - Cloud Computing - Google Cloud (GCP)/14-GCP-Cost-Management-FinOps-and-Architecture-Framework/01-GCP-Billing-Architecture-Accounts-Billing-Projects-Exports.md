# GCP Billing Architecture: Accounts, Billing Projects & Exports

Financial governance on Google Cloud Platform (GCP) begins with how you structure payment entities, Cloud Billing accounts, IAM separation of duties, programmatic budget alerts, and raw billing data exports. Unlike AWS (where billing rolls up through AWS Organizations linked accounts) or Azure (Enterprise Agreements and Subscriptions), GCP decouples its **Resource Hierarchy** (Organization → Folders → Projects) from its **Financial Hierarchy** (Google Payments Profile → Cloud Billing Account → Projects). Mastering this separation is foundational to enterprise FinOps.

---

## 1. GCP Cloud Billing Hierarchy

Every billable resource in Google Cloud lives inside a **GCP Project**, and every active billable project must be linked to exactly **one** **Cloud Billing Account** at any given time (a strict `1:1` linkage from project to billing account, while a single billing account can pay for hundreds or thousands of projects).

```
+------------------------------------------------------------------------------+
|                         GOOGLE PAYMENTS PROFILE                              |
|  (Legal entity, tax ID/VAT, currency, bank account/credit card/invoice info) |
+--------------------------------------+---------------------------------------+
                                       | 1:N
                                       v
+------------------------------------------------------------------------------+
|                       CLOUD BILLING ACCOUNT (Primary)                        |
|  Billing Account ID: 01ABCD-23EF45-6789GH                                    |
|  Type: Self-Serve (Online) OR Invoiced (Offline / Enterprise Agreement)      |
+--------------------+-------------------------------------+-------------------+
                     |                                     |
        Direct Link  |                                     | Reseller / Partner
                     v                                     v
      +-----------------------------+      +-----------------------------------+
      |   Linked GCP Projects (1:N) |      |   Billing Subaccount (Reseller)   |
      |   - prod-payments-01        |      |   - Managed by GCP Channel Partner|
      |   - shared-vpc-host-prod    |      |   - Custom repricing / chargeback |
      |   - finops-analytics-hub    |      +-----------------+-----------------+
      +-----------------------------+                        |
                                                             v
                                             +-------------------------------+
                                             | Customer Linked Projects (1:N)|
                                             | - client-a-prod               |
                                             | - client-a-staging            |
                                             +-------------------------------+
```

### Billing Account Types: Self-Serve vs. Invoiced

| Dimension | Self-Serve (Online) Account | Invoiced (Offline / Enterprise) Account |
| :--- | :--- | :--- |
| **Payment Instrument** | Credit card, debit card, or ACH direct debit | Monthly invoice paid via wire transfer, check, or ACH |
| **Payment Terms** | Automated threshold charging or monthly auto-charge | Net-30 / Net-45 / Net-60 negotiated enterprise terms |
| **Contract & Discounts** | Standard list pricing + CUDs/SUDs | Enterprise Agreement / Private Pricing / Committed Spend Contract |
| **Eligibility** | Anyone with a valid payment method | Registered business meeting Google minimum spend (~$2,500+/mo or via partner) |
| **Subaccounts** | Not supported | Supported (primarily for Resellers / Multi-subsidiary chargeback) |
| **Best Fit** | Startups, labs, personal sandboxes | Mid-market & enterprise production estates |

### Reseller Subaccounts & Internal Chargeback Subaccounts
* **Channel Reseller Subaccounts**: Authorized Google Cloud Partners operate a master Invoiced Cloud Billing Account and provision isolated **Subaccounts** for each end customer. Subaccounts inherit contract structure from the parent while isolating invoices, budgets, IAM, and BigQuery exports.
* **Multi-Subsidiary Enterprises**: Large conglomerates with distinct legal entities often maintain multiple Cloud Billing Accounts tied to separate **Google Payments Profiles** (for regional currency/VAT compliance) while keeping all projects under a single GCP Organization for unified Security and Shared VPC governance.

### Project Linkage Rules: Zero-Spend Projects vs. Unlinking
* **Strict 1:1 Project-to-Billing-Account Rule**: A GCP Project cannot split costs across two billing accounts. You can move a project from Billing Account A to Billing Account B seamlessly; charges accrue to Account A up to the minute of switchover and to Account B thereafter.
* **Zero-Spend Projects (Always Free / IAM-only)**: Projects using only free-tier services (e.g., an empty folder placeholder or an IAM/WIF utility project) do not strictly require an active billing account, though enabling most APIs (`compute.googleapis.com`, `bigquery.googleapis.com`, `run.googleapis.com`) enforces billing linkage.
* **CRITICAL WARNING — Unlinking Billing from a Project**: Unlinking a Cloud Billing Account from an active project **immediately disables all billable APIs and begins shutting down running resources** (Compute Engine VMs are stopped, GKE clusters fail health checks, Cloud SQL stops, GCS buckets become inaccessible, and resources may be permanently deleted after a grace window). Never unlink billing as a casual cost-saving toggle on production workloads!

---

## 2. IAM Separation of Duties for Cloud Billing

Cloud Billing IAM roles are intentionally separated from Organization/Project infrastructure roles (`roles/owner` or `roles/editor` on a project **cannot** view or modify the Cloud Billing Account). This prevents engineering teams from modifying payment methods or hiding spend, and prevents Finance from accidentally deleting production VMs.

| IAM Role | Scope | Core Capabilities | Recommended Persona |
| :--- | :--- | :--- | :--- |
| `roles/billing.admin` | Organization / Billing Account | Full control over billing accounts: manage users, link/unlink projects, view/export billing data, manage budgets & CUDs | Finance Controller, Cloud FinOps Lead (Break-glass / Tightly audited) |
| `roles/billing.creator` | Organization | Create new self-serve Cloud Billing Accounts under the Organization | Executive Finance Sponsor only (revoke from developers!) |
| `roles/billing.user` | Billing Account | Link projects to this billing account (requires `resourcemanager.projects.createBillingAssignment` on the project) | Platform Engineering / Terraform Project Factory SA |
| `roles/billing.projectManager` | Project / Folder / Org | Link or unlink a project's billing account from the project side (paired with `roles/billing.user` on the billing account) | Automated Project Factory Service Account |
| `roles/billing.costsManager` | Billing Account | View cost/usage reports, create/manage Budgets & Alerts, configure BigQuery Exports — **cannot** change payment methods or manage billing IAM | FinOps Analysts, Engineering Managers |
| `roles/billing.viewer` | Billing Account | Read-only access to cost reports, invoices, transactions, and budgets | Auditors, Product Owners, Chargeback Consumers |

> **Best Practice — Principle of Least Privilege**: Grant your Terraform Project Factory service account `roles/billing.user` (not `roles/billing.admin`) on the Billing Account and `roles/billing.projectManager` on the Workload Folder. Grant FinOps engineers `roles/billing.costsManager` so they can manage budgets and BigQuery exports without holding payment-instrument modification rights.

---

## 3. Budgets & Programmatic Alerts

A **Cloud Billing Budget** monitors spend at the Billing Account, Project, Subaccount, Service, Folder, or Label/Tag scope and emits threshold notifications.

### Critical Operational Reality: Budgets Do NOT Cap Spend
Unlike prepaid mobile plans, **GCP Budgets are strictly asynchronous alerting mechanisms**. Reaching 100% of a budget **never** automatically stops VMs, blocks API calls, or disables billing. Furthermore, billing ingestion carries natural reporting latency (typically minutes to several hours, and up to 24 hours for certain services and cross-day credit adjustments).

### Actual Spend vs. Forecasted Spend Thresholds
* **Actual Spend (`CURRENT_SPEND`)**: Fires when cumulative invoiced usage in the calendar period (monthly, quarterly, yearly, or custom range) crosses thresholds (e.g., 50%, 80%, 100%, 120%).
* **Forecasted Spend (`FORECASTED_SPEND`)**: Uses Google's linear/seasonal spend projection model to alert early (e.g., on Day 6 of the month, GCP projects you will hit 100% of monthly budget by Day 24), giving FinOps teams weeks to react instead of discovering an overrun on Day 30.
* **Credit Treatment**: Always specify whether the budget evaluates **net cost after credits** (`INCLUDE_ALL_CREDITS` — matches your invoice after CUDs/SUDs/promos) or **gross list cost** (`EXCLUDE_ALL_CREDITS`).

### Programmatic Cost Control Architecture (Pub/Sub → Cloud Run)

```
+----------------------+      JSON Payload      +------------------------+
|  Cloud Billing       | ---------------------> |  Cloud Pub/Sub Topic   |
|  Budget Alert        |  (Every ~20-60 mins    |  (billing-alerts)      |
|  (50%, 80%, 100%+)   |   with costAmount)     +-----------+------------+
+----------------------+                                    | Push Subscription
                                                            v
                                             +------------------------------+
                                             |  Cloud Run Service / Function|
                                             |  (finops-budget-responder)   |
                                             +-------+--------------+-------+
                                                     |              |
                  +----------------------------------+              +-------------------------------+
                  | Always (All Envs)                               | ONLY if env == "sandbox" AND  |
                  v                                                 | costAmount >= budgetAmount    |
     +----------------------------+                                 v
     | Slack / PagerDuty / Jira   |                   +--------------------------------+
     | FinOps Incident Alert      |                   | Cloud Billing API / Compute API|
     | (Cost, Delta, Owner Label) |                   | 1. Stop non-prod VMs / scale 0 |
     +----------------------------+                   | 2. OR unlink Sandbox billing   |
                                                      +--------------------------------+
```

> **Production Golden Rule**: **NEVER** attach an automated `projects.updateBillingInfo(billingAccountName="")` kill-switch to a **Production** or **Shared Services (Shared VPC Host)** project. Disabling billing on a Shared VPC Host project takes down networking for every attached service project simultaneously. Restrict automated billing unlinking strictly to disposable **Sandbox / Training** projects (verified against an explicit allowlist or folder ID), and for Production use **Slack/PagerDuty escalation + API Quotas + Autoscaler max-replica caps** instead.

---

## 4. Billing Data Exports to BigQuery

The Cloud Console Billing Reports UI is helpful for quick visual checks, but serious FinOps requires raw, SQL-queryable cost telemetry exported continuously to a centralized **FinOps BigQuery Dataset**.

### Comparison of GCP Billing Export Types

| Export Type | BigQuery Table Naming Pattern | Granularity | Primary Use Cases |
| :--- | :--- | :--- | :--- |
| **Standard Usage Cost** | `gcp_billing_export_v1_<BILLING_ID>` | Project, Service, SKU, Location, Project/Resource Labels | High-level executive dashboards, monthly invoice reconciliation |
| **Detailed Usage Cost** *(Recommended)* | `gcp_billing_export_resource_v1_<BILLING_ID>` | Everything in Standard **PLUS** `resource.name`, `resource.global_name`, VM Instance ID, Disk URI, **GKE Cluster/Namespace/Pod labels** | Engineering chargeback, GKE Cost Allocation, identifying the exact runaway VM or BigQuery job |
| **Pricing Export** | `cloud_pricing_export` | Complete SKU catalog with list price, contract/custom pricing, currency, tiers | Building rate-optimization models, calculating effective negotiated discounts & CUD ROI |
| **CUD Metadata / Cost Breakdown** | Included in `credits[]` + Dedicated CUD views | Commitment ID, credit type (`COMMITTED_USAGE_DISCOUNT`, `COMMITTED_USAGE_DISCOUNT_DOLLAR_BASE`) | Measuring CUD utilization, waste, and allocation across business units |

### Key Architectural Guidelines for Billing Exports
1. **Always Enable Detailed Usage Cost + Pricing Export**: Standard Usage Cost is a strict subset of Detailed Usage Cost. Enabling Detailed Usage Cost immediately avoids losing resource-level history (BigQuery Billing Exports are **not retroactive** — data only begins populating from the hour you enable the export!).
2. **Dedicated FinOps Project**: Place the destination BigQuery dataset (`finops_billing_export`) inside a dedicated, tightly governed project (`prj-finops-billing-prod`) with multi-region (`US` or `EU`) dataset placement and CMEK encryption if required by compliance.
3. **Partitioning & Cost**: GCP automatically partitions the exported tables by `_PARTITIONTIME` (day). Always include a `WHERE _PARTITIONTIME >= ...` or `invoice.month = 'YYYYMM'` filter in queries to minimize BigQuery scan costs.

---

## 5. Console UI, CLI (`gcloud billing`) & Terraform Implementation

### Step-by-Step: Enabling Detailed Billing Export in Console UI
1. Create a dedicated FinOps project (`prj-finops-billing-prod`) and enable the **BigQuery API** (`bigquery.googleapis.com`).
2. Create a BigQuery dataset named `billing_export` in your desired location (e.g., `US` or `EU`).
3. Navigate to **Google Cloud Console → Billing → Billing export** (select your target Cloud Billing Account).
4. Under **BigQuery export**, click **Edit settings** for **Detailed usage cost** (and **Pricing**).
5. Select project `prj-finops-billing-prod` and dataset `billing_export`, then click **Save**.
6. Wait 2–6 hours for GCP to auto-create `gcp_billing_export_resource_v1_<BILLING_ACCOUNT_ID>`.

### Operational `gcloud billing` CLI Commands

```bash
# 1. List all Cloud Billing Accounts you can view
gcloud billing accounts list

# 2. Inspect which projects are linked to a specific Billing Account
gcloud billing projects list --billing-account=01ABCD-23EF45-6789GH

# 3. Link a newly created project to a Billing Account
gcloud billing projects link prj-payments-prod-01 \
  --billing-account=01ABCD-23EF45-6789GH

# 4. Inspect current billing linkage of a specific project
gcloud billing projects describe prj-payments-prod-01

# 5. Create a monthly budget with Actual + Forecasted thresholds wired to Pub/Sub
gcloud billing budgets create \
  --billing-account=01ABCD-23EF45-6789GH \
  --display-name="Sandbox Monthly Hard Alert" \
  --budget-amount=500USD \
  --filter-projects="projects/123456789012" \
  --threshold-rule=percent=0.50,basis=current-spend \
  --threshold-rule=percent=0.80,basis=forecasted-spend \
  --threshold-rule=percent=1.00,basis=current-spend \
  --notifications-rule-pubsub-topic="projects/prj-finops-billing-prod/topics/billing-budget-alerts"
```

### Production Terraform HCL: Billing IAM & Programmatic Budget

```hcl
# Grant Terraform Project Factory SA least-privilege ability to link projects
resource "google_billing_account_iam_member" "project_factory_billing_user" {
  billing_account_id = var.billing_account_id
  role               = "roles/billing.user"
  member             = "serviceAccount:sa-project-factory@prj-bootstrap-automation.iam.gserviceaccount.com"
}

# Grant FinOps team ability to manage budgets and exports without payment rights
resource "google_billing_account_iam_member" "finops_costs_manager" {
  billing_account_id = var.billing_account_id
  role               = "roles/billing.costsManager"
  member             = "group:gcp-finops-analysts@example.com"
}

# Pub/Sub topic to receive real-time programmatic budget payloads
resource "google_pubsub_topic" "billing_alerts" {
  project = var.finops_project_id
  name    = "finops-billing-budget-alerts"
}

# Monthly Budget with Actual & Forecasted thresholds and Pub/Sub automation hook
resource "google_billing_budget" "sandbox_budget" {
  billing_account = var.billing_account_id
  display_name    = "Sandbox Environment Monthly Budget ($1,000)"

  budget_filter {
    projects               = ["projects/${var.sandbox_project_number}"]
    credit_types_treatment = "INCLUDE_ALL_CREDITS"
    calendar_period        = "MONTH"
  }

  amount {
    specified_amount {
      currency_code = "USD"
      units         = "1000"
    }
  }

  threshold_rules {
    threshold_percent = 0.50
    spend_basis       = "CURRENT_SPEND"
  }

  threshold_rules {
    threshold_percent = 0.85
    spend_basis       = "FORECASTED_SPEND"
  }

  threshold_rules {
    threshold_percent = 1.00
    spend_basis       = "CURRENT_SPEND"
  }

  all_updates_rule {
    pubsub_topic                     = google_pubsub_topic.billing_alerts.id
    schema_version                   = "1.0"
    disable_default_iam_recipients   = false
  }
}
```

---

## Key Takeaways

1. **Decoupled Hierarchies**: Projects belong to one GCP Organization/Folder for governance and exactly one Cloud Billing Account for payment.
2. **Enforce Separation of Duties**: Keep `roles/billing.admin` tightly restricted; delegate `roles/billing.costsManager` to FinOps and `roles/billing.user` to automated project vending pipelines.
3. **Never Treat Budgets as Spend Caps**: GCP Budgets only notify. Combine Budgets + Pub/Sub + Cloud Run for automated alerting (and sandbox-only remediation) alongside hard **Cloud Quotas** for true spend prevention.
4. **Enable Detailed Billing Export on Day 0**: Exports are not retroactive. Turn on **Detailed Usage Cost** and **Pricing Export** into a dedicated FinOps BigQuery project immediately upon provisioning a new Billing Account.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (13-Anthos-and-Google-Hybrid-Cloud-Management)](../13-Anthos-and-Google-Hybrid-Cloud-Management/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Resource Labels and Cost Allocation in BigQuery Billing Export →](./02-Resource-Labels-and-Cost-Allocation-in-BigQuery-Billing-Export.md) |
