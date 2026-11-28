# 08 - Troubleshooting Azure Arc & Hybrid Connectivity

> **Focus:** Production diagnostics for Azure Arc-enabled Servers (`azcmagent`), Arc-enabled Kubernetes agents, Flux v2 GitOps reconciliation errors, proxy/firewall blocks, and ExpressRoute BGP drops.

---

## 🧭 Rapid Diagnostic Triage Matrix

| Symptom / Error | Most Likely Cause | First Diagnostic Command |
| :--- | :--- | :--- |
| **Arc Server status shows `Disconnected` or `Expired` in Portal** | `himdsd` daemon stopped, outbound TLS 443 blocked, or clock skew > 5 min | `sudo azcmagent show` + `sudo azcmagent check` |
| **`AZCM0014` / `AZCM0148` during `azcmagent connect`** | Corporate proxy stripping TLS (SSL inspection) or missing Resource Provider registration | `azcmagent config set proxy.url ...` + bypass TLS inspection for `*.his.arc.azure.com` |
| **Arc VM Extension (`AMA` / `Defender`) stuck in `Creating` / `Failed`** | `gcad` (Guest Configuration) or `extension-service` crashed or disk full (`/var/lib/waagent`) | `sudo systemctl status himdsd gcad extd` + `/var/log/azure/` |
| **Arc K8s cluster shows `Offline` in Azure Portal** | `azure-arc` namespace pods crashing (`OOMKilled` / `ImagePullBackOff`) or token expired | `kubectl get pods -n azure-arc` + `kubectl logs -n azure-arc deploy/clusterconnect-agent` |
| **Flux v2 GitOps shows `Non-Compliant` / `ReconciliationFailed`** | Bad SSH/PAT secret, wrong Git branch/path, or invalid YAML/Helm manifest | `az k8s-configuration flux show ...` + `kubectl get kustomizations -A` |
| **ExpressRoute Private Peering routes missing** | BGP session down, missing Gateway Connection, or overlapping VNet CIDR | `az network express-route list-route-tables` |

---

## 🖥️ 1. Azure Arc Server Shows `Disconnected` or `Expired`

### Symptoms
In Azure Portal (**Azure Arc ➔ Machines**), the server status changes from `Connected` to `Disconnected` (no heartbeat for 15+ min) or `Expired` (offline > 45 days; Managed Identity certificate expired).

### Root Cause
1. Outbound HTTPS (`TCP 443`) to Azure Arc endpoints (`*.his.arc.azure.com`, `*.guestconfiguration.azure.com`, `login.microsoftonline.com`) is blocked by a corporate proxy or firewall performing **TLS/SSL Inspection (MITM)**—`azcmagent` strictly rejects inspected/re-signed TLS certificates!
2. Local `himdsd` (Hybrid Instance Metadata Service) stopped or system NTP clock drifted >5 minutes (breaking Entra ID OAuth token timestamps).
3. If `Expired` (>45 days offline), the server's Managed Identity certificate can no longer auto-renew.

### Diagnostic & Recovery Commands (Run on the Linux Server)
```bash
# 1. Inspect agent status, heartbeat timestamp, and resource ID
sudo azcmagent show

# 2. Run built-in network & endpoint connectivity check (verifies all required FQDNs over 443!)
sudo azcmagent check --location eastus

# 3. Verify all 3 Azure Arc Linux daemons are active
sudo systemctl status himdsd gcad extd --no-pager

# 4. Inspect detailed agent logs
sudo tail -n 60 /var/opt/azcmagent/log/himds.log

# 5. If behind a corporate proxy (MUST bypass TLS inspection on Azure Arc URLs):
sudo azcmagent config set proxy.url "http://proxy.corp.local:8080"

# 6. If status is 'Expired' (>45 days offline), re-authenticate cleanly without deleting ARM resource:
sudo azcmagent disconnect --force-local-only
sudo azcmagent connect --resource-group rg-arc-prod --tenant-id <TENANT_ID> \
  --location eastus --subscription-id <SUB_ID>
```

---

## ☸️ 2. Arc-Enabled Kubernetes Onboarding Fails or Shows `Offline`

### Symptoms
`az connectedk8s connect` times out waiting for agents, or the cluster flips to `Offline` after initial onboarding.

### Root Cause
1. Target cluster nodes cannot pull Microsoft Container Registry (`mcr.microsoft.com`) images due to air-gapped firewall or corporate proxy.
2. Required Azure Resource Providers (`Microsoft.Kubernetes`, `Microsoft.KubernetesConfiguration`, `Microsoft.ExtendedLocation`) are still `Unregistered` on the subscription.
3. Insufficient CPU/RAM on small edge nodes (k3s/kind) causing `azure-arc` pods to `CrashLoopBackOff` / `OOMKilled`.

### Diagnostic Commands
```bash
# 1. Check pod health inside the azure-arc namespace
kubectl get pods -n azure-arc -o wide

# 2. Inspect events & failure reasons for unhealthy agents
kubectl describe pods -n azure-arc | grep -E "Name:|State:|Reason:|Warning"
kubectl logs -n azure-arc -l app.kubernetes.io/component=connect-agent --tail=50

# 3. Verify Azure Subscription Resource Provider registration
az provider list --query "[?namespace=='Microsoft.Kubernetes' || namespace=='Microsoft.KubernetesConfiguration' || namespace=='Microsoft.HybridCompute'].{NS:namespace, State:registrationState}" -o table
```

---

## 🔄 3. Flux v2 GitOps Configuration Stuck in `Pending` or `Failed`

### Symptoms
You deployed a Flux GitOps configuration via `az k8s-configuration flux create`, but your Kubernetes manifests never appear in the cluster.

### Diagnostic Commands
```bash
# 1. Inspect Azure-side Flux compliance status & exact error message
az k8s-configuration flux show \
  --name gitops-webapp \
  --cluster-name arc-k8s-edge-01 \
  --resource-group rg-arc-lab \
  --cluster-type connectedClusters \
  --query "{Compliance:complianceState, Provisioning:provisioningState, Statuses:statuses}" -o json

# 2. Inspect live Flux CRDs directly inside the Kubernetes cluster
kubectl get gitrepositories,kustomizations,helmreleases -A
kubectl describe kustomization -n flux-system <KUSTOMIZATION_NAME>
kubectl logs -n flux-system deploy/source-controller --tail=40
kubectl logs -n flux-system deploy/kustomize-controller --tail=40
```
- **Common Fixes:**
  - Confirm `--branch` matches (`main` vs `master`) and `--kustomization path=./...` starts with `./`.
  - For private repos, verify the SSH Deploy Key / PAT passed via `--ssh-private-key` or `--https-key` has **Read** permission on the repo.
  - Ensure `flux-system` namespace has outbound TLS 443 access to `github.com` / `dev.azure.com`.

---

## 🔒 4. Azure Arc Private Link Scope Blocking Public Onboarding

### Symptoms
Servers onboarded using an **Azure Arc Private Link Scope** fail with `403 Forbidden` or DNS resolution errors.

### Resolution
- Confirm on-premises DNS conditionally forwards `his.arc.azure.com`, `guestconfiguration.azure.com`, and `dp.kubernetesconfiguration.azure.com` to your Azure Private DNS Resolver / Private Endpoint IP (`10.x.x.x`).
- Remember: **`Allow public network access`** on the Arc Private Link Scope controls whether non-private Arc servers in the same scope can fall back to public endpoints—keep it `Disabled` only once Private DNS & ExpressRoute/VPN routes are verified from every branch subnet!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
