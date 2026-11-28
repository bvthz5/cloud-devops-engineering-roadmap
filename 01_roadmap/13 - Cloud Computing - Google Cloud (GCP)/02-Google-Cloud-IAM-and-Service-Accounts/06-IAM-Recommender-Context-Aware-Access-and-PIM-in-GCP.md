# 06 - IAM Recommender, Policy Troubleshooter, Privileged Access Manager (PAM) & Context-Aware Access

Enforcing least privilege once on Day 1 is easy; **maintaining least privilege at scale across hundreds of projects** requires continuous intelligence, zero-standing-privilege elevation, and device/network context verification. Google Cloud provides four integrated governance services for this lifecycle: **IAM Recommender**, **Policy Troubleshooter / Policy Analyzer**, **Privileged Access Manager (PAM — GCP's native PIM/JIT)**, and **Context-Aware Access (Chrome Enterprise Premium / BeyondCorp + VPC Service Controls)**.

---

## 1. Zero-Trust Governance & Continuous Least-Privilege Architecture

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│              CONTINUOUS LEAST-PRIVILEGE & ZERO-STANDING-PRIVILEGE STACK                │
│                                                                                        │
│  [1. PRIVILEGED ACCESS MANAGER (PAM)]          [2. CONTEXT-AWARE ACCESS (CAA)]         │
│  • Zero Standing Prod Admin Rights!            • Access Context Manager Access Levels: │
│  • Engineer requests 2-hour elevation            - Managed corporate laptop (OS/disk   │
│  • Requires Justification + Peer Approval          encrypted, screen lock active)      │
│  • Auto-grants & auto-revokes IAM role           - Corporate IP / Geo / Hardware MFA   │
│                    │                                            │                      │
│                    └────────────────────┬───────────────────────┘                      │
│                                         ▼                                              │
│                  [3. LIVE GCP API EXECUTION & CLOUD AUDIT LOGS]                        │
│                                         │                                              │
│                 ┌───────────────────────┴───────────────────────┐                      │
│                 ▼                                               ▼                      │
│  [4. IAM RECOMMENDER (90-Day ML)]             [5. POLICY TROUBLESHOOTER & ANALYZER]    │
│  • Scans 90 days of Cloud Audit Logs          • Troubleshooter: Why did Principal X    │
│  • Detects unused permissions & over-           get 403/200 on Permission Y?           │
│    privileged roles (e.g., Editor ->          • Analyzer: Who across the entire Org    │
│    Compute Viewer)                              can access Secret Z?                   │
│  • Outputs 1-click / Terraform fixes          • Simulator: Test IAM changes safely!    │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. IAM Recommender & Policy Intelligence Suite

| Tool | What Problem It Solves | How It Works Internally |
| :--- | :--- | :--- |
| **IAM Recommender** | Eliminates privilege creep (e.g., an engineer granted `roles/editor` who only ran `compute.instances.get` over the past 90 days). | Analyzes **90 days of Admin Activity & Data Access logs** using ML to propose replacing broad roles with narrower Predefined roles, a tailored Custom role, or complete removal. |
| **Policy Troubleshooter** | Rapidly debugs unexpected `403 PERMISSION_DENIED` or surprising `200 OK` access issues across nested Folders, Allow Policies, Deny Policies, and CEL Conditions. | Simulates exact policy evaluation for `(Principal, Full Resource Name, Permission)` and returns every matching Allow/Deny binding across the ancestor hierarchy. |
| **Policy Analyzer** | Answers audit questions: *"List every principal (human, group member, or SA) who has `storage.objects.get` on `bkt-pci-ledger`."* | Built on **Cloud Asset Inventory**; recursively expands nested Google Groups and hierarchy inheritance across the whole Organization. |
| **Policy Simulator** | Prevents outages before tightening IAM! | Replays the last **90 days of actual production API calls** against your *proposed* IAM policy change and flags any caller that would break before you apply it! |

---

## 3. Privileged Access Manager (PAM) — GCP's Native PIM / Just-In-Time (JIT) Elevation

**Privileged Access Manager (`privilegedaccessmanager.googleapis.com`)** is GCP's native equivalent to Azure Entra PIM (Privileged Identity Management). It eliminates **standing privileged access** (permanent `roles/owner`, `roles/compute.admin`, `roles/cloudsql.admin` bindings):

1. **Entitlement Definition:** Security defines an **Entitlement** at the Organization, Folder, or Project scope specifying:
   - **Eligible Requesters:** e.g., `group:payments-sre@acme-corp.com`
   - **Privileged Role(s) to Grant:** e.g., `roles/cloudsql.admin`
   - **Maximum Grant Duration:** e.g., `2 hours` (7200s)
   - **Approval Workflow:** Manual peer approval by `group:payments-approvers@acme-corp.com` (or auto-approve with mandatory PagerDuty/Jira ticket justification for Sev-1 break-glass).
2. **Just-In-Time Grant:** When an SRE needs to diagnose a Sev-1 DB outage, they request the Entitlement via Console or `gcloud pam grants create`. Once approved, PAM temporarily binds the role with an automatic CEL expiry timestamp and revokes it cleanly after 2 hours—recording a full immutable audit trail.

---

## 4. Context-Aware Access (CAA), BeyondCorp & VPC Service Controls

Standard IAM checks *identity* and *permissions*, whereas **Context-Aware Access** checks **environmental trust signals** before allowing API calls or Cloud Console sessions:

| Layer | Service | What It Enforces |
| :--- | :--- | :--- |
| **Access Levels** | **Access Context Manager** | Defines trust predicates: Corporate CIDR ranges, Geo-location (block embargoed countries), **Endpoint Verification** (Chrome/OS device trust: disk encrypted, corporate-owned, OS patch level, screen lock enabled). |
| **Human Console / API Gate** | **Chrome Enterprise Premium (BeyondCorp) + IAM Access Bindings** | Blocks access to `console.cloud.google.com` or `gcloud` CLI from unmanaged personal laptops even if the user has valid SSO credentials + MFA! |
| **Data Exfiltration Perimeter** | **VPC Service Controls (VPC-SC)** | Wraps sensitive GCP APIs (`storage`, `bigquery`, `secretmanager`, `kms`) inside a logical **Service Perimeter**—blocking stolen credentials or malicious insiders from copying data out to an external/personal GCP project! |

---

## 5. Foundation Step-by-Step Setup

### Google Cloud Console Walkthrough
1. **IAM Recommender:** Open **IAM & Admin → IAM** → look for the lightbulb **Excess permissions** column next to principals → click **View recommendation** to compare current vs. actually-used permissions over 90 days.
2. **Policy Troubleshooter:** Open **IAM & Admin → Policy Troubleshooter** → enter Principal email, Full Resource Name (`//storage.googleapis.com/projects/_/buckets/bkt-prod`), and Permission (`storage.objects.get`) → click **Check Access**.
3. **Privileged Access Manager (PAM):** Open **IAM & Admin → Privileged Access Manager** → click **`+ CREATE ENTITLEMENT`** → define eligible requesters, max duration (`2 hours`), privileged roles, and approver group.

### `gcloud` CLI Commands (Recommender, Troubleshooter, PAM & Access Context Manager)
```bash
PROJECT_ID="prj-p-checkout-api-8421"
ORG_ID="123456789012"

# 1. List active IAM Least-Privilege Recommendations across a project
gcloud recommender recommendations list \
  --project="$PROJECT_ID" \
  --location="global" \
  --recommender="google.iam.policy.Recommender" \
  --format="table(name.basename(), primaryImpact.category, description)"

# 2. Troubleshoot exactly why a Service Account got 403 on a specific permission
gcloud policy-troubleshoot iam \
  "//cloudresourcemanager.googleapis.com/projects/${PROJECT_ID}" \
  --principal-email="sa-checkout-api@${PROJECT_ID}.iam.gserviceaccount.com" \
  --permission="storage.objects.get"

# 3. Search Org-wide via Policy Analyzer: Who can access Secret Manager secrets?
gcloud asset analyze-iam-policy \
  --organization="$ORG_ID" \
  --full-resource-name="//secretmanager.googleapis.com/projects/${PROJECT_ID}" \
  --permissions="secretmanager.versions.access"

# 4. Request a 1-hour Just-In-Time (JIT) Elevation via Privileged Access Manager (PAM)
gcloud pam grants create \
  --entitlement="prod-db-emergency-admin" \
  --requested-duration="3600s" \
  --justification="INC-48219: Investigating primary Cloud SQL lock contention" \
  --project="$PROJECT_ID" \
  --location="global"
```

### Terraform HCL (PAM JIT Entitlement + Access Context Manager Device Level)
```hcl
# 1. Define a PAM Just-In-Time Entitlement (Zero Standing Prod Admin!)
resource "google_privileged_access_manager_entitlement" "prod_db_jit" {
  parent         = "projects/${var.project_id}"
  location       = "global"
  entitlement_id = "prod-db-emergency-admin"

  max_request_duration = "7200s" # Max 2 hours per elevation

  eligible_users {
    principals = ["group:payments-sre@acme-corp.com"]
  }

  privileged_access {
    gcp_iam_access {
      resource      = "//cloudresourcemanager.googleapis.com/projects/${var.project_id}"
      resource_type = "cloudresourcemanager.googleapis.com/Project"
      role_bindings {
        role = "roles/cloudsql.admin"
      }
    }
  }

  approval_workflow {
    manual_approvals {
      require_approver_justification = true
      steps {
        approvals_needed = 1
        approvers {
          principals = ["group:payments-sre-leads@acme-corp.com"]
        }
      }
    }
  }
}

# 2. Define a Context-Aware Access Level requiring Corporate Managed Encrypted Devices
resource "google_access_context_manager_access_level" "corp_managed_device" {
  parent = "accessPolicies/${var.access_policy_id}"
  name   = "accessPolicies/${var.access_policy_id}/accessLevels/corp_managed_device"
  title  = "Corporate Managed Encrypted Device"

  basic {
    conditions {
      device_policy {
        require_screen_lock            = true
        require_corp_owned             = true
        allowed_encryption_statuses    = ["ENCRYPTED"]
        os_constraints {
          os_type         = "DESKTOP_MAC"
          minimum_version = "14.0.0"
        }
      }
    }
  }
}
```

---

## 6. Production Best Practices
- **Run Policy Simulator Before Accepting IAM Recommender Removals**: Especially for quarterly/annual batch jobs or disaster recovery scripts that run less frequently than IAM Recommender's 90-day lookback window!
- **Combine PAM + Break-Glass Exclusion**: Keep PAM for 99% of routine incident elevations, but maintain separate non-PAM hardware-key break-glass access in case of an identity/approval deadlock.
- **Pair Context-Aware Access with VPC-SC in Dry-Run Mode First**: Just like Org Policies, VPC Service Controls supports a **Dry-Run Perimeter** so you can detect broken service-to-service API paths before switching to enforced mode.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - Workload Identity Federation AWS Azure GitHub Actions](./05-Workload-Identity-Federation-AWS-Azure-GitHub-Actions.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
