# Google Cloud Deployment Manager: YAML Templates and Jinja2

> **Critical Deprecation Notice:** Google Cloud Deployment Manager was officially deprecated and reached **End of Support / Sunset on March 31, 2026**. Understanding its YAML/Jinja2/Python template architecture remains essential for **maintaining historical enterprise estates, interpreting legacy IaC repositories, and executing zero-downtime migrations to Terraform and Google Cloud Infrastructure Manager**.

---

## 1. Deployment Manager Architecture Overview

Google Cloud Deployment Manager was GCP's original server-side declarative provisioning engine. Unlike Terraform (which builds a client-side execution graph and stores state in a user-managed GCS bucket), Deployment Manager accepted a **Configuration YAML** plus optional **Jinja2 (`.jinja`) or Python (`.py`) templates**, expanded them server-side into raw GCP REST API calls, and tracked deployment manifests inside Google's managed service backend.

```
┌──────────────────────────────┐     ┌──────────────────────────────┐
│   Configuration (config.yaml)│────►│   Templates (.jinja / .py)   │
│   • imports:                 │     │   • Reusable parameterization│
│   • resources:               │     │   • Loops & conditionals     │
└──────────────┬───────────────┘     └──────────────┬───────────────┘
               │                                    │
               │        ┌───────────────────────────┘
               ▼        ▼
┌───────────────────────────────────────────────────────────────────┐
│  Optional Schema Validation (.jinja.schema / .py.schema)          │
│  • Validates required properties, data types, and defaults        │
└──────────────────────────────┬────────────────────────────────────┘
                               │ gcloud deployment-manager deployments create/update
                               ▼
┌───────────────────────────────────────────────────────────────────┐
│        Cloud Deployment Manager Server-Side Expansion Engine      │
│  1. Expands Jinja2/Python into flat YAML resource manifest        │
│  2. Resolves $(ref.<resource>.<property>) dependency DAG          │
│  3. Executes GCP REST API calls via Cloud APIs Service Agent      │
│     (<PROJECT_NUMBER>@cloudservices.gserviceaccount.com)          │
└──────────────────────────────┬────────────────────────────────────┘
                               ▼
┌───────────────────────────────────────────────────────────────────┐
│                Provisioned Google Cloud Resources                 │
└───────────────────────────────────────────────────────────────────┘
```

### Key Architectural Characteristics

- **Server-Side Identity (`@cloudservices.gserviceaccount.com`):** Historically, Deployment Manager executed API mutations using the **Google APIs Service Agent**, which received the broad `roles/editor` binding by default—one of the primary security drivers behind moving to Terraform + least-privilege custom Service Accounts.
- **Direct REST API Mapping:** Every resource `type:` mapped directly to a GCP REST API version (for example, `storage.v1.bucket`, `pubsub.v1.topic`, `sqladmin.v1beta4.instance`, `compute.v1.instance`).
- **No Native Multi-Cloud & Slow API Coverage:** New GCP services often lagged in Deployment Manager type providers while Terraform's `google` and `google-beta` providers received day-one support.

---

## 2. Core Building Blocks: Configuration, Templates, and Schemas

### 2.1 Configuration File (`config.yaml`)

The top-level YAML configuration defines `imports` (template files to upload alongside the config) and `resources` (instances of base GCP types or imported templates).

```yaml
# config.yaml — Top-level Deployment Manager configuration
imports:
  - path: templates/data-pipeline.jinja
    name: data-pipeline.jinja

resources:
  - name: analytics-ingest-pipeline
    type: data-pipeline.jinja
    properties:
      region: us-central1
      environment: prod
      retentionDays: 30
      topicName: telemetry-events
      bucketClass: STANDARD
```

### 2.2 Jinja2 Templates (`.jinja`) vs. Python Templates (`.py`)

Deployment Manager supported two templating languages:

| Feature | Jinja2 Templates (`.jinja`) | Python Templates (`.py`) |
| :--- | :--- | :--- |
| **Syntax** | YAML augmented with `{{ expr }}` and `{% block %}` | Standard Python `GenerateConfig(context)` returning a dict |
| **Built-in Context** | `env['project']`, `env['deployment']`, `env['name']`, `properties['key']` | `context.env['project']`, `context.properties['key']` |
| **Best Historical Fit** | Straightforward resource parameterization & loops | Complex string parsing, CIDR math, dynamic dict merging |
| **Debugging Complexity** | Sensitive to YAML indentation errors | Cleaner logic, easier unit testing locally |

#### Complete Working Jinja2 Template Example (`templates/data-pipeline.jinja`)

```jinja
{# templates/data-pipeline.jinja #}
{% set PROJECT = env["project"] %}
{% set DEPLOYMENT = env["deployment"] %}
{% set BUCKET_NAME = PROJECT ~ "-" ~ properties["environment"] ~ "-raw-landing" %}
{% set TOPIC_RESOURCE = env["name"] ~ "-topic" %}
{% set SUB_RESOURCE = env["name"] ~ "-subscription" %}

resources:
  # 1. Cloud Storage landing bucket with UBLA and lifecycle rule
  - name: {{ BUCKET_NAME }}
    type: storage.v1.bucket
    properties:
      location: {{ properties["region"] | upper }}
      storageClass: {{ properties["bucketClass"] }}
      iamConfiguration:
        uniformBucketLevelAccess:
          enabled: true
      lifecycle:
        rule:
          - action:
              type: Delete
            condition:
              age: {{ properties["retentionDays"] }}
      labels:
        environment: {{ properties["environment"] }}
        deployment: {{ DEPLOYMENT }}

  # 2. Pub/Sub Topic
  - name: {{ TOPIC_RESOURCE }}
    type: pubsub.v1.topic
    properties:
      topic: {{ properties["topicName"] }}-{{ properties["environment"] }}
      labels:
        environment: {{ properties["environment"] }}

  # 3. Pub/Sub Subscription referencing the Topic via $(ref...)
  - name: {{ SUB_RESOURCE }}
    type: pubsub.v1.subscription
    properties:
      subscription: {{ properties["topicName"] }}-{{ properties["environment"] }}-sub
      topic: $(ref.{{ TOPIC_RESOURCE }}.name)
      ackDeadlineSeconds: 60
      messageRetentionDuration: 604800s

outputs:
  - name: landingBucketSelfLink
    value: $(ref.{{ BUCKET_NAME }}.selfLink)
  - name: pubsubTopicId
    value: $(ref.{{ TOPIC_RESOURCE }}.name)
```

### 2.3 Schema Validation (`.jinja.schema`)

Placing a matching `.schema` file next to a template enforced JSON Schema validation **before** Deployment Manager called any GCP API:

```yaml
# templates/data-pipeline.jinja.schema
info:
  title: Analytics Ingest Pipeline Template
  description: Provisions a GCS landing bucket and Pub/Sub ingestion pair.

required:
  - region
  - environment
  - topicName

properties:
  region:
    type: string
    default: us-central1
  environment:
    type: string
    enum:
      - dev
      - staging
      - prod
  retentionDays:
    type: integer
    minimum: 1
    maximum: 3650
    default: 30
  topicName:
    type: string
    pattern: "^[a-z][a-z0-9-]{2,40}$"
  bucketClass:
    type: string
    enum:
      - STANDARD
      - NEARLINE
      - COLDLINE
    default: STANDARD
```

### 2.4 Implicit Dependencies with `$(ref.<resource>.<property>)`

Notice `topic: $(ref.{{ TOPIC_RESOURCE }}.name)` in the template above. The `$(ref.<RESOURCE_NAME>.<OUTPUT_FIELD>)` expression served two purposes simultaneously:

1. **Dynamic Value Substitution:** Injects runtime attributes generated by GCP (such as `selfLink`, `name`, `natIP`, or `email`) into downstream resources.
2. **Implicit DAG Ordering:** Forces Deployment Manager to finish creating the referenced resource before creating the dependent resource (and reverse the order on deletion). For dependencies without a shared attribute, templates used `metadata.dependsOn: [<resource-name>]`.

---

## 3. Lifecycle Operations and Deletion Policies

Understanding Deployment Manager's update/delete policies is **mission-critical during migration**, because deleting a Deployment Manager stack with the wrong delete policy can destroy production databases and buckets!

| Operation / Policy | Behavior | Migration Relevance |
| :--- | :--- | :--- |
| **`--preview`** | Server expands templates and computes planned actions without mutating live GCP resources (similar to `terraform plan`). | Validate legacy stack state before export. |
| **`--create-policy=ACQUIRE`** | Adopts an existing GCP resource into the deployment instead of failing with `409 Already Exists`. | Historical adoption flag. |
| **`--delete-policy=DELETE`** *(Default)* | **DESTRUCTIVE:** Permanently deletes underlying GCP resources when removed from config or when deployment is deleted. | **NEVER use when retiring a DM stack after Terraform import!** |
| **`--delete-policy=ABANDON`** | Removes the resource/deployment from Deployment Manager's manifest **while leaving the live GCP resource completely intact**. | **MANDATORY** final step after Terraform safely takes ownership. |

---

## 4. CRITICAL MODERNIZATION: Zero-Downtime Migration to Terraform & Infrastructure Manager

Because Cloud Deployment Manager reached sunset in March 2026, migrating legacy stacks to **Terraform** (and optionally executing them via **Google Cloud Infrastructure Manager**) without recreating live production infrastructure is a core GCP engineering workflow.

### Step-by-Step Zero-Downtime Migration Playbook

```
Step 1: Inventory legacy DM resources & lock manual edits
   │
Step 2: Export live GCP resources to HCL via `gcloud beta resource-config bulk-export`
   │
Step 3: Refactor exported HCL into clean, parameterized Terraform modules
   │
Step 4: Import existing resources into Terraform state (`import {}` blocks — zero recreation!)
   │
Step 5: Verify `terraform plan` shows: "No changes. Your infrastructure matches the configuration."
   │
Step 6: Decommission legacy DM deployment using `--delete-policy=ABANDON` (NEVER DELETE!)
   │
Step 7: (Optional) Hand off Terraform repo to Google Cloud Infrastructure Manager or Cloud Build CI/CD
```

### Step 1 & 2: Bulk Export Live GCP Resources to Terraform HCL

Google provides the **Config Connector-powered declarative export CLI** (`gcloud beta resource-config bulk-export`), which queries Cloud Asset Inventory (CAI) and emits valid Terraform HCL + import commands directly from your live project:

```bash
# Install the config-connector CLI component if not already present
gcloud components install config-connector

# Export all supported resources in a project directly into Terraform HCL
gcloud beta resource-config bulk-export \
  --project="acme-analytics-prod" \
  --resource-format=terraform \
  --path="./exported-tf"

# Export ONLY specific resource types (e.g., GCS buckets and Pub/Sub resources)
gcloud beta resource-config bulk-export \
  --project="acme-analytics-prod" \
  --resource-types="StorageBucket,PubSubTopic,PubSubSubscription" \
  --resource-format=terraform \
  --path="./exported-pipeline-tf"
```

### Step 3 & 4: Equivalent Production Terraform HCL + Declarative `import {}` Blocks

Instead of running fragile one-off `terraform import` commands on a developer laptop, use **Terraform 1.5+ declarative `import {}` blocks** so the import operation itself is peer-reviewed in Git and runs safely in CI/CD or Infrastructure Manager:

```hcl
# imports.tf — Declarative zero-downtime adoption of DM-created resources
import {
  to = google_storage_bucket.raw_landing
  id = "acme-analytics-prod-prod-raw-landing"
}

import {
  to = google_pubsub_topic.telemetry
  id = "projects/acme-analytics-prod/topics/telemetry-events-prod"
}

import {
  to = google_pubsub_subscription.telemetry_sub
  id = "projects/acme-analytics-prod/subscriptions/telemetry-events-prod-sub"
}
```

```hcl
# main.tf — Clean Terraform equivalent of templates/data-pipeline.jinja
resource "google_storage_bucket" "raw_landing" {
  name                        = "${var.project_id}-${var.environment}-raw-landing"
  location                    = upper(var.region)
  storage_class               = var.bucket_class
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  lifecycle_rule {
    action {
      type = "Delete"
    }
    condition {
      age = var.retention_days
    }
  }

  labels = {
    environment = var.environment
    managed_by  = "terraform"
  }
}

resource "google_pubsub_topic" "telemetry" {
  name = "${var.topic_name}-${var.environment}"

  labels = {
    environment = var.environment
    managed_by  = "terraform"
  }
}

resource "google_pubsub_subscription" "telemetry_sub" {
  name                       = "${var.topic_name}-${var.environment}-sub"
  topic                      = google_pubsub_topic.telemetry.id
  ack_deadline_seconds       = 60
  message_retention_duration = "604800s"
}
```

### Step 5 & 6: Verify Zero-Diff Plan, Apply Import, and ABANDON Legacy Stack

```bash
# 1. Initialize Terraform with GCS remote backend
terraform init

# 2. Plan MUST show: "Plan: 3 to import, 0 to add, 0 to change, 0 to destroy."
#    Inspect carefully for any force-replacement (`-/+`) diffs before proceeding!
terraform plan -out=migration.tfplan

# 3. Apply imports into remote GCS state (no live resource downtime)
terraform apply migration.tfplan

# 4. Run a second plan to verify complete state parity
terraform plan
# Expected: No changes. Your infrastructure matches the configuration.

# 5. Retire the legacy Deployment Manager record WITHOUT touching live GCP resources
gcloud deployment-manager deployments delete analytics-ingest-pipeline \
  --project="acme-analytics-prod" \
  --delete-policy=ABANDON \
  --quiet
```

> **Production Warning:** Never omit `--delete-policy=ABANDON` when cleaning up migrated Deployment Manager records. If a deployment record is deleted with the default `DELETE` policy, GCP immediately issues delete API calls against the same live buckets, databases, and networks that Terraform just imported.

---

## 5. Deployment Manager vs. Terraform HCL Concept Translation Table

| Deployment Manager Concept | Terraform / Infrastructure Manager Equivalent |
| :--- | :--- |
| `config.yaml` (`resources:` + `imports:`) | Root module (`main.tf`, `variables.tf`, `module "..." {}`) |
| `.jinja` / `.py` reusable template | Child Terraform Module (`modules/<name>/`) |
| `.jinja.schema` validation | `variable` `type`, `default`, and `validation { condition = ... }` blocks |
| `$(ref.res-name.selfLink)` | Direct attribute reference (`google_pubsub_topic.telemetry.id`) |
| `metadata.dependsOn` | Explicit `depends_on = [...]` meta-argument |
| `deployments create --preview` | `terraform plan` or `gcloud infra-manager previews create` |
| `--delete-policy=ABANDON` | `removed { from = ... lifecycle { destroy = false } }` (Terraform 1.7+) |
| `@cloudservices.gserviceaccount.com` | Dedicated least-privilege Terraform SA via Impersonation / WIF |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - Infrastructure as Code on GCP Overview and Tool Selection](./01-Infrastructure-as-Code-on-GCP-Overview-and-Tool-Selection.md) | [Index](../../../README.md) | [03 - Terraform Google Provider Best Practices and Module Design →](./03-Terraform-Google-Provider-Best-Practices-and-Module-Design.md) |
