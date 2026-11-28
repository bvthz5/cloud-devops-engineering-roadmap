# Real-World Scenarios - GCP Cost Management, FinOps & Architecture Framework

These five production scenarios demonstrate how Principal Cloud Architects and FinOps Leads apply Google Cloud Billing exports, CUD portfolios, Active Assist, the 5 Architecture Framework Pillars, and Cloud Foundation Fabric FAST to solve high-stakes enterprise challenges.

---

## Scenario 1: Cutting a $250K/Month GCP Bill by 42% Without Downtime

### Problem Statement
A Series-C e-commerce platform's monthly Google Cloud bill exploded from $140K to **$250,000/month** after migrating from on-premises to GCP (`C3` & `E2` GCE VMs, GKE clusters, Cloud SQL HA, and 450 TB of Cloud Storage media logs). Leadership demanded a **40%+ spend reduction within 60 days** without impacting checkout latency or locking the engineering team out of an upcoming `C3` → `GKE Autopilot` modernization.

### Architecture & FinOps Optimization Plan

```
+------------------------------------------------------------------------------+
|            BEFORE: $250,000 / mo (100% On-Demand, Unmanaged Waste)           |
|  - Compute/GKE (C3/E2): $135K (0% SUDs! 0% CUDs! 35% Idle/Oversized)        |
|  - Cloud SQL & Disks:   $55K  (Overprovisioned staging + 420 orphaned disks)|
|  - Cloud Storage:       $40K  (450 TB Standard tier logs never tiered)      |
|  - BigQuery & Egress:   $20K  (Full-table scans + internet egress no CDN)   |
+--------------------------------------+---------------------------------------+
                                       | 60-Day FinOps Transformation
                                       v
+------------------------------------------------------------------------------+
|             AFTER: $145,000 / mo (-$105,000 / mo | 42% Reduction)            |
|  1. Usage Cleanup (-$43K): Ops Agent + Active Assist Right-Sizing, Delete   |
|     orphaned SSDs, Stop dev/staging overnight, GCS Autoclass/Lifecycle      |
|  2. Spot GKE Pool (-$24K): Move stateless batch/CI/burst GKE nodes to Spot  |
|  3. Flexible CUDs (-$38K): 3-Yr Compute Flexible CUD (46% off) on 75% floor |
|     + 3-Yr Cloud SQL Spend CUD (52% off) — Zero region/family lock-in!      |
+------------------------------------------------------------------------------+
```

### Step-by-Step Solution
1. **Immediate Waste Elimination (-$43,000/mo)**:
   * Deployed **Cloud Monitoring Ops Agent** across all GCE fleets via OS Config policy to unlock RAM-aware Active Assist right-sizing. Downsized 88 overprovisioned VMs via Terraform PRs (`-$17K/mo`).
   * Audited `google.compute.disk.IdleResourceRecommender` and snapshotted/deleted 420 orphaned `pd-ssd` disks from deleted Kubernetes PVCs (`-$8K/mo`).
   * Scheduled non-prod Cloud SQL & GKE clusters to stop nights/weekends via Cloud Scheduler (`-$7K/mo`).
   * Enabled **GCS Autoclass** on variable-access buckets and **Object Lifecycle Rules** (`30d → Nearline`, `90d → Coldline`, `365d → Archive`) on 450 TB of audit/clickstream buckets (`-$11K/mo`).
2. **Workload Elasticity with Spot VMs (-$24,000/mo)**:
   * Split stateless GKE worker pools into a 30% on-demand baseline + 70% **Spot VM node pool** (`70–85%` off) using PodDisruptionBudgets and `terminationGracePeriodSeconds: 25` for graceful draining.
3. **Zero-Lock-In Rate Optimization (-$38,000/mo)**:
   * Because `C3` and `E2` receive **0% SUDs** and engineering planned to migrate to GKE Autopilot within 9 months, avoided rigid Resource-Based CUDs and purchased a **3-year Compute Flexible CUD (46% off)** covering 75% of the post-rightsizing compute floor plus a **3-year Cloud SQL Spend-Based CUD (52% off)** for steady production databases.
   * **Result**: Monthly net invoice dropped to **$145,000/month** (`$1.26M` annualized savings) with zero downtime and 99.2% CUD utilization.

---

## Scenario 2: Implementing Multi-Tenant SaaS Unit-Economics Chargeback

### Problem Statement
A B2B SaaS analytics company runs 45 enterprise customers on shared **Regional GKE clusters**, a **Shared VPC Host** (Cloud NAT + Interconnect), and multi-tenant **BigQuery** datasets. The CFO needed exact **Cost-per-Tenant** and **Gross Margin per SaaS Tier** metrics, yet 68% of their GCP bill appeared as a single unattributed "Shared Platform" lump sum.

### Solution Architecture

```
  [Shared GKE Cluster] (--enable-cost-allocation)
     |-- Namespace: tenant-acme     (labels: tenant=acme, tier=enterprise)
     |-- Namespace: tenant-globex   (labels: tenant=globex, tier=growth)
     |-- System & Idle Capacity     (kube:unallocated / kube:system)
            |
            v  (Detailed Usage Cost Export)
  [BigQuery: gcp_billing_export_resource_v1_*] <--- [Shared VPC Host Costs]
            |                                       [BigQuery Job Labels: tenant]
            v
  [BigQuery Scheduled Chargeback Views]
     1. Direct Tenant Cost = GKE Pod/PV + Labeled BQ Jobs + Dedicated GCS
     2. Shared Pool Split  = (Tenant Direct Compute / Total Direct Compute)
                             * (GKE Idle + Shared VPC NAT + Control Plane)
            |
            v
  [Looker Studio Executive Margin Dashboard] -> Cost per Active Seat & Margin %
```

### Step-by-Step Solution
1. **Enable Telemetry at the Source**:
   * Enabled **BigQuery Detailed Usage Cost Export** (`gcp_billing_export_resource_v1_*`) in `prj-finops-billing-prod`.
   * Enabled **GKE Cost Allocation** (`gcloud container clusters update --enable-cost-allocation`) on every shared GKE cluster and enforced mandatory `tenant` and `tier` Pod labels using a Kubernetes admission controller (OPA Gatekeeper / Kyverno).
   * Injected BigQuery **Job Labels** (`labels={"tenant": tenant_id}`) into every application-executed SQL query so BigQuery on-demand/slot consumption attributed automatically in the billing export.
2. **Proportional Shared Cost Allocation**:
   * Built a nightly BigQuery SQL view joining direct tenant costs (`k8s-namespace` / `tenant` label) with the shared cost pool (Shared VPC Host project NAT/Interconnect + `kube:unallocated` GKE idle nodes), apportioning shared overhead strictly in proportion to each tenant's direct compute/query consumption.
3. **Business Outcome**: Unallocated spend dropped from **68% to 1.4%**. Finance discovered three "Enterprise" tenants were generating negative gross margins due to unpartitioned BigQuery queries, triggering targeted query optimization and contract repricing.

---

## Scenario 3: Preventing a Runaway BigQuery Scan & Sandbox Crypto-Mining Spike

### Problem Statement
Two incidents hit a mid-sized fintech in the same quarter: (1) a data analyst ran an unguarded `SELECT *` loop against an unpartitioned 80 TB BigQuery table, incurring **$28,000 in 4 hours**, and (2) a leaked developer credential spun up 16 `a2-highgpu-8g` VMs in a Sandbox project over a holiday weekend, burning **$19,000** despite a `$500` GCP Budget Alert firing at 100% (because Budgets only email — they don't cap!).

### Defense-in-Depth Spend Guardrail Architecture

```
+-------------------------------------+   +------------------------------------+
| GUARDRAIL 1: PREVENTIVE QUOTAS      |   | GUARDRAIL 2: SANDBOX KILL-SWITCH   |
| - BigQuery:                         |   |                                    |
|   * Custom Project Quota: 5 TB/day  |   | Sandbox Budget ($500) -> Pub/Sub   |
|   * require_partition_filter = TRUE |   |            |                       |
|   * Client maximum_bytes_billed=10GB|   |            v                       |
| - Sandbox Folder Org Policies:      |   | Cloud Run Function (Verified Guard)|
|   * GPU Quota = 0 (No A2/A3/G2!)    |   |   IF project in SANDBOX_FOLDER     |
|   * Allowed machine families: E2/N2 |   |   AND costAmount >= budgetAmount:  |
|   * Disable SA Key Creation         |   |     1. Send P1 Slack Alert         |
|                                     |   |     2. Stop all GCE VMs / Unlink   |
|                                     |   |        Sandbox Billing Account!    |
|                                     |   |   (NEVER permitted on Prod folder!)|
+-------------------------------------+   +------------------------------------+
```

### Step-by-Step Solution
1. **Hard Preventive Controls for BigQuery**:
   * Configured a BigQuery **Custom Quota (`QueryUsagePerDay` = 5 TB/day, `QueryUsagePerUserPerDay` = 1 TB/day)** on analyst projects and enforced `maximum_bytes_billed = 10737418240` (10 GB) in BI/ETL service connectors.
   * Recreated multi-TB analytical tables with `PARTITION BY DATE(event_ts) OPTIONS (require_partition_filter = true)` and `CLUSTER BY customer_id` — eliminating full-table scans at parse time.
2. **Preventive Sandbox Guardrails**:
   * Set **GPU quotas to `0`** across the entire Sandbox Folder and enforced `constraints/iam.disableServiceAccountKeyCreation` + `constraints/compute.vmExternalIpAccess`.
3. **Programmatic Sandbox Kill-Switch (With Strict Production Safeguards)**:
   * Wired Sandbox Budgets (`50%`, `80%`, `100%`) to a **Cloud Pub/Sub → Cloud Run Function**.
   * The function checks the project's parent Folder ID via Resource Manager API and **only** executes billing unlinking if the project resides inside the isolated `folders/sandbox` hierarchy AND `costAmount >= budgetAmount`. Production budgets strictly page SRE/FinOps via PagerDuty/Slack without ever touching billing linkage.

---

## Scenario 4: Designing a 99.995% Multi-Region Active-Active Payment Architecture

### Problem Statement
A global payments processor must design a real-time card authorization engine meeting **99.995% availability** (~26 minutes max downtime/year), **RPO = 0 seconds** (zero lost financial transactions), **< 120ms p99 global latency**, PCI-DSS Level 1 compliance, and immunity to a complete GCP region outage.

### Multi-Region Active-Active Architecture (Aligned to All 5 Pillars)

```
                     Global Payment Terminals / Merchants
                                      |
                                      v
      +---------------------------------------------------------------+
      |   Global External Application Load Balancer (Anycast IP)      |
      |   + Cloud Armor (PCI WAF, Bot Defense, Adaptive Rate Limit)   |
      +--------------------+------------------------------------------+
                           | Geo-Proximity + Health-Checked Routing
            +--------------+------------------------------+
            v (Primary US)                                v (Primary EU)
+-------------------------------+             +-------------------------------+
|  Region: us-central1          |             |  Region: europe-west1         |
|  - Regional GKE Autopilot     |             |  - Regional GKE Autopilot     |
|    (3 Zones, HPA + Load Shed) |             |    (3 Zones, HPA + Load Shed) |
|  - Memorystore Redis (Cache)  |             |  - Memorystore Redis (Cache)  |
+---------------+---------------+             +---------------+---------------+
                |                                             |
                +----------------------+----------------------+
                                       v
      +---------------------------------------------------------------+
      |    Multi-Region Cloud Spanner (nam-eur-asia1 / Dual-Region)   |
      |    - TrueTime External Consistency | 99.999% SLA | RPO = 0    |
      |    - CMEK (Cloud HSM) + VPC Service Controls Perimeter        |
      +---------------------------------------------------------------+
```

### Alignment Across All 5 Google Cloud Architecture Framework Pillars
1. **System Design**: Chose **Global External Application Load Balancer** (Anycast Premium Tier), **Regional GKE Autopilot** across 3 zones per region, and **Multi-Region Cloud Spanner** for globally consistent ACID transactions without complex application sharding.
2. **Operational Excellence**: 100% Terraform IaC with **Binary Authorization** signed containers, **Cloud Deploy** progressive canary rollouts (5% → 25% → 100%), and strict **28-day Error Budget** burn-rate alerts (`99.995%` SLO).
3. **Security, Privacy & Compliance**: Enforced **VPC Service Controls** around Spanner/GCS/KMS, **Cloud HSM FIPS 140-2 Level 3 CMEK** encryption, **Cloud Armor** OWASP WAF + rate-limiting, and **Sensitive Data Protection (DLP)** PAN tokenization.
4. **Reliability**: True **Active-Active** serving from both `us-central1` and `europe-west1` with 100% headroom per region; implemented **Load Shedding** (dropping non-essential fraud-analytics webhooks at 85% CPU so core card authorizations never fail) and client-side **exponential backoff with full jitter**.
5. **Cost & Performance Optimization**: Covered steady-state GKE Autopilot with **3-year Compute Flexible CUDs (46% off)** and Spanner compute with **3-year Spanner CUDs (40% off)**; cached BIN/merchant metadata in regional **Memorystore** to avoid unnecessary cross-region Spanner reads.

---

## Scenario 5: Rolling Out a Regulated Banking Landing Zone Across 120 Projects

### Problem Statement
A European retail bank needed to migrate 120 applications to GCP under strict **ECB / GDPR / DORA** oversight within 4 months. Their existing 18 pilot projects had overlapping RFC 1918 CIDRs, unapproved US storage buckets, static Service Account JSON keys in Git, and took 6 weeks per project to provision manually.

### Cloud Foundation Fabric FAST Rollout Architecture

```
  [Stage 0: Bootstrap] -> WIF (GitLab CI), Org Log Sinks (WORM 7-yr EU Bucket)
           |
           v
  [Stage 1: Resman]    -> Folders: [Core Banking] [Open API] [Analytics] [Sandbox]
                       -> Org Policies: ONLY europe-west3/europe-west4 (GDPR!),
                          No SA Keys, No Public VM IPs, Uniform Bucket Access
           |
           +-------------------------------+
           v                               v
  [Stage 2: Networking]           [Stage 2: Security]
  - Hub/Spoke Shared VPCs         - Central Cloud HSM CMEK Project
  - Dedicated Interconnect (2x)   - Assured Workloads (EU Sovereign)
  - Private Service Connect (PSC) - VPC-SC Perimeter around Core Banking
           |                               |
           +---------------+---------------+
                           v
  [Stage 3: YAML Project Factory] -> 120 Apps onboarded via GitLab PRs
  (Avg vending time cut from 6 weeks to 15 minutes with 100% compliance!)
```

### Step-by-Step Solution
1. Deployed **Cloud Foundation Fabric FAST Stages 0–2** inside an **Assured Workloads (EU Regions & Support)** folder hierarchy, locking `constraints/gcp.resourceLocations` strictly to Frankfurt (`europe-west3`) and Netherlands (`europe-west4`).
2. Centralized all IPAM inside Stage 2 **Prod & Non-Prod Shared VPC Host Projects** connected via dual **Dedicated Interconnect** circuits (99.99% SLA) and **Private Service Connect**, eliminating CIDR overlap permanently.
3. Built a self-service **Stage 3 YAML Project Factory** requiring `cost_center`, `app_id`, and `data_classification` Resource Manager Tags on every PR, auto-granting central Cloud HSM CMEK permissions and wiring every project to the central FinOps BigQuery Detailed Export.
4. **Outcome**: All 120 banking projects were vended deterministically in 11 weeks, passing external DORA/ISO-27001 audit with zero high-severity findings and cutting new project lead time from **6 weeks to 15 minutes**.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - GCP Landing Zones Fabric Fast and Enterprise Foundation](./06-GCP-Landing-Zones-Fabric-Fast-and-Enterprise-Foundation.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
