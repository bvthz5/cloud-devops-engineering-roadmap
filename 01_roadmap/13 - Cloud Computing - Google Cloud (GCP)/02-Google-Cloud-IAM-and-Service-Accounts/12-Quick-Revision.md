# 12 - Quick Revision Cheat Sheet: Google Cloud IAM & Service Accounts

Ultra-dense exam & interview summary covering GCP IAM mechanics, Service Accounts, WIF, and Zero-Trust Governance.

---

## 1. IAM Evaluation Order (Memorize!)
1. **IAM Deny Policies** (Org → Folder → Project) → **Explicit DENY always wins** (even over `roles/owner`, unless in `exceptionPrincipals`).
2. **Principal Access Boundary (PAB) / VPC Service Controls** → Perimeter boundary enforcement.
3. **IAM Allow Policies** (Additive Union: Org ∪ Folders ∪ Project ∪ Resource) → Matches `(Principal + Role + CEL Condition == true)`.
4. **Implicit Default Deny** → If no Allow matches, `403 PERMISSION_DENIED`.

---

## 2. Role Types & Limits

| Role Type | Syntax | IAM Conditions? | Scopes Supported | Best Practice |
| :--- | :--- | :---: | :--- | :--- |
| **Basic (Primitive)** | `roles/owner`, `editor`, `viewer` | ❌ No | Bind anywhere | **Avoid in Production** (even `viewer` reads sensitive data; `editor` has ~7k perms) |
| **Predefined** | `roles/<svc>.<name>` | ✅ Yes | Bind anywhere | **Default first choice** (Google auto-maintains) |
| **Custom** | `organizations/<ID>/roles/<id>` or `projects/<ID>/roles/<id>` | ✅ Yes | Define at **Org or Project ONLY** (NEVER Folder!) | Use only when Predefined is too broad; 300/Org, 300/Project; 7-day soft delete + 30-day purge |

---

## 3. Service Account Types & Keyless Auth Matrix

| SA Type | Email Pattern | Production Rule |
| :--- | :--- | :--- |
| **User-Managed SA** | `<name>@<PROJECT_ID>.iam.gserviceaccount.com` | **1 dedicated SA per workload/microservice.** Zero perms by default. |
| **Default SA** | `<NUM>-compute@developer.gserviceaccount.com` / `<ID>@appspot.gserviceaccount.com` | **Disable / de-privilege!** Block auto `roles/editor` via `iam.automaticIamGrantsForDefaultServiceAccounts`. |
| **Google-Managed Service Agent** | `service-<NUM>@gcp-sa-<svc>.iam.gserviceaccount.com` | **Never delete!** Required by GKE, Cloud SQL, Compute, CMEK control planes. |

### Key Impersonation & Federation Roles
- **`roles/iam.serviceAccountUser`** (`actAs`): Attach an SA to GCE / Cloud Run / Cloud Functions. **Always bind on the SA resource, NEVER at project level!**
- **`roles/iam.serviceAccountTokenCreator`** (`getAccessToken`, `signBlob`): Mint short-lived tokens directly (`--impersonate-service-account`, Terraform impersonation, GCS V4 Signed URLs).
- **`roles/iam.workloadIdentityUser`**: Allow external OIDC/AWS/Azure `principalSet://` (WIF) or GKE KSA to impersonate a GSA.

---

## 4. Workload Identity Federation (WIF) Checklist
- Flow: External IdP (GitHub OIDC / AWS SigV4 / Azure OIDC) → **`sts.googleapis.com`** (verifies token + evaluates **`attribute_condition`**) → Direct `principalSet://` OR `iamcredentials.googleapis.com` SA Impersonation.
- **Always** use numeric **Project Number** (not Project ID) in `workload_identity_provider` and `principalSet://` paths!
- **Always** enforce `attribute_condition` (e.g., `assertion.repository_owner == 'my-org'`) on GitHub OIDC providers!
- GitHub Actions YAML **must** include `permissions: { id-token: write }`.

---

## 5. Essential `gcloud` CLI Commands

```bash
# Impersonate SA cleanly (zero JSON keys!)
gcloud compute instances list --impersonate-service-account="sa-ops@prj.iam.gserviceaccount.com"
gcloud auth application-default login --impersonate-service-account="sa-tf@prj.iam.gserviceaccount.com"

# Audit & Delete Legacy User-Managed JSON Keys
gcloud iam service-accounts keys list --iam-account="$SA" --managed-by="user"
gcloud iam service-accounts keys delete "<KEY_ID>" --iam-account="$SA"

# Policy Intelligence & PAM JIT
gcloud policy-troubleshoot iam "//storage.googleapis.com/projects/_/buckets/bkt" \
  --principal-email="$SA" --permission="storage.objects.get"
gcloud recommender recommendations list --location=global --recommender=google.iam.policy.Recommender
gcloud pam grants create --entitlement="prod-admin" --requested-duration="3600s" --justification="INC-123" --location=global
```

---

## 6. Rapid-Fire Exam & Interview Gotchas
- **`allAuthenticatedUsers` = Public Internet (any Gmail account)!** Use `domain:company.com` or Google Groups for internal access.
- **Terraform IAM Trap:** Always use `google_*_iam_member` (additive); `google_project_iam_policy` overwrites the entire project IAM and deletes Google Service Agents!
- **GCE Legacy Scopes:** Set `--scopes=cloud-platform` on GCE VMs so IAM roles—not legacy access scopes—control access.
- **Max 1,500 principals per IAM Allow Policy:** Always assign human roles to **Google Groups**, never individual emails.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (03-Google-Cloud-VPC-Subnets-and-Cloud-Router) →](../03-Google-Cloud-VPC-Subnets-and-Cloud-Router/01-GCP-Global-VPC-Architecture-Auto-vs-Custom-Subnets.md) |
