# Chapter 49 — Advanced Kubernetes and Operations

---

## ⚡ Chapter 49: Core Questions & Answers

### Q1. What is Helm and why is it used?

**Difficulty:** Beginner | **Answer:** **Helm** is the package manager for Kubernetes (analogous to `apt` or `npm`) that bundles parameterized Kubernetes manifests into versioned **Charts**, enabling repeatable deployments, environment overrides (`dev`/`staging`/`prod`), dependency management, and single-command **upgrades and rollbacks**.

- **Why Teams Use Helm Over Raw `kubectl apply`:**
  - **Eliminates Copy-Paste YAML:** One Chart template deploys across 10 microservices or 4 environments by swapping `values-prod.yaml`.
  - **Release Lifecycle Tracking:** Tracks deployed revisions (`helm list`, `helm history`, `helm rollback my-app 1`).
  - **Ecosystem Reuse:** Install battle-tested charts for NGINX Ingress, Prometheus/Grafana, cert-manager, or ArgoCD in seconds (and render/inspect with `helm template` or GitOps tools like ArgoCD/Flux).

---

### Q2. How are Helm charts (`Chart.yaml`, `values.yaml`, `templates/`) structured?

**Difficulty:** Beginner | **Answer:** A **Helm Chart** is a directory containing metadata (**`Chart.yaml`**), default configuration parameters (**`values.yaml`**), and Go-templated Kubernetes manifests (**`templates/`**), optionally referencing dependent subcharts in `charts/`.

```text
my-service-chart/
├── Chart.yaml          # Chart name, semver version, appVersion, dependencies
├── values.yaml         # Default parameter values (overridden via -f values-prod.yaml)
├── charts/             # Packaged dependency subcharts (.tgz)
└── templates/
    ├── _helpers.tpl    # Reusable named template snippets (labels, fullnames)
    ├── deployment.yaml # Templated Deployment manifest ({{ .Values.replicas }})
    ├── service.yaml    # Templated Service manifest
    └── NOTES.txt       # Post-install usage output printed to terminal
```

- **Essential Workflow Commands:**
  - `helm lint ./my-chart` → Validate syntax and best practices.
  - `helm template my-app ./my-chart -f values-prod.yaml` → Render final YAML locally before touching any cluster.
  - `helm upgrade --install my-app ./my-chart -n prod --atomic` → Idempotent deploy with automatic rollback if pods fail readiness.

---

### Q3. How does Horizontal Pod Autoscaler (HPA) work?

**Difficulty:** Intermediate | **Answer:** **Horizontal Pod Autoscaler (HPA)** automatically adjusts the number of Pod replicas in a Deployment or StatefulSet (`minReplicas` to `maxReplicas`) every ~15 seconds based on observed **CPU/memory utilization** (via `metrics-server`) or **custom/external metrics** (HTTP RPS, Kafka lag, SQS queue depth via KEDA/Prometheus Adapter).

- **Scaling Formula:**
  $$\text{desiredReplicas} = \left\lceil \text{currentReplicas} \times \frac{\text{currentMetricValue}}{\text{desiredMetricValue}} \right\rceil$$
- **Critical Prerequisites & Tuning:**
  - Target Pods **must** define `resources.requests` (CPU/memory), otherwise HPA cannot calculate percentage utilization!
  - Configure `behavior.scaleDown.stabilizationWindowSeconds` (default `300s`) to prevent **flapping** during spiky traffic.
  - For event-driven or scale-to-zero workloads (queues, cron bursts), pair Kubernetes with **KEDA** (Kubernetes Event-driven Autoscaling).

---

### Q4. How does Vertical Pod Autoscaler (VPA) work?

**Difficulty:** Intermediate | **Answer:** **Vertical Pod Autoscaler (VPA)** analyzes historical CPU and memory usage to automatically recommend or update container **`requests` and `limits`** (`Off`, `Initial`, or `Recreate`/`Auto` modes), preventing both wasteful over-provisioning and OOMKills.

- **HPA vs. VPA Conflict Rule:**
  - **Never run VPA (`Auto`/`Recreate` mode) and HPA on the *same* CPU/memory metric simultaneously**—they will fight each other in a feedback loop!
  - **Safe Combination:** Use **VPA** in `Off` (recommendation-only) mode to right-size HPA-managed stateless services, or use VPA `Auto` on single-instance/stateful workloads that cannot easily scale horizontally.

---

### Q5. How do CPU and memory `requests` and `limits` affect scheduling and OOMKills?

**Difficulty:** Intermediate | **Answer:** **`requests`** reserve guaranteed capacity used by **`kube-scheduler`** to place Pods onto nodes, whereas **`limits`** enforce hard runtime caps in Linux cgroups—where hitting a **CPU limit** causes **CPU throttling** (slow latency), and exceeding a **memory limit** triggers an instant **`OOMKilled` (`Exit Code 137`)**.

- **Resource Behavior & QoS Classes:**
  - **CPU (Compressible Resource):** `1000m` = 1 vCPU. Under node contention, Pods get at least their `request`. Above `limit`, the kernel throttles CPU cycles (no crash, just latency spikes—many teams omit CPU *limits* on latency-sensitive services while keeping CPU *requests*).
  - **Memory (Incompressible Resource):** Kernel cannot throttle RAM. If a container exceeds `limits.memory`, the Linux OOM Killer terminates it (`OOMKilled`). Always set `requests.memory == limits.memory` for predictable databases and production apps!
  - **Three QoS Classes (Eviction Priority Under Node Memory Pressure):**
    1. **`Guaranteed`** (*Last evicted*): Every container sets `requests == limits` for both CPU and memory.
    2. **`Burstable`** (*Middle*): At least one request/limit set, not equal.
    3. **`BestEffort`** (*First evicted*): Zero requests or limits defined.

---

### Q6. How does Cluster Autoscaling (Cluster Autoscaler / Karpenter) work?

**Difficulty:** Intermediate | **Answer:** When Pods remain **`Pending`** because existing Worker Nodes lack CPU/RAM/GPU capacity, **Cluster Autoscaler (CA)** or **Karpenter** provisions new cloud VMs automatically—and later drains and terminates underutilized nodes to cut cloud spend.

| Feature | Cluster Autoscaler (CA) | Karpenter (AWS / AKS NAP) |
| :--- | :--- | :--- |
| **Scaling Unit** | Scales pre-defined **Node Groups / ASGs / VMSS** | **Groupless**—calls EC2/VM API directly per pending Pod needs |
| **Speed** | Slower (ASG + node join ~2–4 min) | **Fast** (~45–60s; direct fleet provisioning) |
| **Instance Selection** | Fixed instance type per Node Group | Dynamically picks optimal instance sizes, **Spot**, Graviton, GPUs |
| **Consolidation** | Removes empty/underutilized nodes slowly | Continuously bin-packs & replaces expensive nodes with cheaper ones |

---

### Q7. How do you perform Kubernetes cluster upgrades safely?

**Difficulty:** Advanced | **Answer:** Kubernetes clusters must be upgraded **one minor version at a time** (never skip minor versions, e.g., `1.29 -> 1.30 -> 1.31`), upgrading the **Control Plane first** and **Worker Nodes second** using blue/green node replacement, `PodDisruptionBudgets`, and prior API deprecation checks.

- **Safe Production Upgrade Checklist:**
  1. **Pre-Flight Checks:**
     - Read release notes for removed APIs (scan live manifests with `pluto` or `kubent`).
     - Verify `etcd` snapshot backup exists and check CNI, CSI, Ingress Controller, and Cert-Manager version compatibility matrices.
     - Ensure critical Deployments/StatefulSets define **`PodDisruptionBudgets` (`minAvailable` / `maxUnavailable`)** and multi-AZ replicas.
  2. **Upgrade Control Plane:** Managed via cloud provider (EKS/AKS/GKE) or `kubeadm upgrade apply` on one control-plane node at a time.
  3. **Upgrade Worker Nodes (Surge / Blue-Green):** Provision a new node pool at the target version, **`cordon`** old nodes, **`drain`** gracefully (respecting PDBs and `terminationGracePeriodSeconds`), verify workloads are healthy, and decommission old nodes.
  4. **Test in Staging First:** Always rehearse upgrades in a non-prod cluster mirroring production addons.

---

### Q8. How do you troubleshoot common Kubernetes issues (`Pending`, `CrashLoopBackOff`, `ImagePullBackOff`, `OOMKilled`)?

**Difficulty:** Intermediate | **Answer:** Effective Kubernetes troubleshooting follows a structured top-down flow—checking Pod events (`kubectl describe pod`), container logs (`kubectl logs --previous`), and node/cluster capacity—to isolate scheduling, image, config, or resource failures.

| Pod State / Reason | Root Cause | Diagnostic Command & Fix |
| :--- | :--- | :--- |
| **`Pending`** | Insufficient CPU/RAM, unmatched `nodeSelector`/taints, or unbound PVC | `kubectl describe pod <pod>` → Check `Events` (`FailedScheduling`); scale cluster or fix requests/PVC StorageClass |
| **`ImagePullBackOff`** | Wrong image tag/name, private registry missing `imagePullSecret`, or NAT/firewall block | `kubectl describe pod <pod>` → Verify image URI, IAM registry permissions (ECR/ACR), and `imagePullSecrets` |
| **`CrashLoopBackOff`** | App crashes on startup (missing env/ConfigMap, bad command, failing `livenessProbe`, DB unreachable) | `kubectl logs <pod> --previous` → Inspect exit code & stack trace; check probes and mounted configs |
| **`OOMKilled` (Exit `137`)** | Container exceeded `limits.memory` (or node ran out of RAM) | `kubectl describe pod <pod>` (`Last State: Terminated / OOMKilled`) → Fix memory leak or raise `limits.memory` |

---

### Q9. How do multi-node HA Kubernetes clusters operate?

**Difficulty:** Advanced | **Answer:** A **multi-node High Availability (HA) Kubernetes cluster** eliminates every single point of failure by running **3+ Control Plane instances** behind an API Load Balancer, maintaining a **3- or 5-node `etcd` Raft quorum** across Availability Zones, and spreading Worker Nodes and Pod replicas across failure domains.

- **HA Topologies (`etcd`):**
  1. **Stacked `etcd` (Standard & Managed Cloud Default):** Each control-plane node runs `kube-apiserver`, `kube-scheduler`, `kube-controller-manager`, and an `etcd` member. Simpler to operate; spread across 3 AZs.
  2. **External `etcd`:** Dedicated 3- or 5-node `etcd` cluster separate from control-plane nodes. Isolates disk I/O and failure domains at higher operational cost.
- **Leader Election:** Multiple `kube-scheduler` and `kube-controller-manager` replicas run simultaneously in active-standby mode using Kubernetes **Lease objects**—only the elected leader reconciles while standbys take over within seconds if the leader crashes, while all `kube-apiserver` instances serve traffic **active-active** behind a TCP load balancer.

---

### Q10. What does a production-grade Kubernetes cluster architecture look like?

**Difficulty:** Advanced | **Answer:** A production-grade Kubernetes architecture combines **multi-AZ managed control planes** and **auto-scaled private Worker Nodes** with **GitOps delivery**, **defense-in-depth security** (RBAC, NetworkPolicies, PSS, Workload Identity, KMS `etcd` encryption), and **full-stack observability**.

- **Production Blueprint Pillars:**
  1. **Infrastructure & Networking:** Private Worker Nodes spread across ≥3 AZs (`Cluster Autoscaler` or `Karpenter`), eBPF/Calico CNI enforcing **default-deny `NetworkPolicies`**, external Cloud Load Balancer + **Ingress / Gateway API** with **cert-manager** TLS and WAF.
  2. **Security & Identity:** `etcd` KMS encryption, **Pod Security Standards (`restricted`)**, admission policy enforcement (**Kyverno / OPA Gatekeeper**), **External Secrets Operator** + Cloud Workload Identity (IRSA / Azure Workload Identity) with zero static credentials, and container image scanning in CI + runtime (Trivy / Falco).
  3. **Reliability & GitOps:** Declarative deployments via **ArgoCD / Flux**, **HPA + PDBs + TopologySpreadConstraints** across AZs, `Guaranteed` QoS for stateful services, and **Velero** for cluster/PV backups.
  4. **Observability:** **Prometheus + Grafana** (metrics & SLO alerts), **Fluent Bit / Loki** (centralized logs), and **OpenTelemetry** (distributed traces).

```text
Internet ──► Cloud WAF / Edge TLS ──► Cloud LB ──► Ingress / Gateway (Envoy/NGINX)
                                                         │
┌──────────────────── Production Multi-AZ Cluster ───────▼────────────────────┐
│  Control Plane (Managed HA across 3 AZs + KMS-encrypted etcd)               │
│  ─────────────────────────────────────────────────────────────────────────  │
│  Worker Nodes (Private Subnets, AZ-1 / AZ-2 / AZ-3, Karpenter Autoscaled)   │
│   ├── Workload Namespaces: Pods (HPA + PDB + PSS Restricted + NetPol)       │
│   ├── Platform Addons: CoreDNS, Cilium/Calico, External Secrets, Cert-Mgr   │
│   ├── GitOps & Policy: ArgoCD, Kyverno / OPA Gatekeeper                     │
│   └── Observability: Prometheus, Grafana, Fluent Bit, OpenTelemetry         │
└─────────────────────────────────────────────────────────────────────────────┘
```
