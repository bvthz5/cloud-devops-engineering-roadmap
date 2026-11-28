# 10 - Hands-On Practice: Flagship End-to-End Azure DevOps CI/CD Demo Project

> **Flagship Demo Project:** Build a **complete, real-world enterprise Azure DevOps delivery pipeline from scratch**:
> 1. **Azure DevOps Portal Setup** (`dev.azure.com`): Organization ➔ Entra ID ➔ Agile Project ➔ **Azure Boards** (Epic ➔ Feature ➔ User Story ➔ Sprint) ➔ **Azure Repos** + Branch Policies.
> 2. **Azure Cloud Infrastructure**: Provision **Azure Container Registry (ACR)**, **Azure Key Vault**, and **Azure App Service for Containers** (with `staging` slot — plus optional **AKS** manifest deployment!).
> 3. **Passwordless Security**: Configure an **OIDC Workload Identity Service Connection**, a **Key Vault-Linked Variable Group**, and a **`production` Environment with Manual Approval Gate & Branch Control**.
> 4. **Multi-Stage `azure-pipelines.yml`**: Build Python Flask app ➔ Run `pytest` + Publish Test Results & Code Coverage ➔ Containerize with Docker ➔ Security Scan with **Trivy** ➔ Push immutable image to **ACR** ➔ Deploy to **Staging** + Automated Smoke Test ➔ **Manual Approval Gate** ➔ **Zero-Downtime Production Release**!

---

## 🏗️ End-to-End Architecture Diagram

```text
┌───────────────────┐     AB#101      ┌───────────────────────┐     PR + Build Validation
│   Azure Boards    │ ◀─────────────▶ │      Azure Repos      │ ──────────────────────────┐
│ Epic -> Feature   │                 │  repo: payments-api   │                           │
│ -> Story -> Task  │                 │  Branch Policy: main  │                           ▼
└───────────────────┘                 └───────────────────────┘          ┌─────────────────────────────────┐
                                                                         │    Azure Pipelines (YAML)       │
 ┌───────────────────────────────────────────────────────────────────────┤  Stage 1: CI_Test_And_Lint      │
 │  🔐 OIDC Workload Identity Service Connection (Zero Secrets!)         │  • pytest + JUnit + Coverage    │
 │  🔑 Variable Group: vg-payments-secrets (Linked to Azure Key Vault)   │                                 │
 └───────────────────────────────────────────────────────────────────────│  Stage 2: Build_Scan_Push_ACR   │
                                                                         │  • Docker Build (Tag: BuildId)  │
                                                                         │  • Trivy CVE Scan (Fail CRIT)   │
                                                                         │  • Push -> acrpaysdemo.azurecr  │
                                                                         │                                 │
                                                                         │  Stage 3: Deploy_Staging        │
                                                                         │  • App Service Staging Slot     │
                                                                         │  • Automated /health Smoke Test │
                                                                         │                                 │
                                                                         │  🛑 GATE: Environment 'prod'    │
                                                                         │  • Manual Approval + main only  │
                                                                         │                                 │
                                                                         │  Stage 4: Deploy_Production     │
                                                                         │  • Zero-Downtime Slot Swap      │
                                                                         │    (or AKS kubectl rollout!)    │
                                                                         └─────────────────────────────────┘
```

---

## 📋 Part 1: Provision Target Azure Infrastructure (Azure CLI)

Run these commands in **Azure Cloud Shell** or your local terminal (`az login` first):

```bash
# 1. Define globally unique names
export LOCATION="eastus"
export RG="rg-ado-flagship-demo"
export RAND=$RANDOM
export ACR="acradoflagship$RAND"
export KV="kv-ado-flag-$RAND"
export PLAN="asp-ado-flag-$RAND"
export WEBAPP="app-payments-ado-$RAND"

# 2. Create Resource Group
az group create --name $RG --location $LOCATION

# 3. Create Azure Container Registry (Basic SKU for demo; Premium for Private Link)
az acr create --name $ACR --resource-group $RG --sku Basic --admin-enabled false

# 4. Create Azure Key Vault (RBAC authorization mode) and store a demo app secret
az keyvault create --name $KV --resource-group $RG --location $LOCATION --enable-rbac-authorization true
MY_OID=$(az ad signed-in-user show --query id -o tsv)
KV_ID=$(az keyvault show --name $KV --resource-group $RG --query id -o tsv)
az role assignment create --role "Key Vault Secrets Officer" --assignee $MY_OID --scope $KV_ID
az keyvault secret set --vault-name $KV --name "PaymentsApiKey" --value "sk_live_demo_9f8a7b6c"

# 5. Create Linux App Service Plan (S1 supports Staging Slots) & Web App for Containers
az appservice plan create --name $PLAN --resource-group $RG --is-linux --sku S1

az webapp create \
  --name $WEBAPP \
  --resource-group $RG \
  --plan $PLAN \
  --deployment-container-image-name "mcr.microsoft.com/appsvc/staticsite:latest"

# 6. Enable Managed Identity on Web App + Staging Slot and grant AcrPull role
az webapp deployment slot create --name $WEBAPP --resource-group $RG --slot staging

PROD_MI=$(az webapp identity assign --name $WEBAPP --resource-group $RG --query principalId -o tsv)
STG_MI=$(az webapp identity assign --name $WEBAPP --resource-group $RG --slot staging --query principalId -o tsv)
ACR_ID=$(az acr show --name $ACR --resource-group $RG --query id -o tsv)

az role assignment create --assignee $PROD_MI --role AcrPull --scope $ACR_ID
az role assignment create --assignee $STG_MI  --role AcrPull --scope $ACR_ID

# 7. Configure App Service to authenticate to ACR via Managed Identity (zero ACR passwords!)
az webapp config set --name $WEBAPP --resource-group $RG --generic-configurations '{"acrUseManagedIdentityCreds": true}'
az webapp config set --name $WEBAPP --resource-group $RG --slot staging --generic-configurations '{"acrUseManagedIdentityCreds": true}'
az webapp config appsettings set --name $WEBAPP --resource-group $RG --settings WEBSITES_PORT=8000 WEBSITE_SWAP_WARMUP_PING_PATH="/health" --slot-settings DEPLOY_ENV="PRODUCTION"
az webapp config appsettings set --name $WEBAPP --resource-group $RG --slot staging --settings WEBSITES_PORT=8000 WEBSITE_SWAP_WARMUP_PING_PATH="/health" --slot-settings DEPLOY_ENV="STAGING"

echo "SAVE THESE VALUES FOR AZURE DEVOPS:"
echo "RG=$RG | ACR=$ACR.azurecr.io | KV=$KV | WEBAPP=$WEBAPP"
```

---

## 🖱️ Part 2: Step-by-Step Azure DevOps Portal Configuration (`dev.azure.com`)

### Step 1: Create Organization, Link Entra ID & Create Project
1. Open **`https://dev.azure.com`** ➔ Click **+ New organization** (e.g., `contoso-devops-lab`).
2. **Organization Settings ➔ Microsoft Entra** ➔ Verify your Entra ID tenant is connected.
3. Click **+ New project** ➔ Name: **`Payments-Platform`** | Visibility: **`Private`** | Version control: **`Git`** | Work item process: **`Agile`**.

### Step 2: Set Up Azure Boards (Epics ➔ Features ➔ User Stories ➔ Sprint)
1. Navigate to **Boards ➔ Work Items ➔ + New Work Item**:
   - Create an **Epic**: `Launch Containerized Payments API v1`
   - Create a **Feature** (Link Parent ➔ Epic): `Automated DevSecOps CI/CD Pipeline`
   - Create a **User Story** (Link Parent ➔ Feature): `Build, scan, and zero-downtime deploy Payments API` (Note its ID, e.g., **`#3`**!).
   - Add two child **Tasks**: `Write Flask API + pytest + Dockerfile` and `Author multi-stage azure-pipelines.yml`.
2. Go to **Boards ➔ Sprints** ➔ Assign the User Story to **`Sprint 1`** and drag the Tasks across **New ➔ Active ➔ Closed** as you progress.

### Step 3: Create Passwordless Service Connections (Workload Identity Federation)
1. **Azure Resource Manager (OIDC):**
   - Go to **Project Settings ➔ Pipelines ➔ Service connections ➔ + New service connection ➔ Azure Resource Manager**.
   - Select **Workload Identity federation (automatic)** (Recommended — zero secrets!).
   - Scope level: **Subscription** ➔ Select your Subscription ➔ Resource group: **`rg-ado-flagship-demo`**.
   - Service connection name: **`sc-azure-payments-oidc`**. Click **Save**.
   - *(RBAC Note for Key Vault):* Open the new service connection ➔ **Manage App Registration / Service Principal** ➔ Copy its Object ID and grant it **`Key Vault Secrets User`** on your Key Vault (`$KV`) + **`AcrPush`** on your ACR (`$ACR`):
     ```bash
     # Replace <SP_APP_ID> with the Service Connection's Application (Client) ID
     az role assignment create --assignee <SP_APP_ID> --role "Key Vault Secrets User" --scope $KV_ID
     az role assignment create --assignee <SP_APP_ID> --role "AcrPush" --scope $ACR_ID
     ```
2. **Docker Registry Service Connection (ACR via OIDC):**
   - **+ New service connection ➔ Docker Registry ➔ Azure Container Registry** ➔ Authentication Type: **Workload Identity federation** ➔ Select your Subscription & ACR (`$ACR`) ➔ Name: **`sc-acr-payments`**.

### Step 4: Create Key Vault-Linked Variable Group
1. Go to **Pipelines ➔ Library ➔ + Variable group**.
2. Name: **`vg-payments-secrets`**.
3. Toggle **Link secrets from an Azure key vault as variables** ➔ Select **`sc-azure-payments-oidc`** and Key Vault **`$KV`** ➔ Under Variables click **+ Add** ➔ Check **`PaymentsApiKey`** ➔ Click **Save**.

### Step 5: Create `staging` and `production` Environments with Manual Approval Gate
1. Go to **Pipelines ➔ Environments ➔ + New environment** ➔ Name: **`staging`** (Resource: *None*) ➔ **Create**.
2. Create a second environment named **`production`**.
3. Open **`production`** ➔ Click **`⋮` (top-right) ➔ Approvals and checks**:
   - Click **+ Approvals** ➔ Add yourself (or Release Manager group) as **Approver** ➔ Timeout: `1 day` ➔ **Create**.
   - Click **+ Branch control** ➔ Allowed branches: **`refs/heads/main`** ➔ **Create**. *(Blocks any non-`main` branch from ever touching Production!)*

### Step 6: Configure Azure Repos Branch Policy on `main`
1. Go to **Repos ➔ Branches ➔ `main` ➔ `⋮` ➔ Branch policies**.
2. Enable **Require a minimum number of reviewers** (e.g., `1` for solo lab, `2` for enterprise), **Check for linked work items** (`Required`), and **Check for comment resolution**.

---

## 💻 Part 3: Application Source Code, Tests & Dockerfile

Clone your `Payments-Platform` repo from **Repos ➔ Files ➔ Clone** and create the following files:

### 1. `app.py`
```python
import os
from flask import Flask, jsonify

app = Flask(__name__)

@app.route("/")
def home():
    return jsonify({
        "service": "payments-api",
        "environment": os.getenv("DEPLOY_ENV", "LOCAL"),
        "version": os.getenv("APP_VERSION", "1.0.0"),
        "key_loaded": bool(os.getenv("PAYMENTS_API_KEY"))
    })

@app.route("/health")
def health():
    return jsonify({"status": "healthy"}), 200

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000)
```

### 2. `test_app.py`
```python
from app import app

def test_health_endpoint():
    client = app.test_client()
    res = client.get("/health")
    assert res.status_code == 200
    assert res.get_json()["status"] == "healthy"

def test_home_endpoint():
    client = app.test_client()
    res = client.get("/")
    assert res.status_code == 200
    assert res.get_json()["service"] == "payments-api"
```

### 3. `requirements.txt`
```text
flask==3.0.3
gunicorn==22.0.0
pytest==8.3.2
pytest-cov==5.0.0
```

### 4. `Dockerfile` (Hardened Non-Root Multi-Stage Container)
```dockerfile
FROM python:3.11-slim AS runtime
WORKDIR /app

# Create non-root user for container security
RUN useradd --create-home appuser
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py .
USER appuser
EXPOSE 8000

CMD ["gunicorn", "--bind", "0.0.0.0:8000", "--workers", "2", "app:app"]
```

---

## 🚀 Part 4: Complete Multi-Stage `azure-pipelines.yml`

Create `azure-pipelines.yml` at the repository root (update `acrName`, `webAppName`, and `resourceGroup` with your values from Part 1):

```yaml
trigger:
  branches:
    include:
      - main

pr:
  branches:
    include:
      - main

variables:
  - group: vg-payments-secrets             # Pulls $(PaymentsApiKey) from Azure Key Vault!
  - name: azureServiceConnection
    value: 'sc-azure-payments-oidc'
  - name: acrServiceConnection
    value: 'sc-acr-payments'
  - name: acrLoginServer
    value: 'acradoflagship12345.azurecr.io' # <-- Replace with your $ACR.azurecr.io
  - name: imageRepository
    value: 'payments-api'
  - name: imageTag
    value: '$(Build.BuildId)'
  - name: resourceGroup
    value: 'rg-ado-flagship-demo'
  - name: webAppName
    value: 'app-payments-ado-12345'         # <-- Replace with your $WEBAPP

stages:
  # =========================================================================
  # STAGE 1: CI — Unit Tests, Code Coverage & Publish Results to ADO Test Hub
  # =========================================================================
  - stage: CI_Test
    displayName: '1. CI: Lint & Unit Tests'
    jobs:
      - job: UnitTests
        pool:
          vmImage: 'ubuntu-latest'
        steps:
          - task: UsePythonVersion@0
            inputs:
              versionSpec: '3.11'

          - bash: |
              pip install -r requirements.txt
              pytest --junitxml=junit/test-results.xml --cov=app --cov-report=xml:coverage.xml
            displayName: 'Run pytest with JUnit & Coverage'

          - task: PublishTestResults@2
            condition: succeededOrFailed()
            inputs:
              testResultsFormat: 'JUnit'
              testResultsFiles: 'junit/test-results.xml'
              testRunTitle: 'Payments API Unit Tests'

          - task: PublishCodeCoverageResults@2
            inputs:
              summaryFileLocation: '$(System.DefaultWorkingDirectory)/coverage.xml'

  # =========================================================================
  # STAGE 2: Build Docker Image, Trivy Vulnerability Scan & Push to ACR
  # =========================================================================
  - stage: Build_Scan_Push
    displayName: '2. Containerize, Trivy Scan & Push ACR'
    dependsOn: CI_Test
    condition: and(succeeded(), ne(variables['Build.Reason'], 'PullRequest'))
    jobs:
      - job: DockerBuildAndScan
        pool:
          vmImage: 'ubuntu-latest'
        steps:
          - task: Docker@2
            displayName: 'Build Docker Image Locally'
            inputs:
              command: 'build'
              repository: '$(acrLoginServer)/$(imageRepository)'
              dockerfile: '$(Build.SourcesDirectory)/Dockerfile'
              tags: |
                $(imageTag)
                latest

          - bash: |
              # Install Trivy and fail pipeline if any CRITICAL OS/library CVEs are detected
              curl -sfL https://raw.githubusercontent.com/aquasecurity/trivy/main/contrib/install.sh | sh -s -- -b /usr/local/bin
              trivy image --exit-code 1 --severity CRITICAL --ignore-unfixed "$(acrLoginServer)/$(imageRepository):$(imageTag)"
            displayName: 'Trivy Container Security Scan (Block CRITICAL CVEs)'

          - task: Docker@2
            displayName: 'Push Verified Image to Azure Container Registry'
            inputs:
              command: 'push'
              containerRegistry: '$(acrServiceConnection)'
              repository: '$(imageRepository)'
              tags: |
                $(imageTag)
                latest

  # =========================================================================
  # STAGE 3: Deploy to Staging Slot & Run Automated HTTP Smoke Test
  # =========================================================================
  - stage: Deploy_Staging
    displayName: '3. Deploy to Staging & Smoke Test'
    dependsOn: Build_Scan_Push
    jobs:
      - deployment: DeployStagingSlot
        environment: 'staging'
        pool:
          vmImage: 'ubuntu-latest'
        strategy:
          runOnce:
            deploy:
              steps:
                - task: AzureWebAppContainer@1
                  displayName: 'Deploy Container to Staging Slot'
                  inputs:
                    azureSubscription: '$(azureServiceConnection)'
                    appName: '$(webAppName)'
                    deployToSlotOrASE: true
                    resourceGroupName: '$(resourceGroup)'
                    slotName: 'staging'
                    containers: '$(acrLoginServer)/$(imageRepository):$(imageTag)'
                    appSettings: '-APP_VERSION "$(imageTag)" -PAYMENTS_API_KEY "$(PaymentsApiKey)"'

                - bash: |
                    STAGING_URL="https://$(webAppName)-staging.azurewebsites.net/health"
                    echo "Running Smoke Test against $STAGING_URL..."
                    for i in {1..10}; do
                      STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$STAGING_URL")
                      if [ "$STATUS" -eq 200 ]; then
                        echo "Staging health check PASSED (HTTP 200)!"
                        exit 0
                      fi
                      echo "Attempt $i returned HTTP $STATUS; retrying in 10s..."
                      sleep 10
                    done
                    exit 1
                  displayName: 'Automated Staging Health Check'

  # =========================================================================
  # STAGE 4: Manual Approval Gate -> Zero-Downtime Production Release
  # =========================================================================
  - stage: Deploy_Production
    displayName: '4. Production Zero-Downtime Swap'
    dependsOn: Deploy_Staging
    jobs:
      - deployment: SwapToProduction
        environment: 'production'   # Triggers Manual Approval + Branch Control (main)!
        pool:
          vmImage: 'ubuntu-latest'
        strategy:
          runOnce:
            deploy:
              steps:
                - task: AzureAppServiceManage@0
                  displayName: 'Zero-Downtime Slot Swap (Staging -> Production)'
                  inputs:
                    azureSubscription: '$(azureServiceConnection)'
                    Action: 'Swap Slots'
                    WebAppName: '$(webAppName)'
                    ResourceGroupName: '$(resourceGroup)'
                    SourceSlot: 'staging'
                    SwapWithProduction: true

                - bash: |
                    curl -f "https://$(webAppName).azurewebsites.net/" && echo ""
                  displayName: 'Verify Live Production Endpoint'
```

> **Optional AKS Target Swap-In:** Deploying to **AKS** instead of App Service? Replace Stage 3/4's `AzureWebAppContainer@1` with `KubernetesManifest@1` (using an AKS Environment Kubernetes Resource or `AzureCLI@2` running `az aks get-credentials` + `helm upgrade --install payments ./chart --set image.tag=$(imageTag) --atomic`).

---

## ✅ Part 5: Run, Approve & Verify End-to-End Traceability

1. Commit and push referencing your Azure Boards User Story (`AB#3`):
   ```bash
   git checkout -b feat/payments-cicd
   git add .
   git commit -m "Implement Payments API and multi-stage CI/CD pipeline AB#3"
   git push -u origin feat/payments-cicd
   ```
2. Open **Repos ➔ Pull Requests ➔ Create a pull request** into `main`. Notice **AB#3** links automatically! Complete the PR.
3. Open **Pipelines ➔ New pipeline ➔ Azure Repos Git ➔ Existing Azure Pipelines YAML file** ➔ Select `/azure-pipelines.yml` ➔ **Run**.
4. Watch Stages **1 (Tests & Coverage)** ➔ **2 (Docker + Trivy + ACR Push)** ➔ **3 (Staging Deploy & Smoke Test)** turn green ✅.
5. At **Stage 4 (`Deploy_Production`)**, the pipeline pauses with **`Waiting for review`** ➔ Click **Review ➔ Approve**!
6. Once green, open **`https://<WEBAPP>.azurewebsites.net/`** and check **Azure Boards ➔ User Story `#3`** — the **Deployment** badge now shows **`staging` ✅** and **`production` ✅**!

---

## 🧹 Part 6: Cleanup Resources
```bash
# Delete all Azure Cloud resources created in this lab
az group delete --name $RG --yes --no-wait
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
