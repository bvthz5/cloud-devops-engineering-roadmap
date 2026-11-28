# 10 - Hands-On Practice: Complete GCP Account Foundation, Hierarchy, Budgets, Liens & Org Policies

> **Demo Project Objective:** Build a production-grade GCP Foundation from scratch — covering Google Cloud Free Tier setup, Console navigation tour, Cloud Billing Budget protection, Cloud Shell & local `gcloud` named configurations, multi-folder Landing Zone setup (with fallback steps if running in a personal "No Organization" sandbox), Project creation with FinOps Labels, Resource Manager Deletion Liens, Organization Policy enforcement (with Dry-Run verification), and full Terraform IaC deployment + teardown.

---

## 1. Lab Architecture

```text
Organization: your-domain.com  (or Personal Sandbox if no Cloud Identity domain yet)
 ├── Cloud Billing Account (Budget Alert: USD 15/mo @ 50%, 80%, 100%)
 ├── Folder: fldr-lab-foundation
 │    ├── Org Policy [Dry-Run -> Enforced]: compute.skipDefaultNetworkCreation = TRUE
 │    ├── Org Policy [Enforced]: storage.uniformBucketLevelAccess = TRUE
 │    └── Project: prj-lab-foundation-<rand>
 │         ├── Labels: env=lab, owner=devops, cost-center=cc-001
 │         ├── Enabled APIs: compute, storage, logging, orgpolicy
 │         ├── Resource Manager Lien: resourcemanager.projects.delete (Deletion Lock)
 │         └── Verification: Test creating a GCS bucket + test deletion block!
```

---

## 2. Part 1: Complete GCP Account & Console Foundation Setup (UI Walkthrough)

### Step 1: Create Your Google Cloud Account (Free Trial — USD 300 Credit)
1. Visit **`https://cloud.google.com/free`** and click **Get started for free**.
2. Sign in with your Google Account or Cloud Identity corporate email.
3. Verify your identity and payment card (Google does **not** automatically charge your card when the 90-day / USD 300 trial credit expires unless you manually click **Upgrade** to a paid Cloud Billing Account).
4. Open **`https://console.cloud.google.com`**.

### Step 2: Set Up a Cloud Billing Budget Alert (Prevent Surprise Bills!)
1. Press `/` in the top Global Search Bar, type **`Budgets & alerts`**, and open **Billing → Budgets & alerts**.
2. Click **`+ CREATE BUDGET`**:
   - **Name:** `budget-gcp-roadmap-lab`
   - **Time range:** `Monthly`
   - **Projects:** `All projects`
   - **Amount:** `Specified amount` → **`15`** (USD).
3. Under **Actions → Set alert threshold rules**:
   - Threshold 1: `50%` of **Actual** spend
   - Threshold 2: `80%` of **Actual** spend
   - Threshold 3: `100%` of **Forecasted** spend
   - Check **Email alerts to billing admins and users** (and optionally connect a Pub/Sub topic for automated Slack notifications).
4. Click **Finish**.

### Step 3: Activate Cloud Shell & Inspect Your Hierarchy
1. Click the **`>_` (Activate Cloud Shell)** icon in the top-right Google Cloud Console toolbar.
2. Wait ~15 seconds for the ephemeral Debian VM + 5 GB `$HOME` disk to initialize.
3. Check whether you are operating inside a **GCP Organization** (Cloud Identity/Workspace) or a personal account:
   ```bash
   gcloud organizations list
   gcloud billing accounts list
   ```
   - If `gcloud organizations list` returns an `ID`, export it as `ORG_ID` and complete **all** steps including Folders and Organization Policies.
   - If empty (personal `@gmail.com` account), complete the **Project, Billing, Labels, APIs, Named Configurations, and Lien** steps (Folders and Org Policies require a verified domain in Cloud Identity Free).

---

## 3. Part 2: Local Workstation `gcloud` CLI & Named Configuration Setup

Run these commands locally or in Cloud Shell:

```bash
# 1. Authenticate gcloud CLI and Application Default Credentials (for Terraform)
gcloud auth login
gcloud auth application-default login

# 2. Discover your Billing Account ID
gcloud billing accounts list --format="table(name.basename():label=BILLING_ID, displayName, open)"

# 3. Export reusable lab variables
export BILLING_ID="<YOUR_BILLING_ACCOUNT_ID>"   # e.g., 01A2B3-C4D5E6-F7G8H9
export ORG_ID="<YOUR_ORG_ID_IF_PRESENT>"        # Leave blank if personal account
export RAND_SUFFIX=$(head -c 2 /dev/urandom | xxd -p)
export PROJECT_ID="prj-lab-found-${RAND_SUFFIX}"
echo "Target Project ID: $PROJECT_ID"
```

---

## 4. Part 3: End-to-End Hierarchy, Project, Lien & Org Policy Deployment (`gcloud`)

### Step 1: Create Folder (Organization Users Only)
```bash
if [ -n "$ORG_ID" ]; then
  gcloud resource-manager folders create \
    --display-name="fldr-lab-foundation" \
    --organization="$ORG_ID"

  export FOLDER_ID=$(gcloud resource-manager folders list \
    --organization="$ORG_ID" \
    --filter="displayName=fldr-lab-foundation" \
    --format="value(name.basename())")
  echo "Created Folder ID: $FOLDER_ID"
fi
```

### Step 2: Create a Labeled Project, Link Billing & Enable Core APIs
```bash
# Create Project (inside Folder if ORG_ID exists, else standalone)
if [ -n "$FOLDER_ID" ]; then
  gcloud projects create "$PROJECT_ID" \
    --name="GCP Foundation Lab" \
    --folder="$FOLDER_ID" \
    --labels="env=lab,owner=devops,cost-center=cc-001"
else
  gcloud projects create "$PROJECT_ID" \
    --name="GCP Foundation Lab" \
    --labels="env=lab,owner=devops,cost-center=cc-001"
fi

# Link Billing Account
gcloud billing projects link "$PROJECT_ID" --billing-account="$BILLING_ID"

# Create a dedicated Named Configuration so we never mix lab commands with other projects
gcloud config configurations create gcp-foundation-lab
gcloud config set project "$PROJECT_ID"
gcloud config set compute/region us-central1
gcloud config set compute/zone us-central1-a
gcloud auth application-default set-quota-project "$PROJECT_ID"

# Enable only the exact APIs needed (least surface area)
gcloud services enable \
  storage.googleapis.com \
  logging.googleapis.com \
  orgpolicy.googleapis.com \
  cloudresourcemanager.googleapis.com \
  --project="$PROJECT_ID"
```

### Step 3: Enforce Organization Policies on `fldr-lab-foundation` (Organization Users Only)
```bash
if [ -n "$FOLDER_ID" ]; then
  # 1. Enforce Uniform Bucket-Level Access on all new GCS buckets inside this folder
  cat << EOF > ubla-policy.yaml
name: folders/${FOLDER_ID}/policies/storage.uniformBucketLevelAccess
spec:
  rules:
    - enforce: true
EOF
  gcloud org-policies set-policy ubla-policy.yaml

  # 2. Enforce Public Access Prevention in DRY-RUN mode first to observe audit logs
  cat << EOF > pap-dryrun.yaml
name: folders/${FOLDER_ID}/policies/storage.publicAccessPrevention
dryRunSpec:
  rules:
    - enforce: true
EOF
  gcloud org-policies set-policy pap-dryrun.yaml

  # 3. Verify the effective policy inherited by our child project!
  gcloud org-policies describe constraints/storage.uniformBucketLevelAccess \
    --project="$PROJECT_ID" --effective
fi
```

### Step 4: Test Deletion Protection with a Resource Manager Lien
```bash
# 1. Attach a Deletion Protection Lien to our project
gcloud alpha resource-manager liens create \
  --project="$PROJECT_ID" \
  --restrictions="resourcemanager.projects.delete" \
  --reason="Lab Demo - Protecting critical project against accidental deletion" \
  --origin="foundation-lab"

# 2. Verify active liens
gcloud alpha resource-manager liens list --project="$PROJECT_ID"

# 3. Attempt to delete the project — MUST FAIL with FAILED_PRECONDITION!
gcloud projects delete "$PROJECT_ID" --quiet
# Expected Output:
# ERROR: (gcloud.projects.delete) FAILED_PRECONDITION: A lien to prevent deletion was placed on the project...
```

### Step 5: Inspect Ancestry & Effective Policies
```bash
# View full ancestor chain (Project -> Folder -> Organization)
gcloud projects get-ancestors "$PROJECT_ID"

# Verify labels and project number
gcloud projects describe "$PROJECT_ID" \
  --format="yaml(projectId, projectNumber, name, labels, lifecycleState)"
```

---

## 5. Part 4: Production Terraform Equivalent (`main.tf`)

```hcl
terraform {
  required_version = ">= 1.7.0"
  required_providers {
    google = { source = "hashicorp/google", version = "~> 6.0" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
  }
}

variable "org_id" { type = string }
variable "billing_account_id" { type = string }

resource "random_id" "suffix" { byte_length = 2 }

resource "google_folder" "lab" {
  display_name = "fldr-tf-foundation-lab"
  parent       = "organizations/${var.org_id}"
}

resource "google_org_policy_policy" "skip_default_vpc" {
  name   = "${google_folder.lab.name}/policies/compute.skipDefaultNetworkCreation"
  parent = google_folder.lab.name
  spec {
    rules { enforce = "TRUE" }
  }
}

resource "google_project" "lab_project" {
  name                = "TF Foundation Lab"
  project_id          = "prj-tf-found-${random_id.suffix.hex}"
  folder_id           = google_folder.lab.folder_id
  billing_account     = var.billing_account_id
  auto_create_network = false
  labels = {
    env         = "lab"
    managed-by  = "terraform"
    cost-center = "cc-001"
  }
  depends_on = [google_org_policy_policy.skip_default_vpc]
}

resource "google_resource_manager_lien" "lock" {
  parent       = "projects/${google_project.lab_project.number}"
  restrictions = ["resourcemanager.projects.delete"]
  origin       = "terraform-lab"
  reason       = "Protect lab project from accidental deletion"
}
```

---

## 6. Part 5: Mandatory Teardown & Cleanup (Zero Ongoing Cost)

```bash
# 1. Remove the Resource Manager Lien first (otherwise project deletion is blocked)
LIEN_NAME=$(gcloud alpha resource-manager liens list \
  --project="$PROJECT_ID" --format="value(name)")
gcloud alpha resource-manager liens delete "$LIEN_NAME"

# 2. Schedule the lab project for deletion (enters 30-day pending deletion; billing stops immediately)
gcloud projects delete "$PROJECT_ID" --quiet

# 3. Switch back to your default gcloud configuration and delete the lab config
gcloud config configurations activate default
gcloud config configurations delete gcp-foundation-lab --quiet

# 4. Note: Wait until pending-deletion projects are purged (or move them) before deleting the Folder.
rm -f ubla-policy.yaml pap-dryrun.yaml
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
