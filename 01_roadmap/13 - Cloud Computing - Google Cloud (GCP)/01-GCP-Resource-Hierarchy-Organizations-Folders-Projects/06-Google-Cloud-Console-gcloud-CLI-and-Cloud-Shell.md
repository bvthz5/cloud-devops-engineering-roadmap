# 06 - Google Cloud Console, `gcloud` CLI & Cloud Shell

Engineers interact with Google Cloud APIs (`*.googleapis.com`) through three primary control-plane interfaces: the **Google Cloud Console** (web UI), the **`gcloud` CLI** (local automation and CI/CD SDK), and **Cloud Shell** (browser-hosted ephemeral admin VM with persistent `$HOME` storage). Mastering all three—including `gcloud` named configurations, Application Default Credentials (ADC), and Cloud Shell Editor—is essential for day-to-day GCP operations.

---

## 1. Control Plane Access Architecture

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                       GCP MANAGEMENT INTERFACES & API FLOW                             │
│                                                                                        │
│  ┌──────────────────────┐   ┌──────────────────────────┐   ┌────────────────────────┐  │
│  │ Google Cloud Console │   │ Local Workstation        │   │ Google Cloud Shell     │  │
│  │ console.cloud.google │   │ • gcloud CLI (SDK)       │   │ • Ephemeral e2-small VM│  │
│  │ • Global Search (/)  │   │ • Terraform / Python SDK │   │ • 5 GB Persistent $HOME│  │
│  │ • Equivalent REST &  │   │ • Named Configurations   │   │ • Pre-installed: gcloud│  │
│  │   gcloud code export │   │ • ADC + Impersonation    │   │   kubectl, tf, docker  │  │
│  └──────────┬───────────┘   └────────────┬─────────────┘   └───────────┬────────────┘  │
│             │                            │                             │               │
│             └────────────────────────────┼─────────────────────────────┘               │
│                                          │ HTTPS + OAuth 2.0 Bearer Token              │
│                                          ▼                                             │
│                        ┌──────────────────────────────────────┐                        │
│                        │   Google Cloud API Gateway (*.google │                        │
│                        │   apis.com) -> IAM Policy Check ->   │                        │
│                        │   Org Policy Check -> Audit Logging  │                        │
│                        └──────────────────────────────────────┘                        │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Google Cloud Console Power Features

Beyond basic clicking, senior GCP engineers rely on four high-leverage Console capabilities:
1. **Equivalent Command Line & REST Button**: On nearly every resource creation screen (GCE VM, GKE Cluster, Cloud SQL, Firewall Rule), click **`EQUIVALENT CODE`** at the bottom to generate the exact `gcloud` command, REST JSON payload, or Terraform HCL—perfect for learning exact API flags.
2. **Global Search Bar (`/`)**: Instantly jump to any resource by name, IP address, Project ID, IAM permission, or service page without clicking through menus.
3. **Cloud Asset Inventory Search**: Search across *every* project in an entire Organization (e.g., find every VM with a public IP or every bucket missing uniform access).
4. **Operations & Activity Notifications Bell**: Inspect long-running asynchronous operations (LROs), API errors, and quota rejections with direct links to Cloud Logging.

---

## 3. `gcloud` CLI Architecture & Release Tracks

The **Google Cloud CLI (`gcloud`)** is organized hierarchically by `gcloud [RELEASE_TRACK] GROUP SUBGROUP COMMAND --flags`:

| Release Track | Stability & SLA | Example |
| :--- | :--- | :--- |
| **GA (Default)** | Production-ready, backwards-compatible, full SLA | `gcloud compute instances list` |
| **`beta`** | Feature-complete preview; command flags rarely break | `gcloud beta billing budgets create` |
| **`alpha`** | Early preview; flags/behavior may change without notice | `gcloud alpha resource-manager liens create` |

### Two Separate Credential Stores: `gcloud auth login` vs. ADC!
This is one of the **top sources of confusion** for engineers new to GCP:

| Command | Who Consumes These Credentials? | File Location (Linux/macOS) |
| :--- | :--- | :--- |
| **`gcloud auth login`** | Exclusively the `gcloud`, `bq`, and `gcloud storage` CLIs. | `~/.config/gcloud/credentials.db` |
| **`gcloud auth application-default login`** | **Terraform, Python/Go/Node/Java Client Libraries, Ansible, Packer** via **Application Default Credentials (ADC)**. | `~/.config/gcloud/application_default_credentials.json` |

> **Golden Rule:** Running `gcloud auth login` alone will **NOT** authenticate Terraform or Python SDK scripts—you must also run `gcloud auth application-default login` (or better yet, use `--impersonate-service-account` so your local Terraform executes with least-privilege short-lived tokens!).

### Named Configurations (Zero-Mistake Multi-Environment Switching)
Never run `gcloud config set project ...` ad-hoc when jumping between `dev` and `prod`! Create isolated **named configurations**:
```bash
# Create separate configurations for dev and prod
gcloud config configurations create acme-dev
gcloud config set account engineer@acme-corp.com
gcloud config set project prj-d-checkout-api-1024
gcloud config set compute/region us-central1
gcloud config set compute/zone us-central1-a

gcloud config configurations create acme-prod
gcloud config set account engineer@acme-corp.com
gcloud config set project prj-p-checkout-api-8421
gcloud config set compute/region us-central1
gcloud config set auth/impersonate_service_account sa-prod-readonly@prj-p-checkout-api-8421.iam.gserviceaccount.com

# List all configurations and switch cleanly in 1 command
gcloud config configurations list
gcloud config configurations activate acme-dev

# Override for a single command safely using environment variable or flag
CLOUDSDK_ACTIVE_CONFIG_NAME=acme-prod gcloud compute instances list
```

### Powerful `--format` and `--filter` Output Processing
`gcloud` has a built-in query engine that replaces complex `jq` / `awk` pipelines:
```bash
# Tabular output with nested field projection
gcloud compute instances list \
  --filter="status=RUNNING AND zone:(us-central1-a us-central1-b)" \
  --format="table(name, zone.basename(), machineType.basename(), networkInterfaces[0].networkIP:label=INTERNAL_IP)"

# Extract raw values for shell scripting
VM_IPS=$(gcloud compute instances list --format="value(networkInterfaces[0].networkIP)")

# Print raw HTTP REST calls for deep API troubleshooting
gcloud projects describe prj-p-checkout-api-8421 --log-http
```

---

## 4. Google Cloud Shell & Cloud Shell Editor

**Cloud Shell** (`console.cloud.google.com/?cloudshell=true`) gives every GCP user a free, browser-accessible Debian Linux administration VM with automatic credential injection.

| Specification | Cloud Shell Detail |
| :--- | :--- |
| **Compute Environment** | Ephemeral Google-managed VM (`e2-small` / Boost Mode upgrades temporarily to higher vCPU/RAM). Terminated after ~20 minutes of inactivity. |
| **Persistent Storage** | **5 GB persistent disk** mounted at `$HOME` (retained across sessions; wiped only after 120 days of total inactivity). Anything installed outside `$HOME` (e.g., `/usr/local/bin`) disappears on restart! |
| **Pre-installed Tooling** | `gcloud`, `kubectl`, `helm`, `terraform`, `docker`, `git`, `python3`, `go`, `node`, `jq`, `bq`, `mysql`, `psql`. |
| **Cloud Shell Editor** | Full **Code OSS (VS Code)** IDE right in your browser with Cloud Code extension, Kubernetes cluster explorer, and Git integration. |
| **Web Preview** | Built-in HTTPS proxy previewing apps running on Cloud Shell ports `2000–65000` (default `8080`), authenticated strictly to your Google identity. |
| **Weekly Usage Quota** | Generous free weekly hour limit (50 hours/week); cannot be used for production hosting or crypto mining. |
| **Customizing Startup** | Place packages or aliases in `~/.customize_environment` (runs as root on every Cloud Shell boot) and `~/.bashrc`. |

---

## 5. Foundation Step-by-Step Local Workstation Setup

### Install & Initialize `gcloud` CLI
```bash
# macOS (Homebrew)
brew install --cask google-cloud-sdk

# Windows (PowerShell winget)
winget install Google.CloudSDK

# Debian / Ubuntu Linux
sudo apt-get update && sudo apt-get install -y apt-transport-https ca-certificates gnupg curl
curl https://packages.cloud.google.com/apt/doc/apt-key.gpg | sudo gpg --dearmor -o /usr/share/keyrings/cloud.google.gpg
echo "deb [signed-by=/usr/share/keyrings/cloud.google.gpg] https://packages.cloud.google.com/apt cloud-sdk main" | sudo tee /etc/apt/sources.list.d/google-cloud-sdk.list
sudo apt-get update && sudo apt-get install -y google-cloud-cli google-cloud-cli-gke-gcloud-auth-plugin

# Interactive first-time setup (browser OAuth + default project + region)
gcloud init

# Authenticate ADC for Terraform & SDKs (with quota project set explicitly)
gcloud auth application-default login
gcloud auth application-default set-quota-project prj-d-checkout-api-1024

# Verify installed components & active context
gcloud version
gcloud config list
```

### Terraform HCL Provider Block Using ADC (Zero JSON Keys!)
```hcl
terraform {
  required_version = ">= 1.7.0"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }
}

# Authenticates cleanly via local ADC or CI/CD Workload Identity Federation
# Notice: NO credentials = "key.json" anywhere!
provider "google" {
  project               = var.project_id
  region                = "us-central1"
  user_project_override = true
  billing_project       = var.project_id
}
```

---

## 6. Production Best Practices
- **Never store JSON keys inside Cloud Shell `$HOME`**: Cloud Shell is convenient, but persisting static service account keys in `$HOME` violates zero-trust—use `gcloud config set auth/impersonate_service_account` instead.
- **Set `user_project_override = true` in Terraform**: Prevents confusing `403 Quota Project` errors when calling APIs (like Cloud Identity, KMS, or Essential Contacts) using user ADC credentials.
- **Disable Cloud Shell for high-security restricted roles if required**: Organizations handling regulated data can restrict or disable Cloud Shell access via **Google Admin Console → Apps → Additional Google services → Google Cloud Platform → Cloud Shell settings** or VPC Service Controls.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - GCP Organization Policies Constraints and Inheritance](./05-GCP-Organization-Policies-Constraints-and-Inheritance.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
