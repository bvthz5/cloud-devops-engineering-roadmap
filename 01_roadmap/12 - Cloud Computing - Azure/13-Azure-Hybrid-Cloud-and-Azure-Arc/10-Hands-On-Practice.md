# 10 - Hands-On Practice: Onboarding a Linux Server to Azure Arc & Flux v2 GitOps Demo Project

> **Demo Goal:** Build a hands-on hybrid cloud lab covering **both** core Azure Arc pillars:
> 1. **Part A — Azure Arc-Enabled Server:** Prepare an external Linux machine (local Ubuntu VM, AWS EC2, WSL/Multipass VM, or a dedicated sandbox server simulating on-prem), register Resource Providers, install `azcmagent`, project the machine into ARM, tag & query it in **Azure Resource Graph**, and install an Azure VM Extension remotely!
> 2. **Part B — Azure Arc-Enabled Kubernetes + Flux v2 GitOps:** Connect a lightweight local/external Kubernetes cluster (**k3s / kind / minikube / EKS**) to Azure Arc (`az connectedk8s connect`) and deploy a self-healing **Flux v2 GitOps Configuration** syncing manifests directly from Git!

---

## 🏗️ Lab Architecture
```text
External Environment (On-Prem / AWS EC2 / Local VM / k3s)
  │
  ├──▶ Server: ubuntu-onprem-01 (azcmagent)  ──Outbound 443──▶ ARM: Microsoft.HybridCompute/machines
  │                                                            • Resource Group, Tags, RBAC, Managed Identity
  │                                                            • Remote Extension + Azure Update/Monitor
  │
  └──▶ K8s Cluster: edge-k3s-01 (azure-arc)  ──Outbound 443──▶ ARM: Microsoft.Kubernetes/connectedClusters
                                                               • Flux v2 Extension (`microsoft.flux`)
                                                               • Auto-Syncs Kubernetes App from Git Repo!
```

---

## 🖱️ Part 1: Azure Portal Onboarding Wizard Walkthrough

1. Open **Azure Portal (`https://portal.azure.com`)** ➔ Search **Azure Arc**.
2. Under **Infrastructure ➔ Machines** ➔ Click **+ Add/Create ➔ Add a machine**:
   - Choose **Add a single server** (interactive device login) OR **Add multiple servers** (unattended **Service Principal** with `Azure Connected Machine Onboarding` role — standard for Ansible/Terraform bulk onboarding!).
   - Select Subscription, Resource Group (`rg-arc-hybrid-demo`), Region (`East US`), OS (`Linux`), and Connectivity method (**Public endpoint**, **Proxy server**, or **Private endpoint**).
   - Add Physical Location Tags (`Datacenter: NYC-DC1`, `City: New York`, `Environment: Hybrid-Lab`).
   - Azure generates the exact `OnboardingScript.sh` ready to paste on any non-Azure Linux host!

---

## 💻 Part 2: Step-by-Step CLI — Onboard a Linux Server to Azure Arc

### Step 1: Prepare Subscription Resource Providers & Resource Group (Run from your Workstation / Cloud Shell)
```bash
export LOCATION="eastus"
export RG="rg-arc-hybrid-demo"
export SUB_ID=$(az account show --query id -o tsv)
export TENANT_ID=$(az account show --query tenantId -o tsv)

# 1. Register mandatory Azure Arc Resource Providers (wait until 'Registered')
az provider register --namespace Microsoft.HybridCompute
az provider register --namespace Microsoft.GuestConfiguration
az provider register --namespace Microsoft.HybridConnectivity
az provider register --namespace Microsoft.Kubernetes
az provider register --namespace Microsoft.KubernetesConfiguration
az provider register --namespace Microsoft.ExtendedLocation

# 2. Install Azure Arc CLI extensions
az extension add --name connectedmachine --yes
az extension add --name connectedk8s --yes
az extension add --name k8s-configuration --yes
az extension add --name k8s-extension --yes

# 3. Create Target Resource Group
az group create --name $RG --location $LOCATION

# 4. Create a Least-Privilege Service Principal for Unattended Server Onboarding
#    (NEVER use Owner/Contributor SPs for server onboarding!)
SP_JSON=$(az ad sp create-for-rbac \
  --name "sp-arc-onboarding-demo" \
  --role "Azure Connected Machine Onboarding" \
  --scopes "/subscriptions/$SUB_ID/resourceGroups/$RG" -o json)

export SP_APP_ID=$(echo $SP_JSON | jq -r '.appId')
export SP_SECRET=$(echo $SP_JSON | jq -r '.password')
echo "SP_APP_ID=$SP_APP_ID"
```

### Step 2: Install `azcmagent` & Connect on Your Non-Azure Linux Server
> **Important Note:** Do **not** install `azcmagent` directly on a standard Azure VM without disabling the Azure IMDS firewall block (Azure VMs already have native ARM identity; for testing on a local VM, WSL/Ubuntu container, AWS EC2, or Multipass VM, run these exact commands directly on that Linux host!):

```bash
# Run ON THE TARGET LINUX SERVER (Ubuntu/Debian/RHEL):
# 1. Download and run Microsoft's official Connected Machine Agent installer
wget https://aka.ms/azcmagent -O ~/install_linux_azcmagent.sh
bash ~/install_linux_azcmagent.sh

# 2. Connect the machine unattended using the Least-Privilege Onboarding Service Principal
#    (Or omit --service-principal-id/--secret to sign in interactively via device code!)
sudo azcmagent connect \
  --service-principal-id "<SP_APP_ID>" \
  --service-principal-secret "<SP_SECRET>" \
  --resource-group "rg-arc-hybrid-demo" \
  --tenant-id "<TENANT_ID>" \
  --location "eastus" \
  --subscription-id "<SUB_ID>" \
  --cloud "AzureCloud" \
  --tags "Datacenter=OnPrem-DC1,Environment=Hybrid-Lab,Owner=PlatformTeam"

# 3. Verify Agent Status, Managed Identity Endpoint & Connectivity Health
sudo azcmagent show
sudo azcmagent check --location eastus
```

### Step 3: Verify & Govern the External Server Directly from Azure ARM!
```bash
# 1. List Arc-enabled machines inside ARM
az connectedmachine list --resource-group $RG \
  --query "[].{Name:name, Status:status, OS:osName, AgentVer:agentVersion, Identity:identity.principalId}" -o table

# 2. Query hybrid inventory globally using Azure Resource Graph (KQL)
az graph query -q "
resources
| where type == 'microsoft.hybridcompute/machines'
| project name, resourceGroup, location, status=properties.status, os=properties.osName, tags
" -o table

# 3. Deploy the Azure Monitor Agent (AMA) extension remotely onto your on-prem server from Azure!
az connectedmachine extension create \
  --name AzureMonitorLinuxAgent \
  --machine-name "<YOUR_SERVER_HOSTNAME>" \
  --resource-group $RG \
  --location $LOCATION \
  --publisher Microsoft.Azure.Monitor \
  --type AzureMonitorLinuxAgent
```

---

## ☸️ Part 3: Connect External Kubernetes Cluster to Azure Arc & Deploy Flux v2 GitOps

Run these steps on any workstation whose current `kubectl` context points to a local **k3s / kind / minikube** cluster, an **AWS EKS** cluster, or an on-prem kubeadm cluster:

### Step 1: Onboard the Cluster to Azure Arc
```bash
export ARC_CLUSTER="arc-k8s-edge-demo"

# 1. Verify active kubectl context before connecting
kubectl config current-context
kubectl get nodes

# 2. Install Azure Arc agents (`azure-arc` namespace) and register cluster in ARM
az connectedk8s connect \
  --name $ARC_CLUSTER \
  --resource-group $RG \
  --location $LOCATION \
  --tags "ClusterRole=Edge-POS,Environment=Hybrid-Lab"

# 3. Verify cluster status is 'Connected' and all azure-arc pods are Running
az connectedk8s show --name $ARC_CLUSTER --resource-group $RG \
  --query "{Name:name, Status:connectivityStatus, K8sVersion:kubernetesVersion, Distro:distribution}" -o table
kubectl get pods -n azure-arc
```

### Step 2: Deploy a Self-Healing Flux v2 GitOps Configuration
```bash
# 1. Create a Flux v2 GitOps Configuration syncing Microsoft's official sample Kubernetes app repo
az k8s-configuration flux create \
  --resource-group $RG \
  --cluster-name $ARC_CLUSTER \
  --cluster-type connectedClusters \
  --name gitops-cluster-config \
  --namespace cluster-config \
  --scope cluster \
  --url https://github.com/Azure/gitops-flux2-kustomize-helm-mt \
  --branch main \
  --kustomization name=infra path=./infrastructure prune=true \
  --kustomization name=apps path=./apps/staging prune=true dependsOn=["infra"]

# 2. Monitor Flux compliance state directly from Azure CLI
az k8s-configuration flux show \
  --resource-group $RG \
  --cluster-name $ARC_CLUSTER \
  --cluster-type connectedClusters \
  --name gitops-cluster-config \
  --query "{Provisioning:provisioningState, Compliance:complianceState}" -o table

# 3. Verify Flux automatically deployed workloads inside your external K8s cluster!
kubectl get namespaces
kubectl get pods -n podinfo
kubectl get kustomizations -A

# 4. Self-Healing Drift Test: Delete the podinfo deployment manually and watch Flux recreate it within 60s!
kubectl delete deployment podinfo -n podinfo
sleep 45
kubectl get deployment podinfo -n podinfo  # Flux automatically self-healed the deleted workload!
```

---

## 🧹 Part 4: Cleanup Resources
```bash
# 1. Disconnect Flux & Arc K8s agents cleanly from your cluster
az k8s-configuration flux delete -g $RG -c $ARC_CLUSTER -t connectedClusters -n gitops-cluster-config --yes
az connectedk8s delete -g $RG -n $ARC_CLUSTER --yes

# 2. On the Linux server, disconnect azcmagent cleanly
#    sudo azcmagent disconnect --force-local-only

# 3. Delete Azure Resource Group & Onboarding Service Principal
az group delete --name $RG --yes --no-wait
az ad sp delete --id $SP_APP_ID
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
