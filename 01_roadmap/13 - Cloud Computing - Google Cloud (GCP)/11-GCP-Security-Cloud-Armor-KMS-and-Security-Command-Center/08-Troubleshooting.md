# Troubleshooting Guide - GCP Security: Cloud Armor, KMS & Security Command Center

Security misconfigurations in production rarely announce themselves gently—they manifest as sudden `403 PERMISSION_DENIED` outages, failed BigQuery jobs, blocked API shoppers, or silent blind spots in threat detection. Use these seven production runbooks to diagnose root causes rapidly without weakening your security posture.

---

## Runbook 1: VPC Service Controls `Request is prohibited by organization's policy`

### Symptom
A CI/CD job, Dataflow pipeline, BigQuery query, or engineer using Cloud Console suddenly fails with:
```text
ERROR: (gcloud.storage.ls) HTTPError 403: Request is prohibited by organization's policy.
vpcServiceControlsUniqueIdentifier: 9f8a2c41-7d3b-4c0a-921e-44a1f62e88b0
```

### Root Causes
- Caller originates from an IP address or unmanaged device outside the perimeter's **Access Levels** (`NO_MATCHING_ACCESS_LEVEL`).
- Resource A inside Perimeter 1 attempts to read/write Resource B outside the perimeter (e.g., pulling an Artifact Registry image or writing to an external GCS bucket) without an **Egress/Ingress Rule** (`RESOURCES_NOT_IN_SAME_SERVICE_PERIMETER`).
- A private VM calls a restricted API over a VPC network not included in the perimeter (`NETWORK_NOT_IN_SAME_SERVICE_PERIMETER`).

### Diagnostic Steps
1. **Query the exact `vpcServiceControlsUniqueIdentifier` in Cloud Audit Logs:**
   ```bash
   gcloud logging read \
     'protoPayload.metadata.vpcServiceControlsUniqueIdentifier="9f8a2c41-7d3b-4c0a-921e-44a1f62e88b0"' \
     --organization="${ORG_ID}" \
     --format=json
   ```
2. **Inspect key metadata fields:** `violationReason`, `ingressViolations` / `egressViolations`, `authenticationInfo.principalEmail`, `requestMetadata.callerIp`, and `resourceNames`.
3. Alternatively, paste the UUID directly into **Console -> Security -> VPC Service Controls -> Troubleshooter** for a visual breakdown of which Access Level condition failed (e.g., missing Chrome Endpoint Verification vs wrong NAT IP).

### Resolution
- **Do NOT disable the perimeter.** Add a narrow **Ingress Rule** (for external CI/CD or authorized principals) or **Egress Rule** (for approved cross-project writes/artifact pulls) first inside the **Dry-Run spec**, verify clean audit logs, and then enforce.

---

## Runbook 2: CMEK `Permission 'cloudkms.cryptoKeyVersions.useToEncrypt' denied` on GCS / BigQuery / Cloud SQL

### Symptom
Provisioning a CMEK-encrypted GCS bucket, BigQuery dataset, Compute Engine disk, or Cloud SQL instance fails immediately with:
```text
ERROR: Permission 'cloudkms.cryptoKeyVersions.useToEncrypt' denied on resource
'projects/prod-kms-01/locations/us-central1/keyRings/ring/cryptoKeys/data-key'
```
*(Or: `Cloud KMS key location does not match resource location`.)*

### Root Causes
1. IAM permission was granted to the *user/Terraform SA* instead of the **Google-managed Service Agent** for GCS, BigQuery, Compute Engine, or Cloud SQL.
2. The Google-managed Service Agent hasn't been instantiated yet for that project.
3. **Location mismatch:** Attempting to encrypt a `us` multi-region GCS bucket with a `us-central1` regional KMS key (or vice versa).

### Diagnostic Steps
```bash
# 1. Verify the exact KMS key IAM bindings
gcloud kms keys get-iam-policy "data-key" \
  --location="us-central1" --keyring="ring" --project="prod-kms-01"

# 2. Retrieve or force-create the exact Google-managed Service Agent
gcloud storage service-agent --project="${APP_PROJECT}"
bq show --encryption_service_account --project_id="${APP_PROJECT}"
gcloud beta services identity create --service=sqladmin.googleapis.com --project="${APP_PROJECT}"
```

### Resolution
1. Bind `roles/cloudkms.cryptoKeyEncrypterDecrypter` directly to the exact Service Agent email on the CryptoKey:
   ```bash
   gcloud kms keys add-iam-policy-binding "data-key" \
     --location="us-central1" --keyring="ring" --project="prod-kms-01" \
     --member="serviceAccount:service-${APP_PROJECT_NUM}@gs-project-accounts.iam.gserviceaccount.com" \
     --role="roles/cloudkms.cryptoKeyEncrypterDecrypter"
   ```
2. Verify the KMS key location matches the resource location (`us-central1` <-> `us-central1`; `us` <-> `US`).
3. If the error occurs across a VPC-SC perimeter, ensure the central KMS project is inside the same perimeter (or linked via Egress/Ingress rule).

---

## Runbook 3: Cloud Armor WAF False Positives Blocking Legitimate API JSON Payloads

### Symptom
After enabling `sqli-v33-stable` or `xss-v33-stable` on an API load balancer, legitimate customers receive `403 Forbidden` when posting JSON containing HTML snippets, apostrophes (`O'Brien`), SQL-like words (`SELECT`, `UNION` in search filters), or long Base64 JWT cookies.

### Diagnostic Steps
Query the External HTTP(S) Load Balancer logs in Cloud Logging to pinpoint the **exact ModSecurity CRS signature ID** that triggered the block:
```bash
gcloud logging read '
  resource.type="http_load_balancer"
  AND jsonPayload.enforcedSecurityPolicy.outcome="DENY"
  AND httpRequest.status=403
' --limit=20 --format="table(
  timestamp,
  httpRequest.requestUrl,
  jsonPayload.enforcedSecurityPolicy.name,
  jsonPayload.enforcedSecurityPolicy.priority,
  jsonPayload.enforcedSecurityPolicy.preconfiguredExprIds
)"
```
Look at `preconfiguredExprIds` (for example: `["owasp-crs-v030301-id942251-sqli"]`).

### Resolution
1. **Never delete the entire SQLi/XSS rule!** Instead, surgically opt out only the single noisy CRS signature ID (or lower sensitivity from `3` to `1`):
   ```bash
   gcloud compute security-policies rules update 1000 \
     --security-policy="prod-web-waf-policy" \
     --expression="evaluatePreconfiguredWaf('sqli-v33-stable', {'sensitivity': 2, 'opt_out_rule_ids': ['owasp-crs-v030301-id942251-sqli']})"
   ```
2. If a specific field (such as a rich-text body field or authentication cookie) causes repeated triggers, configure a **WAF Field Exclusion** (`--request-cookies-to-exclude` / `--request-headers-to-exclude` / JSON path exclusion) rather than relaxing protection across the entire request.
3. Always validate new WAF rules in **`--preview`** mode first and inspect `jsonPayload.previewSecurityPolicy` before switching to enforcement.

---

## Runbook 4: Cloud KMS Key Version Destroyed or Disabled Breaking BigQuery / GCS / Cloud SQL

### Symptom
Production BigQuery queries, GCS downloads, or Cloud SQL instances suddenly fail with:
```text
FAILED_PRECONDITION: Cloud KMS key version .../cryptoKeyVersions/1 is not ENABLED
(current state: DISABLED or DESTROY_SCHEDULED).
```
*(Cloud SQL instances may automatically transition to `SUSPENDED` / stopped state.)*

### Diagnostic Steps
Check the state and `destroyTime` of all versions of the affected CryptoKey:
```bash
gcloud kms keys versions list \
  --location="us-central1" --keyring="prod-ring" --key="data-cmek" \
  --project="prod-kms-01" \
  --format="table(name.basename(), state, destroyTime)"
```
Also inspect Cloud Audit Logs (`protoPayload.methodName:"DestroyCryptoKeyVersion" OR protoPayload.methodName:"UpdateCryptoKeyVersion"`) to verify whether an admin or rogue automation altered the key version.

### Resolution
- **If state is `DISABLED`:** Re-enable immediately:
  ```bash
  gcloud kms keys versions enable 1 \
    --location="us-central1" --keyring="prod-ring" --key="data-cmek" \
    --project="prod-kms-01"
  ```
- **If state is `DESTROY_SCHEDULED` (within the 24h–120d countdown):** Restore immediately, then enable:
  ```bash
  gcloud kms keys versions restore 1 \
    --location="us-central1" --keyring="prod-ring" --key="data-cmek" \
    --project="prod-kms-01"
  gcloud kms keys versions enable 1 \
    --location="us-central1" --keyring="prod-ring" --key="data-cmek" \
    --project="prod-kms-01"
  ```
- **If state is `DESTROYED`:** Cryptographic key material is **permanently erased and unrecoverable**; restore data from external/cross-key backups. Prevent future incidents with Org Policy `constraints/cloudkms.minimumDestroyScheduledDuration` (e.g., 30 days) and SCC/Monitoring alerts on `DestroyCryptoKeyVersion` audit logs.

---

## Runbook 5: Secret Manager `PERMISSION_DENIED` or Stale Cached Secret After Rotation

### Symptom
1. **Case A:** A newly deployed Cloud Run revision or GKE pod crashes on startup with `403 PERMISSION_DENIED: Permission 'secretmanager.versions.access' denied`.
2. **Case B:** After rotating a database password and adding Version `5` to Secret Manager, running microservices keep failing authentication against Cloud SQL using Version `4`.

### Diagnostic Steps
- **Case A:** Check which Service Account the Cloud Run revision or GKE Workload Identity KSA is actually using (`gcloud run services describe` / `kubectl describe sa`) and verify per-secret IAM:
  ```bash
  gcloud secrets get-iam-policy "orders-db-password" --project="${PROJECT_ID}"
  ```
- **Case B:** Check how the secret is mounted and which version/alias is pinned:
  ```bash
  gcloud run services describe orders-api --region=us-central1 \
    --format="yaml(spec.template.spec.containers[0].env, spec.template.spec.volumes)"
  gcloud secrets versions list "orders-db-password" --project="${PROJECT_ID}"
  ```

### Resolution
- **Case A:** Grant `roles/secretmanager.secretAccessor` on that specific secret to the exact runtime Service Account (and for GKE Workload Identity, confirm the KSA annotation `iam.gserviceaccount.com/gcp-service-account` + `roles/iam.workloadIdentityUser` binding exist).
- **Case B (Stale Secrets):**
  - Cloud Run **environment variables** resolve `:latest` only at **container instance startup** (or revision deployment)—existing warm containers never see new versions until recycled!
  - Fix by either (1) mounting secrets as **`tmpfs` volumes** (`--set-secrets="/secrets/db=orders-db-password:prod"`) and having the app re-read the file on auth failure / pool refresh, OR (2) using **Version Aliases** (`prod=5`) and triggering a rolling Cloud Run/GKE restart before disabling the old version (`4`).

---

## Runbook 6: SCC Not Generating Event Threat Detection (ETD) or Container Threat Detection (CTD) Alerts

### Symptom
During a red-team / purple-team simulation (e.g., executing a simulated reverse shell in GKE or running `dig` against a cryptomining test domain), Security Command Center records **zero** ETD or CTD findings.

### Root Causes
1. **Tier Limitation:** Organization is on **SCC Standard** (ETD, CTD, and VMTD require **SCC Premium or Enterprise**).
2. **Missing Underlying Telemetry for ETD:**
   - **Data Access Audit Logs** (`DATA_READ`/`DATA_WRITE`) are disabled for BigQuery, GCS, or Secret Manager (only Admin Activity is on by default).
   - **Cloud DNS Query Logging** is not enabled on the VPC DNS Policy (required for malware C2 / cryptomining DNS detection).
   - **VPC Flow Logs** are disabled on subnets (required for network threat detectors).
3. **GKE Misconfiguration for CTD:**
   - Cluster nodes run **Ubuntu** instead of **Container-Optimized OS (COS)** (CTD requires COS kernel support).
   - GKE **Security Posture / Workload Vulnerability & Threat Detection** is not enabled on the cluster, or the project is excluded from SCC Premium service scope.

### Diagnostic & Fix Commands
```bash
# 1. Verify GKE cluster uses Container-Optimized OS (COS_CONTAINERD)
gcloud container node-pools list --cluster="prod-gke" --region="us-central1" \
  --format="table(name, config.imageType)"

# 2. Enable Cloud DNS query logging on the VPC for ETD malware/cryptomining detection
gcloud dns policies update "prod-dns-policy" --enable-logging

# 3. Enable VPC Flow Logs on production subnets
gcloud compute networks subnets update "prod-app-subnet" \
  --region="us-central1" \
  --enable-flow-logs
```
Additionally, enable **Data Access Audit Logs** under **IAM & Admin -> Audit Logs** for `storage.googleapis.com`, `bigquery.googleapis.com`, and `secretmanager.googleapis.com`, and confirm ETD/CTD are toggled **ON** in **SCC -> Settings -> Services**.

---

## Runbook 7: Cloud Armor Rate-Limiting Behind CDN/Proxy Banning Legitimate Users

### Symptom
Shortly after enabling a Cloud Armor `rate_based_ban` rule (`100 req/min`), thousands of unrelated legitimate users suddenly receive `429 Too Many Requests` or `403 Forbidden` simultaneously.

### Root Cause
Traffic passes through an **upstream third-party CDN/WAF** (e.g., Cloudflare, Fastly, Akamai) or large enterprise **corporate NAT gateway** before reaching the GCP Global External Application Load Balancer. Because the rule used **`--enforce-on-key="IP"`**, Cloud Armor saw the **CDN proxy's egress IP** as the client source IP—aggregating thousands of distinct users into a single bucket and banning the entire CDN PoP!

### Diagnostic Steps
Inspect Cloud Armor logs for the banned IP (`enforcedSecurityPolicy.rateLimitAction.key`):
```bash
gcloud logging read '
  resource.type="http_load_balancer"
  AND jsonPayload.enforcedSecurityPolicy.rateLimitAction.outcome="RATE_BASED_BAN"
' --limit=15 --format="table(
  timestamp,
  httpRequest.remoteIp,
  jsonPayload.enforcedSecurityPolicy.rateLimitAction.key
)"
```
If `rateLimitAction.key` matches a Cloudflare/Fastly/NAT IP range instead of individual end-user IPs, the key selection is wrong.

### Resolution
1. Update the Cloud Armor rate-limiting rule to enforce on **`XFF_IP`** (extracting the real end-user IP from `X-Forwarded-For`) or on a custom tenant header (`HTTP_HEADER` such as `X-API-Key` or `CF-Connecting-IP`):
   ```bash
   gcloud compute security-policies rules update 1200 \
     --security-policy="prod-web-waf-policy" \
     --enforce-on-key="XFF_IP"
   ```
2. **Security Hardening:** Because untrusted internet clients can spoof `X-Forwarded-For` if they hit your GCP Load Balancer directly, add a higher-priority Cloud Armor rule verifying that traffic arrives **strictly** from your upstream CDN's Named IP List (`evaluatePreconfiguredExpr('sourceiplist-cloudflare')`) and carries a shared origin-verification secret header!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
