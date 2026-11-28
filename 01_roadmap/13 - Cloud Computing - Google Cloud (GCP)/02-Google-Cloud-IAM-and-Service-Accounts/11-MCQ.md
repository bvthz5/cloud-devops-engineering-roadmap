# 11 - Multiple Choice Questions: Google Cloud IAM & Service Accounts

Verify your readiness for GCP Professional Cloud Security Engineer (PCSE), PCA, and ACE exams.

---

### Question 1
An Organization-level IAM **Deny Policy** denies `storage.googleapis.com/buckets.delete` to `principalSet://goog/public:all` with no exception principals. A user holds `roles/owner` directly on `prj-p-finance`. What happens when the user tries to delete a GCS bucket inside `prj-p-finance`?
- A) The deletion succeeds because `roles/owner` overrides IAM Deny policies.
- B) The deletion fails with `403 PERMISSION_DENIED` because IAM Deny policies are always evaluated before and override IAM Allow policies.
- C) The deletion succeeds because Project-level Allow bindings are closer to the resource than Org-level Deny policies.
- D) The deletion prompts for Cloud Identity Super Admin MFA confirmation.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
Explicit IAM **Deny Policies always win** over any IAM Allow policy anywhere in the hierarchy—including `roles/owner`—unless the caller is explicitly named in `exceptionPrincipals`.
</details>

---

### Question 2
Which IAM role must you grant a human engineer on a Service Account so they can run `gcloud compute instances list --impersonate-service-account=sa-audit@...` from their laptop without downloading a JSON key?
- A) `roles/iam.serviceAccountUser`
- B) `roles/iam.serviceAccountTokenCreator`
- C) `roles/iam.serviceAccountKeyAdmin`
- D) `roles/iam.workloadIdentityUser`

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
`roles/iam.serviceAccountTokenCreator` grants `iam.serviceAccounts.getAccessToken` (used by `--impersonate-service-account`). `serviceAccountUser` (`actAs`) only allows attaching the SA to a GCP compute resource; `workloadIdentityUser` is for Workload Identity Federation / GKE Workload Identity.
</details>

---

### Question 3
Where in the GCP Resource Hierarchy can a **Custom IAM Role** be *defined*?
- A) Organization, Folder, or Project level.
- B) Organization or Project level ONLY (not at the Folder level).
- C) Project level ONLY.
- D) Organization level ONLY.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
Custom Roles can only be **created/defined** at the **Organization** or **Project** level—never inside a Folder. However, an Organization-level Custom Role *can* be bound onto any Folder or Project in the Organization.
</details>

---

### Question 4
You attach a newly created User-Managed Service Account (`roles/pubsub.publisher`) to a Compute Engine VM using default VM creation flags. Code on the VM fails with `403: Request had insufficient authentication scopes`. What is the cause and recommended fix?
- A) The Pub/Sub API is disabled in the VPC.
- B) The VM's legacy OAuth Access Scope excludes Pub/Sub; update the VM to use `--scopes=https://www.googleapis.com/auth/cloud-platform` and enforce least privilege via the SA's IAM roles.
- C) You must download a JSON key file onto the VM so Pub/Sub bypasses scopes.
- D) Assign `roles/editor` to the Service Account.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
On GCE VMs, effective permissions equal `(SA IAM Roles ∩ VM Access Scopes)`. Google recommends setting the VM scope to `cloud-platform` and controlling actual privileges strictly through least-privilege IAM bindings on the User-Managed Service Account.
</details>

---

### Question 5
A developer wants to share an internal dashboard stored in Cloud Storage with all employees of `acme-corp.com` and binds `roles/storage.objectViewer` to `allAuthenticatedUsers`. Why does the Security team flag this as a critical finding?
- A) `allAuthenticatedUsers` only allows Service Accounts, not humans.
- B) `allAuthenticatedUsers` includes **every Google account on the internet** (including any personal `@gmail.com` user), not just employees of `acme-corp.com`.
- C) `allAuthenticatedUsers` bypasses Cloud KMS encryption.
- D) `allAuthenticatedUsers` requires a paid Cloud Identity Premium license.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
`allAuthenticatedUsers` grants access to *any* user authenticated with Google worldwide. For company employees only, use `domain:acme-corp.com` or a specific Google Group (`group:all-employees@acme-corp.com`).
</details>

---

### Question 6
You are configuring **Workload Identity Federation (WIF)** so a GitHub Actions workflow can deploy Terraform to GCP without storing JSON keys. What critical configuration prevents *unauthorized third-party GitHub repositories* from exchanging OIDC tokens with your Workload Identity Provider?
- A) Setting `disable_service_account_keys = true` in GitHub Secrets.
- B) Configuring a strict **`attribute_condition`** (e.g., `assertion.repository_owner == 'acme-corp'`) on the OIDC Provider AND restricting `roles/iam.workloadIdentityUser` to the exact repository/environment `principalSet://`.
- C) Changing the GitHub Actions workflow trigger from `push` to `workflow_dispatch`.
- D) Using the Project ID instead of the Project Number in the provider URI.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
Because GitHub's OIDC issuer (`https://token.actions.githubusercontent.com`) is shared globally, you must always enforce an `attribute_condition` restricting tokens to your GitHub organization AND narrow `roles/iam.workloadIdentityUser` bindings to specific repositories/branches/environments.
</details>

---

### Question 7
Which Service Account email pattern identifies a **Google-Managed Service Agent** that should NEVER be deleted because managed GCP services depend on it?
- A) `sa-payments@my-project.iam.gserviceaccount.com`
- B) `123456789012-compute@developer.gserviceaccount.com`
- C) `service-123456789012@gcp-sa-cloudsql.iam.gserviceaccount.com`
- D) `my-project@appspot.gserviceaccount.com`

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: C**  
`service-<PROJECT_NUMBER>@gcp-sa-<service>.iam.gserviceaccount.com` is a **Google-Managed Service Agent** used by Google's control plane (for CMEK, backups, node provisioning). Options B and D are **Default Service Accounts**, which should be de-privileged/disabled in production.
</details>

---

### Question 8
Which Terraform resource is the **safest default** for granting a single IAM role to a Google Group on a shared GCP Project without risking accidental removal of other bindings or Service Agents?
- A) `google_project_iam_policy`
- B) `google_project_iam_binding`
- C) `google_project_iam_member`
- D) `google_project_iam_audit_config`

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: C**  
`google_project_iam_member` is **non-authoritative (additive)** and only manages a single `(role, member)` tuple. `google_project_iam_policy` overwrites the entire project IAM policy (risking wiping out Google Service Agents!), and `google_project_iam_binding` overwrites all members holding that role.
</details>

---

### Question 9
Your team wants to grant temporary `roles/compute.instanceAdmin.v1` access to a contractor that **automatically expires** on Friday at 18:00 UTC using a standard IAM binding. Which feature should you use?
- A) A Basic Role (`roles/editor`) with an IAM Condition.
- B) A Predefined Role with an **IAM Condition** using CEL expression `request.time < timestamp("...")`.
- C) A Custom Role with `stage: DEPRECATED`.
- D) An Organization Policy with `dryRunSpec`.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
Predefined and Custom roles support **IAM Conditions (CEL)** including `request.time < timestamp(...)` for automatic expiration. Basic/Primitive roles (`owner`, `editor`, `viewer`) do **not** support IAM Conditions.
</details>

---

### Question 10
A security architect wants to remove excessive permissions identified by **IAM Recommender** across 50 production projects, but needs high confidence that no active production workload from the past 3 months will break before applying the change. Which GCP tool replays the past 90 days of live traffic against a proposed IAM policy?
- A) Cloud Trace
- B) IAM Policy Simulator
- C) Cloud Armor Adaptive Protection
- D) Cloud NAT Logging

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
**Policy Simulator** evaluates the last **90 days of actual Cloud Audit Logs** against your proposed IAM changes and reveals every principal/API call whose access would be lost before you apply the policy.
</details>

---

### Question 11
Which GCP service provides native **Just-In-Time (JIT) privileged elevation** with approval workflows, mandatory ticket justifications, and automatic timed revocation to eliminate standing production admin roles?
- A) Cloud Identity Free
- B) Privileged Access Manager (PAM)
- C) Cloud Key Management Service (KMS)
- D) OS Login

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
**Privileged Access Manager (PAM)** is GCP's native JIT / PIM service, managing Entitlements, peer approvals, maximum grant durations, and automated IAM revocation.
</details>

---

### Question 12
Why can a developer with project-level `roles/compute.instanceAdmin.v1` AND project-level `roles/iam.serviceAccountUser` escalate their privileges inside that project?
- A) Because `compute.instanceAdmin.v1` includes `resourcemanager.projects.setIamPolicy`.
- B) Because they can launch a GCE VM attached to *any* higher-privilege Service Account living in that project, SSH into the VM, and fetch that SA's OAuth token from the Instance Metadata Server.
- C) Because `serviceAccountUser` automatically unlocks all Cloud KMS keys.
- D) Because GCE VMs ignore IAM Deny policies.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
Project-level `roles/iam.serviceAccountUser` grants `actAs` on **every** SA in that project—creating a classic cloud privilege-escalation path via GCE/Cloud Run. Always scope `serviceAccountUser` to specific low-privilege SAs and separate high-privilege CI/CD SAs into dedicated seed projects.
</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
