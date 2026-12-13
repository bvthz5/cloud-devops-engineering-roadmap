# Chapter 60 — Kubernetes Production Deployment Lab

---

## ⚡ Chapter 60: Core Questions & Answers

### Q1. How do you provision a production-ready Kubernetes cluster (managed EKS/AKS/GKE or `kubeadm`)?

**Difficulty:** Intermediate | **Answer:** A production Kubernetes cluster requires a **highly available control plane**, **multi-AZ worker node pools** in private subnets, **OIDC/IRSA or Workload Identity**, and a **Container Network Interface (CNI)** that supports `NetworkPolicy` (e.g., Cilium or Calico). Managed services (**EKS**, **AKS**, **GKE**) offload control-plane patching and etcd backups.

- **Option A — Provision Production AKS Cluster (Azure CLI):**
  ```bash
  az aks create \
    --resource-group rg-prod-k8s \
    --name aks-prod-eastus \
    --node-count 3 \
    --zones 1 2 3 \
    --node-vm-size Standard_D4s_v5 \
    --network-plugin azure \
    --network-policy cilium \
    --enable-oidc-issuer \
    --enable-workload-identity \
    --enable-managed-identity \
    --vnet-subnet-id "/subscriptions/<sub-id>/resourceGroups/rg-prod-net/providers/Microsoft.Network/virtualNetworks/vnet-prod-eastus/subnets/snet-private-app" \
    --generate-ssh-keys

  az aks get-credentials -g rg-prod-k8s -n aks-prod-eastus
  ```

- **Option B — Provision Production EKS Cluster (`eksctl`):**
  ```yaml
  # cluster.yaml
  apiVersion: eksctl.io/v1alpha5
  kind: ClusterConfig
  metadata:
    name: prod-eks
    region: us-east-1
    version: "1.30"
  iam:
    withOIDC: true
  managedNodeGroups:
    - name: core-workers
      instanceType: m6i.large
      minSize: 3
      maxSize: 9
      desiredCapacity: 3
      privateNetworking: true
      availabilityZones: ["us-east-1a", "us-east-1b", "us-east-1c"]
  ```
  Run: `eksctl create cluster -f cluster.yaml`

- **Verification:**
  ```bash
  kubectl get nodes -o wide
  kubectl get pods -A -l k8s-app=kube-dns
  kubectl cluster-info
  ```

---

### Q2. How do you deploy stateless and stateful microservices with probes and resource limits?

**Difficulty:** Intermediate | **Answer:** Stateless APIs run as **`Deployment`** objects with multiple replicas, pod anti-affinity, **`requests`/`limits`** for deterministic scheduling, and **`startupProbe` / `readinessProbe` / `livenessProbe`**. Stateful workloads (databases, queues) run as **`StatefulSet`** objects with stable network identities and per-pod persistent volumes.

- **Stateless Microservice `Deployment` (`orders-api.yaml`):**
  ```yaml
  apiVersion: apps/v1
  kind: Deployment
  metadata:
    name: orders-api
    namespace: prod-apps
  spec:
    replicas: 3
    strategy:
      type: RollingUpdate
      rollingUpdate:
        maxUnavailable: 0
        maxSurge: 1
    selector:
      matchLabels:
        app: orders-api
    template:
      metadata:
        labels:
          app: orders-api
      spec:
        securityContext:
          runAsNonRoot: true
          runAsUser: 10001
          seccompProfile:
            type: RuntimeDefault
        containers:
          - name: orders-api
            image: ghcr.io/org/orders-api:sha-a1b2c3d
            ports:
              - containerPort: 8080
            securityContext:
              allowPrivilegeEscalation: false
              readOnlyRootFilesystem: true
              capabilities:
                drop: ["ALL"]
            resources:
              requests:
                cpu: "100m"
                memory: "128Mi"
              limits:
                cpu: "500m"
                memory: "512Mi"
            readinessProbe:
              httpGet:
                path: /readyz
                port: 8080
              initialDelaySeconds: 5
              periodSeconds: 10
            livenessProbe:
              httpGet:
                path: /healthz
                port: 8080
              initialDelaySeconds: 15
              periodSeconds: 20
  ```

- **Key Differences — `Deployment` vs `StatefulSet`:**
  | Feature | `Deployment` (Stateless) | `StatefulSet` (Stateful) |
  | :--- | :--- | :--- |
  | **Pod Naming** | Random hash (`orders-api-7f8b-xyz`) | Ordered & stable (`postgres-0`, `postgres-1`) |
  | **Storage** | Ephemeral or shared RWX | Dedicated `volumeClaimTemplates` per ordinal pod |
  | **Scaling Order** | Parallel | Sequential (`0` → `1` → `2`) unless `Parallel` policy set |

- **Verification:**
  ```bash
  kubectl apply -f orders-api.yaml
  kubectl -n prod-apps rollout status deployment/orders-api
  kubectl -n prod-apps describe pod -l app=orders-api | grep -A5 -E "Limits|Readiness|Liveness"
  ```

---

### Q3. How do you expose microservices safely using Services (`ClusterIP`) and TLS Ingress?

**Difficulty:** Intermediate | **Answer:** Internal microservices should use **`ClusterIP`** Services (never `NodePort` or `LoadBalancer` per service) and expose external HTTP/S routes through a single **Ingress Controller** (e.g., `ingress-nginx` or Gateway API) paired with **`cert-manager`** to automatically provision and renew Let's Encrypt TLS certificates.

- **Step 1 — Install `ingress-nginx` & `cert-manager` via Helm:**
  ```bash
  helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
  helm repo add jetstack https://charts.jetstack.io
  helm repo update

  helm upgrade --install ingress-nginx ingress-nginx/ingress-nginx \
    -n ingress-nginx --create-namespace \
    --set controller.replicaCount=2

  helm upgrade --install cert-manager jetstack/cert-manager \
    -n cert-manager --create-namespace --set crds.enabled=true
  ```

- **Step 2 — Internal `ClusterIP` Service + TLS `Ingress` (`ingress.yaml`):**
  ```yaml
  apiVersion: v1
  kind: Service
  metadata:
    name: orders-api
    namespace: prod-apps
  spec:
    type: ClusterIP
    selector:
      app: orders-api
    ports:
      - name: http
        port: 80
        targetPort: 8080
  ---
  apiVersion: networking.k8s.io/v1
  kind: Ingress
  metadata:
    name: orders-api-ingress
    namespace: prod-apps
    annotations:
      cert-manager.io/cluster-issuer: letsencrypt-prod
      nginx.ingress.kubernetes.io/ssl-redirect: "true"
      nginx.ingress.kubernetes.io/limit-rps: "20"
  spec:
    ingressClassName: nginx
    tls:
      - hosts:
          - api.example.com
        secretName: orders-api-tls
    rules:
      - host: api.example.com
        http:
          paths:
            - path: /
              pathType: Prefix
              backend:
                service:
                  name: orders-api
                  port:
                    number: 80
  ```

- **Verification:**
  ```bash
  kubectl -n prod-apps get svc,ingress,certificate
  curl -sfI https://api.example.com/healthz
  ```

---

### Q4. How do you configure persistent storage using `StorageClass` and `PersistentVolumeClaim`?

**Difficulty:** Intermediate | **Answer:** Dynamic storage provisioning uses a **`StorageClass`** backed by a CSI driver (e.g., `ebs.csi.aws.com` or `disk.csi.azure.com`) with `volumeBindingMode: WaitForFirstConsumer` (so disks are created in the same AZ as the scheduled pod) and `reclaimPolicy: Retain` for production databases.

- **`StorageClass` & `PersistentVolumeClaim` (`storage.yaml`):**
  ```yaml
  apiVersion: storage.k8s.io/v1
  kind: StorageClass
  metadata:
    name: prod-ssd-retain
  provisioner: disk.csi.azure.com   # Use ebs.csi.aws.com on EKS
  parameters:
    skuName: Premium_LRS
  reclaimPolicy: Retain
  allowVolumeExpansion: true
  volumeBindingMode: WaitForFirstConsumer
  ---
  apiVersion: v1
  kind: PersistentVolumeClaim
  metadata:
    name: pg-data-pvc
    namespace: prod-data
  spec:
    accessModes:
      - ReadWriteOnce
    storageClassName: prod-ssd-retain
    resources:
      requests:
        storage: 50Gi
  ```
  > Always set **`reclaimPolicy: Retain`** in production so accidentally deleting a `PVC` or `Namespace` does not wipe the underlying cloud block volume.

- **Verification:**
  ```bash
  kubectl apply -f storage.yaml
  kubectl -n prod-data get pvc pg-data-pvc
  kubectl get pv -o custom-columns=NAME:.metadata.name,CAPACITY:.spec.capacity.storage,RECLAIM:.spec.persistentVolumeReclaimPolicy,STATUS:.status.phase
  ```

---

### Q5. How do you configure Pod and Cluster autoscaling (HPA + Cluster Autoscaler/Karpenter)?

**Difficulty:** Advanced | **Answer:** Kubernetes autoscaling works in two coupled layers: **HorizontalPodAutoscaler (HPA)** scales pod replicas based on CPU/memory/custom metrics (requiring `metrics-server` and pod resource `requests`), while **Cluster Autoscaler** (or **Karpenter** on AWS) provisions new worker nodes when pods enter `Pending` due to insufficient capacity.

- **Step 1 — Verify `metrics-server` & Define `HorizontalPodAutoscaler` (`hpa.yaml`):**
  ```yaml
  apiVersion: autoscaling/v2
  kind: HorizontalPodAutoscaler
  metadata:
    name: orders-api-hpa
    namespace: prod-apps
  spec:
    scaleTargetRef:
      apiVersion: apps/v1
      kind: Deployment
      name: orders-api
    minReplicas: 3
    maxReplicas: 20
    metrics:
      - type: Resource
        resource:
          name: cpu
          target:
            type: Utilization
            averageUtilization: 70
    behavior:
      scaleDown:
        stabilizationWindowSeconds: 300
        policies:
          - type: Percent
            value: 25
            periodSeconds: 60
  ```

- **Step 2 — Pair with PodDisruptionBudget (`pdb.yaml`) & Node Autoscaling:**
  ```yaml
  apiVersion: policy/v1
  kind: PodDisruptionBudget
  metadata:
    name: orders-api-pdb
    namespace: prod-apps
  spec:
    minAvailable: 2
    selector:
      matchLabels:
        app: orders-api
  ```
  On AKS enable node autoscaling with `az aks nodepool update --enable-cluster-autoscaler --min-count 3 --max-count 10`; on EKS use a Karpenter `NodePool` for sub-minute instance provisioning.

- **Verification:**
  ```bash
  kubectl -n prod-apps get hpa,pdb
  kubectl top pods -n prod-apps
  ```

---

### Q6. How do you install and configure Prometheus and Grafana (`kube-prometheus-stack`)?

**Difficulty:** Intermediate | **Answer:** The **`kube-prometheus-stack`** Helm chart deploys a complete Kubernetes observability baseline—**Prometheus Operator**, **Prometheus**, **Alertmanager**, **Grafana**, `node-exporter`, and `kube-state-metrics`—pre-wired with cluster health dashboards and alert rules.

- **Step 1 — Install `kube-prometheus-stack` with Persistent Storage:**
  ```bash
  helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
  helm repo update

  helm upgrade --install monitoring prometheus-community/kube-prometheus-stack \
    -n monitoring --create-namespace \
    --set prometheus.prometheusSpec.retention=15d \
    --set prometheus.prometheusSpec.storageSpec.volumeClaimTemplate.spec.storageClassName=prod-ssd-retain \
    --set prometheus.prometheusSpec.storageSpec.volumeClaimTemplate.spec.resources.requests.storage=50Gi \
    --set grafana.adminPassword="ChangeMeStrongPassword!"
  ```

- **Step 2 — Scrape Custom Application Metrics via `ServiceMonitor`:**
  ```yaml
  apiVersion: monitoring.coreos.com/v1
  kind: ServiceMonitor
  metadata:
    name: orders-api-metrics
    namespace: monitoring
    labels:
      release: monitoring
  spec:
    namespaceSelector:
      matchNames: ["prod-apps"]
    selector:
      matchLabels:
        app: orders-api
    endpoints:
      - port: http
        path: /metrics
        interval: 15s
  ```

- **Verification:**
  ```bash
  kubectl -n monitoring get pods,servicemonitors
  kubectl -n monitoring port-forward svc/monitoring-grafana 3000:80
  # Open http://localhost:3000 and verify Prometheus targets are "UP"
  ```

---

### Q7. How do you configure secure CI/CD or GitOps deployment pipelines to Kubernetes?

**Difficulty:** Advanced | **Answer:** Prefer **pull-based GitOps** (**Argo CD** or **Flux**) over giving CI runners direct `cluster-admin` kubeconfig credentials. CI builds, scans, and pushes the immutable container image, then opens a commit/PR updating the image tag in a GitOps manifest repo; Argo CD reconciles the cluster state automatically.

- **GitOps Flow:**
  ```text
  [ App Repo CI ] ──► Build + Trivy Scan + Push :sha-a1b2c3d
         │
         ▼ (updates tag in manifests repo)
  [ GitOps Repo ] ◄──(watches & pulls)── [ Argo CD Controller inside Cluster ]
                                                │
                                                ▼
                                         [ prod-apps Namespace ]
  ```

- **Argo CD `Application` Manifest (`argocd-app.yaml`):**
  ```yaml
  apiVersion: argoproj.io/v1alpha1
  kind: Application
  metadata:
    name: orders-api-prod
    namespace: argocd
  spec:
    project: production
    source:
      repoURL: https://github.com/org/k8s-gitops-manifests.git
      targetRevision: main
      path: apps/orders-api/overlays/prod
    destination:
      server: https://kubernetes.default.svc
      namespace: prod-apps
    syncPolicy:
      automated:
        prune: true
        selfHeal: true
      syncOptions:
        - CreateNamespace=true
  ```

- **Verification:**
  ```bash
  kubectl -n argocd get applications.argoproj.io
  argocd app get orders-api-prod --refresh
  ```
