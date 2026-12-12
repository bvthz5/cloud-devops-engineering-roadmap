# 09 — Interview Q&A: DevOps Tools & Network Ports

### Q1. Which Kubernetes Control Plane and Worker ports must be opened between nodes for a cluster to function?
**Difficulty:** Intermediate | **Answer:** Control plane nodes require **`6443/TCP`** (`kube-apiserver`) and **`2379–2380/TCP`** (`etcd` client/peer communication, restricted strictly to control plane/API server). Worker nodes require **`10250/TCP`** (`kubelet` API from control plane), **`30000–32767/TCP+UDP`** (`NodePort` services), plus the CNI overlay/routing port (e.g., **`8472/UDP`** for VXLAN Flannel/Cilium or **`179/TCP`** for Calico BGP).

---

### Q2. Why is exposing Docker port `2375` dangerous, and what should be used instead?
**Difficulty:** Beginner | **Answer:** Port **`2375`** exposes the Docker Engine REST API over unencrypted HTTP with **zero authentication**. Anyone who can reach port `2375` can launch a `--privileged` container mounting `/` and instantly gain full `root` access to the host. Always keep Docker on the local UNIX socket `/run/docker.sock` or require mutual TLS on port **`2376`** (`--tlsverify`).

---

### Q3. What are the default OpenTelemetry (OTLP), Prometheus, Grafana, and Loki ports?
**Difficulty:** Beginner | **Answer:** **Prometheus** runs on **`9090`** (**Alertmanager** on **`9093`**, **Node Exporter** on **`9100`**), **Grafana** on **`3000`**, **Loki** on **`3100`**, and **OpenTelemetry Collector (OTLP)** accepts **gRPC on `4317`** and **HTTP/JSON on `4318`**.

---

### Q4. How do you check which process is bound to a specific port on a Linux server?
**Difficulty:** Beginner | **Answer:** Run **`sudo ss -tulpn | grep :<port>`** (modern replacement for `netstat -tulpn`), or `sudo lsof -i :<port>`. Inspecting the output confirms whether the process is bound to `127.0.0.1` (loopback only—unreachable externally!) versus `0.0.0.0` or `::` (all interfaces).
