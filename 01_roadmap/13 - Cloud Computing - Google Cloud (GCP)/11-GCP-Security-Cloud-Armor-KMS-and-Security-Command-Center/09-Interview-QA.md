# Interview Q&A - GCP Security: Cloud Armor, KMS & Security Command Center

These 12 architecture and deep-dive questions reflect what Senior/Staff GCP Cloud Security Engineers and Cloud Architects face in technical interviews and design reviews.

---

### Q1. Compare GMEK, CMEK, CSEK, and Confidential Computing. When would you recommend Cloud EKM over CSEK?

**Answer:**
- **GMEK (Google-Managed Encryption Keys):** Default automatic AES-256 encryption at rest across all GCP services. Zero operational overhead, but Google owns key lifecycle and rotation.
- **CMEK (Customer-Managed Encryption Keys):** Customer owns the Key Encryption Key (KEK) inside **Cloud KMS** (Software, Cloud HSM, or Cloud EKM), controlling rotation schedules, IAM access, audit trails, and revocation across 40+ GCP services (GCS, BigQuery, Cloud SQL, GCE disks, GKE, Secret Manager).
- **CSEK (Customer-Supplied Encryption Keys):** Customer generates and stores a raw 256-bit key externally and passes it on **every single API request**. Google holds the key solely in volatile RAM during the request and never stores it. Supported **only on GCS and Compute Engine Persistent Disks/Images**. Losing the key causes irreversible data loss and breaks features like GCS Signed URLs.
- **Confidential Computing:** Encrypts data **in use** (active CPU & RAM) using hardware-isolated memory encryption (**AMD SEV / SEV-SNP** or **Intel TDX**) on Confidential VMs and Confidential GKE Nodes, protecting payloads even from the hypervisor or host OS.
- **Cloud EKM vs CSEK:** In modern enterprises requiring external Hold-Your-Own-Key (HYOK) custody, **Cloud EKM (via `EXTERNAL_VPC`)** is almost always superior to CSEK: it works seamlessly across 40+ CMEK-enabled services (including BigQuery and Cloud SQL), requires zero per-request client key headers, supports automated rotation, and provides **Key Access Justifications (KAJ)**—while keeping key material physically outside Google's data centers.

---

### Q2. Explain the differences between Cloud KMS Software, Cloud HSM, and Cloud EKM protection levels. What is the main availability trade-off of Cloud EKM?

**Answer:**
- **`SOFTWARE`:** Keys live in Google's multi-tenant BoringCrypto software KMS module. Lowest cost, sub-millisecond latency, backed by Google's KMS SLA.
- **`HSM` (Cloud HSM):** Keys are generated and operate exclusively inside Google-managed **FIPS 140-2 Level 3** validated dedicated hardware security modules. Raw keys can never be exported, and HSM cryptographic attestations verify hardware residency.
- **`EXTERNAL` / `EXTERNAL_VPC` (Cloud EKM):** Keys remain inside a third-party external KMS (Thales, Fortanix, Futurex, Entrust) connected over TLS Internet (`EXTERNAL`) or private VPC via Private Service Connect (`EXTERNAL_VPC`).
- **Availability Trade-Off:** With Cloud EKM, your GCP data plane becomes **availability-dependent on your external KMS and interconnect link**. If the external KMS goes offline or the network link drops, GCP services cannot unwrap DEKs for new reads/writes (leading to GCS/BigQuery errors and Cloud SQL suspension). Production EKM deployments require redundant Dedicated Interconnects, HA external KMS clusters, and strict latency monitoring.

---

### Q3. Why can't Cloud KMS Key Rings or CryptoKeys be deleted? What actually happens to existing encrypted data when a symmetric key rotates?

**Answer:**
- **Non-deletability:** Key Rings and CryptoKeys cannot be deleted to prevent **name-reuse attacks** and audit trail corruption (if a deleted key name were recreated, old IAM policies, Org Policies, or audit logs could ambiguously match the new key). Only **`CryptoKeyVersion`** key material can be destroyed (after `destroy_scheduled_duration`, 24h–120d), and empty Key Rings incur **zero billing**.
- **Key Rotation Behavior:** Automated rotation creates a new `CryptoKeyVersion` and sets it as `PRIMARY` for all **new** encryptions. **All older versions remain `ENABLED`** so existing data encrypted under older DEKs/KEKs remains decryptable. Importantly, rotation does **not** automatically re-encrypt existing objects at rest in GCS or BigQuery—if compliance mandates re-encrypting historical data under the new KEK version, you must rewrite the objects/tables explicitly (e.g., Storage Transfer / rewrite job) before disabling old versions.

---

### Q4. How do you design Cloud KMS separation of duties and enforce CMEK consistently across 200 GCP projects?

**Answer:**
1. **Central KMS Project:** Place all Key Rings and CryptoKeys in a dedicated, tightly locked-down `prod-kms-security` project. Application engineers have zero `roles/owner` or `roles/editor` permissions there.
2. **IAM Role Separation:** Security Key Custodians hold `roles/cloudkms.admin` (can manage/rotate/destroy keys, **cannot encrypt/decrypt data**). Workload Service Accounts and Google-managed Service Agents (`service-NUM@gs-project-accounts...`) hold strictly `roles/cloudkms.cryptoKeyEncrypterDecrypter` (can use keys, **cannot destroy keys or edit IAM**).
3. **Preventive Organization Policies:** Enforce `constraints/gcp.restrictNonCmekServices` (blocks non-CMEK resource creation), `constraints/gcp.restrictCmekCryptoKeyProjects` (forces keys to originate strictly from the central KMS project), `constraints/cloudkms.allowedProtectionLevels` (e.g., `HSM` only), and `constraints/cloudkms.minimumDestroyScheduledDuration` (prevents instant shredding).
4. **Cloud KMS Autokey:** Enable **Cloud KMS Autokey** at the folder level to automatically mint per-resource CMEK keys in the central KMS project and bind Service Agent IAM permissions on the fly when developers provision GCS, BigQuery, or Compute disks—removing manual ticketing bottlenecks.

---

### Q5. Why is Cloud IAM alone insufficient to prevent data exfiltration on GCP? How does VPC Service Controls solve this?

**Answer:**
Cloud IAM answers only *"Is Principal X allowed to perform Action Y on Resource Z?"* It fails against two major exfiltration paths:
1. **Stolen Credentials:** If an attacker steals a valid Service Account key or OAuth token with `roles/bigquery.dataViewer`, IAM lets them query and download the entire warehouse from any IP on the internet.
2. **Compromised Insider / Cross-Project Copy:** A developer or compromised pod with read access to `gs://prod-pii` and write access to their personal `gs://attacker-bucket` passes every IAM check on both buckets and copies terabytes out effortlessly.

**VPC Service Controls** wraps multi-tenant Google APIs (`storage.googleapis.com`, `bigquery.googleapis.com`, `secretmanager.googleapis.com`, `cloudkms.googleapis.com`) in a **Service Perimeter**. External API calls from untrusted IPs/devices are rejected regardless of valid IAM roles, and cross-perimeter data copies (`prod-pii -> attacker-bucket`) are blocked at Google's API plane—even when initiated from inside your own VPC.

---

### Q6. Compare `restricted.googleapis.com` (`199.36.153.4/30`) vs `private.googleapis.com` (`199.36.153.8/30`). Which is required with VPC Service Controls, and why?

**Answer:**
- **`restricted.googleapis.com` (`199.36.153.4/30`)** resolves ONLY to APIs that are **supported by VPC Service Controls**.
- **`private.googleapis.com` (`199.36.153.8/30`)** routes privately to nearly **all** Google APIs, including APIs *not* protected by VPC-SC.
- **Why `restricted.googleapis.com` is mandatory with VPC-SC:** If a private VPC uses `private.googleapis.com`, a compromised VM inside the perimeter could smuggle sensitive data out through an unrestricted Google API (outside VPC-SC's enforcement scope). Routing `*.googleapis.com` via Cloud DNS to `199.36.153.4/30` (or using a **Private Service Connect endpoint** targeting the **`vpc-sc`** bundle) guarantees that VMs can only reach VPC-SC-enforced APIs over Google's private backbone.

---

### Q7. How would you roll out VPC Service Controls into an active brownfield production environment without causing an outage? When do you use Ingress/Egress Rules vs Perimeter Bridges?

**Answer:**
1. **Dry-Run Mode First (`spec`):** Always define new perimeters and edits in **Dry-Run Mode** (`use_explicit_dry_run_spec = true`), which logs `dryRun: true` violations in Cloud Audit Logs without blocking traffic.
2. **Telemetry Harvest (1–2 Weeks):** Analyze all dry-run audit logs and `vpcServiceControlsUniqueIdentifier` events to discover hidden cross-project dependencies (e.g., GKE pulling images from central Artifact Registry, Cloud Build deployments, BigQuery scheduled queries, Cloud Logging exports).
3. **Least-Privilege Exceptions:** Add scoped **Access Levels** (corporate NAT + Chrome Endpoint Verification) and targeted **Ingress/Egress Rules**.
4. **Promote to Enforced Mode (`status`)** only after dry-run violations drop to zero legitimate traffic.
- **Ingress/Egress Rules vs Perimeter Bridges:** A **Perimeter Bridge** creates a broad, **bidirectional** trust relationship between all projects and all restricted services in two perimeters. **Ingress and Egress Rules** are strictly preferred in modern architectures because they enforce **unidirectional**, identity-scoped, API-method-scoped exceptions (e.g., *only* `cicd-sa` may call `artifactregistry.googleapis.com` read methods).

---

### Q8. What distinguishes Cloud Armor Standard from Cloud Armor Enterprise? How does Adaptive Protection defend against novel L7 DDoS attacks?

**Answer:**
- **Cloud Armor Standard** provides pay-as-you-go WAF rules, rate limiting, geo/IP filtering, and standard always-on L3/L4 protection on GFE HTTP(S) load balancers.
- **Cloud Armor Enterprise** adds **Advanced Network DDoS** for Network Load Balancers / Protocol Forwarding / Public VM IPs, **Google Threat Intelligence** (`iplist-tor-exit-nodes`, malicious IPs), **DDoS Bill Protection** (financial credits for verified attack-driven autoscaling/egress costs), **24/7 DDoS Response Support**, and full **Adaptive Protection**.
- **Adaptive Protection:** Continuously builds baseline machine-learning models of your normal backend traffic patterns (headers, paths, geographies, RPS). When an anomalous L7 HTTP flood starts, Adaptive Protection identifies the unique signature separating attack traffic from legitimate shoppers, calculates a confidence score, and **automatically generates and deploys a custom Cloud Armor WAF rule** to drop the flood at the GFE edge—while minimizing collateral damage to genuine users.

---

### Q9. What is the difference between a Cloud Armor Backend Security Policy and an Edge Security Policy? What happens if you use the wrong one with Cloud CDN?

**Answer:**
- **Edge Security Policy (`CLOUD_ARMOR_EDGE`):** Attached to Cloud Storage **Backend Buckets** and **Cloud CDN-enabled Backend Services**. Evaluated at the GFE edge **BEFORE Cloud CDN cache lookup**. Supports IP filtering, geo-fencing, headers, and Threat Intelligence, but not full OWASP POST-body inspection.
- **Backend Security Policy (`CLOUD_ARMOR`):** Attached to Backend Services (GCE, GKE, Cloud Run). Evaluated **AFTER a Cloud CDN cache miss** (for traffic heading to origin backends). Supports full OWASP ModSecurity CRS WAF, rate limiting, Adaptive Protection, and reCAPTCHA Enterprise.
- **The Cloud CDN Bypass Trap:** If you enforce geo-blocking or IP blocking *only* in a Backend Security Policy on a Cloud CDN-enabled service, a user from a blocked country will still receive `200 OK` responses whenever the requested object is served from the Cloud CDN cache! You must pair an **Edge Security Policy** (pre-cache geo/IP gate) with a **Backend Security Policy** (origin WAF/rate limiting).

---

### Q10. In Cloud Armor, how do `throttle` and `rate_based_ban` differ, how do you avoid banning legitimate users behind a CDN/NAT, and how do you safely tune WAF false positives?

**Answer:**
- **`throttle`** smoothly drops only the excess requests above the threshold (returning `429`), allowing compliant traffic through immediately—best for API quota smoothing.
- **`rate_based_ban`** completely blocks the offending key (`403`/`429`) for an entire `ban_duration_sec` window (e.g., 10–15 minutes) once the threshold is crossed—best for credential stuffing and aggressive scrapers.
- **Avoiding Shared NAT / CDN Proxy Outages:** Never use default `enforce_on_key = IP` when sitting behind Cloudflare/Fastly/Akamai or enterprise NAT proxies, or you will ban the proxy IP for all users. Use **`XFF_IP`** (paired with an origin-verification header + Named IP List so attackers can't spoof `X-Forwarded-For`) or **`HTTP_HEADER`** (e.g., `X-API-Key`).
- **Tuning WAF False Positives:** Deploy OWASP rules with **`preview = true`** first, inspect `jsonPayload.previewSecurityPolicy.preconfiguredExprIds` in Cloud Logging, and exclude only the specific noisy CRS signature ID using `opt_out_rule_ids` or `exclude_request_field` rather than turning off SQLi/XSS protection globally.

---

### Q11. Differentiate Security Command Center's SHA, ETD, CTD, and VMTD engines. How does Attack Path Simulation improve remediation prioritization?

**Answer:**
- **Security Health Analytics (SHA):** Agentless **CSPM** detecting cloud misconfigurations (public buckets, open SSH, missing CMEK) and compliance drift (CIS, PCI-DSS, HIPAA, NIST).
- **Event Threat Detection (ETD):** Real-time **log-based CDR** streaming Cloud Audit Logs (Admin + Data Access), VPC Flow Logs, and Cloud DNS Query Logs to catch cryptomining, IAM privilege escalation, brute-force SSH, and BigQuery/GCS exfiltration.
- **Container Threat Detection (CTD):** **Kernel-level (eBPF) runtime CDR** embedded in GKE's Container-Optimized OS detecting reverse shells, added binaries, added libraries, and container escapes with zero DaemonSet agent overhead.
- **Virtual Machine Threat Detection (VMTD):** **Hypervisor-level agentless memory scanning** inspecting Compute Engine guest RAM from outside the VM so rootkits cannot disable or evade detection.
- **Attack Path Simulation:** Instead of treating 5,000 flat alerts equally, SCC models live network exposure + IAM bindings + CVEs as an attack graph from public entry points to High-Value Resources (CMEK keys, PII datasets, Org IAM). It flags **Toxic Combinations** and assigns an **Attack Exposure Score**, showing security teams the exact single choke point to fix first.

---

### Q12. How do you architect zero-downtime automated database password rotation with Secret Manager? Compare Secrets Store CSI Driver vs External Secrets Operator on GKE.

**Answer:**
- **Zero-Downtime Rotation:** Secret Manager publishes a `SECRET_ROTATE` event on a schedule to a **Cloud Pub/Sub topic**, triggering a **Cloud Run rotator function**. Using an **alternating dual-user pattern** (`app_user_a` / `app_user_b`), the rotator updates the standby DB user's password, verifies login, writes a new immutable Secret Version, and atomically flips a named **Version Alias** (e.g., `prod -> v8`). Workloads reload from the mounted `tmpfs` secret file on pool refresh while existing connections drain cleanly—far safer than blindly pointing production at `latest`.
- **GKE CSI Driver vs External Secrets Operator (ESO):**
  - **Secret Manager Add-on / Secrets Store CSI Driver:** Mounts secrets directly into each pod's in-memory **`tmpfs` volume** using Workload Identity—secrets **never touch Kubernetes etcd**. Preferred for highest security compliance.
  - **External Secrets Operator (ESO):** Syncs Secret Manager values into standard Kubernetes `Secret` objects so off-the-shelf Helm charts expecting `envFrom: secretRef` work unchanged (always pair ESO with **GKE Application-Layer Secrets Encryption** using Cloud KMS CMEK).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
