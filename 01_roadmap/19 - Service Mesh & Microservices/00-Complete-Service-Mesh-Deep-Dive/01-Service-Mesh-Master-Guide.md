# 01 — Complete Service Mesh & Microservices Architecture (Istio, Linkerd, Envoy)

A **Service Mesh** moves cross-cutting network reliability, encryption, and telemetry out of application code and into a transparent infrastructure layer (**Data Plane** + **Control Plane**).

---

## 1. Why Service Mesh Exists (Beyond Basic Kubernetes Services)
Standard Kubernetes `Service` (`kube-proxy`) only provides L4 TCP round-robin forwarding:
- No automatic **mutual TLS (mTLS)** between Pods
- No L7 HTTP path/header canary traffic splitting (`95% v1 / 5% v2`)
- No consistent per-route **timeouts, retries, or circuit breaking** across polyglot teams (Go, Java, Python, Node)

---

## 2. Sidecar Architecture vs Istio Ambient (Sidecarless) Mode

| Model | How Traffic Flows | Pros & Trade-offs |
|---|---|---|
| **Sidecar Mesh (Classic Istio / Linkerd)** | Injects an **Envoy** (or `linkerd2-proxy`) container into every Pod; `iptables`/eBPF redirects Pod traffic through `127.0.0.1:15001/15006`. | Per-Pod L7 isolation; adds ~30–100 MB RAM + ~1–2 ms latency per Pod hop at scale. |
| **Istio Ambient Mode (Sidecarless)** | Node-level **`ztunnel`** (Rust L4 mTLS daemonset) + optional namespace-level **`waypoint`** Envoy proxy only when L7 routing is needed. | Cuts mesh memory overhead by **~70–90%**; zero Pod restarts required to onboard! |

---

## 3. Core Istio Traffic & Security Primitives
1. **Strict mTLS (`PeerAuthentication`):** Forces cryptographic SPIFFE identity (`spiffe://cluster.local/ns/prod/sa/checkout`) verification and TLS 1.3 encryption between every microservice automatically.
2. **`VirtualService` + `DestinationRule`:**
   - Weighted Canary splitting (`90%` stable / `10%` canary), fault injection for chaos testing, retries with jitter, and **Outlier Detection** (circuit breaking unhealthy Pod endpoints).
3. **Kubernetes Gateway API:** Modern vendor-neutral replacement for `Ingress` and Istio `Gateway`, cleanly separating infrastructure ownership from application route rules (`HTTPRoute`).
