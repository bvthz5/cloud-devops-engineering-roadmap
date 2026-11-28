# Troubleshooting Guide - Anthos & Google Hybrid Cloud Management

This runbook covers the seven most frequent production failure modes across **GKE Enterprise Fleets**, **Connect Gateway**, **Config Sync**, **Policy Controller**, **Cloud Service Mesh**, **Multi-Cluster Gateway**, and **Google Distributed Cloud (GDC) Bare Metal**.

---

## Issue 1: Connect Agent Disconnected or Connect Gateway Returns `PERMISSION_DENIED` / `403`

### Symptoms
- Fleet Dashboard shows an on-premises or EKS/AKS cluster in `UNREACHABLE` / `OFFLINE` state.
- Running `kubectl get pods` via Connect Gateway fails with:
  `Error from server (Forbidden): ... PERMISSION_DENIED` or `dial tcp: connection refused`.

### Root Causes
1. **Outbound Egress Blocked On-Prem**: Corporate firewall or egress proxy blocks outbound TCP 443 to `gkeconnect.googleapis.com` or performs TLS SSL-inspection (MITM) that breaks gRPC HTTP/2 certificate pinning.
2. **Missing Cloud IAM Role**: Caller lacks `roles/gkehub.gatewayReader` / `gatewayEditor` / `gatewayAdmin` and `roles/gkehub.viewer` on the Fleet Host Project.
3. **Missing Local K8s RBAC / Impersonation Policy**: Cloud IAM succeeded, Connect Gateway routed the request into the cluster, but the local Kubernetes API server denied the impersonated Google user/group because no `ClusterRoleBinding` / `RoleBinding` exists or `Gateway` impersonation isn't configured.

### Diagnostics & Resolution
```bash
# 1. Verify membership state and Connect Agent pod health (from local kubeconfig on-prem)
gcloud container fleet memberships describe onprem-prod-01 --project="${FLEET_PROJECT}"
kubectl get pods -n gke-connect
kubectl logs -n gke-connect -l app=gke-connect-agent --tail=100

# 2. Verify outbound TLS 443 connectivity without SSL MITM inspection from cluster node
curl -vk https://gkeconnect.googleapis.com/

# 3. Verify caller has Connect Gateway IAM roles
gcloud projects get-iam-policy "${FLEET_PROJECT}" \
    --flatten="bindings[].members" \
    --filter="bindings.members:user:sre@example.com" \
    --format="table(bindings.role)"

# 4. Grant required Connect Gateway IAM role + local K8s RBAC impersonation policy
gcloud projects add-iam-policy-binding "${FLEET_PROJECT}" \
    --member="user:sre@example.com" \
    --role="roles/gkehub.gatewayAdmin"

kubectl create clusterrolebinding sre-gateway-admin \
    --clusterrole=cluster-admin \
    --user="sre@example.com"
```
> **Prevention**: Bypass TLS inspection for `*.googleapis.com` on corporate egress proxies, and standardize group-based access using **Fleet Scope RBAC** + **Google Groups for RBAC**.

---

## Issue 2: Config Sync `KNV1021` / `KNV2009` Sync Errors, Auth Failures, or Drift War with Helm/Terraform

### Symptoms
- `nomos status` or Cloud Console reports `ERROR` with `KNV1021` (Object already exists / duplicate resource), `KNV2009` (Git sync auth failure), or continuous flapping where Config Sync and Terraform/Helm repeatedly overwrite the same Kubernetes object.

### Root Causes
1. **Git / OCI Auth Failure (`KNV2009`)**: Workload Identity IAM binding missing between the Config Sync KSA (`config-management-system/root-reconciler`) and the GCP Service Account (`roles/iam.workloadIdentityUser`), or expired SSH/PAT secret (`git-creds`).
2. **Duplicate or Conflicting Resource (`KNV1021` / `KNV1060`)**: Two YAML files define the same `(Group, Kind, Namespace, Name)`, or a `RepoSync` tries to manage a cluster-scoped object (`Namespace`/`ClusterRole`) which is only legal in `RootSync`.
3. **Drift War (Controller Fight)**: Terraform `kubernetes_manifest` or a CI Helm pipeline keeps applying fields to a resource that Config Sync is actively reconciling (`preventDrift: true` rejects external mutations or auto-reverts them every few seconds).

### Diagnostics & Resolution
```bash
# 1. Inspect exact KNV error code and offending file/commit
nomos status
kubectl describe rootsync root-sync -n config-management-system

# 2. Inspect reconciler container logs (git-sync + reconciler)
kubectl logs -n config-management-system -l configsync.gke.io/reconciler=root-reconciler -c git-sync --tail=50
kubectl logs -n config-management-system -l configsync.gke.io/reconciler=root-reconciler -c reconciler --tail=50

# 3. Fix missing WIF binding for keyless Git/Artifact Registry auth
gcloud iam service-accounts add-iam-policy-binding \
    "config-sync-reader@${FLEET_PROJECT}.iam.gserviceaccount.com" \
    --role="roles/iam.workloadIdentityUser" \
    --member="serviceAccount:${FLEET_PROJECT}.svc.id.goog[config-management-system/root-reconciler]"

# 4. Validate Git repository locally in CI before merging to prevent KNV syntax errors
nomos vet --no-api-server-check --source-format=unstructured --path=./base-platform
```
> **Prevention**: Enforce strict single-owner boundaries (Terraform provisions clusters & Fleet features; **Config Sync** owns in-cluster K8s manifests) and annotate intentionally unmanaged resources with `configmanagement.gke.io/managed: disabled` if a third-party operator must own them.

---

## Issue 3: Policy Controller Unexpectedly Blocking `kube-system` or Third-Party Operators

### Symptoms
- After enabling a strict Policy Controller bundle (`pss-restricted-v2022` or custom `Constraint`), cluster autoscaler, Datadog DaemonSets, Istio sidecars, or GKE system Pods fail to schedule with:
  `Error creating: admission webhook "validation.gatekeeper.sh" denied the request: [psp-privileged-container] Privileged container is not allowed`.

### Root Causes
- Policy was deployed directly in `enforcementAction: deny` without exempting system/operator namespaces (`kube-system`, `istio-system`, `gke-connect`, `datadog`), or without running in `dryrun` mode first to surface DaemonSets that legitimately require `hostPath` / `NET_ADMIN`.

### Diagnostics & Resolution
```bash
# 1. List active Policy Controller constraints and inspect violation counts
kubectl get constraints
kubectl describe k8spspprivilegedcontainer psp-privileged-container

# 2. Immediately switch offending constraint to 'dryrun' to restore service availability
kubectl patch k8spspprivilegedcontainer psp-privileged-container \
    --type=merge -p '{"spec":{"enforcementAction":"dryrun"}}'

# 3. Exempt validated infrastructure namespaces at the Policy Controller feature level
gcloud container fleet policycontroller update \
    --memberships="gke-prod-us-central1" \
    --exemptable-namespaces="kube-system,gke-connect,istio-system,monitoring-agents" \
    --project="${FLEET_PROJECT}"
```
> **Prevention**: Always enforce a 3-stage GitOps policy promotion lifecycle (`dryrun` → `warn` → `deny`), and keep `kube-system` / `config-management-system` / `gatekeeper-system` permanently exempted.

---

## Issue 4: Cloud Service Mesh Strict mTLS Breaking Health Checks or External Egress

### Symptoms
- Immediately after applying `PeerAuthentication` (`mode: STRICT`), Pods go `CrashLoopBackOff` / fail Readiness Probes, OR outbound calls to external SaaS APIs (`https://api.stripe.com`) or Cloud SQL return `502 Bad Gateway` / `503 UF` (`Upstream connection failure`).

### Root Causes
1. **Plaintext Health Checks or Non-Meshed Callers**: A legacy kubelet probe or non-meshed Ingress/Load Balancer sends plaintext HTTP to a Pod enforcing `STRICT` mTLS (note: standard GKE HTTP probes are automatically rewritten by Istio, but custom TCP/exec probes or non-meshed client namespaces are rejected!).
2. **External Egress Blocked (`REGISTRY_ONLY`)**: Outbound traffic policy is set to `REGISTRY_ONLY` without declaring an Istio `ServiceEntry` for external hosts, OR Envoy attempts mTLS against a plaintext external database port (e.g., PostgreSQL 5432).

### Diagnostics & Resolution
```bash
# 1. Inspect Envoy sidecar access logs for exact response flags (e.g., NR, UF, UH, DC)
kubectl logs <pod-name> -n payments -c istio-proxy --tail=100

# 2. Check active PeerAuthentication and DestinationRule policies affecting the namespace
kubectl get peerauthentication,destinationrule,serviceentry -A

# 3. Temporarily revert namespace to PERMISSIVE while migrating unmeshed callers
kubectl patch peerauthentication default-strict-mtls -n payments \
    --type=merge -p '{"spec":{"mtls":{"mode":"PERMISSIVE"}}}'

# 4. Register external endpoints explicitly with ServiceEntry (disabling mTLS for external DB)
cat <<EOF | kubectl apply -f -
apiVersion: networking.istio.io/v1beta1
kind: ServiceEntry
metadata:
  name: external-stripe-api
  namespace: payments
spec:
  hosts:
    - api.stripe.com
  ports:
    - number: 443
      name: tls
      protocol: TLS
  resolution: DNS
  location: MESH_EXTERNAL
EOF
```

---

## Issue 5: Multi-Cluster Gateway `HTTPRoute` Returning `502` or `503`

### Symptoms
- The Global External Application Load Balancer IP responds, but returns `HTTP 502 Bad Gateway` (`failed_to_pick_backend`) or `503 Service Unavailable`.

### Root Causes
1. **Missing `ServiceExport` or Name/Namespace Mismatch**: `HTTPRoute` references `kind: ServiceImport` named `checkout-api`, but one or more clusters forgot to apply `ServiceExport` or used a different port/namespace (violating Service Sameness).
2. **Firewall Blocking Google Health Check Probes**: VPC firewall lacks an ingress `ALLOW` rule permitting Google Cloud Load Balancer health-check source ranges **`130.211.0.0/22`** and **`35.191.0.0/16`** to reach the container `targetPort` on Pod IPs!
3. **Non-VPC-Native Cluster or Unhealthy `/healthz`**: Container-Native NEGs require VPC-native (Alias IP) clusters, and the default health check probes `/` expecting HTTP `200` unless overridden via `HealthCheckPolicy`.

### Diagnostics & Resolution
```bash
# 1. Inspect Gateway, HTTPRoute, and ServiceImport reconciliation conditions on Config Cluster
kubectl describe gateway global-external-gw -n gateway-infra
kubectl describe httproute checkout-global-route -n checkout
kubectl get serviceexport,serviceimport -n checkout

# 2. Check GCP Load Balancer Backend Service health directly
gcloud compute backend-services list --filter="name~'gkegw'"
gcloud compute backend-services get-health <BACKEND_SERVICE_NAME> --global

# 3. Ensure VPC Firewall permits Google Health Check probes to GKE nodes/pods
gcloud compute firewall-rules create allow-gfe-healthchecks \
    --network="enterprise-shared-vpc" \
    --action=ALLOW \
    --direction=INGRESS \
    --source-ranges="130.211.0.0/22,35.191.0.0/16" \
    --rules="tcp:8080,tcp:80,tcp:443"
```

---

## Issue 6: Fleet Workload Identity Namespace Sameness Privilege Escalation

### Symptoms
- Security audit reveals that a non-production or low-trust workload in Cluster B (`dev-sandbox`) can read sensitive Production secrets from GCP Secret Manager—even though IAM was intended only for Cluster A (`prod-us`).

### Root Causes
- Both `prod-us` and `dev-sandbox` were registered into the **same Fleet Host Project**, and both clusters contain namespace `payments` with Kubernetes ServiceAccount `payments-ksa`.
- Because **Fleet Workload Identity enforces Identity Sameness**, both clusters mint tokens with the **identical principal**:
  `serviceAccount:FLEET_PROJECT.svc.id.goog[payments/payments-ksa]`!

### Resolution & Prevention
1. **Immediate Mitigation**: Unregister `dev-sandbox` from the Production Fleet immediately:
   ```bash
   gcloud container fleet memberships unregister dev-sandbox --project="${PROD_FLEET_PROJECT}"
   ```
2. **Architectural Fix**: **Never mix untrusted environments (Dev/Staging vs Prod) in the same Fleet.** Always establish separate Fleet Host Projects per trust boundary (`fleet-host-nonprod` vs `fleet-host-prod`) so Production IAM bindings trust only `fleet-host-prod.svc.id.goog`.

---

## Issue 7: GDC Bare Metal `bmctl` Preflight Check & MetalLB BGP VIP Failures

### Symptoms
- `bmctl check config` or `bmctl create cluster` fails during preflight, OR the cluster installs cleanly but `LoadBalancer` VIPs (`controlPlaneVIP` / `ingressVIP`) are unreachable from the corporate network.

### Root Causes
1. **Preflight OS Failures**: `swap` enabled, unsupported kernel/OS version, `ufw`/`firewalld` blocking K8s ports (6443, 2379–2380, 10250), or NTP clock skew > 1 second causing `etcd` quorum failures.
2. **BGP Peering / `rp_filter` Failure**: Top-of-Rack (ToR) switch ASN/neighbor IP mismatch, missing BGP route advertisement allowlist for `bgpAddressPools`, or strict Linux Reverse Path Filtering (`net.ipv4.conf.all.rp_filter=1`) dropping asymmetric ECMP BGP packets!

### Diagnostics & Resolution
```bash
# 1. Inspect detailed bmctl preflight check logs
cat bmctl-workspace/prod-dc1-user01/log/check-config-*/check-config.log

# 2. Verify MetalLB speaker pods and BGP session establishment state
kubectl get pods -n kube-system -l app=metallb
kubectl logs -n kube-system -l component=speaker --tail=100 | grep -iE "bgp|session|error"

# 3. Check Linux sysctl settings on Bare Metal nodes (loose rp_filter=2 required for ECMP BGP)
sysctl net.ipv4.conf.all.rp_filter
# Fix on nodes:
sudo sysctl -w net.ipv4.conf.all.rp_filter=2
sudo swapoff -a && sudo timedatectl status   # Confirm NTP synchronized
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
