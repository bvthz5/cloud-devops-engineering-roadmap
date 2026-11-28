# 03 - AKS Security: Microsoft Entra ID Integration, Azure RBAC & Workload Identity

> **Focus:** Eliminating static kubeconfigs with Microsoft Entra ID + Azure RBAC for Kubernetes Authorization, disabling local accounts, passwordless Pod-to-Azure access via **Microsoft Entra Workload Identity (OIDC Federation)**, and Azure Key Vault Secrets Store CSI Driver.

---

## 🔐 1. Azure Workload Identity Architecture (Pod-to-Azure Passwordless Auth)

**Microsoft Entra Workload Identity** replaces the deprecated AAD Pod Identity. It allows Kubernetes pods to authenticate directly with Azure services (Key Vault, Blob Storage, Azure SQL, Service Bus) using **OpenID Connect (OIDC) Token Exchange** without hardcoding secrets or managing certificates:

```text
┌───────────────────────────────────────┐
│        Kubernetes Pod (KSA)           │
│  • ServiceAccount: sa-backend         │
│  • Label: azure.workload.identity/use │
│  • Env: AZURE_CLIENT_ID, TENANT_ID,   │
│         AZURE_FEDERATED_TOKEN_FILE    │
└──────────────────┬────────────────────┘
                   │ 1. Kubelet projects short-lived K8s OIDC JWT (1h TTL)
                   ▼
┌───────────────────────────────────────┐
│      AKS OIDC Issuer Discovery        │
│    (Public JWKS Cryptographic Keys)   │
└──────────────────┬────────────────────┘
                   │ 2. Azure SDK exchanges K8s JWT for Entra ID Token
                   ▼
┌───────────────────────────────────────┐
│ Microsoft Entra ID (User-Assigned MI) │
│ • Verifies Federated Identity Cred:   │
│   sub == system:serviceaccount:ns:sa  │
│ • Issues OAuth 2.0 Azure Access Token │
└──────────────────┬────────────────────┘
                   ▼
┌───────────────────────────────────────┐
│  Azure Key Vault / SQL / Blob Storage │
│  (Authorized via standard Azure RBAC) │
└───────────────────────────────────────┘
```

---

## 👤 2. Cluster Authentication: Entra ID + Azure RBAC for Kubernetes

Never distribute static `--admin` client certificate kubeconfigs (`az aks get-credentials --admin`) to developers — static certificates cannot be revoked easily and bypass MFA/Conditional Access!

### Production Authorization Model
Enable **`--enable-aad`**, **`--enable-azure-rbac`**, and **`--disable-local-accounts`**:
1. Developers authenticate via **`kubelogin`** + **Microsoft Entra ID** (enforcing MFA, Conditional Access, and PIM!).
2. Cluster & Namespace permissions are governed centrally via **4 Built-In Azure RBAC Roles** (no manual `ClusterRoleBinding` YAML drift!):

| Built-In Azure RBAC Role | Kubernetes Equivalent | Recommended Scope |
| :--- | :--- | :--- |
| **`Azure Kubernetes Service RBAC Cluster Admin`** | Full `cluster-admin` | PIM-Eligible SREs ONLY (Cluster scope) |
| **`Azure Kubernetes Service RBAC Admin`** | Namespace admin (create Deployments, Secrets, Roles) | Team Lead Security Group (Namespace scope!) |
| **`Azure Kubernetes Service RBAC Writer`** | Read/Write workloads (Pods, Deployments, Services — no RBAC edits) | App Developers (Namespace scope: `/namespaces/payments`) |
| **`Azure Kubernetes Service RBAC Reader`** | Read-only workloads (cannot read Kubernetes `Secrets`!) | Auditors / Support Engineers |

```bash
# Grant a developer Security Group "Writer" permissions STRICTLY inside the "payments" namespace!
AKS_ID=$(az aks show -g rg-aks-prod -n aks-prod --query id -o tsv)
az role assignment create \
  --assignee-object-id "<DEV_GROUP_OID>" \
  --assignee-principal-type Group \
  --role "Azure Kubernetes Service RBAC Writer" \
  --scope "${AKS_ID}/namespaces/payments"
```

---

## ⚡ 3. Complete Step-by-Step Workload Identity Setup (End-to-End)

```bash
# 1. Enable OIDC Issuer & Workload Identity webhook on AKS
az aks update \
  --resource-group rg-aks-prod \
  --name aks-prod \
  --enable-oidc-issuer \
  --enable-workload-identity

OIDC_ISSUER=$(az aks show -g rg-aks-prod -n aks-prod --query "oidcIssuerProfile.issuerUrl" -o tsv)

# 2. Create User-Assigned Managed Identity (UAMI) & grant Key Vault Secrets User RBAC
az identity create --name uami-payments-pod --resource-group rg-aks-prod
UAMI_CLIENT_ID=$(az identity show -g rg-aks-prod -n uami-payments-pod --query clientId -o tsv)
UAMI_OID=$(az identity show -g rg-aks-prod -n uami-payments-pod --query principalId -o tsv)

az role assignment create --assignee-object-id "$UAMI_OID" --assignee-principal-type ServicePrincipal \
  --role "Key Vault Secrets User" --scope "$KV_ID"

# 3. Create Federated Identity Credential trusting ONLY namespace "payments" + ServiceAccount "sa-payments"!
az identity federated-credential create \
  --name fc-payments-pod \
  --identity-name uami-payments-pod \
  --resource-group rg-aks-prod \
  --issuer "$OIDC_ISSUER" \
  --subject "system:serviceaccount:payments:sa-payments" \
  --audience "api://AzureADTokenExchange"
```

### Kubernetes ServiceAccount & Pod Manifest (Webhook Auto-Injects Token!)
```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: sa-payments
  namespace: payments
  annotations:
    azure.workload.identity/client-id: "<UAMI_CLIENT_ID>"
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: payments-api
  namespace: payments
spec:
  template:
    metadata:
      labels:
        azure.workload.identity/use: "true"   # CRITICAL! Triggers mutating webhook injection!
    spec:
      serviceAccountName: sa-payments
      containers:
        - name: api
          image: contosoprod.azurecr.io/payments-api:v1.4
          # App simply calls DefaultAzureCredential() — ZERO secrets in env vars or K8s Secrets!
```

---

## 🔑 4. Mounting Key Vault Secrets as Volumes (Secrets Store CSI Driver)

For legacy apps that expect secrets as mounted files (`/mnt/secrets-store/db-pass`) or environment variables instead of calling the Azure Key Vault SDK directly:
- Enable **`--enable-addons azure-keyvault-secrets-provider`** on AKS.
- Combine it with **Workload Identity** via a `SecretProviderClass` CRD (`clientID: <UAMI_CLIENT_ID>`).
- Enable **Auto-Rotation (`--enable-secret-rotation`)** so rotating a secret in Azure Key Vault automatically refreshes mounted pod files within 2 minutes!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - AKS Networking Kubenet vs Azure CNI](./02-AKS-Networking-Kubenet-vs-Azure-CNI.md) | [Index](../../../README.md) | [04 - Azure Container Registry ACR and AKS Integration →](./04-Azure-Container-Registry-ACR-and-AKS-Integration.md) |
