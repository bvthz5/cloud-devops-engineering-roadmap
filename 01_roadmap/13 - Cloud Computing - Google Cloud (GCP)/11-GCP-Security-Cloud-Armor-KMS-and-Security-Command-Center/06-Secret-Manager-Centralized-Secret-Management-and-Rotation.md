# Secret Manager: Centralized Secret Management and Rotation

Google Cloud **Secret Manager** is a fully managed, high-availability, versioned vault for sensitive application credentials—database passwords, third-party API keys, TLS private keys, OAuth secrets, and signing tokens. Instead of committing `.env` files to Git, embedding secrets inside Terraform state or Docker images, or relying on base64-encoded Kubernetes Secrets in etcd, Secret Manager centralizes secret storage with per-secret IAM least privilege, regional CMEK encryption, native Cloud Run/GKE/Cloud Build mounting, event-driven rotation, and granular audit trails.

---

## 1. Secret Manager Resource Model: Secrets, Versions & Aliases

Secret Manager strictly separates **Secret metadata** from **immutable Secret payload bytes** (up to **64 KiB** per version):

```text
Secret: projects/prod-app-01/secrets/orders-db-password
  ├── Metadata: Replication Policy (User-Managed EU + CMEK), Labels, Rotation Schedule, TTL
  ├── IAM Policy: roles/secretmanager.secretAccessor -> orders-api-sa@...
  ├── Version Aliases:
  │     ├── "prod"     ──► Version 3  (Pinned by production workloads)
  │     ├── "canary"   ──► Version 4  (Tested by canary deployment)
  │     └── "previous" ──► Version 2  (Instant rollback pointer)
  └── Immutable Secret Versions:
        ├── Version 1 [DESTROYED]  (Cryptographically wiped, irreversible)
        ├── Version 2 [DISABLED]   (Cannot be accessed, can be re-enabled)
        ├── Version 3 [ENABLED]    (Active production password)
        └── Version 4 [ENABLED]    ◄── "latest" alias always resolves here
```

### Why Named Version Aliases Beat `latest` in Production
- Referencing `latest` means that the moment a rotation script or engineer adds a broken version `4`, **every newly scaled Cloud Run instance or restarted GKE pod immediately ingests the broken secret!**
- **Best Practice:** Point production workloads to a **named Version Alias** (e.g., `prod -> 3`) or pinned numeric version. Stage new credentials as `canary -> 4`, run automated smoke tests, and atomically update the `prod` alias to `4`—giving you instant rollback without redeploying application manifests.

---

## 2. Replication Policies & Data Residency

When creating a Secret, you choose an immutable replication strategy:

| Replication Mode | How Secret Data Is Stored | CMEK Support | Best Used For |
| :--- | :--- | :--- | :--- |
| **Automatic (`automatic`)** | Globally replicated across Google-managed locations for maximum low-latency global availability | Optional global CMEK (single key) | Global multi-region apps without strict regional residency constraints |
| **User-Managed (`user_managed`)** | Encrypted payloads stored **strictly inside explicitly chosen regions** (e.g., `us-central1` + `us-east1` or `europe-west3` + `europe-west4`) | **Per-region regional CMEK** (matches each replica's Cloud KMS region) | Regulated workloads (GDPR, financial sovereignty, regional CMEK Org Policies) |

> **Regional Secrets (Preview/GA):** For ultra-strict data sovereignty where even Secret *metadata* and control-plane API calls must never leave a single region, Secret Manager also supports **Regional Secrets** (`projects/{p}/locations/{region}/secrets/{s}`), pinning both metadata and encrypted payloads strictly inside one region.

---

## 3. IAM Least Privilege (Per-Secret Scoping)

**Never grant `roles/secretmanager.secretAccessor` at the Project level**—doing so allows a compromised frontend microservice to read payment-gateway private keys and production database root passwords! Always bind IAM roles on **individual Secrets**.

| IAM Role | Permissions | Intended Principal |
| :--- | :--- | :--- |
| `roles/secretmanager.secretAccessor` | Read payload bytes (`secretmanager.versions.access`). Cannot list other secrets or modify versions. | Application runtime Service Account (scoped to *one* secret!) |
| `roles/secretmanager.secretVersionAdder` | Append a new immutable version (`versions.add`). Cannot read existing secrets or destroy versions. | Automated rotation Cloud Run Function / CI secret sync |
| `roles/secretmanager.secretVersionManager` | Enable, disable, destroy versions, and move Version Aliases. | Release engineering / rotation orchestrator |
| `roles/secretmanager.viewer` | Inspect secret metadata, labels, and version states. **Cannot read plaintext payload!** | Security auditors, monitoring, Terraform plan reviewers |
| `roles/secretmanager.admin` | Full CRUD on secrets, versions, rotation configs, and IAM policies. | Platform / Security Administrators |

---

## 4. Event-Driven Automated Rotation & Secret Expiration

Secret Manager is database-agnostic—it does not hold network credentials to connect directly to Cloud SQL, MongoDB, or Stripe. Instead, it triggers **event-driven automated rotation via Cloud Pub/Sub**:

```text
+-----------------------+     1. Timer triggers     +------------------------+
| Secret Manager        |     SECRET_ROTATE event   | Cloud Pub/Sub Topic    |
| (rotation_period=30d) | ────────────────────────► | (secret-rotation-bus)  |
+-----------------------+                           +------------------------+
            ▲                                                   │
            │ 4. AddSecretVersion (new password)                │ 2. Push Trigger
            │    & promote "prod" alias                         ▼
            │                                       +------------------------+
            └───────────────────────────────────────│ Cloud Run Function     |
                                                    │ (Rotator Service)      |
                                                    +------------------------+
                                                                │
                                        3. Create/update DB user password
                                           (Dual-password / dual-user zero-downtime)
                                                                ▼
                                                    +------------------------+
                                                    | Cloud SQL / AlloyDB /  |
                                                    | External SaaS API      |
                                                    +------------------------+
```

### Zero-Downtime Rotation Pattern (Alternating Dual-User)
To rotate database credentials without dropping active connections:
1. Maintain two alternating DB users (`app_user_a` and `app_user_b`)—or dual passwords in PostgreSQL/MySQL.
2. When Pub/Sub fires `SECRET_ROTATE`, the Cloud Run rotator updates the **inactive** user's password in Cloud SQL, verifies login, writes the new JSON credential payload (`{user, password}`) as a new Secret Version, and updates the `prod` alias.
3. Applications pick up the new version on refresh/restart while existing connections authenticated with the previous user continue seamlessly until drained, after which the old version is disabled.

### Secret Expiration (`ttl` / `expire_time`)
For temporary partner API tokens, incident break-glass credentials, or short-lived sandbox secrets, configure `--ttl="24h"` or `--expire-time="2026-12-31T23:59:59Z"`. Secret Manager automatically purges the entire Secret and all its versions when the deadline arrives—eliminating forgotten zombie credentials.

---

## 5. Native Workload Integrations (Cloud Run, GKE, Cloud Build)

### 1. Cloud Run (Environment Variables & `tmpfs` Volume Mounts)
Cloud Run natively fetches secrets using the revision's runtime Service Account (requires `roles/secretmanager.secretAccessor`):
- **Environment Variable:** `--set-secrets="DB_PASS=orders-db-password:prod"` (simple, though env vars can accidentally appear in crash dumps).
- **In-Memory File Volume (`tmpfs`):** `--set-secrets="/secrets/db/pass=orders-db-password:prod"` (more secure; supports hot-reloading without redeploying when referencing `latest` or an updated alias!).

### 2. Google Kubernetes Engine (GKE)
Never store unencrypted credentials in GitOps YAML! Two production patterns (both using **Workload Identity Federation for GKE**):
- **Secret Manager Add-on / Secrets Store CSI Driver (`secrets-store.csi.k8s.io`):** Mounts secrets directly into each pod's in-memory `tmpfs` filesystem. **Secrets never touch Kubernetes etcd!** Best for high-security PCI/HIPAA clusters.
- **External Secrets Operator (ESO):** Synchronizes Secret Manager versions into standard Kubernetes `Secret` objects (useful for third-party Helm charts that strictly require `envFrom: secretRef`, combined with **GKE Application-Layer Secrets Encryption** using Cloud KMS CMEK).

### 3. Cloud Build (`availableSecrets`)
Inject registry tokens or signing keys securely into CI/CD steps without leaking plaintext into Cloud Build logs:
```yaml
steps:
  - name: 'node:20'
    entrypoint: 'bash'
    args: ['-c', 'npm config set //registry.npmjs.org/:_authToken=$$NPM_TOKEN && npm publish']
    secretEnv: ['NPM_TOKEN']
availableSecrets:
  secretManager:
    - versionName: 'projects/$PROJECT_ID/secrets/npm-publish-token/versions/prod'
      env: 'NPM_TOKEN'
```

---

## 6. Audit Logging & Monitoring Secret Access

By default, Cloud Audit Logs capture **Admin Activity** (creating secrets, adding versions, changing IAM), **NOT** every secret read!
- **Mandatory Production Step:** Enable **Data Access Audit Logs (`DATA_READ`)** for `secretmanager.googleapis.com` under **IAM & Admin -> Audit Logs**.
- Every single `AccessSecretVersion` API call is then recorded with caller identity, source IP, timestamp, and exact version number—enabling Event Threat Detection (SCC) and SIEM alerts if a production secret is read by an unexpected identity or outside a VPC-SC perimeter.

---

## 7. Implementation: Console UI, gcloud CLI & Terraform

### Google Cloud Console Path
1. Navigate to **Security -> Secret Manager** (`console.cloud.google.com/security/secret-manager`).
2. Click **+ Create Secret** -> provide name, paste or upload payload (or skip value if injecting via CI/CD), choose **Replication** (`User managed` -> select regions + regional **CMEK** keys), expand **Rotation** to bind a Pub/Sub topic and rotation period, or set **Expiration**.
3. Open the Secret -> **Permissions** tab -> grant `Secret Manager Secret Accessor` solely to the workload's dedicated Service Account.

### gcloud CLI Reference
```bash
export PROJECT_ID="prod-app-01"
export SECRET_NAME="orders-db-password"
export KMS_KEY_US_CENTRAL1="projects/prod-kms-01/locations/us-central1/keyRings/sec-ring/cryptoKeys/sm-cmek"

# 1. Enable API & create Secret with User-Managed replication, CMEK, and 30-day rotation
gcloud services enable secretmanager.googleapis.com --project="${PROJECT_ID}"

gcloud secrets create "${SECRET_NAME}" \
  --project="${PROJECT_ID}" \
  --replication-policy="user-managed" \
  --locations="us-central1" \
  --kms-key-name="${KMS_KEY_US_CENTRAL1}" \
  --topics="projects/${PROJECT_ID}/topics/secret-rotation-bus" \
  --rotation-period="30d" \
  --next-rotation-time="2026-12-31T02:00:00Z" \
  --labels="env=prod,service=orders"

# 2. Add an immutable Secret Version securely via stdin (avoid shell history leaks!)
printf "%s" "S3cur3-P@ssw0rd-2026!" | gcloud secrets versions add "${SECRET_NAME}" \
  --project="${PROJECT_ID}" \
  --data-file=-

# 3. Map the "prod" Version Alias to Version 1
gcloud secrets update "${SECRET_NAME}" \
  --project="${PROJECT_ID}" \
  --update-version-aliases="prod=1"

# 4. Grant per-secret Secret Accessor role to Cloud Run Service Account
gcloud secrets add-iam-policy-binding "${SECRET_NAME}" \
  --project="${PROJECT_ID}" \
  --member="serviceAccount:orders-api-sa@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"

# 5. Access the secret via the "prod" alias
gcloud secrets versions access "prod" \
  --secret="${SECRET_NAME}" \
  --project="${PROJECT_ID}"

# 6. Deploy Cloud Run service mounting the secret as an in-memory volume
gcloud run deploy orders-api \
  --image="us-central1-docker.pkg.dev/${PROJECT_ID}/apps/orders-api:v1.4" \
  --region="us-central1" \
  --service-account="orders-api-sa@${PROJECT_ID}.iam.gserviceaccount.com" \
  --set-secrets="/secrets/db/password=${SECRET_NAME}:prod"
```

### Terraform Configuration (`google_secret_manager_secret` & `google_secret_manager_secret_version`)
```hcl
resource "google_pubsub_topic" "secret_rotation" {
  name    = "secret-rotation-bus"
  project = var.app_project_id
}

# Allow Secret Manager Service Agent to publish rotation notifications
resource "google_pubsub_topic_iam_member" "sm_publisher" {
  project = var.app_project_id
  topic   = google_pubsub_topic.secret_rotation.name
  role    = "roles/pubsub.publisher"
  member  = "serviceAccount:service-${var.app_project_number}@gcp-sa-secretmanager.iam.gserviceaccount.com"
}

resource "google_secret_manager_secret" "orders_db_password" {
  secret_id = "orders-db-password"
  project   = var.app_project_id

  labels = {
    env     = "prod"
    service = "orders"
  }

  replication {
    user_managed {
      replicas {
        location = "us-central1"
        customer_managed_encryption {
          kms_key_name = var.cmek_key_us_central1
        }
      }
      replicas {
        location = "us-east1"
        customer_managed_encryption {
          kms_key_name = var.cmek_key_us_east1
        }
      }
    }
  }

  topics {
    name = google_pubsub_topic.secret_rotation.id
  }

  rotation {
    rotation_period    = "2592000s" # 30 days
    next_rotation_time = "2026-12-31T02:00:00Z"
  }

  version_aliases = {
    prod = "1"
  }

  depends_on = [google_pubsub_topic_iam_member.sm_publisher]
}

# NOTE: In production, prefer injecting secret payloads out-of-band or using
# Terraform ephemeral values / lifecycle ignore_changes so passwords stay out of tfstate!
resource "google_secret_manager_secret_version" "initial_bootstrap" {
  secret      = google_secret_manager_secret.orders_db_password.id
  secret_data = var.bootstrap_db_password

  lifecycle {
    ignore_changes = [secret_data]
  }
}

resource "google_secret_manager_secret_iam_member" "orders_api_accessor" {
  project   = var.app_project_id
  secret_id = google_secret_manager_secret.orders_db_password.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:orders-api-sa@${var.app_project_id}.iam.gserviceaccount.com"
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - VPC Service Controls Security Perimeters and Access Levels](./05-VPC-Service-Controls-Security-Perimeters-and-Access-Levels.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
