# AZ-104 Azure Container Instances (`ACI`), Container Groups & ACA vs. AKS

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Configure Azure Container Instances* (Containers vs. VMs, ACI resource limits & VNet behavior, Container Groups & shared namespace/no port mapping, persistent volumes, Azure Container Apps vs. AKS).

![Azure Container Compute: ACI Container Groups, ACA and AKS](../../../../../../assets/certifications/azure/11-az104-containers-aci-aca-aks.jpg)

---

## 1. Containers vs. Virtual Machines (`Why Use Containers?`)

**In simple words:** **Virtual Machines** virtualize physical hardware and run a full guest OS inside every VM. **Containers** share the host OS kernel (`namespacing` + `cgroups`), packaging only the app and its runtime dependencies for **seconds-fast startup** and **tiny footprint**.

| Dimension | Virtual Machines (`VMs`) | Containers (`ACI / Docker`) |
|---|---|---|
| **Boot Time** | Minutes (full OS boot) | **Seconds** (process-level start) |
| **OS Overhead** | Each VM runs its own guest OS kernel | **Shares host kernel** (`Linux` or `Windows` Hyper-V isolated) |
| **Image Size** | Gigabytes (`GB`) | Megabytes (`MB`) |
| **Density & Portability** | Fewer per host; tied closer to VM setup | High density; identical run anywhere (`Dev -> Prod`) |

---

## 2. Azure Container Instances (`ACI`) Core Characteristics

**ACI** lets you run an isolated Docker container directly in Azure **without provisioning VMs or managing a Kubernetes cluster**, billed **per second** by requested vCPU and memory.

| ACI Specification | Exact Limit / Rule (`AZ-104 Exam!`) |
|---|---|
| **OS Support** | **Linux** & **Windows** containers |
| **Resource Caps per Container Group** | **`0.1` to `4` vCPU**, **`0.1` to `16` GB RAM** *(cannot resize dynamically after creation!)* |
| **Billing & Restart Policies** | `Always` (long-running services), `OnFailure` (batch jobs), `Never` (run-once tasks) |
| **VNet Deployment Rule** | Deploying ACI inside an **Azure VNet** works for **Linux container groups**, and **VNet-injected ACI cannot have a public IP address** (access via private IP / Application Gateway) |
| **Ephemeral vs. Persistent Storage** | Container writable layer is wiped on restart — mount **Azure Files (`SMB`)** share for persistent state *(Linux supports Azure Files; Windows restricted in some configs)* |

### Step-by-Step: Deploy an ACI Container with Azure CLI
```bash
# Deploy a single public Linux container instance
az container create \
  --resource-group rg-containers \
  --name aci-web-demo \
  --image mcr.microsoft.com/azuredocs/aci-helloworld \
  --dns-name-label hotel-demo-app-99 \
  --ports 80 \
  --cpu 1 \
  --memory 1.5 \
  --restart-policy Always
```

---

## 3. Container Groups (`Multi-Container Pods in ACI`)

A **Container Group** is a collection of containers scheduled on the **same underlying host machine** (conceptually identical to a **Kubernetes Pod**).

### How Containers Share Resources Inside One Container Group
1. **Shared Lifecycle:** All containers start and stop together.
2. **Shared Network Namespace:**
   - The group shares **one Public IP / FQDN** and reachable via **`localhost`** between containers inside the group.
   - **CRITICAL RULE — NO Port Mapping:** Two containers in the same group **cannot bind the same port** (e.g., two containers cannot both listen on port `80`), because ACI **does not support port remapping** (`-p 8080:80`). Every exposed port in the group must be unique (e.g., App on `:80`, Sidecar on `:1427`)!
3. **Shared Volumes:** Containers can mount the **same `Azure Files` share, `emptyDir`, `gitRepo`, or `secret` volume** to exchange files directly.

### Top Production Use Cases for Multi-Container Groups
- **Application + Logging Sidecar:** App writes logs to a shared `emptyDir` volume -> Fluentd/Log Analytics container ships them off.
- **Application + Monitoring Sidecar:** Metrics exporter scrapes `localhost:8080/metrics` and sends telemetry to Prometheus/Azure Monitor.
- **Web Frontend + Backend API:** Tightly coupled frontend and local API container communicating over `localhost` without traversing external networks.

### Step-by-Step: Deploy Multi-Container Group via YAML (`az container create --file`)
1. Author a `deploy-aci.yaml` defining `containers`, shared `volumes`, `ipAddress` (`ports` array), and `osType: Linux`.
2. Notice how the main app container exposes port `80` and mounts `/aci/logs`, while the sidecar mounts `/aci/logs` without colliding on port `80`:

```yaml
apiVersion: 2021-09-01
location: eastus
name: aci-multi-container-group
properties:
  containers:
    - name: web-app
      properties:
        image: mcr.microsoft.com/azuredocs/aci-helloworld
        ports:
          - port: 80
            protocol: TCP
        resources:
          requests:
            cpu: 1.0
            memoryInGB: 1.5
        volumeMounts:
          - name: shared-logs
            mountPath: /aci/logs
    - name: log-sidecar
      properties:
        image: mcr.microsoft.com/azuredocs/aci-tutorial-sidecar
        resources:
          requests:
            cpu: 0.5
            memoryInGB: 0.5
        volumeMounts:
          - name: shared-logs
            mountPath: /aci/logs
  osType: Linux
  ipAddress:
    type: Public
    ports:
      - protocol: tcp
        port: 80
  volumes:
    - name: shared-logs
      emptyDir: {}
type: Microsoft.ContainerInstance/containerGroups
```
3. Run:
```bash
az container create --resource-group rg-containers --file deploy-aci.yaml
```

---

## 4. Choosing Between ACI, Azure Container Apps (`ACA`) & AKS

| Feature / Use Case | Azure Container Instances (`ACI`) | Azure Container Apps (`ACA`) | Azure Kubernetes Service (`AKS`) |
|---|---|---|---|
| **Best Use Case** | Single isolated tasks, CI build agents, burst batch jobs | **Serverless microservices**, HTTP APIs, event-driven workers | Full Kubernetes enterprise workloads, complex stateful apps, custom networking |
| **Scaling** | Manual / static group sizing (`no auto scale-out`) | **Event-driven (`KEDA`) + HTTP scaling + Scale-to-Zero** | **HPA** + **Cluster Autoscaler** + Virtual Nodes |
| **Built-In Stack** | Raw container host | Managed **Envoy** ingress, **Dapr** sidecars, **KEDA**, revision traffic splitting | Full **Kubernetes API**, **Helm**, Custom Resource Definitions (`CRDs`) |
| **Kubernetes API Access** | None | **None** *(abstracted away)* | **Full control** |
| **Billing** | Per-second vCPU/Memory allocated | Per-second active/idle + request count (`pay $0 when scaled to zero`) | Pay for worker VM nodes (`control plane free on Standard free tier`) |
