# 11 - Multiple Choice Questions: GCP Resource Hierarchy, Organizations, Folders & Org Policies

Test your mastery of GCP Associate Cloud Engineer (ACE) and Professional Cloud Architect (PCA) governance concepts.

---

### Question 1
Which statement accurately describes the relationship between **Project Name**, **Project ID**, and **Project Number** in Google Cloud?
- A) Project Name must be globally unique across GCP; Project ID can be changed once within 30 days.
- B) Project ID is globally unique and immutable; Project Number is Google-generated and immutable; Project Name is mutable and not required to be unique.
- C) Project Number is user-chosen at creation time and mutable; Project ID can be reused immediately after a project is deleted.
- D) All three identifiers are immutable once billing is linked to the project.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
Project ID is chosen at creation time, must be globally unique across all of Google Cloud (and is permanently retired after permanent deletion), and cannot be modified. Project Number is automatically assigned by Google and is immutable. Project Name is simply a mutable display label.
</details>

---

### Question 2
An engineer holds `roles/editor` on a Folder `fldr-production`. A Project Owner on `prj-p-checkout` (inside `fldr-production`) wants to restrict that engineer to read-only access inside `prj-p-checkout` using standard IAM Allow policies. What happens?
- A) The Project Owner can remove the inherited `roles/editor` binding directly from `prj-p-checkout`'s IAM page.
- B) The Project Owner can assign `roles/viewer` on `prj-p-checkout`, which overrides the parent Folder's `roles/editor`.
- C) The Project Owner **cannot** remove or override an inherited IAM Allow policy from a parent Folder; IAM Allow policies are purely additive down the hierarchy.
- D) The Project Owner can toggle `inheritFromParent: false` on the project's IAM Allow policy.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: C**  
IAM Allow policies in GCP are strictly union/additive downward. A child node can never revoke an IAM Allow role granted on an ancestor Folder or Organization. Only an Organization/Folder admin can remove the binding at `fldr-production` (or attach an explicit IAM Deny policy). (`inheritFromParent` applies to Organization Policies, not IAM Allow policies.)
</details>

---

### Question 3
How is a Google Cloud **Organization** resource initially created for an enterprise?
- A) By running `gcloud organizations create --domain=acme.com` from a personal Gmail account.
- B) Automatically when a domain is verified in Cloud Identity or Google Workspace and a user signs into Google Cloud.
- C) By purchasing a Google Cloud Enterprise Support contract and opening a billing ticket.
- D) By linking two or more GCP Projects to the same Cloud Billing Account.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
There is no `gcloud organizations create` command. An Organization node is provisioned automatically once you verify domain ownership in **Cloud Identity** (Free or Premium) or **Google Workspace**.
</details>

---

### Question 4
What is the maximum nesting depth of **GCP Folders** beneath an Organization node?
- A) 5 levels
- B) 6 levels
- C) 10 levels
- D) Unlimited

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: C**  
GCP supports up to **10 levels** of nested Folders under an Organization (compared to 5 OU levels in AWS and 6 Management Group levels in Azure). However, Google recommends keeping real-world hierarchies to 3–4 levels for operational simplicity.
</details>

---

### Question 5
Your security team enforces `constraints/iam.disableServiceAccountKeyCreation` at the Organization root. Which statement is **TRUE** immediately after applying this policy?
- A) All existing downloadable Service Account JSON keys across the Organization are immediately invalidated.
- B) Existing Service Account JSON keys continue working, while all future attempts to create new user-managed Service Account keys are blocked.
- C) Workload Identity Federation stops working because it relies on Service Account keys.
- D) Project Owners can locally disable this Organization Policy inside their own projects.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
Organization Policies are preventative for future API calls and are **not retroactive**. Pre-existing SA JSON keys continue to authenticate until manually deleted or expired. Workload Identity uses short-lived OAuth 2.0 tokens, not static keys, so it continues working seamlessly.
</details>

---

### Question 6
You want to prevent **anyone**—including a Project Owner or Organization Administrator—from accidentally deleting your production Cloud KMS project (`prj-c-kms-prod`). Which GCP feature directly enforces this lock at the API layer?
- A) Cloud IAM `roles/resourcemanager.projectDeleter`
- B) Organization Policy `constraints/resourcemanager.disableProjectDelete`
- C) A Resource Manager **Lien** with restriction `resourcemanager.projects.delete`
- D) Attaching a label `protected=true` to the project

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: C**  
A **Resource Manager Lien** blocks `projects.delete` API calls with `FAILED_PRECONDITION` until an authorized principal (`roles/resourcemanager.lienModifier`) explicitly deletes the lien first.
</details>

---

### Question 7
An Organization Administrator (`roles/resourcemanager.organizationAdmin`) receives `PERMISSION_DENIED` when trying to enforce `constraints/gcp.resourceLocations` at the Organization node. Why?
- A) `gcp.resourceLocations` can only be set at the Project level.
- B) Organization Policies can only be edited by the Cloud Identity Super Admin inside `admin.google.com`.
- C) `roles/resourcemanager.organizationAdmin` does not include `orgpolicy.policies.*` permissions; the user needs `roles/orgpolicy.policyAdmin`.
- D) Organization Policies require enabling VPC Service Controls first.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: C**  
Due to Separation of Duties, `Organization Administrator` manages Organization IAM policies but does **not** include `Organization Policy Administrator` (`roles/orgpolicy.policyAdmin`).
</details>

---

### Question 8
Which two default IAM bindings are automatically assigned to `domain:<your-domain>` when a brand-new GCP Organization is provisioned, and should be removed immediately to prevent Shadow IT?
- A) `roles/owner` and `roles/editor`
- B) `roles/resourcemanager.projectCreator` and `roles/billing.creator`
- C) `roles/compute.admin` and `roles/storage.admin`
- D) `roles/resourcemanager.folderCreator` and `roles/orgpolicy.policyAdmin`

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
By default, GCP grants `roles/resourcemanager.projectCreator` and `roles/billing.creator` to the entire domain so early adopters can experiment. Enterprises must revoke both immediately and route creation through a governed Project Factory.
</details>

---

### Question 9
You ran `gcloud auth login` on your laptop and `gcloud projects list` succeeds, but `terraform plan` fails with an authentication error. What is the most likely cause?
- A) Terraform requires a root Google Workspace Super Admin password.
- B) `gcloud auth login` does not populate Application Default Credentials (ADC); you need `gcloud auth application-default login`.
- C) Terraform only works inside Google Cloud Shell and cannot run locally.
- D) You forgot to run `gcloud init --terraform`.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
`gcloud` CLI commands use the CLI credential store (`gcloud auth login`), whereas Terraform and Google Cloud Client Libraries authenticate through **Application Default Credentials (ADC)** (`gcloud auth application-default login` or Workload Identity).
</details>

---

### Question 10
A team runs a custom binary installed into `/usr/local/bin/mytool` inside **Google Cloud Shell**. The next morning, `/usr/local/bin/mytool` is gone, while files in `~/scripts/` are still intact. Why?
- A) Cloud Shell wipes all storage every midnight UTC.
- B) Cloud Shell only persists your **5 GB `$HOME` directory** across sessions; the root filesystem (`/usr/local/bin`) runs on an ephemeral VM that resets after inactivity.
- C) The team exceeded their 5 GB root quota.
- D) Cloud Shell requires attaching a Compute Engine Persistent Disk manually for `$HOME`.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
Cloud Shell runs an ephemeral Debian VM whose root filesystem resets after ~20 minutes of inactivity, while `$HOME` is backed by a persistent 5 GB disk. Persist custom tools inside `$HOME/bin` or automate installation via `~/.customize_environment`.
</details>

---

### Question 11
A developer accidentally deleted a non-production project (`prj-d-analytics-9102`) 5 days ago. Can it be recovered, and what is the recovery window?
- A) No, GCP project deletion is immediate and irreversible.
- B) Yes, via `gcloud projects undelete` within a **30-day pending deletion window** (`DELETE_REQUESTED` state).
- C) Yes, within 7 days by opening a Google Cloud Billing support ticket only.
- D) Yes, within 90 days if Object Versioning was enabled.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
Deleting a project places it in `DELETE_REQUESTED` state for **30 days**, during which an authorized principal can restore it with `gcloud projects undelete` (note that some resources may require manual restart or begin reclamation earlier).
</details>

---

### Question 12
Your company wants to enforce `constraints/compute.vmExternalIpAccess` (`DENY ALL`) across 300 projects next quarter, but you want zero production outages during discovery. What is the best GCP-native rollout approach?
- A) Enforce the policy on Friday night and revert if PagerDuty alerts fire.
- B) Deploy the policy using **`dryRunSpec`** first, monitor `PolicyViolation` entries in Cloud Logging for 2–4 weeks, remediate or tag approved exceptions, then promote to live `spec`.
- C) Disable the Compute Engine API in projects that have external IPs.
- D) Replace the Organization Policy with an IAM Deny Policy on `compute.instances.create`.

<details>
<summary><strong>Click to reveal answer & explanation</strong></summary>

**Correct Answer: B**  
**Organization Policy Dry-Run mode (`dryRunSpec`)** evaluates live API traffic without blocking requests and logs every would-be violation to Cloud Logging, enabling data-driven remediation before live enforcement.
</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
