# 08 - Troubleshooting Azure Pipelines & Azure DevOps

> **Focus:** Practical diagnostics and verified fixes for the most common Azure Pipelines, Service Connection, Agent Pool, Branch Policy, and Azure Artifacts errors.

---

## 🧭 Rapid Diagnostic Triage Matrix

| Error / Symptom | Most Likely Cause | Immediate Place to Inspect |
| :--- | :--- | :--- |
| **`Could not grant authorization for Service Connection / Environment / Variable Group`** | Pipeline lacks resource permission or first-time authorization not approved | Resource **Security** tab (`Grant access permission to all pipelines` or explicit pipeline approval) |
| **`No hosted parallelism has been purchased or granted`** | New free Azure DevOps Org starts with **0** MS-Hosted parallel jobs | **Org Settings ➔ Billing / Parallel jobs** (request free grant or link Azure Billing) |
| **`AADSTS70021: No matching federated identity record found`** | OIDC Subject (`sub`) or Issuer mismatch on Entra App Registration / Managed Identity | Entra ID App Registration ➔ **Federated credentials** vs. ADO Service Connection details |
| **`Your build has been queued... waiting for an available agent`** | Concurrency limit reached, missing agent capability/demand, or offline self-hosted agent | **Org/Project Settings ➔ Agent pools ➔ Agents & Diagnostics** |
| **Key Vault variable resolves literally as `$(MySecret)`** | Variable group not referenced, secret name missing/typo, or KV firewall blocking agent | **Pipelines ➔ Library ➔ Variable Group** + `AzureKeyVault@2` logs |
| **`401 Unauthorized` pushing/restoring Azure Artifacts** | Missing `npmAuthenticate@0` / `NuGetAuthenticate@1` or Build Service lacks Feed Contributor | **Artifacts ➔ Feed Settings ➔ Permissions** (`<Project> Build Service`) |

---

## 🔐 1. `Could not grant authorization for Service Connection` / Resource Permission Denied

### Symptoms
Pipeline pauses or fails immediately with:
`This pipeline needs permission to access 2 resources before this run can continue: Service Connection 'sc-azure-prod', Environment 'production'.`

### Root Cause
Azure DevOps enforces **Protected Resource Authorization** on Service Connections, Environments, Variable Groups, Agent Pools, and Secure Files so arbitrary YAML pipelines in a repository cannot silently commandeer production credentials.

### Resolution
1. **Quick Fix (UI):** Open the failed/waiting pipeline run ➔ click **View** next to the authorization banner ➔ click **Permit** (requires Administrator role on the protected resource).
2. **Enterprise Best Practice (Least Privilege):** Go to **Project Settings ➔ Service connections ➔ `sc-azure-prod` ➔ `⋮` ➔ Security** ➔ Under **Pipeline permissions**, explicitly add only the approved deployment pipeline (keep *"Grant access permission to all pipelines"* **UNCHECKED** for Production!).

---

## 🪪 2. Workload Identity Federation (OIDC) Failure (`AADSTS70021` / `AADSTS700213`)

### Symptoms
`AzureCLI@2` fails during login with:
`ERROR: AADSTS700213: No matching federated identity record found for presented assertion subject 'sc://contoso/Payments/sc-azure-prod'.`

### Root Cause
1. The Service Connection was **renamed** in Azure DevOps, changing its OIDC `sub` claim (`sc://<org>/<project>/<connection-name>`), while Entra ID still holds the old subject string.
2. You created a **Manual** Workload Identity Service Connection and mistyped the **Issuer URL** (`https://vstoken.dev.azure.com/<org-guid>`) or **Audience** (`api://AzureADTokenExchange`).

### Resolution
1. Open **Project Settings ➔ Service connections ➔ `sc-azure-prod` ➔ Edit** and copy the exact **Issuer** and **Subject identifier** shown in the UI.
2. In **Microsoft Entra ID** (App Registration or User-Assigned Managed Identity) ➔ **Federated credentials**, update the federated credential so **Issuer**, **Subject identifier**, and **Audience (`api://AzureADTokenExchange`)** match byte-for-byte.
3. Verify RBAC assignment:
   ```bash
   az role assignment list --assignee <APP_OR_MI_CLIENT_ID> --all -o table
   ```

---

## ⏳ 3. `No Hosted Parallelism Has Been Purchased or Granted`

### Symptoms
New Azure DevOps Organization fails on first run with:
`##[error]No hosted parallelism has been purchased or granted. To request a free parallelism grant, please fill out the following form https://aka.ms/azpipelines-parallelism-request`

### Root Cause
To curb cryptomining abuse, Microsoft sets default Microsoft-Hosted parallelism to **0** on newly created free organizations.

### Resolution
- **Option A (Free Tier):** Submit the official Microsoft form (`https://aka.ms/azpipelines-parallelism-request`) — approval typically takes 2–3 business days (grants 1 free Microsoft-hosted job = 1,800 mins/month).
- **Option B (Immediate — Production):** Link an Azure Subscription under **Organization Settings ➔ Billing** and purchase 1+ Microsoft-Hosted parallel job (~$40/month, unlimited minutes).
- **Option C (Immediate — Free):** Spin up a **Self-Hosted Agent** on a local machine, Docker container, or Azure VM (1 free self-hosted parallel job is included immediately without waiting!).

---

## 🔑 4. Secret Variables Missing or Printing Empty in Bash / PowerShell Scripts

### Symptoms
A secret variable from a Key Vault-linked Variable Group evaluates to an empty string inside a `script:` or `bash:` task (`echo "$DB_PASSWORD"` prints nothing).

### Root Cause
By security design, **Azure Pipelines does NOT automatically map secret variables into OS environment variables** for script tasks—unlike non-secret variables! This prevents accidental leakage via `env` or `printenv`.

### Resolution
Explicitly map secrets into the task's `env:` block (never interpolate `$(Secret)` directly inside inline shell strings where special characters can cause command injection):
```yaml
- bash: |
    # Secret is safely available as $MAPPED_DB_PASSWORD (masked as *** in logs)
    ./run-migration.sh --password "$MAPPED_DB_PASSWORD"
  displayName: 'Run DB Migration Safely'
  env:
    MAPPED_DB_PASSWORD: $(DbAdminPassword) # Explicit secret mapping!
```

---

## 🧱 5. Private VNet Deployment Timeouts (`dial tcp: i/o timeout` / `403 Forbidden`)

### Symptoms
`AzureWebApp@1`, `Docker@2` (pushing to Private ACR), or `Kubernetes@1` fails with network timeout or `403 Ip Forbidden` when running on `vmImage: ubuntu-latest`.

### Root Cause
The target ACR, Key Vault, App Service SCM (`*.scm.azurewebsites.net`), or AKS API Server has public network access disabled or restricted to private VNets. Microsoft-Hosted agents run on dynamic public Azure IP ranges outside your VNet.

### Resolution
- Switch the deployment stage/job to a **Self-Hosted Agent Pool** or **Managed DevOps Pool** injected into your corporate VNet (`pool: name: 'pool-vnet-prod-linux'`) with Private DNS resolution to Private Endpoints.
- Enable **System Diagnostics** (`system.debug: true` variable at run time) to inspect exact DNS lookup and TLS handshake failures.

---

## 📦 6. `401 Unauthorized` Pushing/Pulling Packages in Azure Artifacts

### Symptoms
`npm publish`, `pip install`, or `dotnet nuget push` returns `401 Unauthorized` inside an Azure Pipeline even though the feed exists in the same project.

### Root Cause
1. Missing authentication helper task before package restore/publish.
2. The pipeline's identity (`<Project Name> Build Service (<Org>)` or `Project Collection Build Service (<Org>)`) lacks **Contributor** or **Collaborator** role on the Feed.
3. Project-scoped vs. Collection-scoped job authorization token setting (**Project Settings ➔ Pipelines ➔ Settings ➔ Limit job authorization scope to current project**).

### Resolution
1. Add the native auth task before running CLI commands: `NuGetAuthenticate@1`, `npmAuthenticate@0`, `PipAuthenticate@1`, or `MavenAuthenticate@0`.
2. Open **Artifacts ➔ Select Feed ➔ Gear Icon (Feed Settings) ➔ Permissions** ➔ Add `<Project Name> Build Service (<Org>)` as **Contributor**.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
