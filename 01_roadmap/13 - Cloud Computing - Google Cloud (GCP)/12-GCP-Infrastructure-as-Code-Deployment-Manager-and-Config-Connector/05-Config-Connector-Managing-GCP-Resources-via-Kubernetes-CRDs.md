# Config Connector: Managing GCP Resources via Kubernetes CRDs

> **Module Focus:** Architecting and operating **Google Cloud Config Connector** inside GKE—managing Cloud SQL, Pub/Sub, Cloud Storage, IAM, and Cloud KMS declaratively via Kubernetes CRDs with continuous self-healing drift reconciliation, Namespaced vs. Cluster mode isolation, Workload Identity Federation, deletion safety annotations, and unified GitOps with Config Sync / ArgoCD.

---

## 1. What Is Config Connector and Why Does It Eliminate Drift?

**Config Connector** is a Google-managed Kubernetes Operator addon for GKE (and GKE Enterprise / Anthos clusters) that extends the Kubernetes API with **hundreds of Custom Resource Definitions (CRDs)** representing Google Cloud resources (`SQLInstance`, `StorageBucket`, `PubSubTopic`, `IAMPolicyMember`, `KMSCryptoKey`, `ComputeAddress`, `SpannerInstance`, etc.).

Unlike Terraform—which is **edge-triggered** (only reconciles when a human or CI pipeline runs `terraform apply`)—Config Connector is **level-triggered**:

```
┌────────────────────────────────────────────────────────────────────────────┐
│                         GKE Control Plane / Cluster                        │
│                                                                            │
│   GitOps Controller (Config Sync / ArgoCD)                                 │
│          │ applies Kubernetes YAML manifests (App + GCP CRDs)              │
│          ▼                                                                 │
│   Kubernetes API Server / etcd (Desired State: SQLInstance, StorageBucket) │
│          ▲                                                                 │
│          │ watches CRDs & writes live status conditions (Ready: True)      │
│   ┌──────┴──────────────────────────────────────────────────────────────┐  │
│   │  cnrm-system Namespace                                              │  │
│   │  • cnrm-controller-manager-<namespace> (Reconciliation Loop)        │  │
│   │  • Authenticates via GKE Workload Identity Federation (zero keys!)  │  │
│   └──────────────────────────────┬──────────────────────────────────────┘  │
└──────────────────────────────────┼─────────────────────────────────────────┘
                                   │ Continuous Reconciliation (~every 10 min
                                   │ + instant reconcile on manifest update)
                                   ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                         Google Cloud Resource APIs                         │
│   • Cloud SQL (SQLInstance, SQLDatabase, SQLUser)                          │
│   • Cloud Storage (StorageBucket)                                          │
│   • Pub/Sub (PubSubTopic, PubSubSubscription)                              │
│   • Cloud IAM (IAMPolicyMember, IAMServiceAccount)                         │
└────────────────────────────────────────────────────────────────────────────┘
```

### Continuous Drift Self-Healing in Action

Suppose a developer manually logs into the Google Cloud Console during an incident and disables automated backups on a Cloud SQL instance or deletes a Pub/Sub subscription. Within minutes (typically every ~10 minutes by default reconciliation interval, with jitter), `cnrm-controller-manager` detects that actual GCP state diverges from the Kubernetes CRD specification and **automatically restores the declared configuration**, emitting a Kubernetes `Event` and updating `.status.conditions`.

---

## 2. Architecture Modes: Namespaced Mode vs. Cluster Mode

When installing Config Connector on GKE, you must choose between two tenancy modes. **For any multi-team production cluster, always choose Namespaced Mode.**

| Feature | Namespaced Mode *(Production Best Practice)* | Cluster Mode *(Single-Tenant / Dev Only)* |
| :--- | :--- | :--- |
| **Controller Pod Topology** | Spawns a dedicated `cnrm-controller-manager-<namespace>` pod per configured Kubernetes namespace | Single shared `cnrm-controller-manager-0` pod for the entire cluster |
| **GCP IAM Blast Radius** | **Strictly isolated per team/namespace:** Each namespace binds to its own least-privilege GCP Service Account via `ConfigConnectorContext` | **High blast radius:** One over-privileged GCP Service Account manages all resources across all namespaces |
| **Target GCP Projects** | Team A's namespace can target `acme-payments-prod` while Team B's namespace targets `acme-orders-prod` | All resources default to one SA's scope unless carefully guarded |
| **Multi-Team RBAC** | Kubernetes RBAC prevents Team A from creating CRDs in Team B's namespace or escalating to Team B's GCP SA | Risk of cross-namespace privilege escalation if any user can create CRDs |
| **CRD Configuration Object** | `ConfigConnector` (`mode: namespaced`) + per-namespace `ConfigConnectorContext` | `ConfigConnector` (`mode: cluster`) only |

---

## 3. Enabling Config Connector on GKE with Workload Identity

### 3.1 Console UI Path

1. Open **Google Cloud Console → Kubernetes Engine → Clusters**.
2. Select your cluster → **Features** tab → **Config Connector** → click **Edit** → check **Enable Config Connector**.
3. Ensure **Workload Identity** is already enabled on the cluster (mandatory prerequisite for keyless Config Connector operation).

### 3.2 CLI Setup (`gcloud` + Workload Identity Binding)

```bash
export HOST_PROJECT="acme-platform-gke-prod"
export TEAM_PROJECT="acme-payments-prod"
export CLUSTER_NAME="gke-platform-us-central1"
export REGION="us-central1"
export K8S_NAMESPACE="payments-infra"
export KCC_SA_NAME="kcc-payments-sa"
export KCC_SA_EMAIL="${KCC_SA_NAME}@${TEAM_PROJECT}.iam.gserviceaccount.com"

# 1. Enable the Config Connector addon on an existing GKE cluster (Workload Identity must be enabled)
gcloud container clusters update "${CLUSTER_NAME}" \
  --project="${HOST_PROJECT}" \
  --region="${REGION}" \
  --update-addons=ConfigConnector=ENABLED

# 2. Create a dedicated least-privilege GCP Service Account for the "payments-infra" namespace
gcloud iam service-accounts create "${KCC_SA_NAME}" \
  --project="${TEAM_PROJECT}" \
  --display-name="Config Connector SA for payments-infra namespace"

# 3. Grant scoped roles ONLY on the target team project (never broad roles/owner!)
for ROLE in "roles/cloudsql.admin" "roles/pubsub.admin" "roles/storage.admin" "roles/iam.securityAdmin"; do
  gcloud projects add-iam-policy-binding "${TEAM_PROJECT}" \
    --member="serviceAccount:${KCC_SA_EMAIL}" \
    --role="${ROLE}"
done

# 4. Bind the GKE Workload Identity KSA in cnrm-system to the GCP Service Account
gcloud iam service-accounts add-iam-policy-binding "${KCC_SA_EMAIL}" \
  --project="${TEAM_PROJECT}" \
  --role="roles/iam.workloadIdentityUser" \
  --member="serviceAccount:${HOST_PROJECT}.svc.id.goog[cnrm-system/cnrm-controller-manager-${K8S_NAMESPACE}]"
```

### 3.3 Activating Namespaced Mode (`ConfigConnector` + `ConfigConnectorContext`)

```yaml
# 01-configconnector-operator.yaml (Cluster-level operator mode)
apiVersion: core.cnrm.cloud.google.com/v1beta1
kind: ConfigConnector
metadata:
  name: configconnector.core.cnrm.cloud.google.com
spec:
  mode: namespaced
---
# 02-payments-namespace-context.yaml (Per-team isolated tenant namespace)
apiVersion: v1
kind: Namespace
metadata:
  name: payments-infra
  annotations:
    # Default target GCP project for all CRDs applied inside this namespace
    cnrm.cloud.google.com/project-id: "acme-payments-prod"
---
apiVersion: core.cnrm.cloud.google.com/v1beta1
kind: ConfigConnectorContext
metadata:
  name: configconnectorcontext.core.cnrm.cloud.google.com
  namespace: payments-infra
spec:
  googleServiceAccount: "kcc-payments-sa@acme-payments-prod.iam.gserviceaccount.com"
  stateIntoSpec: Absent # Prevents Config Connector from mutating GitOps-managed spec fields!
```

> **Crucial GitOps Setting (`stateIntoSpec: Absent`):** By default in older versions, Config Connector wrote GCP server-defaulted fields back into the CRD `.spec`, causing endless out-of-sync diffs in ArgoCD and Config Sync. Setting `stateIntoSpec: Absent` keeps `.spec` clean and strictly aligned with Git!

---

## 4. Production Config Connector CRD Manifests

Below is a realistic, production-hardened bundle provisioning a **Cloud SQL PostgreSQL instance**, **GCS bucket**, **Pub/Sub topic**, and **additive IAM policy member** inside the `payments-infra` namespace:

```yaml
# payments-cloud-resources.yaml
apiVersion: sql.cnrm.cloud.google.com/v1beta1
kind: SQLInstance
metadata:
  name: payments-ledger-pg
  namespace: payments-infra
  annotations:
    cnrm.cloud.google.com/project-id: "acme-payments-prod"
    # SAFETY GUARD: Deleting this YAML in Git will NOT drop the production database!
    cnrm.cloud.google.com/deletion-policy: "abandon"
spec:
  databaseVersion: POSTGRES_16
  region: us-central1
  settings:
    tier: db-custom-4-15360
    availabilityType: REGIONAL
    diskAutoresize: true
    backupConfiguration:
      enabled: true
      pointInTimeRecoveryEnabled: true
    ipConfiguration:
      ipv4Enabled: false
      privateNetworkRef:
        external: "projects/acme-net-host-prod/global/networks/shared-vpc-prod"
---
apiVersion: storage.cnrm.cloud.google.com/v1beta1
kind: StorageBucket
metadata:
  name: acme-payments-prod-settlements
  namespace: payments-infra
  annotations:
    cnrm.cloud.google.com/force-destroy: "false"
    cnrm.cloud.google.com/deletion-policy: "abandon"
spec:
  location: US-CENTRAL1
  storageClass: STANDARD
  uniformBucketLevelAccess: true
  publicAccessPrevention: enforced
  versioning:
    enabled: true
---
apiVersion: pubsub.cnrm.cloud.google.com/v1beta1
kind: PubSubTopic
metadata:
  name: payments-settled-events
  namespace: payments-infra
spec:
  messageRetentionDuration: "604800s"
---
apiVersion: iam.cnrm.cloud.google.com/v1beta1
kind: IAMPolicyMember
metadata:
  name: payments-app-pubsub-publisher
  namespace: payments-infra
spec:
  member: "serviceAccount:payments-api@acme-payments-prod.iam.gserviceaccount.com"
  role: "roles/pubsub.publisher"
  resourceRef:
    apiVersion: pubsub.cnrm.cloud.google.com/v1beta1
    kind: PubSubTopic
    name: payments-settled-events
```

### Cross-Resource References (`resourceRef`)

Notice how `IAMPolicyMember` references `PubSubTopic` via `resourceRef` instead of hardcoding project URLs. Config Connector automatically handles dependency ordering: if `payments-settled-events` does not exist yet, `IAMPolicyMember` stays in `DependencyNotFound` and retries automatically with exponential backoff until the topic becomes `Ready`.

---

## 5. Essential Annotations & Adopting Existing GCP Resources

| Annotation | Values / Example | Purpose |
| :--- | :--- | :--- |
| **`cnrm.cloud.google.com/project-id`** | `"acme-payments-prod"` | Overrides the namespace default target GCP project (can also use `folder-id` or `organization-id`). |
| **`cnrm.cloud.google.com/deletion-policy`** | `"abandon"` *(default: delete)* | **Critical for stateful resources:** Keeps the underlying GCP resource alive if the Kubernetes manifest is deleted. |
| **`cnrm.cloud.google.com/management-conflict-prevention-policy`** | `"resource"` or `"none"` | Prevents two different Config Connector clusters from fighting over the same GCP resource by stamping a lease label. |
| **`cnrm.cloud.google.com/state-into-spec`** | `"absent"` | Stops KCC from backfilling GCP defaults into `.spec` (required for clean ArgoCD / Config Sync diffs). |
| **`cnrm.cloud.google.com/force-destroy`** | `"false"` / `"true"` | Controls whether `StorageBucket` deletion fails if objects still exist inside the bucket. |

### Acquiring (Adopting) an Existing GCP Resource

Config Connector acquires an existing GCP resource automatically when you create a CRD whose `metadata.name` (or `spec.resourceID`) matches the live GCP resource name inside the same project.

- Use **`spec.resourceID`** whenever the existing GCP resource name is not a valid Kubernetes object name (for example, contains underscores or uppercase letters) or when you want a cleaner Kubernetes object name:
  ```yaml
  metadata:
    name: legacy-billing-bucket
  spec:
    resourceID: "acme_legacy_billing_archive_01"
  ```
- Export existing GCP resources directly into ready-to-apply Config Connector YAML using:
  ```bash
  gcloud beta resource-config bulk-export \
    --project="acme-payments-prod" \
    --resource-format=krm \
    --path="./kcc-manifests"
  ```

---

## 6. Unified App + Infrastructure GitOps (Config Sync & ArgoCD)

Config Connector shines brightest when paired with **Config Sync** (GKE Enterprise) or **ArgoCD**:

```
Git Repo (payments-service/)
├── k8s/
│   ├── deployment.yaml           ◄── Application microservice
│   ├── service.yaml
│   └── serviceaccount.yaml       ◄── K8s Workload Identity SA
└── gcp-infra/
    ├── sql-instance.yaml         ◄── Config Connector SQLInstance
    ├── pubsub-topic.yaml         ◄── Config Connector PubSubTopic
    └── iam-policy-member.yaml    ◄── Binds app SA to PubSub & Cloud SQL
```

1. A developer opens **one Pull Request** adding a new Pub/Sub topic and updating their microservice code to publish to it.
2. Platform Policy Controller (OPA Gatekeeper) validates both K8s and GCP CRDs at admission time (e.g., blocking any `StorageBucket` where `uniformBucketLevelAccess != true` or `SQLInstance` with `ipv4Enabled: true`).
3. Once merged, **Config Sync / ArgoCD** applies both folders to GKE. Config Connector provisions the GCP resources, and the microservice boots seamlessly using Workload Identity.

---

## 7. Inspecting & Verifying Config Connector with `kubectl`

```bash
# 1. Verify the operator and per-namespace controller pods are healthy
kubectl get pods -n cnrm-system

# 2. Check all Config Connector managed resources in the team namespace
kubectl get gcp -n payments-infra

# 3. Inspect reconciliation status and error messages on a specific CRD
kubectl describe sqlinstance payments-ledger-pg -n payments-infra

# 4. Wait programmatically until a Cloud SQL instance reaches Ready=True
kubectl wait --for=condition=Ready sqlinstance/payments-ledger-pg \
  -n payments-infra --timeout=15m

# 5. Stream controller logs for debugging API permission or dependency issues
kubectl logs -n cnrm-system \
  -l cnrm.cloud.google.com/component=cnrm-controller-manager \
  -l cnrm.cloud.google.com/scoped-namespace=payments-infra \
  --tail=100
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - GCP Terraform Remote State Storage in GCS with State Locking](./04-GCP-Terraform-Remote-State-Storage-in-GCS-with-State-Locking.md) | [Index](../../../README.md) | [06 - Automating IaC Pipelines with Cloud Build and Terraform →](./06-Automating-IaC-Pipelines-with-Cloud-Build-and-Terraform.md) |
