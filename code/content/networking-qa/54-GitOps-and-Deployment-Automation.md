# Chapter 54 — GitOps and Deployment Automation

---

## ⚡ Chapter 54: Core Questions & Answers

### Q1. What is GitOps?

**Difficulty:** Beginner | **Answer:** **GitOps** is an operational framework and continuous deployment methodology in which **Git serves as the single source of truth** for declarative infrastructure and application configurations, and automated in-cluster software agents continuously reconcile live environments to match the desired state stored in Git.

- **How GitOps Differs from Traditional CI/CD Push:**
  - **Traditional Push CI/CD:** CI runners (GitHub Actions, Jenkins) authenticate directly to production clusters (`kubectl apply` / `helm upgrade`) and push changes one time. If someone edits the cluster manually later, CI has no idea.
  - **Pull-Based GitOps:** CI builds, tests, scans, and pushes container images to a registry, then updates a manifest/tag in a **GitOps config repo**. An agent *inside* the cluster (**Argo CD** or **Flux**) pulls changes, applies them, and continuously watches for drift.

```text
[Developer] ─► [App Repo] ─► [CI Pipeline: Build/Test/Scan] ─► [Container Registry]
                                        │
                                (Updates image tag)
                                        ▼
                             [GitOps Config Repo] ◄──(Pull & Reconcile)── [Argo CD / Flux in K8s]
                                                                                 │
                                                                                 ▼
                                                                      [Live Cluster Workloads]
```

---

### Q2. What are the 4 core GitOps principles (OpenGitOps)?

**Difficulty:** Beginner | **Answer:** Defined by the CNCF **OpenGitOps** working group, the four formal principles of GitOps are that the system's desired state must be **(1) Declarative**, **(2) Versioned and Immutable**, **(3) Pulled Automatically**, and **(4) Continuously Reconciled**.

- **Detailed Breakdown of the 4 OpenGitOps Principles:**
  1. **Declarative:** The entire desired state of a system (Kubernetes manifests, Helm values, Crossplane resources) must be described declaratively—specifying *what* state should exist, not imperative shell commands for *how* to get there.
  2. **Versioned and Immutable:** Desired state is stored in Git (or an OCI/artifact store) that enforces immutability, full version history, cryptographic commit provenance, and PR-based peer review.
  3. **Pulled Automatically:** Software agents inside the target environment automatically pull desired state declarations from the source—removing the need for external CI systems to hold cluster-admin push credentials.
  4. **Continuously Reconciled:** Software agents continuously observe actual live system state and apply corrective updates whenever live state diverges from desired state (whether due to a new Git commit or manual cluster drift).

---

### Q3. How does Argo CD work?

**Difficulty:** Intermediate | **Answer:** **Argo CD** is a declarative, Kubernetes-native GitOps continuous delivery controller that monitors specified Git repositories (or Helm/OCI registries), renders Kubernetes manifests (`YAML`, `Kustomize`, `Helm`, `Jsonnet`), compares them against live cluster resources, and automatically or manually syncs differences.

- **Core Argo CD Architecture Components:**
  1. **API Server:** Exposes the gRPC/REST API powering the Argo CD Web UI, `argocd` CLI, SSO/RBAC authentication, and Git webhook handlers.
  2. **Repository Server (`repo-server`):** Clones Git repos and caches/renders plain YAML, Helm charts, or Kustomize overlays into target Kubernetes manifests.
  3. **Application Controller:** The reconciliation engine that compares **Desired State** (from `repo-server`) with **Live State** (from Kubernetes API) to compute `Synced` / `OutOfSync` status and `Healthy` / `Degraded` health, executing `kubectl`-equivalent updates when syncing.
- **Example Argo CD `Application` CRD:**

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: payments-prod
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/myorg/gitops-manifests.git
    targetRevision: main
    path: apps/payments/overlays/prod
  destination:
    server: https://kubernetes.default.svc
    namespace: payments
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
```

---

### Q4. How does Flux CD work?

**Difficulty:** Intermediate | **Answer:** **Flux CD** (CNCF graduated) is a composable, headless suite of Kubernetes controllers built around the **GitOps Toolkit** that splits source fetching, manifest reconciliation, Helm lifecycle management, and automated image updates into modular Custom Resource Definitions (CRDs) with zero mandatory UI server.

- **Core Flux CD Controllers:**
  1. **Source Controller (`GitRepository`, `HelmRepository`, `OCIRepository`):** Fetches artifacts from Git or OCI registries and exposes them locally inside the cluster.
  2. **Kustomize Controller (`Kustomization`):** Applies plain YAML or Kustomize overlays from a source, supports dependency ordering (`dependsOn`), health checks, and SOPS/age decryption.
  3. **Helm Controller (`HelmRelease`):** Declaratively manages Helm chart installations, upgrades, test hooks, and automated rollbacks on failure.
  4. **Notification & Image Automation Controllers:** Sends sync alerts to Slack/GitHub commit statuses, and optionally watches container registries (`ImageRepository` / `ImagePolicy`) to commit new image tags back to Git automatically.

| Feature | Argo CD | Flux CD |
| :--- | :--- | :--- |
| **Architecture** | Integrated controller + rich Web UI + CLI | Modular Kubernetes-native controllers (GitOps Toolkit) |
| **Multi-Cluster Model** | Central hub Argo CD manages remote spoke clusters | Typically installed per cluster (or via Cluster API/Fleet) |
| **UI & RBAC** | Built-in visual DAG topology UI, SSO & AppProjects | Headless by default (optional Capacitor/Weave GitOps UI) |
| **Image Tag Automation** | Separate `argocd-image-updater` add-on | Built-in Image Reflector & Automation controllers |

---

### Q5. Why are declarative deployments critical to GitOps?

**Difficulty:** Beginner | **Answer:** **Declarative deployments** describe the exact desired end state of infrastructure and workloads (e.g., *"3 replicas of `api:v2.4.1` with 512Mi memory"*) rather than step-by-step imperative commands (`kubectl scale`, `helm install` scripts), making operations **idempotent**, **diffable**, and **self-healing**.

- **Why Imperative Scripts Break GitOps:**
  - Imperative scripts depend on *prior cluster state*—running `kubectl create` or `docker run` twice fails on the second run, and replaying 20 sequential bash steps cannot reliably tell you what currently exists in production.
  - Declarative manifests let controllers compute an exact **3-way diff** (last-applied vs desired Git state vs live cluster state) safely and repeatably (**idempotency**), regardless of how many times reconciliation runs.

---

### Q6. How does the continuous reconciliation loop prevent configuration drift?

**Difficulty:** Intermediate | **Answer:** A **continuous reconciliation loop** (control loop) periodically polls or receives webhooks to compare the **desired state in Git** against the **live state in the Kubernetes API**—detecting unauthorized manual edits ("configuration drift") within seconds or minutes and automatically reverting the cluster back to Git's declared truth.

- **How Configuration Drift Happens & Gets Fixed:**
  - *Scenario:* During a late-night incident, an engineer runs `kubectl edit deployment/api` or `kubectl scale --replicas=10` directly in production and forgets to update Git.
  - *Without GitOps:* Production silently diverges from Git; the next CI deploy overwrites the hotfix or causes mysterious environment-specific bugs ("snowflake clusters").
  - *With GitOps Reconciliation:* The controller detects `Live State != Git State` (`OutOfSync`), raises an alert/metric, and—with `selfHeal` enabled—immediately reverts the manual edit back to Git's declared spec.

```text
       ┌──────────────────────────────────────────────────────┐
       ▼                                                      │
  [1. Observe Live State] ──► [2. Diff vs Desired Git State]  │ (Every ~3m or
   (K8s API / Informers)          │                           │  on Webhook)
                                  ├─ Match ──► Status: Synced │
                                  └─ Drift! ─► [3. Act/Apply] ┘
```

---

### Q7. How do Argo CD application synchronization modes (auto-sync, self-heal, prune) work?

**Difficulty:** Intermediate | **Answer:** Argo CD controls how aggressively it reconciles clusters using three core `syncPolicy.automated` settings: **Auto-Sync** (applies new Git commits automatically), **Self-Heal** (reverts manual cluster edits), and **Prune** (deletes live Kubernetes resources that were removed from Git).

- **Behavior of Each Synchronization Flag:**
  1. **Manual Sync (Default when `automated` is omitted):** Argo CD detects `OutOfSync` and shows diffs in the UI/CLI, but waits for a human (or CI call) to click **Sync**. Ideal for strictly gated production environments.
  2. **Auto-Sync (`automated: {}`):** Automatically runs a sync whenever a new commit in Git changes the rendered manifests. *Note:* By default, auto-sync alone does **not** revert manual `kubectl` edits or delete removed resources.
  3. **Self-Heal (`selfHeal: true`):** Forces Argo CD to revert any out-of-band manual change made directly in the cluster back to the Git commit state.
  4. **Prune (`prune: true`):** Deletes orphaned cluster resources (e.g., an old `ConfigMap`, `Service`, or `Deployment`) when their YAML files are deleted from Git. Without `prune: true`, deleted files leave dangling objects running in the cluster.
- **Safety Guardrails (`syncOptions`):** Combine with `PruneLast=true` (delete old resources only after new ones are healthy), `CreateNamespace=true`, or `argocd.argoproj.io/sync-options: Prune=false` annotations on critical stateful PVCs/databases so an accidental file deletion never wipes persistent data.

---

### Q8. How do GitOps rollbacks (`git revert`) work?

**Difficulty:** Beginner | **Answer:** In GitOps, rollbacks are performed by reverting the bad commit in Git (`git revert <commit-sha>`) rather than running `kubectl rollout undo` against the cluster—preserving an immutable audit trail and ensuring the reconciliation loop does not "self-heal" the cluster right back to the broken version.

- **Why `kubectl rollout undo` Fails in GitOps:**
  - If Argo CD `selfHeal` is enabled, running `kubectl rollout undo` creates immediate drift against Git `main`; within seconds, Argo CD detects the mismatch and **rolls the broken version back out**!
- **Proper GitOps Rollback Workflow:**
  1. Run `git revert <bad-commit-sha>` (which creates a *new* commit restoring the previous working image tag or config without rewriting Git history).
  2. Push or merge the revert PR to `main`.
  3. Argo CD/Flux detects the new commit and smoothly reconciles the cluster back to the healthy state—complete with Git blame, timestamp, and PR auditability.

---

### Q9. How is GitOps implemented with Kubernetes (App-of-Apps / ApplicationSets / Kustomize)?

**Difficulty:** Advanced | **Answer:** Production Kubernetes GitOps structures repositories by separating **base manifests** from **environment overlays** using **Kustomize** or **Helm**, and scales deployment across dozens of services and multi-region clusters using the **App-of-Apps** pattern or Argo CD **ApplicationSets**.

- **Scaling Patterns for Many Apps & Clusters:**
  1. **Kustomize Base + Overlays:** Define common `Deployment`/`Service` manifests once in `base/`, and apply thin patches (replica counts, resource limits, ingress hostnames, image tags) in `overlays/dev`, `overlays/staging`, and `overlays/prod`.
  2. **App-of-Apps Pattern:** A single root Argo CD `Application` points to a Git folder containing child `Application` YAML manifests—bootstrapping an entire cluster's add-ons (`cert-manager`, `ingress`, `monitoring`, `apps`) from one entry point.
  3. **ApplicationSets (Modern Replacement for App-of-Apps):** Uses generators (**List**, **Cluster**, **Git Directory**, **Pull Request**) to dynamically template Argo CD `Application` resources across N clusters or ephemeral PR preview environments without copy-pasting YAML.

```yaml
# Example ApplicationSet deploying an app to every labeled cluster
apiVersion: argoproj.io/v1alpha1
kind: ApplicationSet
metadata:
  name: checkout-fleet
  namespace: argocd
spec:
  generators:
    - clusters:
        selector:
          matchLabels:
            env: production
  template:
    metadata:
      name: "checkout-{{name}}"
    spec:
      project: production
      source:
        repoURL: https://github.com/myorg/gitops-manifests.git
        targetRevision: main
        path: "apps/checkout/overlays/{{metadata.labels.region}}"
      destination:
        server: "{{server}}"
        namespace: checkout
```

---

### Q10. What are GitOps security best practices (pull vs push credentials, signed commits, Sealed Secrets / External Secrets)?

**Difficulty:** Advanced | **Answer:** Secure GitOps eliminates cluster-admin credentials from CI pipelines via **pull-based in-cluster agents**, enforces **GPG/SSH commit signing and branch protection**, scopes blast radius with **least-privilege RBAC (`AppProject`)**, and **never stores plaintext secrets in Git**—relying instead on **External Secrets Operator (ESO)** or **Sealed Secrets**.

- **Core GitOps Security Controls:**
  1. **Pull Over Push Credentials:** CI systems only have write access to a Git repo (or specific PR branches) and never hold production `kubeconfig` tokens; compromised CI cannot directly execute `kubectl exec` in production.
  2. **Protect & Sign the Source of Truth:** Require PR approvals (`CODEOWNERS`), branch protection on `main`, and verified GPG/Sigstore `gitsign` commit signatures so Flux/Argo CD rejects unsigned commits.
  3. **Secret Management (Never Plaintext in Git):**
     - **External Secrets Operator (ESO):** Stores only a safe YAML *reference* (`ExternalSecret`) in Git; the in-cluster controller authenticates via cloud IAM (IRSA / Workload Identity) to fetch live secrets from AWS Secrets Manager, HashiCorp Vault, or GCP Secret Manager into K8s `Secret` objects.
     - **Bitnami Sealed Secrets / Mozilla SOPS:** Encrypts secrets with a cluster-side public key (`SealedSecret`) or KMS key (`SOPS`) so encrypted blobs can live safely in Git and decrypt *only* inside the target cluster.
  4. **Multi-Tenant Isolation (`AppProject`):** Restrict each team's Argo CD `AppProject` to specific source Git repos, target namespaces, and allowed Kubernetes resource kinds (blocking teams from deploying cluster-wide `ClusterRole` or `CRD` objects).
