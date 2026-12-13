# Chapter 48 — Kubernetes Networking and Security

---

## ⚡ Chapter 48: Core Questions & Answers

### Q1. How does Kubernetes Pod networking work?

**Difficulty:** Intermediate | **Answer:** Kubernetes enforces a flat, NAT-free **IP-per-Pod network model** implemented by the CNI plugin, guaranteeing three strict rules: every Pod gets its own unique IP, **all Pods can communicate with any other Pod across nodes without NAT**, and node agents (`kubelet`) can reach all Pods on their node.

- **How Cross-Node Pod Traffic Moves:**
  - Each Worker Node is assigned a Pod CIDR slice (e.g., Node 1: `10.244.1.0/24`, Node 2: `10.244.2.0/24`).
  - Inside a Pod, `eth0` connects via a virtual Ethernet pair (`veth`) to the host network namespace / bridge or eBPF datapath.
  - Cross-node packets either traverse an **overlay tunnel** (`VXLAN`/`Geneve`, like Flannel) or route natively over the cloud **VPC/BGP** network (like AWS VPC CNI, Azure CNI, or Cilium/Calico direct routing).

---

### Q2. What is a Kubernetes Service and why are Pod IPs not used directly?

**Difficulty:** Beginner | **Answer:** A **Kubernetes Service** provides a **stable virtual IP (`ClusterIP`), DNS name, and L4 load balancer** in front of a dynamic set of Pods matched by labels—because Pod IPs are **ephemeral** and change every time a Pod crashes, scales, or rolls out.

- **How Services Stay Up to Date:**
  - A Service uses `spec.selector` (e.g., `app: checkout`) to track matching Pods.
  - Whenever a Pod becomes **Ready** (or terminates), the **EndpointSlice Controller** updates the Service's `EndpointSlice` list, and `kube-proxy` (or Cilium eBPF) refreshes routing rules across every node automatically.

---

### Q3. How does a `ClusterIP` Service work?

**Difficulty:** Beginner | **Answer:** **`ClusterIP`** (the default Service type) assigns an **internal-only virtual IP** reachable strictly from inside the cluster, enabling reliable east-west communication between microservices (e.g., frontend → backend API → Redis).

- **Special Variant — Headless Service (`clusterIP: None`):**
  - Allocates no virtual proxy IP; instead, CoreDNS returns the **individual Pod IPs** directly (`A`/`AAAA` records), which is essential for **StatefulSets** (Kafka, PostgreSQL) or client-side load balancing (gRPC).

```yaml
apiVersion: v1
kind: Service
metadata:
  name: orders-api
spec:
  type: ClusterIP
  selector:
    app: orders-api
  ports:
    - port: 80         # Service virtual port
      targetPort: 8080 # Container listening port
```

---

### Q4. How does a `NodePort` Service work?

**Difficulty:** Beginner | **Answer:** A **`NodePort`** Service builds on `ClusterIP` by opening the **same static TCP/UDP port (`30000–32767`) on every Worker Node's IP address**, forwarding any traffic hitting `<AnyNodeIP>:<NodePort>` to the Service's backend Pods.

- **Key Behavior & Limitations:**
  - Automatically creates an underlying `ClusterIP` too.
  - Traffic hitting Node A can be routed to a Pod running on Node B (via `kube-proxy`), adding an extra network hop unless `externalTrafficPolicy: Local` is set (which also preserves client source IP).
  - **Why Rarely Exposed Directly in Production:** Exposes node IPs, forces non-standard high ports (`30000+`), and provides no L7 routing or TLS termination—primarily used as the building block underneath `LoadBalancer` Services or local dev testing.

---

### Q5. How does a `LoadBalancer` Service work?

**Difficulty:** Intermediate | **Answer:** A **`LoadBalancer`** Service extends `NodePort` and `ClusterIP` by instructing the **cloud-controller-manager** (e.g., AWS, Azure, GCP) or MetalLB (bare-metal) to provision an external **Layer 4 network load balancer** with a public or internal IP that distributes traffic to cluster nodes/Pods.

| Service Type | Reachability | Port Range | Cloud Cost / Use Case |
| :--- | :--- | :--- | :--- |
| **`ClusterIP`** | Internal cluster only | Any port (`80`, `5432`) | Free; internal microservice-to-microservice traffic |
| **`NodePort`** | External via `<NodeIP>:<Port>` | `30000–32767` | Dev/test, custom external LBs, bare-metal |
| **`LoadBalancer`** | External via dedicated Cloud LB IP/DNS | Any standard port (`80`, `443`) | Non-HTTP TCP/UDP services, or entry point for an Ingress Controller |

- **Cost Tip:** Creating 20 `LoadBalancer` Services provisions 20 separate cloud load balancers. For HTTP/HTTPS apps, expose **one** `LoadBalancer` pointing to an **Ingress Controller / Gateway** that routes all domains and paths!

---

### Q6. How does Kubernetes Ingress (and Gateway API) work?

**Difficulty:** Intermediate | **Answer:** **Kubernetes Ingress** is a **Layer 7 (HTTP/HTTPS)** routing specification that maps external hostnames and URL paths (`api.example.com/orders`) to internal `ClusterIP` Services with centralized **TLS termination**—implemented by an **Ingress Controller** (NGINX, Traefik, AWS ALB Controller, Envoy) and succeeded by the more expressive **Gateway API**.

- **Ingress vs. Gateway API:**
  - **Ingress (`networking.k8s.io/v1`):** Simple host/path routing + TLS secrets, but advanced features (canary traffic splitting, timeouts, header rewrites) require vendor-specific annotations.
  - **Gateway API (Modern Standard):** Splits infrastructure (`GatewayClass`, `Gateway` managed by Platform teams) from routing (`HTTPRoute`, `GRPCRoute`, `TCPRoute` managed by App teams) with native weighted canary splitting, header matching, and cross-namespace routing without messy annotations.

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: app-ingress
spec:
  ingressClassName: nginx
  tls:
    - hosts: ["app.example.com"]
      secretName: app-tls-cert
  rules:
    - host: app.example.com
      http:
        paths:
          - path: /api
            pathType: Prefix
            backend:
              service:
                name: orders-api
                port: { number: 80 }
```

---

### Q7. How does internal DNS (CoreDNS) work inside Kubernetes?

**Difficulty:** Intermediate | **Answer:** **CoreDNS** runs as a Deployment in `kube-system` behind a fixed `kube-dns` `ClusterIP` Service; `kubelet` injects that DNS IP and search domains into every Pod's `/etc/resolv.conf`, allowing Pods to discover Services and StatefulSet Pods by name.

- **Standard Service FQDN Format:**
  - `<service-name>.<namespace>.svc.cluster.local`
  - **Same-Namespace Shortcut:** Pods in the same namespace can simply call `http://orders-api` (expanded via `search` domains in `/etc/resolv.conf`).
  - **Cross-Namespace Call:** Call `http://orders-api.payments.svc.cluster.local` (or `orders-api.payments`).
  - **StatefulSet Pod DNS:** `<pod-name>.<headless-svc>.<namespace>.svc.cluster.local` (e.g., `pg-0.postgres-hl.db.svc.cluster.local`).
- **Performance Gotcha (`ndots:5`):** Default `ndots:5` causes external lookups like `api.stripe.com` to try 4 internal search suffixes first—enable **NodeLocal DNSCache** or append a trailing dot (`api.stripe.com.`) for high-QPS clusters.

---

### Q8. What is the Container Network Interface (CNI — Calico, Cilium, Flannel)?

**Difficulty:** Intermediate | **Answer:** The **Container Network Interface (CNI)** is a standard plugin specification invoked by the container runtime whenever a Pod is created or deleted—allocating the Pod's IP address, wiring its virtual network interface (`veth`), and optionally enforcing `NetworkPolicies` and encryption.

| CNI Plugin | Data Plane / Routing | NetworkPolicy Support? | Notable Strengths |
| :--- | :--- | :--- | :--- |
| **Flannel** | VXLAN overlay | **No** (basic connectivity only) | Ultra-simple setup; lightweight dev/k3s default |
| **Calico** | BGP native routing or VXLAN/IPIP, `iptables`/eBPF | **Yes** (K8s + Calico Global Policies) | Mature, enterprise-grade BGP peering & policy engine |
| **Cilium** | **eBPF** in Linux kernel (replaces `kube-proxy`) | **Yes** (L3/L4 **+ L7 HTTP/gRPC/Kafka**) | Highest performance, Hubble observability, transparent WireGuard/mTLS |
| **Cloud VPC CNIs** (AWS VPC CNI / Azure CNI) | Assigns real VPC subnet IPs directly to Pods | Via plugin (Calico / Cilium / native) | Zero overlay overhead, direct VPC flow logs & SG integration |

---

### Q9. How do Kubernetes NetworkPolicies restrict Pod-to-Pod traffic?

**Difficulty:** Intermediate | **Answer:** A **NetworkPolicy** is a namespace-scoped **Layer 3/4 firewall** (enforced by the CNI plugin, not `kube-proxy`) that controls **Ingress** (inbound) and **Egress** (outbound) Pod traffic using Pod labels, Namespace labels, and IP CIDRs.

- **Golden Evaluation Rules:**
  1. By default (no NetworkPolicy applied), **all Pods allow all ingress and egress traffic**.
  2. The moment **any** NetworkPolicy selects a Pod (for `Ingress` or `Egress`), that Pod transitions to **default-deny** for that direction—only explicitly matched rules are allowed.
  3. **Production Best Practice:** Deploy a namespace-wide **default-deny-all** policy first, then explicitly allow DNS (`UDP/TCP 53` to `kube-system`), Ingress controller → App, and App → DB!

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-api-to-postgres
  namespace: prod
spec:
  podSelector:
    matchLabels: { app: postgres }
  policyTypes: ["Ingress"]
  ingress:
    - from:
        - podSelector: { matchLabels: { app: orders-api } }
      ports:
        - protocol: TCP
          port: 5432
```

---

### Q10. How does Kubernetes RBAC (`Role`, `ClusterRole`, `RoleBinding`) work?

**Difficulty:** Intermediate | **Answer:** **Kubernetes RBAC** enforces least-privilege authorization inside `kube-apiserver` by defining *permissions* (**`Role`** or **`ClusterRole`**) and assigning them to *subjects* (Users, Groups, or ServiceAccounts) via **`RoleBinding`** or **`ClusterRoleBinding`**.

- **Four Core RBAC Objects:**
  - **`Role` (Namespaced):** Grants verbs (`get`, `list`, `watch`, `create`, `patch`) on resources (`pods`, `deployments`, `secrets`) inside **one** namespace.
  - **`ClusterRole` (Cluster-wide):** Grants permissions across all namespaces or on cluster-scoped resources (`nodes`, `namespaces`, `pv`).
  - **`RoleBinding` (Namespaced):** Grants a `Role` *or* a reusable `ClusterRole` to a subject, **strictly scoped to that binding's namespace**.
  - **`ClusterRoleBinding` (Cluster-wide):** Grants a `ClusterRole` across the **entire cluster** (reserve for cluster admins, controllers, and ingress/monitoring agents).

```text
Role (Namespace: prod) ──────► RoleBinding (Namespace: prod) ──────► ServiceAccount / User
ClusterRole (Cluster) ──┬────► RoleBinding (Namespace: dev)  ──────► Scoped ONLY to "dev"!
                        └────► ClusterRoleBinding (Cluster)  ──────► All Namespaces + Nodes
```

---

### Q11. What are Kubernetes ServiceAccounts?

**Difficulty:** Beginner | **Answer:** A **ServiceAccount** is a namespace-scoped non-human identity used by **Pods and in-cluster controllers** to authenticate against `kube-apiserver` (via short-lived bound JWT tokens) and external cloud IAM systems (AWS IRSA / EKS Pod Identity, Azure Workload Identity, GCP Workload Identity).

- **Security Best Practices:**
  - Never run workloads on the `default` ServiceAccount with elevated RBAC; create a **dedicated ServiceAccount per microservice**.
  - Set `automountServiceAccountToken: false` on Pods that never call the Kubernetes API (reduces blast radius if a container is compromised).
  - Modern K8s (`v1.24+`) uses short-lived, audience-bound **Projected Volume Tokens** (`TokenRequest` API) rather than permanent Secret tokens.

---

### Q12. How do Kubernetes `securityContext` and Pod Security Standards protect containers?

**Difficulty:** Intermediate | **Answer:** **`securityContext`** hardens individual Pods and containers at runtime (disabling root, dropping Linux capabilities, enforcing read-only filesystems), while **Pod Security Standards (PSS)** / **Pod Security Admission (PSA)** enforce those baselines cluster- or namespace-wide at admission time.

- **Essential Container Hardening (`securityContext`):**
  - `runAsNonRoot: true` and `runAsUser: 10001` (never run app processes as UID `0`).
  - `allowPrivilegeEscalation: false` and `privileged: false`.
  - `capabilities: { drop: ["ALL"] }` (add back only `NET_BIND_SERVICE` if strictly required).
  - `readOnlyRootFilesystem: true` (write temporary files only to an `emptyDir` mount).
  - `seccompProfile: { type: RuntimeDefault }`.
- **Pod Security Standards (3 Built-In Profiles Enforced via Namespace Labels):**
  1. **`privileged`:** Unrestricted (only for CNI/CSI system namespaces).
  2. **`baseline`:** Blocks known privilege escalations (hostNetwork, hostPath, privileged containers).
  3. **`restricted` (Production Target):** Enforces `baseline` **plus** mandatory `runAsNonRoot`, `drop: ["ALL"]`, `allowPrivilegeEscalation: false`, and `seccompProfile`.
