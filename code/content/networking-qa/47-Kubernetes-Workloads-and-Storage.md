# Chapter 47 — Kubernetes Workloads and Storage

---

## ⚡ Chapter 47: Core Questions & Answers

### Q1. What is a Pod in Kubernetes?

**Difficulty:** Beginner | **Answer:** A **Pod** is the smallest deployable compute unit in Kubernetes—a logical wrapper around **one or more tightly coupled containers** that share the **same network namespace (IP address & ports)**, **IPC**, and **shared storage volumes**, and are always scheduled together on the same node.

- **Key Pod Characteristics:**
  - **Shared Localhost:** Containers inside the same Pod talk to each other over `127.0.0.1` on different ports (e.g., main app on `:8080`, Envoy/Fluent Bit sidecar on `:15000`).
  - **Ephemeral by Design:** Pods are mortal—if a Pod crashes or a node dies, its IP is lost and a controller creates a *new* Pod with a new IP rather than repairing the old one in place.
  - **Init Containers vs. Sidecar Containers:**
    - **Init Containers:** Run sequentially to completion *before* app containers start (e.g., DB migration check, waiting for dependency).
    - **Sidecar Containers:** Run alongside the main container for logging, metrics scraping, or service-mesh proxying (native `restartPolicy: Always` init containers since K8s 1.29).

---

### Q2. What is a ReplicaSet?

**Difficulty:** Beginner | **Answer:** A **ReplicaSet** is a Kubernetes controller whose sole responsibility is ensuring a specified number (`spec.replicas`) of identical Pod instances are running at all times, replacing crashed Pods and deleting excess ones based on a **label selector**.

- **How It Works:**
  - Matches existing Pods via `spec.selector.matchLabels` and uses `spec.template` to stamp out new Pods whenever actual count < `replicas`.
  - **Important Best Practice:** Never create standalone ReplicaSets directly in YAML—always use a **Deployment**, which creates and orchestrates ReplicaSets for you to support rolling updates and rollbacks.

---

### Q3. How does a Deployment manage rolling updates and rollbacks?

**Difficulty:** Intermediate | **Answer:** A **Deployment** wraps and manages **ReplicaSets** declaratively—performing zero-downtime **Rolling Updates** by spinning up a new ReplicaSet while gradually scaling down the old ReplicaSet, and enabling instant **Rollbacks** by scaling the previous ReplicaSet back up.

- **Rolling Update Controls (`spec.strategy.rollingUpdate`):**
  - **`maxSurge`:** Maximum extra Pods allowed *above* `replicas` during rollout (e.g., `25%` or `1`).
  - **`maxUnavailable`:** Maximum Pods allowed to be unavailable during rollout (e.g., `0` for strict zero-downtime).
  - **Readiness Gate:** A new Pod is counted as available *only* after its `readinessProbe` passes, halting a broken rollout before killing old healthy Pods!

```bash
# Inspect rollout history, watch status, and roll back on failure
kubectl rollout status deployment/web-api
kubectl rollout history deployment/web-api
kubectl rollout undo deployment/web-api --to-revision=2
```

---

### Q4. What is a StatefulSet and when is it required over a Deployment?

**Difficulty:** Intermediate | **Answer:** A **StatefulSet** manages stateful applications (databases, Kafka, ZooKeeper, distributed caches) that require **stable, predictable Pod identities**, **ordered startup/scaling**, and **dedicated persistent storage** per replica.

- **Deployment vs. StatefulSet:**

| Feature | Deployment | StatefulSet |
| :--- | :--- | :--- |
| **Pod Names** | Random hash (`web-7d9f8b-x2k9p`) | Predictable ordinal index (`db-0`, `db-1`, `db-2`) |
| **Network Identity** | Shared Service load-balancing | Stable DNS per Pod via Headless Service (`db-0.db-svc...`) |
| **Storage (PVCs)** | All replicas share same PVC (if any) | **Dedicated PVC per Pod** (`data-db-0`, `data-db-1`), retained on delete |
| **Scaling / Updates** | Parallel & unordered | Sequential ordinal order (`0 -> 1 -> 2`; reverse on scale-down) |
| **Use Cases** | Stateless web APIs, frontends, workers | PostgreSQL, MySQL, Kafka, Redis Cluster, etcd |

---

### Q5. What is a DaemonSet and what are its typical use cases?

**Difficulty:** Intermediate | **Answer:** A **DaemonSet** ensures that **exactly one Pod copy runs on every matching Worker Node** (and automatically adds a Pod when a new node joins the cluster or removes it when a node leaves).

- **Typical Production Use Cases:**
  1. **Log Collectors:** Fluent Bit, Fluentd, Promtail, or Vector reading `/var/log/containers` on every node.
  2. **Node Monitoring Agents:** Prometheus `node-exporter`, Datadog Agent, or eBPF telemetry probes.
  3. **Cluster Networking & Storage Daemons:** CNI node agents (`cilium-agent`, `calico-node`), `kube-proxy`, and CSI node plugins.
- **Targeted Placement:** Use `nodeSelector`, `nodeAffinity`, or `tolerations` (e.g., tolerating control-plane taints) to control which nodes receive the DaemonSet Pod.

---

### Q6. How do Jobs and CronJobs work in Kubernetes?

**Difficulty:** Beginner | **Answer:** A **Job** runs one or more Pods reliably until a specified number of successful completions (`completions`), retrying failures automatically, while a **CronJob** creates Jobs on a recurring **cron schedule** (e.g., nightly backups or cleanup scripts).

- **Key Job / CronJob Settings:**
  - **`restartPolicy`:** Must be `OnFailure` or `Never` (never `Always`).
  - **`completions` & `parallelism`:** Run `N` total tasks with `M` concurrent worker Pods.
  - **`backoffLimit` & `ttlSecondsAfterFinished`:** Cap retry attempts on failure and auto-clean completed Job/Pod objects to keep `etcd` lean.
  - **`concurrencyPolicy` (CronJob):** `Allow`, `Forbid` (skip next run if previous is still running), or `Replace`.

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: nightly-db-backup
spec:
  schedule: "0 2 * * *"
  concurrencyPolicy: Forbid
  jobTemplate:
    spec:
      backoffLimit: 2
      template:
        spec:
          restartPolicy: OnFailure
          containers:
            - name: backup
              image: postgres:16-alpine
              command: ["sh", "-c", "pg_dump $DB_URL > /backup/dump.sql"]
```

---

### Q7. How do ConfigMaps inject non-sensitive configuration into Pods?

**Difficulty:** Beginner | **Answer:** A **ConfigMap** decouples non-confidential configuration data (environment flags, nginx.conf, feature toggles) from container images by storing key-value pairs in the cluster and injecting them into Pods as **environment variables**, **CLI arguments**, or **mounted files**.

- **Three Injection Methods:**
  1. **Environment Variables (`envFrom` / `valueFrom`):** Best for simple flags (`LOG_LEVEL=info`). *(Requires Pod restart to pick up ConfigMap updates.)*
  2. **Command-Line Arguments:** Reference `$(MY_VAR)` inside `args`.
  3. **Mounted Volume (`volumes.configMap`):** Mounts keys as files inside the container (e.g., `/etc/nginx/nginx.conf`). Kubelet automatically syncs updated files within ~60s (unless mounted via `subPath`).

---

### Q8. How do Kubernetes Secrets work (and what are their encryption best practices)?

**Difficulty:** Intermediate | **Answer:** A **Kubernetes Secret** stores sensitive values (DB passwords, API tokens, TLS certs) separately from Pod specs; however, by default Kubernetes only **Base64-encodes** Secrets in `etcd`—**not encrypted**—so production clusters must enforce encryption at rest, strict RBAC, or external secret stores.

- **Common Secret Types:** `Opaque` (generic key-value), `kubernetes.io/tls` (`tls.crt` + `tls.key`), `kubernetes.io/dockerconfigjson` (image pull secrets).
- **Production Encryption & Security Best Practices:**
  1. **Encrypt `etcd` at Rest:** Configure an `EncryptionConfiguration` using a cloud KMS provider (`kmsv2` with AWS KMS / Azure Key Vault / GCP KMS) rather than plain unencrypted `etcd`.
  2. **External Secrets Management:** Sync secrets dynamically from **AWS Secrets Manager**, **Azure Key Vault**, or **HashiCorp Vault** using **External Secrets Operator (ESO)** or the **Secrets Store CSI Driver**.
  3. **Least-Privilege RBAC & Volume Mounts:** Restrict `get`/`list`/`watch` on `secrets` tightly, and prefer mounting secrets as **read-only memory-backed (`tmpfs`) files** over environment variables (which leak via crash dumps and `/proc`).
  4. **Never Commit Plain Secrets to Git:** Use **Sealed Secrets**, **SOPS**, or ESO in GitOps repos.

---

### Q9. What is a PersistentVolume (PV)?

**Difficulty:** Intermediate | **Answer:** A **PersistentVolume (PV)** is a cluster-scoped storage resource (backed by AWS EBS, Azure Managed Disk, NFS, or Ceph) that has a lifecycle **independent of any individual Pod**, preserving data even when Pods are deleted or rescheduled.

- **Key PV Properties:**
  - **Capacity:** e.g., `50Gi`.
  - **Access Modes:**
    - `ReadWriteOnce` (**RWO**): Mounted read-write by a **single node** (e.g., EBS, Azure Disk).
    - `ReadOnlyMany` (**ROX**): Mounted read-only by many nodes.
    - `ReadWriteMany` (**RWX**): Mounted read-write concurrently by **many nodes** (e.g., EFS, Azure Files, NFS).
    - `ReadWriteOncePod` (**RWOP**): Restricted to a single Pod.
  - **Reclaim Policy:** `Delete` (destroys underlying cloud disk when PVC is deleted) vs. **`Retain`** (keeps disk data safely after PVC deletion—essential for production databases!).

---

### Q10. What is a PersistentVolumeClaim (PVC)?

**Difficulty:** Beginner | **Answer:** A **PersistentVolumeClaim (PVC)** is a namespace-scoped **request for storage** made by a user or Pod (specifying size, access mode, and StorageClass), which Kubernetes binds to a matching **PersistentVolume (PV)** and mounts into the Pod's filesystem.

- **PV vs. PVC Analogy:** A **PV** is the physical/cloud disk resource; a **PVC** is the *ticket/claim* requesting `20Gi` of `ReadWriteOnce` storage, decoupling application manifests from underlying cloud storage implementation details.

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: postgres-data
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: gp3-encrypted
  resources:
    requests:
      storage: 50Gi
```

---

### Q11. How do StorageClasses enable dynamic volume provisioning?

**Difficulty:** Intermediate | **Answer:** A **StorageClass** acts as a storage template (defining a **CSI provisioner**, disk tier/IOPS parameters, encryption, and `reclaimPolicy`) that enables **dynamic provisioning**—automatically creating a cloud disk and binding a **PV** the moment a **PVC** is submitted.

- **How Dynamic Provisioning Works:**
  1. Cluster admin defines a `StorageClass` (e.g., `gp3-encrypted` with `provisioner: ebs.csi.aws.com`, `reclaimPolicy: Retain`, and `volumeBindingMode: WaitForFirstConsumer`).
  2. Developer creates only a **PVC** referencing `storageClassName: gp3-encrypted` (no manual PV YAML needed!).
  3. The CSI driver calls the cloud API to provision the EBS/Azure Disk volume, creates the matching PV, and binds it to the PVC.
- **Critical Production Flag (`volumeBindingMode: WaitForFirstConsumer`):** Delays disk creation until the Pod is scheduled, guaranteeing the EBS/Managed Disk is created in the **exact same Availability Zone** as the Pod's node!

---

### Q12. How do liveness, readiness, and startup probes work?

**Difficulty:** Intermediate | **Answer:** Kubernetes **probes** are periodic health checks (`httpGet`, `tcpSocket`, `grpc`, or `exec`) executed by `kubelet` to determine when a container has finished booting (**startup**), is safe to receive traffic (**readiness**), or needs to be restarted (**liveness**).

| Probe Type | Failure Action by `kubelet` | Primary Purpose |
| :--- | :--- | :--- |
| **`startupProbe`** | Kills & restarts container if startup exceeds threshold | Protects slow-booting legacy/JVM apps before liveness runs |
| **`readinessProbe`** | Removes Pod IP from Service `EndpointSlice` (stops traffic; **no restart**) | Prevents routing traffic during warm-up, cache loading, or graceful overload |
| **`livenessProbe`** | Kills & restarts container (`CrashLoopBackOff` if repeated) | Recovers deadlocked processes that appear running but stopped serving |

- **Production Anti-Pattern to Avoid:** Never make a `livenessProbe` check an external database! If the DB blips, every app Pod will fail liveness, restart simultaneously, and cause a cascading outage—put dependency checks on `readinessProbe` or keep `livenessProbe` strictly local.
