# 05 — How Kubernetes Uses Memory (Requests, Limits, QoS, Eviction & Storage)

In Kubernetes, **CPU is compressible** (exceeding CPU limits causes throttling), whereas **Memory is non-compressible** (exceeding memory limits triggers immediate process termination via **`OOMKilled` / Exit Code `137`**).

---

## 1. Node Memory Budget (`Capacity` vs `Allocatable`)

Kubernetes never lets Pods consume 100% of a worker node's physical RAM, or the `kubelet`, `containerd`, and Linux kernel would crash:

```text
Node Allocatable Memory
  = Node Capacity (Physical RAM)
  - kube-reserved      (memory for kubelet, containerd, node-problem-detector)
  - system-reserved    (memory for sshd, systemd, journald, kernel)
  - eviction-hard      (e.g., memory.available<100Mi safety threshold)
```
- Inspect exact node memory reservation: `kubectl describe node <node-name>` → look under `Capacity:` and `Allocatable:`.
- Swap on Kubernetes nodes is historically **disabled** (`swapoff -a`) so memory limits and QoS predictions stay deterministic (Kubernetes 1.28+ introduced opt-in `NodeSwap` alpha/beta with `LimitedSwap`, but production clusters typically run with Swap off).

---

## 2. Pod `requests` vs `limits` for Memory

```yaml
resources:
  requests:
    memory: "256Mi"   # Used by kube-scheduler to place the Pod + sets cgroup soft weight
  limits:
    memory: "512Mi"   # Enforced by Linux kernel cgroup memory.max (hard ceiling!)
```

- **`requests.memory`:** Guaranteed minimum RAM used by **`kube-scheduler`** when selecting a node. A Pod is only scheduled onto a node whose remaining `Allocatable - sum(existing requests)` ≥ Pod's `requests.memory`.
- **`limits.memory`:** Passed straight down through CRI (`containerd`) → `runc` into Linux **`cgroup memory.max`**. If the container's working set (Heap + Page Cache + `emptyDir` `tmpfs`) crosses `512Mi`, the kernel OOM Killer terminates the container (`Reason: OOMKilled`, `ExitCode: 137`), triggering `CrashLoopBackOff`.

---

## 3. Kubernetes QoS Classes & Eviction Priority

Kubernetes automatically assigns every Pod a **Quality of Service (QoS)** class that controls its Linux **`oom_score_adj`** and **`kubelet` eviction order** when a node runs low on memory:

| QoS Class | How It Is Triggered | `oom_score_adj` | Node Pressure Eviction Order |
|---|---|---|---|
| **1. `Guaranteed`** | Every container in the Pod sets `requests == limits` for **both** CPU and Memory | **`-997`** (Protected) | Killed/Evicted **LAST** (only if system daemons themselves are starving) |
| **2. `Burstable`** | At least one container specifies `requests` or `limits`, and criteria for `Guaranteed` are not met | **`2` to `999`** (scaled inversely by memory request %) | Evicted **SECOND** (ordered by how far actual usage exceeds `requests`) |
| **3. `BestEffort`** | **Zero** containers specify `requests` or `limits` for CPU or Memory | **`1000`** (Kill First!) | Killed/Evicted **FIRST** immediately under node memory pressure |

---

## 4. Kubernetes Memory-Backed & Disk Storage Mounts

| Volume Type | Backing Store | Counts Against Pod `memory.limit`? | Lifespan & Use Case |
|---|---|---|---|
| **`emptyDir` (Default)** | Node disk (`/var/lib/kubelet/pods/...`) | **No** (counts against `ephemeral-storage`) | Pod lifetime; shared scratch between sidecars. |
| **`emptyDir: { medium: Memory }`** | **Node RAM (`tmpfs`)** | **YES! (Critical!)** | High-speed IPC/cache; writing 400 MB here inside a 512 MB Pod leaves only 112 MB for your app before `OOMKilled`! |
| **`configMap` / `secret` Mount** | `tmpfs` (kubelet) | Minimal | Read-only config files and credentials. |
| **`PersistentVolumeClaim (PVC)`** | Cloud Block (EBS/PD/Managed Disk) or NFS/EFS via **CSI** | **No** | Survives Pod rescheduling (`ReadWriteOnce` for single-node block, `ReadWriteMany` for shared NFS). |

### Debugging Kubernetes Memory Issues
```bash
kubectl top pod -A --sort-by=memory            # Live working-set memory from metrics-server
kubectl describe pod <pod>                     # Look for Last State: Terminated, Reason: OOMKilled
kubectl get events --sort-by=.lastTimestamp    # Catch Node MemoryPressure & Evicted events
```
