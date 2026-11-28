# 01 - GCP IAM Architecture: Principals, Roles, Bindings, Deny Policies & CEL Conditions

**Google Cloud Identity and Access Management (IAM)** is the unified authorization engine enforcing *"Who (Principal) can do What (Role/Permissions) on Which Resource (Hierarchy Node), and Under What Conditions (CEL)"*. Unlike AWS IAM—where identity-based policies live on Users/Roles and resource-based policies only exist on select services—**GCP IAM is fundamentally resource-centric**: Allow and Deny Policies are attached directly to resources (Organization, Folder, Project, Bucket, Topic, Secret) and inherited downward.

---

## 1. GCP IAM Evaluation Engine Architecture

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                       GCP IAM AUTHORIZATION EVALUATION PIPELINE                        │
│                                                                                        │
│  Incoming API Call:                                                                    │
│  [Principal] ──(Bearer OAuth2 / OIDC Token)──▶ [API Gateway: storage.googleapis.com]   │
│  Action: storage.objects.get  |  Target: projects/prj-prod/buckets/bkt-ledger          │
│                                              │                                         │
│                                              ▼                                         │
│  STEP 1: IAM DENY POLICIES (Org -> Folders -> Project)                                 │
│  • Does ANY applicable Deny Rule match (principal + permission + CEL condition)        │
│    AND principal is NOT in exceptionPrincipals?                                        │
│    ├── YES ──▶ [ 403 PERMISSION_DENIED (Explicit Deny Always Wins!) ]                  │
│    └── NO  ──▶ Proceed to Step 2                                                       │
│                                              │                                         │
│                                              ▼                                         │
│  STEP 2: PRINCIPAL ACCESS BOUNDARY (PAB) & VPC SERVICE CONTROLS (if configured)        │
│  • Is target resource inside the principal's allowed PAB / VPC-SC perimeter?           │
│    ├── NO  ──▶ [ 403 PERMISSION_DENIED ]                                               │
│    └── YES ──▶ Proceed to Step 3                                                       │
│                                              │                                         │
│                                              ▼                                         │
│  STEP 3: IAM ALLOW POLICIES (Additive Union: Org ∪ Folders ∪ Project ∪ Resource)       │
│  • Does ANY Binding match (principal + role containing permission + CEL == true)?      │
│    ├── YES ──▶ [ 200 ALLOWED ] -> Write Admin Activity / Data Access Audit Log         │
│    └── NO  ──▶ [ 403 PERMISSION_DENIED (Implicit Default Deny) ]                       │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. IAM Principals (Identities)

GCP IAM **does not create human user accounts**—human identities live in **Cloud Identity / Google Workspace** (or federated external IdPs via Workforce/Workload Identity Federation). IAM recognizes these exact principal identifier prefixes:

| Principal Type | Exact IAM Identifier Syntax | Typical Enterprise Usage |
| :--- | :--- | :--- |
| **Google Account (Human)** | `user:alice@acme-corp.com` | Avoid direct bindings in prod; put users into Google Groups instead! |
| **Google Group (Recommended)** | `group:payments-sre@acme-corp.com` | Primary unit of human RBAC; synced via SCIM from Entra ID / Okta. |
| **Service Account** | `serviceAccount:sa-api@prj-p-app.iam.gserviceaccount.com` | Workload identity for GCE VMs, GKE pods, Cloud Run, and CI/CD pipelines. |
| **Cloud Identity / Workspace Domain** | `domain:acme-corp.com` | Org-wide read access to internal shared portals (use sparingly!). |
| **Workload Identity Pool PrincipalSet** | `principalSet://iam.googleapis.com/projects/123/locations/global/workloadIdentityPools/gh-pool/attribute.repository/acme/checkout` | Direct keyless authorization from GitHub Actions, AWS IAM, or Azure Entra ID without even needing SA impersonation! |
| **Workforce Identity Pool Principal** | `principal://iam.googleapis.com/locations/global/workforcePools/okta-pool/subject/alice` | Direct human federation bypassing Cloud Identity account syncing. |
| **All Authenticated / Public** | `allAuthenticatedUsers` / `allUsers` | Public static websites or public BigQuery datasets ONLY (`allAuthenticatedUsers` includes ANY Google account on earth—never treat it as "internal company users"!). |

---

## 3. Permissions, Roles, Bindings & ETag Concurrency

1. **Permission** (`<service>.<resource>.<verb>`): The atomic unit of access, e.g., `compute.instances.start`, `storage.objects.create`, `secretmanager.versions.access`. You **never** assign raw permissions directly to a principal.
2. **Role**: A named collection of one or more permissions (e.g., `roles/storage.objectViewer` bundles `storage.objects.get` and `storage.objects.list`).
3. **Allow Policy & Binding**: A JSON/YAML document attached to a resource containing `bindings[]`, where each binding maps **1 Role → N Principals (+ optional 1 CEL Condition)**, plus an **`etag`** for optimistic concurrency control (preventing race conditions when two tools edit IAM simultaneously).
4. **IAM Policy Limits**: Max **1,500 principals** per Allow Policy (counting unique members across bindings—another huge reason to use Google Groups instead of individual users!).

---

## 4. IAM Conditions (Common Expression Language — CEL)

**IAM Conditions** add attribute-based access control (ABAC) to Allow and Deny bindings, granting permissions **only when a CEL expression evaluates to `true`**:

| Condition Dimension | Example CEL Expression | Production Use Case |
| :--- | :--- | :--- |
| **Time-Based Expiration** | `request.time < timestamp("2026-12-01T18:00:00Z")` | Temporary incident-response access that self-revokes automatically! |
| **Resource Name Prefix** | `resource.name.startsWith("projects/_/buckets/bkt-uploads-")` | Grant write access to buckets matching a prefix without per-bucket bindings. |
| **Resource Manager Tag** | `resource.matchTag("123456789012/env", "dev")` | Allow developers to restart VMs ONLY if tagged `env=dev`. |
| **API Forwarding / Type** | `resource.type == "compute.googleapis.com/Instance"` | Limit broad compute roles strictly to VM instances (excluding firewalls/disks). |

> **Critical Prerequisite:** IAM Conditions require **Policy Version 3** (`--condition` flag automatically bumps `version: 3`). Also note that **Basic/Primitive roles (`owner`, `editor`, `viewer`) do NOT support IAM Conditions**.

---

## 5. IAM Deny Policies (v2)

**IAM Deny Policies** (`iam.googleapis.com` v2) let security teams block specific permissions at the Organization, Folder, or Project level—**even for `roles/owner`!**
- **Evaluation order:** Deny always beats Allow (unless the caller matches `exceptionPrincipals`).
- **Limits:** Up to **5 Deny Policies** per attachment point, up to **500 total Deny Rules** per policy.
- **Not all permissions are deniable**: Only permissions marked *Supported in Deny Policies* (including critical security permissions like `iam.googleapis.com/serviceAccountKeys.create`, `resourcemanager.googleapis.com/projects.delete`, `compute.googleapis.com/firewalls.create`).

---

## 6. Foundation Step-by-Step Setup

### Google Cloud Console Walkthrough
1. Open **IAM & Admin → IAM** (`console.cloud.google.com/iam-admin/iam`).
2. Click **`+ GRANT ACCESS`**:
   - **New principals:** `group:payments-sre@acme-corp.com`
   - **Role:** `Compute Instance Admin (v1)` (`roles/compute.instanceAdmin.v1`)
   - Click **`+ ADD IAM CONDITION`** → Title: `Temp Incident Access` → Condition Type: `Time` → Expiration date/time → Click **Save**.
3. Click the **Policy Analysis / View by Roles** toggle to inspect inherited vs. directly assigned bindings.

### `gcloud` CLI Commands (Allow Binding + CEL Condition + Deny Policy)
```bash
PROJECT_ID="prj-p-checkout-api-8421"
ORG_ID="123456789012"

# 1. Grant time-bound Conditional IAM Allow binding
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="group:payments-oncall@acme-corp.com" \
  --role="roles/compute.instanceAdmin.v1" \
  --condition='expression=request.time < timestamp("2026-12-31T23:59:59Z"),title=Q4_OnCall_Access,description=Auto-expires end of Q4'

# 2. Create an IAM Deny Policy blocking everyone EXCEPT secops break-glass from deleting audit logs
cat << 'EOF' > deny-log-deletion.json
{
  "displayName": "Block Audit Log Sink Deletion Org-Wide",
  "rules": [
    {
      "description": "Prevent anyone except break-glass admins from deleting Cloud Logging sinks",
      "denyRule": {
        "deniedPrincipals": ["principalSet://goog/public:all"],
        "exceptionPrincipals": [
          "principalSet://goog/group/gcp-breakglass-admins@acme-corp.com"
        ],
        "deniedPermissions": [
          "logging.googleapis.com/sinks.delete",
          "logging.googleapis.com/buckets.delete"
        ]
      }
    }
  ]
}
EOF

gcloud iam policies create block-log-deletion \
  --attachment-point="cloudresourcemanager.googleapis.com/organizations/${ORG_ID}" \
  --kind="denypolicies" \
  --policy-file="deny-log-deletion.json"
```

### Terraform HCL (Non-Authoritative Binding + IAM Deny Policy)
```hcl
# ALWAYS prefer *_iam_member (additive) over *_iam_policy / *_iam_binding (authoritative!)
resource "google_project_iam_member" "oncall_temp_access" {
  project = var.project_id
  role    = "roles/compute.instanceAdmin.v1"
  member  = "group:payments-oncall@acme-corp.com"

  condition {
    title       = "Dev Tagged VMs Only"
    description = "Allow instance control exclusively on resources tagged env=dev"
    expression  = "resource.matchTag('${var.org_id}/env', 'dev')"
  }
}

resource "google_iam_deny_policy" "block_sa_key_creation" {
  parent       = urlencode("cloudresourcemanager.googleapis.com/organizations/${var.org_id}")
  name         = "deny-sa-key-creation"
  display_name = "Deny Service Account Key Creation"

  rules {
    description = "Block static SA key creation even for project owners"
    deny_rule {
      denied_principals    = ["principalSet://goog/public:all"]
      exception_principals = ["principalSet://goog/group/gcp-breakglass-admins@acme-corp.com"]
      denied_permissions   = ["iam.googleapis.com/serviceAccountKeys.create"]
    }
  }
}
```

---

## 7. Production Best Practices
- **Know the Terraform IAM Resource Trap (`_policy` vs `_binding` vs `_member`)**:
  - `google_project_iam_policy`: **Authoritative for the ENTIRE project** — wipes out ALL existing IAM bindings (including Google-managed Service Agents!) not listed in your HCL. Almost never use!
  - `google_project_iam_binding`: **Authoritative for ONE role** — wipes out other principals holding that same role.
  - `google_project_iam_member`: **Additive for ONE (role, member) pair** — safest default for multi-team repos!
- **Bind IAM to Google Groups, Never Individual Humans**: When an engineer leaves or switches teams, removing them from the HR-synced Entra ID / Okta group instantly revokes access across hundreds of GCP projects with zero Terraform changes.
- **Never mistake `allAuthenticatedUsers` for "Company Employees"**: It grants access to all 2+ billion Google/Gmail accounts globally. Use `domain:acme-corp.com` or a specific Google Group instead.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (01-GCP-Resource-Hierarchy-Organizations-Folders-Projects)](../01-GCP-Resource-Hierarchy-Organizations-Folders-Projects/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Predefined Custom and Primitive Roles in GCP →](./02-Predefined-Custom-and-Primitive-Roles-in-GCP.md) |
