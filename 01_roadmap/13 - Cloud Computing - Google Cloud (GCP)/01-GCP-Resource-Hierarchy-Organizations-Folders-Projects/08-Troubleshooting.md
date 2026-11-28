# 08 - Troubleshooting Runbook: GCP Resource Hierarchy, Projects & Org Policies

Use this operational runbook to diagnose and resolve the most common production failures involving GCP Organizations, Folders, Projects, Liens, Org Policies, and `gcloud` CLI authentication.

---

## Issue 1: `gcloud projects delete` Fails with `FAILED_PRECONDITION` (Active Liens)

### Symptom
```text
ERROR: (gcloud.projects.delete) FAILED_PRECONDITION: A lien to prevent deletion was placed on the project by [xpn.googleapis.com]. Remove the lien to allow deletion.
```

### Root Cause
A **Resource Manager Lien** protects the project. Often this is an automated lien created because the project is a **Shared VPC Host Project** with attached Service Projects, or a custom governance lien created by Platform Engineering.

### Diagnostic & Resolution Steps
```bash
# 1. Inspect all active liens on the project
gcloud alpha resource-manager liens list --project="prj-n-shared-vpc-old"

# 2. If origin is xpn.googleapis.com, check attached Shared VPC service projects first
gcloud compute shared-vpc list-associated-resources "prj-n-shared-vpc-old"

# 3. Detach service projects and disable Shared VPC host (removes xpn lien automatically)
gcloud compute shared-vpc associated-projects remove "prj-svc-old" \
  --host-project="prj-n-shared-vpc-old"
gcloud compute shared-vpc disable "prj-n-shared-vpc-old"

# 4. If it is a custom governance lien, remove explicitly (requires roles/resourcemanager.lienModifier)
gcloud alpha resource-manager liens delete "p492817364510-l1a2b3c4d-5e6f-7890"
```

---

## Issue 2: Organization Administrator Receives `PERMISSION_DENIED` When Setting an Organization Policy

### Symptom
An engineer holding `roles/resourcemanager.organizationAdmin` runs `gcloud org-policies set-policy` and gets:
```text
ERROR: (gcloud.org-policies.set-policy) PERMISSION_DENIED: Permission 'orgpolicy.policies.create' denied on resource 'organizations/123456789012'.
```

### Root Cause
By design (Separation of Duties), **`roles/resourcemanager.organizationAdmin` does NOT include `orgpolicy.policies.*` permissions!** It only allows managing Organization IAM policies—so an Org Admin can grant themselves or a security group `roles/orgpolicy.policyAdmin`, but cannot edit constraints directly without that role.

### Resolution
```bash
# Grant Org Policy Administrator to the security governance group
gcloud organizations add-iam-policy-binding "123456789012" \
  --member="group:gcp-security-admins@acme-corp.com" \
  --role="roles/orgpolicy.policyAdmin"
```

---

## Issue 3: VM Creation or Deployment Fails with `Constraint constraints/compute.vmExternalIpAccess violated`

### Symptom
```text
ERROR: (gcloud.compute.instances.create) Could not fetch resource:
 - Constraint constraints/compute.vmExternalIpAccess violated for project 492817364510.
   Add instance projects/prj-p-app/zones/us-central1-a/instances/web-01 to the constraint to use external IP with it.
```

### Root Cause
An inherited Organization Policy at the Organization or Folder level blocks ephemeral/static public IPv4 addresses on GCE VMs, while `gcloud compute instances create` requests an ephemeral external IP by default unless `--no-address` is supplied!

### Diagnostic & Resolution Steps
```bash
# 1. Inspect the effective policy and see which ancestor enforces it
gcloud org-policies describe constraints/compute.vmExternalIpAccess \
  --project="prj-p-app" --effective

# 2. Recommended Fix: Deploy private-only VMs with --no-address (and route egress via Cloud NAT)
gcloud compute instances create web-01 \
  --zone="us-central1-a" \
  --subnet="subnet-app-us-central1" \
  --no-address

# 3. For Terraform google_compute_instance, OMIT the access_config {} block completely!
```

---

## Issue 4: Terraform Fails with `403: Your application is authenticating by using local Application Default Credentials` (`USER_PROJECT_DENIED` / Quota Project Error)

### Symptom
Running `terraform plan` fails even though `gcloud projects list` works fine:
```text
Error: googleapi: Error 403: Your application is authenticating by using local Application Default Credentials.
The cloudresourcemanager.googleapis.com API requires a quota project, which is not set by default.
```

### Root Cause
`gcloud` CLI uses `gcloud auth login` credentials, whereas Terraform uses **Application Default Credentials (ADC)**. Certain global/org APIs require an explicit **billing/quota project header** (`X-Goog-User-Project`) to attribute API call quotas.

### Resolution
```bash
# 1. Re-authenticate ADC and bind a valid quota project
gcloud auth application-default login
gcloud auth application-default set-quota-project "prj-b-seed-iac"

# 2. Also enable user_project_override in Terraform provider block:
# provider "google" {
#   user_project_override = true
#   billing_project       = "prj-b-seed-iac"
# }
```

---

## Issue 5: Unable to Delete a Folder (`FAILED_PRECONDITION: Folder contains active resources`)

### Symptom
```text
ERROR: (gcloud.resource-manager.folders.delete) FAILED_PRECONDITION:
Folder [folders/987654321098] cannot be deleted because it still has children.
```

### Root Cause
A Folder looks empty in the Console UI, yet deletion fails because either:
1. A Project inside the folder is in **`DELETE_REQUESTED`** state (30-day pending deletion still counts as a child of that Folder!).
2. A hidden child folder or a Project you lack `resourcemanager.projects.get` permission to see exists under the Folder.

### Diagnostic & Resolution Steps
```bash
# 1. List ALL projects under the folder INCLUDING pending-deletion projects
gcloud projects list \
  --filter="parent.id=987654321098" \
  --format="table(projectId, lifecycleState)"

# 2. List child folders
gcloud resource-manager folders list --folder="987654321098"

# 3. Workaround for pending-deletion projects blocking urgent folder cleanup:
#    Undelete the project -> Move it to a dedicated 'fldr-trash-pending-delete' folder -> Re-delete it!
gcloud projects undelete "prj-old-pending-123"
gcloud beta projects move "prj-old-pending-123" --folder="<TRASH_FOLDER_ID>"
gcloud projects delete "prj-old-pending-123" --quiet
```

---

## Issue 6: Project Suddenly Lost Access to Shared Resources After Moving Between Folders

### Symptom
Immediately after moving `prj-p-orders` from `fldr-legacy` to `fldr-production`, CI/CD pipelines fail with `PERMISSION_DENIED` and SREs lose console visibility.

### Root Cause
**Inherited IAM policies do not follow a Project when it moves.** Only policies bound directly on the Project travel with it; policies inherited from `fldr-legacy` are instantly dropped and replaced by `fldr-production`'s policies.

### Diagnostic & Prevention
```bash
# Always inspect ancestor IAM policies BEFORE moving any project
gcloud projects get-ancestors-iam-policy "prj-p-orders" \
  --format="yaml"

# Compare effective Org Policies between old and new parent folders before moving
gcloud org-policies list --folder="<OLD_FOLDER_ID>"
gcloud org-policies list --folder="<NEW_FOLDER_ID>"
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
