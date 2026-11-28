# Anthos Config Management (ACM): GitOps for Multi-Cluster

Managing Kubernetes manifests, RBAC policies, network policies, and security guardrails across 50+ clusters spanning GCP, AWS, Azure, and on-premises data centers via imperative CI/CD push scripts (`kubectl apply`) inevitably leads to **configuration drift**, credential sprawl, and inconsistent security posture.

**Anthos Config Management (ACM)**—now modularized in GKE Enterprise as **Config Sync** (declarative GitOps reconciliation) and **Policy Controller** (OPA Gatekeeper policy-as-code enforcement)—solves multi-cluster configuration and compliance at Fleet scale using a pull-based, continuously reconciled architecture.

---

## 1. Architecture of Config Sync & Policy Controller

```text
+--------------------------------+      +-----------------------------------+
|  Platform Admin Git / OCI Repo |      |  App Team Git / Helm Repo (xN)    |
|  - Namespaces & Quotas         |      |  - Deployments & Services         |
|  - RBAC & NetworkPolicies      |      |  - ConfigMaps & HTTPRoutes        |
|  - OPA ConstraintTemplates     |      |  (Scoped strictly to 1 Namespace) |
+---------------+----------------+      +-----------------+-----------------+
                |                                         |
                | Pull-Based Continuous Sync              | Delegated Pull Sync
                | (WIF / SSH / HTTPS / OCI / Helm)        | (Namespace Isolated)
                v                                         v
+======================================================================================+
|                   EVERY CLUSTER IN FLEET (GKE / EKS / AKS / On-Prem)                 |
|                                                                                      |
|  +-----------------------------+         +----------------------------------------+  |
|  |   Config Sync Reconcilers   |         |    Policy Controller (OPA Gatekeeper)  |  |
|  |  +-----------------------+  |         |  +----------------------------------+  |  |
|  |  | RootSync Reconciler   |  |         |  | Validating & Mutating Webhooks   |  |  |
|  |  | (Cluster-Wide Scope)  |--+-------->|  | (deny / warn / dryrun on API)    |  |  |
|  |  +-----------------------+  |         |  +----------------------------------+  |  |
|  |  +-----------------------+  |  Apply  |  +----------------------------------+  |  |
|  |  | RepoSync Reconcilers  |--+-------->|  | Continuous Audit Controller      |  |  |
|  |  | (Namespace Scope)     |  |         |  | (Flags existing drift violations)|  |  |
|  |  +-----------------------+  |         |  +----------------------------------+  |  |
|  |  +-----------------------+  |         +----------------------------------------+  |
|  |  | Drift Prevention      |  |                           |                         |
|  |  | Admission Webhook     |  |                           v                         |
|  |  +-----------------------+  |             +---------------------------+           |
|  +-----------------------------+             | Kubernetes API Server &   |           |
|                                              | etcd (Desired State Only) |           |
|                                              +---------------------------+           |
+======================================================================================+
```

---

## 2. Config Sync: Pull-Based Multi-Cluster GitOps

**Config Sync** is Google's enterprise GitOps operator installed inside each Fleet cluster. Instead of a central CI runner holding cluster-admin credentials for 100 clusters, each cluster's **Reconciler Manager** spawns dedicated reconciler Pods that continuously pull desired state from authoritative sources.

### Supported Artifact Sources
1. **Git Repositories** (GitHub, GitLab, Bitbucket, Cloud Source Repositories) — authenticated via **Workload Identity Federation / GCP Service Account** (keyless), SSH keys, GitHub App tokens, or HTTPS tokens.
2. **OCI Images** (`spec.sourceType: oci`) — pre-rendered Kubernetes manifests packaged as immutable OCI artifacts in **Artifact Registry** (eliminates Git runtime dependencies and enables immutable artifact signing/provenance!).
3. **Helm Charts** (`spec.sourceType: helm`) — directly pulls and renders versioned Helm charts from Artifact Registry or Helm repositories with inline `values` overrides.

### `RootSync` vs `RepoSync` (Multi-Repo Delegation)

| Dimension | **`RootSync` (`configsync.gke.io/v1beta1`)** | **`RepoSync` (`configsync.gke.io/v1beta1`)** |
| :--- | :--- | :--- |
| **Owner** | Platform / Fleet Admin Team | Delegated Application / Product Team |
| **Location** | Lives in `config-management-system` namespace | Lives inside the team's own namespace (e.g., `payments`) |
| **Permissions** | Cluster-wide (`cluster-admin` or custom ClusterRole) | Strictly bound to a team-specific KSA + `RoleBinding` inside that single namespace |
| **Managed Resources** | `Namespace`, `ClusterRole`, `CRD`, `ResourceQuota`, `NetworkPolicy`, `ConstraintTemplate`, `RepoSync` definitions | `Deployment`, `Service`, `ConfigMap`, `HTTPRoute`, `HorizontalPodAutoscaler` |
| **Blast Radius** | Entire cluster (or Fleet via Fleet Default Config) | Confined to a single namespace—cannot modify cluster resources or other teams' namespaces |

### Unstructured vs Hierarchical Repository Formats
- **Unstructured Format (`sourceFormat: unstructured`) — Recommended Default**:
  - Allows any directory layout, Kustomize overlays, or plain YAML files.
  - Supports **`ClusterSelector`** annotations (`configmanagement.gke.io/cluster-selector: prod-eu-clusters`) so a single Git repository can selectively deploy manifests only to clusters matching specific Fleet membership labels (e.g., `env: prod`, `region: eu`).
- **Hierarchical Format (`sourceFormat: hierarchy`) — Legacy**:
  - Enforces a rigid folder tree (`system/`, `cluster/`, `clusterregistry/`, `namespaces/`).
  - Supports "abstract namespaces" where policies placed in a parent directory automatically inherit down to child namespaces, though Google now recommends **Unstructured + Kustomize/Helm + Fleet Scopes** for new deployments.

### Drift Auto-Remediation & Real-Time Drift Prevention
Config Sync provides two layers of protection against rogue manual changes (`kubectl edit` / `kubectl delete`):
1. **Continuous Self-Healing (Auto-Remediation)**: The reconciler detects when an object in `etcd` deviates from Git/OCI (via Kubernetes watches and periodic sync loops) and automatically overwrites the cluster state back to the declared Git commit within seconds.
2. **Active Drift Prevention (`spec.override.enableShellInRendering` / `preventDrift: true`)**: Deploys a Kubernetes **Validating Admission Webhook** that intercepts any manual `kubectl` mutation against a Config Sync-managed object and **immediately rejects the modification** before it ever hits `etcd`, except when performed by the reconciler itself!

---

## 3. Policy Controller (OPA Gatekeeper Enterprise)

**Policy Controller** embeds **Open Policy Agent (OPA) Gatekeeper** as a managed GKE Enterprise Fleet feature to enforce security, operational, and regulatory compliance guardrails **at admission time** (blocking bad manifests before Pods start) and **continuously via background audit** (flagging pre-existing violations).

### Core CRD Architecture
1. **`ConstraintTemplate`**: Defines the reusable policy schema (input parameters) and the **Rego** policy logic.
2. **`Constraint`**: Instantiates a `ConstraintTemplate` with specific parameters, target Kubernetes API groups/kinds (`match`), excluded namespaces (`excludedNamespaces`), and an `enforcementAction`.

### Safe Rollout Lifecycle via `enforcementAction`

| `enforcementAction` | Admission Behavior | Best Practice Rollout Phase |
| :--- | :--- | :--- |
| **`dryrun`** | **Allows** all requests; logs every violation into the Constraint's `.status.violations` array and Cloud Logging / Policy Controller Dashboard. | **Day 1 (Mandatory)**: Deploy new policies in `dryrun` for 1–2 weeks to discover legacy workloads that would break before flipping enforcement on. |
| **`warn`** | **Allows** requests, but returns an interactive warning message directly in the developer's `kubectl` terminal or CI/CD output. | **Day 14**: Notify development teams of upcoming enforcement deadlines without blocking emergency hotfixes. |
| **`deny`** | **Hard Block**: Kubernetes API server rejects the `CREATE`/`UPDATE` request with a descriptive policy error message. | **Production Steady State**: Enforce security & compliance invariants strictly across all Fleet clusters. |

### Built-In Enterprise Compliance Policy Bundles
Instead of writing hundreds of Rego policies from scratch, Policy Controller ships with Google-maintained, versioned **Policy Bundles** that can be enabled via a single CLI command or GitOps manifest:
- **Pod Security Standards (PSP Replacement)**: `pss-baseline-v2022` and `pss-restricted-v2022` (blocks privileged containers, `hostNetwork`, `hostPID`, root UIDs, and unsafe capabilities).
- **CIS Kubernetes Benchmark**: `cis-k8s-v1.5.1` (enforces CIS benchmark admission rules).
- **PCI-DSS v3.2.1**: `pci-dss-v3.2.1` (financial payment card workload controls).
- **NIST SP 800-190**: `nist-sp-800-190` (application container security guide).
- **Policy Essentials**: `policy-essentials-v2022` (requires CPU/memory requests & limits, forbids `:latest` image tags, requires readiness/liveness probes).

### Advanced Policy Capabilities: Referential Constraints & Mutation
- **Referential Constraints**: Standard policies inspect a single incoming manifest in isolation. By syncing cluster object types (e.g., `Ingress`, `HTTPRoute`, `Service`) into OPA's in-memory cache via the Gatekeeper `Config` resource, Policy Controller can evaluate cross-object rules—for example, **blocking a new `Ingress` if another namespace already claims the same hostname (`api.example.com`)**.
- **Mutating Webhooks (`Assign`, `AssignMetadata`, `ModifySet`)**: Automatically modify incoming objects during admission—for example, injecting `securityContext.seccompProfile.type: RuntimeDefault` onto every Pod or automatically adding `cost-center` labels when absent.

---

## 4. Hierarchy Controller (HNC) & Modern Fleet Evolution

Earlier versions of Anthos Config Management included **Hierarchy Controller (HNC)** to create parent-child namespace hierarchies (`team-parent` → `app-subnamespace`) that propagated `RoleBinding`s, `NetworkPolicy`s, and `ResourceQuota`s downwards, enabling self-service subnamespace creation without granting `cluster-admin`.

> **Modern Architectural Guidance**: While HNC still exists in open-source Kubernetes, Google Cloud **deprecated HNC inside ACM/Config Management** in favor of **Fleet Scopes (Teams)** paired with **Namespace Sameness** and **Config Sync (`RootSync` + `RepoSync`)**, which provide cleaner multi-cluster tenancy, team-scoped Cloud Logging/Monitoring, and zero custom subnamespace webhook latency.

---

## 5. Fleet Default Configuration (Zero-Touch Day-0 Bootstrapping)

A major operational pain point at scale is remembering to install and configure Config Sync and Policy Controller every time a new cluster is provisioned.

**GKE Enterprise Fleet Default Configuration** solves this declaratively:
- Platform admins configure a **Fleet-level default spec** for `configmanagement` (pointing to a bootstrap Git/OCI repository) and `policycontroller` (enabling `pss-restricted` + `policy-essentials`).
- The moment any new GKE cluster joins the Fleet—whether created via Terraform, Console, or CI/CD—GKE Enterprise **automatically installs Config Sync and Policy Controller** and synchronizes the bootstrap `RootSync` before a single application workload is deployed!

---

## 6. Production Manifests, Console UI, CLI & Terraform

### Google Cloud Console Navigation
- **Config Sync Dashboard**: **Kubernetes Engine** → **Features** → **Config** — shows real-time Git commit SHA, sync status (`SYNCED`, `PENDING`, `ERROR`), and drift counts across every cluster in the Fleet.
- **Policy Controller Dashboard**: **Kubernetes Engine** → **Features** → **Policy** — visualizes compliance posture across CIS/PCI/PSS bundles, top violated constraints, and per-cluster audit violation drilldowns.

### Production YAML Manifests

#### 1. Platform `RootSync` (Unstructured GitOps + Drift Prevention + Workload Identity)
```yaml
apiVersion: configsync.gke.io/v1beta1
kind: RootSync
metadata:
  name: root-sync
  namespace: config-management-system
spec:
  sourceFormat: unstructured
  git:
    repo: https://github.com/enterprise-org/fleet-platform-config.git
    branch: main
    dir: base-platform
    auth: gcpserviceaccount
    gcpServiceAccountEmail: config-sync-reader@enterprise-fleet-host.iam.gserviceaccount.com
  override:
    statusMode: enabled
```

#### 2. Delegated Team `RepoSync` (Namespace-Scoped GitOps)
```yaml
apiVersion: configsync.gke.io/v1beta1
kind: RepoSync
metadata:
  name: payments-repo-sync
  namespace: payments
spec:
  sourceFormat: unstructured
  sourceType: oci
  oci:
    image: us-central1-docker.pkg.dev/payments-prod/gitops-manifests/payments-app:v2.4.1
    auth: gcpserviceaccount
    gcpServiceAccountEmail: payments-sync-sa@payments-prod.iam.gserviceaccount.com
```

#### 3. Custom Policy Controller `ConstraintTemplate` (Rego) + `Constraint`
```yaml
apiVersion: templates.gatekeeper.sh/v1
kind: ConstraintTemplate
metadata:
  name: k8sdisallowlatesttag
spec:
  crd:
    spec:
      names:
        kind: K8sDisallowLatestTag
  targets:
    - target: admission.k8s.gatekeeper.sh
      rego: |
        package k8sdisallowlatesttag

        violation[{"msg": msg}] {
          container := input.review.object.spec.containers[_]
          endswith(container.image, ":latest")
          msg := sprintf("Container '%v' uses forbidden ':latest' tag: %v", [container.name, container.image])
        }

        violation[{"msg": msg}] {
          container := input.review.object.spec.containers[_]
          not contains(container.image, ":")
          not contains(container.image, "@sha256:")
          msg := sprintf("Container '%v' omits explicit immutable image tag/digest: %v", [container.name, container.image])
        }
---
apiVersion: constraints.gatekeeper.sh/v1beta1
kind: K8sDisallowLatestTag
metadata:
  name: block-latest-container-tags
spec:
  enforcementAction: deny   # Roll out as 'dryrun' first, then 'warn', then 'deny'
  match:
    kinds:
      - apiGroups: [""]
        kinds: ["Pod"]
    excludedNamespaces:
      - kube-system
      - config-management-system
      - gatekeeper-system
```

#### 4. Policy Controller Mutating Webhook (`AssignMetadata`)
```yaml
apiVersion: mutations.gatekeeper.sh/v1
kind: AssignMetadata
metadata:
  name: enforce-managed-by-label
spec:
  match:
    scope: Namespaced
    kinds:
      - apiGroups: ["apps"]
        kinds: ["Deployment"]
    excludedNamespaces: ["kube-system", "gatekeeper-system"]
  location: metadata.labels.compliance-tier
  parameters:
    assign:
      value: "enterprise-governed"
```

### `gcloud` & `nomos` Operational CLI

```bash
export FLEET_PROJECT="enterprise-fleet-host"

# 1. Enable Config Management (Config Sync) & Policy Controller Fleet features
gcloud beta container fleet config-management enable --project="${FLEET_PROJECT}"
gcloud container fleet policycontroller enable --project="${FLEET_PROJECT}"

# 2. Apply Config Sync membership configuration with Drift Prevention enabled
cat <<EOF > config-sync-spec.yaml
applySpecVersion: 1
spec:
  configSync:
    enabled: true
    preventDrift: true
    sourceFormat: unstructured
    syncRepo: https://github.com/enterprise-org/fleet-platform-config.git
    syncBranch: main
    policyDir: base-platform
    secretType: gcpserviceaccount
    gcpServiceAccountEmail: config-sync-reader@${FLEET_PROJECT}.iam.gserviceaccount.com
EOF

gcloud beta container fleet config-management apply \
    --membership="gke-prod-us-central1" \
    --config="config-sync-spec.yaml" \
    --project="${FLEET_PROJECT}"

# 3. Enable the built-in Pod Security Standards Restricted bundle in dryrun/audit first
gcloud container fleet policycontroller content bundles set pss-restricted-v2022 \
    --memberships="gke-prod-us-central1" \
    --exempted-namespaces="kube-system,istio-system,gke-connect" \
    --project="${FLEET_PROJECT}"

# 4. Inspect Fleet-wide sync status & validate local Git repo syntax before pushing
gcloud beta container fleet config-management status --project="${FLEET_PROJECT}"
nomos vet --no-api-server-check --source-format=unstructured --path=./base-platform
nomos status
```

### Production Terraform (`google_gke_hub_feature_membership`)

```hcl
resource "google_gke_hub_feature" "acm" {
  project  = var.fleet_host_project_id
  name     = "configmanagement"
  location = "global"
}

resource "google_gke_hub_feature_membership" "gke_us_config_sync" {
  project    = var.fleet_host_project_id
  location   = "global"
  feature    = google_gke_hub_feature.acm.name
  membership = google_gke_hub_membership.gke_us_central1.membership_id

  configmanagement {
    version = "1.19.1"

    config_sync {
      enabled       = true
      source_format = "unstructured"
      prevent_drift = true

      git {
        sync_repo                 = "https://github.com/enterprise-org/fleet-platform-config.git"
        sync_branch               = "main"
        policy_dir                = "base-platform"
        secret_type               = "gcpserviceaccount"
        gcp_service_account_email = google_service_account.config_sync_reader.email
      }
    }
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Anthos Architecture GKE Enterprise Overview](./02-Anthos-Architecture-GKE-Enterprise-Overview.md) | [Index](../../../README.md) | [04 - Anthos Service Mesh ASM Istio Based Service Mesh →](./04-Anthos-Service-Mesh-ASM-Istio-Based-Service-Mesh.md) |
