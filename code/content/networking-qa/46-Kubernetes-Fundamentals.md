# Chapter 46 — Kubernetes Fundamentals

---

## ⚡ Chapter 46: Core Questions & Answers

### Q1. What is Kubernetes and what problem does it solve?

**Difficulty:** Beginner | **Answer:** **Kubernetes (K8s)** is an open-source container orchestration platform that automates deploying, scaling, networking, and healing containerized applications across a fleet of machines, turning multiple servers into one declarative, self-healing compute cluster.

- **Problems Solved Over Manual Docker / Single-Host Containers:**
  1. **Scheduling & Bin-Packing:** Automatically places containers onto healthy nodes with available CPU, memory, and storage.
  2. **Self-Healing:** Restarts crashed containers, replaces dead nodes, and stops sending traffic to unready instances.
  3. **Zero-Downtime Rollouts & Rollbacks:** Gradually updates replicas with health checks and reverts instantly if new versions fail.
  4. **Service Discovery & Load Balancing:** Assigns stable virtual IPs and internal DNS names across ephemeral container IPs.
  5. **Declarative Configuration:** You declare the *desired state* (YAML), and Kubernetes continuously reconciles the *actual state* to match it.

---

### Q2. What is Kubernetes architecture?

**Difficulty:** Beginner | **Answer:** Kubernetes follows a **Control Plane + Worker Node** distributed architecture. The **Control Plane** makes global cluster decisions (API validation, scheduling, reconciliation, state storage), while **Worker Nodes** run the actual application containers (`Pods`) and report status back.

```text
┌─────────────────────────── CONTROL PLANE ───────────────────────────┐
│                                                                     │
│  kubectl / CI ──► [ kube-apiserver ] ◄──► [ etcd ] (Cluster State)  │
│                       ▲        ▲                                    │
│                       │        │                                    │
│           [ kube-scheduler ]  [ kube-controller-manager ]           │
│           [ cloud-controller-manager ]                              │
└───────────────────────┬──────────────────────────┬──────────────────┘
                        │ Watch / Update (HTTPS)   │
        ┌───────────────▼──────────┐    ┌──────────▼───────────────┐
        │       WORKER NODE 1      │    │       WORKER NODE 2      │
        │  [ kubelet ]             │    │  [ kubelet ]             │
        │  [ kube-proxy ]          │    │  [ kube-proxy ]          │
        │  [ containerd + Pods ]   │    │  [ containerd + Pods ]   │
        └──────────────────────────┘    └──────────────────────────┘
```

- **Key Architectural Principle:** Components communicate **only through `kube-apiserver`**—never directly with `etcd` or each other—via watch-based reconciliation loops.

---

### Q3. What components make up the Kubernetes Control Plane?

**Difficulty:** Beginner | **Answer:** The **Kubernetes Control Plane** consists of five core components: **`kube-apiserver`**, **`etcd`**, **`kube-scheduler`**, **`kube-controller-manager`**, and optionally **`cloud-controller-manager`**.

- **Control Plane Components Summary:**
  1. **`kube-apiserver`:** The front-end REST gateway that authenticates, authorizes, validates, and persists every API request into `etcd`.
  2. **`etcd`:** Consistent, distributed key-value database storing the entire cluster's desired and observed state.
  3. **`kube-scheduler`:** Watches for newly created, unscheduled Pods and binds each one to the best-fitting Worker Node.
  4. **`kube-controller-manager`:** Runs continuous control loops (ReplicaSet, Deployment, Node, EndpointSlice controllers) to drive current state toward desired state.
  5. **`cloud-controller-manager` (CCM):** Integrates cluster controllers with cloud provider APIs (provisioning cloud LoadBalancers, attaching EBS/Managed Disks, checking cloud node termination).

---

### Q4. What components run on Kubernetes Worker Nodes?

**Difficulty:** Beginner | **Answer:** Every **Kubernetes Worker Node** runs three essential components to execute and network Pods: **`kubelet`**, **`kube-proxy`** (or eBPF replacement like Cilium), and a **Container Runtime** (`containerd` or `CRI-O`), along with a **CNI plugin**.

- **Worker Node Components:**
  1. **`kubelet`:** The primary node agent that registers the node, watches `kube-apiserver` for Pods assigned to it, instructs the container runtime to start/stop containers, and executes liveness/readiness probes.
  2. **Container Runtime (CRI):** Pulls container images and manages container lifecycle and Linux cgroups/namespaces (`containerd`, `CRI-O`). *(Docker Engine shim was removed in K8s v1.24.)*
  3. **`kube-proxy`:** Programs node-level `iptables` or `IPVS` rules to route `ClusterIP` and `NodePort` Service traffic to healthy backend Pod IPs.
  4. **CNI Plugin (e.g., Cilium, Calico):** Assigns unique Pod IPs and enforces Pod-to-Pod networking and `NetworkPolicies`.

---

### Q5. What does `kube-apiserver` do?

**Difficulty:** Intermediate | **Answer:** **`kube-apiserver`** is the central nervous system and single point of entry for the Kubernetes cluster—exposing the Kubernetes REST API (`HTTPS/6443`) and enforcing **authentication, authorization, admission control, schema validation**, and persistence to `etcd`.

- **Request Lifecycle Inside `kube-apiserver`:**
  1. **Authentication:** Verifies caller identity via X.509 client certs, OIDC JWTs, or ServiceAccount tokens.
  2. **Authorization (RBAC):** Checks if the authenticated user/ServiceAccount is permitted to perform the verb (`get`, `create`, `patch`) on the target resource.
  3. **Mutating Admission Webhooks:** Optionally modifies objects before storage (e.g., injecting sidecar proxies, defaulting storage classes).
  4. **Schema Validation & Validating Admission:** Validates YAML/JSON structure and enforces policies (e.g., Pod Security Admission, Kyverno, OPA Gatekeeper).
  5. **Persistence & Watch Streams:** Writes the validated object to `etcd` and broadcasts change events to watching controllers and `kubelet`s.

---

### Q6. How does `kube-scheduler` decide where Pods run?

**Difficulty:** Intermediate | **Answer:** **`kube-scheduler`** continuously watches for Pods with an empty `spec.nodeName` and assigns each Pod to an optimal Worker Node using a deterministic two-phase pipeline: **Filtering** (feasibility) followed by **Scoring** (ranking).

- **Two-Phase Scheduling Pipeline:**
  1. **Filtering (Predicates):** Eliminates nodes that *cannot* run the Pod:
     - Insufficient unallocated CPU/RAM (`requests`).
     - Node `taints` not matched by Pod `tolerations`.
     - `nodeSelector`, `nodeAffinity`, or `podAntiAffinity` mismatches.
     - Unavailable host ports or missing topology/volume zones.
  2. **Scoring (Priorities):** Ranks all surviving feasible nodes (`0–100`) to pick the best match:
     - Balancing resource utilization (`LeastAllocated` vs. `MostAllocated`).
     - Spreading replicas across nodes/AZs (`TopologySpreadConstraints`).
     - Image locality (preferring nodes that already cached the container image).
  3. **Binding:** Writes `spec.nodeName = <chosen-node>` back to `kube-apiserver` (or leaves the Pod `Pending` if zero nodes pass Filtering).

---

### Q7. What does `kube-controller-manager` do?

**Difficulty:** Intermediate | **Answer:** **`kube-controller-manager`** packages core Kubernetes **reconciliation loops (controllers)** into a single binary; each controller continuously compares **Desired State** (in `etcd` via API Server) against **Actual State** and takes corrective actions until they match.

- **Key Built-In Controllers:**
  - **Node Controller:** Monitors node heartbeats; marks unreachable nodes `NotReady` (`40s`) and evicts Pods (`5m`).
  - **ReplicaSet / Deployment Controller:** Creates or deletes Pods to maintain exact `replicas` count and orchestrates rolling updates.
  - **EndpointSlice Controller:** Populates healthy Pod IPs into Services matching their label selectors.
  - **Job / CronJob Controller:** Runs batch Pods to completion and schedules recurring tasks.
  - **ServiceAccount & Namespace Controllers:** Cleans up resources when a Namespace is deleted and provisions default ServiceAccounts.

---

### Q8. What is `etcd` and why is quorum critical in Kubernetes?

**Difficulty:** Intermediate | **Answer:** **`etcd`** is a strongly consistent, distributed key-value store using the **Raft consensus algorithm** that acts as Kubernetes's single source of truth for all cluster objects, secrets, and state; **quorum** ensures split-brain never corrupts cluster state.

- **Why Quorum Matters:**
  - Under Raft, a cluster of $N$ `etcd` nodes requires a strict majority (**quorum** = $\lfloor N/2 \rfloor + 1$) to elect a leader and commit writes.
  - **Odd Node Counts Only:** Always run **3** (tolerates 1 failure) or **5** (tolerates 2 failures) `etcd` members—never 2 (losing 1 loses quorum, worse availability than 1 node) or 4 (same fault tolerance as 3).
  - **If Quorum Is Lost:** `etcd` becomes **read-only**; existing Pods keep running on nodes, but no new Pods can be scheduled, healed, or modified until quorum is restored or restored from an `etcd` snapshot.

| `etcd` Nodes | Quorum Required | Max Tolerated Failures | Typical Use |
| :--- | :--- | :--- | :--- |
| **1** | 1 | 0 | Dev/testing only (`kind`, `minikube`) |
| **3** | 2 | **1** | Standard production HA cluster |
| **5** | 3 | **2** | Large, mission-critical production cluster |

---

### Q9. What are `kubelet` and `kube-proxy`?

**Difficulty:** Beginner | **Answer:** **`kubelet`** is the node agent responsible for running and monitoring Pods on a Worker Node, while **`kube-proxy`** is the network daemon responsible for translating Kubernetes Service Virtual IPs (`ClusterIP`/`NodePort`) into actual backend Pod IPs on that node.

- **Side-by-Side Responsibilities:**
  - **`kubelet`:**
    - Communicates with the container runtime via **CRI (Container Runtime Interface)** to pull images and start/stop Pod sandboxes and containers.
    - Executes **liveness, readiness, and startup probes**, mounts ConfigMaps/Secrets/CSI volumes, and reports node CPU/memory/conditions to `kube-apiserver`.
    - Also runs **Static Pods** directly from local `/etc/kubernetes/manifests/` (how `kubeadm` boots control-plane components!).
  - **`kube-proxy`:**
    - Watches `Service` and `EndpointSlice` objects via `kube-apiserver`.
    - Programs kernel **`iptables`** or **`IPVS`** NAT rules on every node so traffic sent to a Service IP load-balances across healthy backend Pod IPs. *(Modern eBPF CNIs like Cilium can replace `kube-proxy` entirely for faster L4 routing.)*

---

### Q10. What are the main Kubernetes installation and managed service options (`kubeadm`, `kind`/`minikube`, `k3s`, EKS/AKS/GKE)?

**Difficulty:** Beginner | **Answer:** Kubernetes can run locally for learning (**`kind`**, **`minikube`**), on lightweight edge/VM fleets (**`k3s`**), on self-managed multi-node VMs/bare-metal (**`kubeadm`**), or as cloud-managed control planes (**EKS**, **AKS**, **GKE**).

| Option | Target Use Case | Control Plane Management | Highlights |
| :--- | :--- | :--- | :--- |
| **`kind` / `minikube`** | Local laptop dev & CI testing | Local Docker container / VM | Fast spin-up, zero cloud cost, multi-node simulation (`kind`) |
| **`k3s`** | Edge, IoT, homelab, lightweight VMs | Single lightweight binary (<100 MB) | Replaces `etcd` with SQLite (or embedded `etcd`), minimal RAM |
| **`kubeadm`** | Self-managed bare-metal / on-prem VMs | Customer manages `etcd`, upgrades, certs | Official bootstrap CLI (`kubeadm init` / `join`), CNCF-conformant |
| **AWS EKS / Azure AKS / GCP GKE** | Production cloud workloads | **Cloud Provider manages Control Plane & `etcd`** | Built-in IAM/VPC/LB integration, managed node upgrades, HA SLA |
