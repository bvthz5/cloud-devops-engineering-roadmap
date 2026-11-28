# 04 - Azure Container Registry (ACR) & Native AKS Integration

> **Focus:** Private OCI container & Helm chart registry architecture, complete ACR SKU breakdown (Basic, Standard, Premium), Geo-Replication, Private Link isolation, passwordless AKS `--attach-acr` (`AcrPull` Managed Identity), ACR Tasks (serverless cloud builds & auto base-image patching), Artifact Caching/Streaming, and Supply Chain Security (Defender scanning & Notation signing).

---

## 📦 1. Azure Container Registry (ACR) Architecture

**Azure Container Registry (ACR)** is a managed, private **OCI-compliant** registry storing Docker/OCI container images, **Helm charts**, **Bicep modules**, **WebAssembly (WASM)** modules, and **SBOM / Cosign / Notation signatures**.

```text
  [ CI/CD / GitHub Actions / ACR Tasks ]
                 │  1. az acr build (or docker push via Entra ID / OIDC)
                 ▼
┌────────────────────────────────────────────────────────────────────────────┐
│           Azure Container Registry (contosoregistryprod.azurecr.io)        │
│                                                                            │
│  • Premium SKU Features:                                                   │
│    ├── Geo-Replication (East US ↔ West Europe ↔ Japan East — 1 Login URL!) │
│    ├── Private Endpoint (privatelink.azurecr.io — Zero Public Internet!)   │
│    ├── Defender for Containers Vulnerability Scanning + Quarantine         │
│    ├── OCI Image Signing (Notation + Azure Key Vault / Trusted Signing)    │
│    └── Retention Policy (Auto-purge untagged manifests) + CMK + Zone Red.  │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │ 2. Passwordless Pull over Azure Backbone
                                    │    (AKS Kubelet MI holds `AcrPull` RBAC!)
                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│              Azure Kubernetes Service (AKS Worker Node Pools)              │
│     • ZERO `imagePullSecrets` to create, copy across namespaces, or rotate │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 📊 2. ACR Service Tiers (SKUs) Comparison Matrix

| Feature | Basic | Standard | Premium *(Production Standard)* |
| :--- | :---: | :---: | :---: |
| **Included Storage** | 10 GiB | 100 GiB | **500 GiB** (expandable up to 40 TiB) |
| **Max Download / Upload Throughput** | Low (dev/learn) | Medium | **High** (500+ MB/s, up to 3,000+ reads/min) |
| **Webhooks** | 2 | 10 | **500** |
| **Geo-Replication (Multi-Region)** | ❌ No | ❌ No | ✅ **Yes** (single DNS name, nearest-region pull!) |
| **Private Link (Private Endpoint)** | ❌ No | ❌ No | ✅ **Yes** (`privatelink.azurecr.io`) |
| **Availability Zones (Zone Redundancy)** | ❌ No | ❌ No | ✅ **Yes** |
| **Customer-Managed Keys (CMK)** | ❌ No | ❌ No | ✅ **Yes** |
| **Retention Policies & Content Trust** | ❌ No | ❌ No | ✅ **Yes** |
| **Dedicated Data Endpoints** | ❌ No | ❌ No | ✅ **Yes** (strict firewall FQDN scoping) |
| **Best Use Case** | Learning / sandbox | Small single-region prod | **Enterprise, AKS multi-region, Zero-Trust prod** |

---

## 🌍 3. Geo-Replication & Private Link Architecture (Premium SKU)

### Multi-Region Geo-Replication
- You maintain **ONE single registry FQDN** (`contosoprod.azurecr.io`) across `East US`, `West Europe`, and `Southeast Asia`.
- When CI pushes `myapp:v2.1` to `East US`, ACR asynchronously replicates all image layers to `West Europe` and `Southeast Asia`.
- **Azure Traffic Manager-backed nearest-region routing** automatically directs AKS nodes in Europe to pull from the local `West Europe` replica — achieving **single-digit millisecond network latency**, **zero cross-region egress charges**, and **regional disaster resilience**!

### Private Link Zero-Trust Isolation
1. Disable public network access (`--public-network-access Disabled`) and disable the legacy Admin User (`--admin-enabled false`!).
2. Deploy a **Private Endpoint** for ACR inside the AKS/Hub VNet.
3. Link **Private DNS Zone `privatelink.azurecr.io`** — notice ACR requires **two Private IP A-records**: one for the registry login endpoint (`contosoprod.azurecr.io`) and one for the regional **data endpoint** (`contosoprod.eastus.data.azurecr.io`) where actual image layers stream! Both are auto-registered by the Private Endpoint DNS Zone Group!

---

## 🔗 4. Passwordless AKS ↔ ACR Integration (`--attach-acr` & `AcrPull`)

**Anti-Pattern (Legacy):** Enabling the ACR Admin User (`--admin-enabled true`) and distributing static Kubernetes `imagePullSecrets` across every namespace — hard to rotate and a major credential-leak risk!

**Modern Best Practice (`--attach-acr`):**
When you run `az aks update --attach-acr`, Azure automatically assigns the built-in **`AcrPull`** RBAC role on the ACR resource directly to the **AKS Cluster's Kubelet Managed Identity** (`identityProfile.kubeletidentity.objectId`)! Every node in every namespace pulls private images seamlessly with **zero `imagePullSecrets`**!

```bash
# 1. Create a Production Premium ACR (Admin User DISABLED!)
az acr create \
  --resource-group rg-containers \
  --name contosoregistryprod \
  --sku Premium \
  --zone-redundancy Enabled \
  --admin-enabled false

# 2. Add Geo-Replication to West Europe
az acr replication create \
  --registry contosoregistryprod \
  --location westeurope

# 3. Attach ACR to AKS (Grants AcrPull RBAC to AKS Kubelet Managed Identity automatically!)
az aks update \
  --resource-group rg-containers \
  --name aks-production-cluster \
  --attach-acr contosoregistryprod

# 4. Verify ACR integration health directly from AKS!
az aks check-acr \
  --resource-group rg-containers \
  --name aks-production-cluster \
  --acr contosoregistryprod.azurecr.io
```

*(Note: For Terraform / Bicep, assign the `AcrPull` role explicitly via `azurerm_role_assignment` to `azurerm_kubernetes_cluster.aks.kubelet_identity[0].object_id`!)*

---

## ⚙️ 5. ACR Tasks: Cloud-Native Builds Without Local Docker & Auto Base-Image Patching

**ACR Tasks** lets you build, test, and push Linux/Windows/ARM64 container images **directly inside Azure** without even installing Docker Desktop locally!

1. **Quick Task (`az acr build`):** Uploads your source context to Azure, builds the `Dockerfile` on Microsoft-managed runners, and pushes directly to ACR in one command:
   ```bash
   az acr build \
     --registry contosoregistryprod \
     --image orders-api:v1.0.0 \
     --file Dockerfile .
   ```
2. **Automated Git & Base-Image Trigger Tasks (`az acr task create`):**
   - Triggers automatically on every `git push` OR **whenever an upstream base image (e.g., `mcr.microsoft.com/dotnet/aspnet:8.0` or `node:22-alpine`) receives a critical OS CVE security patch!**
   - Automatically rebuilds and pushes patched application images without waiting for developers to touch the repo!
3. **Cache Rules & Artifact Streaming (Performance):**
   - **ACR Cache Rules:** Mirrors public Docker Hub / GHCR images (`docker.io/*`) locally inside your private ACR — **eliminating Docker Hub rate-limit errors (`429 TooManyRequests`)** and keeping pulls inside Azure!
   - **Artifact Streaming (Premium):** Streams OCI layers on-demand to AKS nodes using OverlayBD — **cutting large container startup times (e.g., AI/ML 5 GB images) by up to 60%+**!

---

## 🛡️ 6. Container Supply Chain Security: Defender Scanning, Notation Signing & Cleanup

1. **Microsoft Defender for Containers:** Continuously scans every image pushed to ACR AND every image currently running in AKS against CVE databases, flagging critical OS/language package vulnerabilities and optionally triggering webhooks/alerts.
2. **Cryptographic Image Signing with Notation (Notary Project v2) + Ratify on AKS:**
   - Sign OCI images during CI using **`notation sign`** backed by a certificate in **Azure Key Vault** or **Azure Trusted Signing** (stores the signature as an OCI Referrer artifact right beside the image in ACR!).
   - Deploy **OPA Gatekeeper + Ratify** inside AKS to **block any unsigned or tampered container image** from ever scheduling in production!
3. **Retention & Auto-Purge Policies (Cost Hygiene):**
   ```bash
   # Auto-purge untagged / dangling manifests older than 14 days (Premium SKU)
   az acr config retention update \
     --registry contosoregistryprod \
     --status enabled \
     --days 14 \
     --type UntaggedManifests
   ```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - AKS Authentication Entra ID Integration and Workload Identity](./03-AKS-Authentication-Entra-ID-Integration-and-Workload-Identity.md) | [Index](../../../README.md) | [05 - AKS Storage Azure Disks Azure Files and CSI Drivers →](./05-AKS-Storage-Azure-Disks-Azure-Files-and-CSI-Drivers.md) |
