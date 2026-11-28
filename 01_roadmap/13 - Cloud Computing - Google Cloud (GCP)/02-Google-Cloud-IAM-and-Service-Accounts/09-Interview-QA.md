# 09 - Interview Q&A: Google Cloud IAM, Service Accounts & Workload Identity Federation

Deep technical Q&A covering GCP IAM internals, privilege escalation defense, federation protocols, and zero-trust architecture.

---

### Q1: What is the exact difference between `roles/iam.serviceAccountUser` and `roles/iam.serviceAccountTokenCreator`?
**Answer:**
- **`roles/iam.serviceAccountUser`** grants `iam.serviceAccounts.actAs`, allowing a caller to **attach** a Service Account to a GCP compute resource (like a GCE VM, Cloud Run service, or Cloud Function) during deployment so the resource runs under that SA's identity. It does **not** let the caller directly call `generateAccessToken` from their laptop.
- **`roles/iam.serviceAccountTokenCreator`** grants `iam.serviceAccounts.getAccessToken`, `signBlob`, `signJwt`, and `getOpenIdToken`, allowing a caller to **directly impersonate** the Service Account via `iamcredentials.googleapis.com` (e.g., `gcloud --impersonate-service-account`, Terraform impersonation, or minting GCS V4 Signed URLs) without creating any compute resource.

---

### Q2: Explain why GCP Service Accounts are described as "both a Principal and a Resource."
**Answer:**
1. **As a Principal (Identity):** A Service Account can be added to the IAM policy of a Project, GCS Bucket, BigQuery Dataset, or Secret Manager Secret (e.g., `sa-app` is granted `roles/storage.objectViewer` on `bkt-invoices`).
2. **As a Resource:** The Service Account *itself* has an IAM policy attached to it (`gcloud iam service-accounts get-iam-policy`), controlling *which* other principals can attach it (`roles/iam.serviceAccountUser`), mint short-lived tokens as it (`roles/iam.serviceAccountTokenCreator`), federate into it (`roles/iam.workloadIdentityUser`), or manage its keys (`roles/iam.serviceAccountKeyAdmin`).

---

### Q3: How does Workload Identity Federation (WIF) work under the hood for GitHub Actions, and what is the single most dangerous misconfiguration when setting it up?
**Answer:**
1. **Under the hood:** GitHub Actions mints a short-lived signed **OIDC JWT** (`permissions: id-token: write`) containing verified claims (`repository`, `repository_owner`, `ref`, `environment`). The runner sends that JWT to Google's **Security Token Service (`sts.googleapis.com`)** targeting a Workload Identity Pool & Provider. Google verifies the JWT signature against GitHub's public JWKS, maps claims via `attribute_mapping`, evaluates the CEL `attribute_condition`, and issues a short-lived federated STS token—which is either used directly via `principalSet://` IAM bindings or exchanged at `iamcredentials.googleapis.com` for an impersonated Service Account OAuth 2.0 access token.
2. **Most dangerous misconfiguration:** Omitting **`attribute_condition`** on the GitHub OIDC Provider AND using overly broad bindings! Because `token.actions.githubusercontent.com` is shared by *every* GitHub user globally, omitting `assertion.repository_owner == 'your-org'` allows any stranger on GitHub to obtain federated tokens against your provider. Furthermore, for production deploy SAs, bind to a protected GitHub Environment or `main` branch (`assertion.ref == 'refs/heads/main'`), not just the entire repository.

---

### Q4: Why can't you define a Custom IAM Role at the **Folder** level, and how do you still apply a Custom Role to a Folder?
**Answer:**
GCP IAM strictly supports defining Custom Roles at **Organization** (`organizations/<ORG_ID>/roles/<id>`) or **Project** (`projects/<PROJECT_ID>/roles/<id>`) scope—**never at Folder scope**. To apply a Custom Role to a Folder, define the Custom Role at the **Organization level** and then create an IAM policy binding attaching that Org-level Custom Role (`organizations/<ORG_ID>/roles/myCustomRole`) onto the target Folder!

---

### Q5: What happens when a GCE VM has `roles/storage.admin` on its attached Service Account, yet `gcloud storage cp` fails with `403 Insufficient Authentication Scopes`?
**Answer:**
Compute Engine still evaluates legacy **VM OAuth Access Scopes** alongside IAM. The effective permissions of code calling the Metadata Server inside a GCE VM equal the **intersection** of `(Service Account IAM Roles) ∩ (VM Access Scopes)`. Because default VM scopes only include `devstorage.read_only`, writes fail regardless of IAM. Best practice: configure all GCE VMs with the broad `https://www.googleapis.com/auth/cloud-platform` scope and control actual permissions strictly via the User-Managed Service Account's IAM roles.

---

### Q6: Compare `google_project_iam_policy`, `google_project_iam_binding`, and `google_project_iam_member` in Terraform. When could choosing the wrong one cause a major outage?
**Answer:**
- **`google_project_iam_policy` (Authoritative — Whole Project):** Replaces the *entire* IAM policy of the project. If used carelessly, it **deletes Google-managed Service Agents** (`@gcp-sa-gkenode`, `@gcp-sa-cloudsql`) and human admin bindings not declared in that Terraform state, immediately causing a catastrophic outage across GKE, Cloud SQL, and Cloud Build!
- **`google_project_iam_binding` (Authoritative — Single Role):** Overwrites all members for *one specific role* (`roles/viewer`), wiping out bindings managed by other Terraform stacks or teams for that role.
- **`google_project_iam_member` (Additive — Single Pair):** Safely adds/removes only one `(role, member)` tuple without touching any other bindings. It is the safest enterprise default.

---

### Q7: What is the difference between `allAuthenticatedUsers` and `domain:acme-corp.com`?
**Answer:**
- **`allAuthenticatedUsers`** means **anyone on the internet signed into ANY Google account** (personal `@gmail.com`, competitor Workspace accounts, or any external GCP Service Account). Treat it almost identically to `allUsers` (public internet!).
- **`domain:acme-corp.com`** restricts access strictly to Google accounts and Google Groups belonging to your verified Cloud Identity / Google Workspace domain `acme-corp.com`.

---

### Q8: How does Google-Managed Service Agent differ from a Default Compute Engine Service Account?
**Answer:**
- **Default Compute Engine Service Account** (`<PROJECT_NUMBER>-compute@developer.gserviceaccount.com`) is a workload identity historically auto-granted `roles/editor`; you should **never** use it in production and should disable or de-privilege it via Org Policy `iam.automaticIamGrantsForDefaultServiceAccounts`.
- **Google-Managed Service Agent** (`service-<PROJECT_NUMBER>@gcp-sa-<service>.iam.gserviceaccount.com`) is Google's **control-plane** identity enabling managed services (GKE, Cloud SQL, Pub/Sub, Compute Engine) to act on resources inside your project (e.g., attaching disks, encrypting with CMEK KMS keys, creating snapshots). You must **never delete or strip default Service Agent roles**, or those managed services will break!

---

### Q9: How does GCP's **Privileged Access Manager (PAM)** differ from standard IAM Conditions with `request.time`?
**Answer:**
While an IAM Condition (`request.time < timestamp(...)`) provides static time-boxed expiration, someone with `resourcemanager.projects.setIamPolicy` still has to manually add the binding every time an engineer needs access. **Privileged Access Manager (PAM)** provides a complete self-service **Just-In-Time (JIT) governance workflow**: pre-approved Entitlements, ticket/incident justification capture, multi-step peer approval routing, automated short-lived IAM granting and guaranteed revocation, and dedicated audit reporting—eliminating standing admin privileges at scale.

---

### Q10: How does **IAM Policy Simulator** prevent production outages during least-privilege cleanups?
**Answer:**
When IAM Recommender suggests replacing a broad role like `roles/editor` with `roles/compute.viewer`, blindly applying it could break an infrequent monthly maintenance job. **Policy Simulator** replays the last **90 days of actual Cloud Audit Log API requests** against your proposed IAM policy diff and reports the exact API calls, principals, and resources whose access would shift from `GRANTED` to `NOT_GRANTED`—letting you verify safety before applying a single IAM change.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
