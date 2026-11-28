# Committed Use Discounts (CUDs) and Sustained Use Discounts (SUDs)

Cloud rate optimization is the fastest lever to cut a mature GCP bill by 30–60% without rewriting a single line of application code. Google Cloud provides a layered discount engine comprising **Resource-Based CUDs**, **Spend-Based (Flexible) CUDs**, automatic **Sustained Use Discounts (SUDs)**, **Spot VMs**, and **Custom Machine Types**. Choosing the wrong commitment model, however, can lock you into stranded spend if teams migrate machine families or regions.

---

## 1. Discount Evaluation Hierarchy & Stacking Rules

When Compute Engine meters hourly vCPU and RAM usage, Google Cloud evaluates discounts in a strict precedence order (a single core-hour **cannot** stack CUDs and SUDs simultaneously):

```
                Hourly On-Demand Compute Usage
                             |
                             v
       +-------------------------------------------+
       | 1. Resource-Based CUDs (Highest Discount) |  Up to 55% (70% Memory-Opt)
       |    Matched by Region + Machine Family     |  Applied across Billing Acct
       +---------------------+---------------------+
                             | Uncovered Usage
                             v
       +-------------------------------------------+
       | 2. Spend-Based (Flexible) CUDs            |  28% (1-yr) / 46% (3-yr)
       |    Matched across ANY Region & Family +   |  Covers GCE, GKE Autopilot,
       |    GKE Autopilot & Cloud Run              |  & Cloud Run
       +---------------------+---------------------+
                             | Remaining On-Demand Usage
                             v
       +-------------------------------------------+
       | 3. Sustained Use Discounts (SUDs)         |  Automatic up to 20%-30%
       |    ONLY eligible families (N1/N2/N2D/C2)  |  (NOT E2, C3, C4, T2D, G2!)
       +---------------------+---------------------+
                             |
                             v
             Full On-Demand List Price (0% off)
```

> **Note**: **Spot VMs** are priced separately at 60–91% off on-demand and are **never** eligible for CUDs or SUDs.

---

## 2. Resource-Based Committed Use Discounts (CUDs)

**Resource-Based CUDs** commit to a fixed quantity of Compute Engine **vCPUs, RAM (GB), GPUs, or Local SSDs** for a **1-year** or **3-year** term within a specific **region** and **machine family** (e.g., `100 vCPUs` and `400 GB RAM` of `N2` in `us-central1`).

### Key Mechanics & Discount Rates
* **General-Purpose & Compute-Optimized (N1, N2, N2D, E2, C2, C2D, C3, C3D, C4, T2D, N4)**: **~37% off** (1-year) and **~55% off** (3-year).
* **Memory-Optimized (M1, M2, M3, X4)**: Up to **~37%–45% off** (1-year) and up to **70% off** (3-year).
* **GPUs & Local SSDs**: Eligible for Resource-Based CUDs, **but you MUST attach a matching zonal Capacity Reservation** to the commitment for the duration of the term.
* **Billing Account Discount Sharing (Critical Setting!)**:
  * By default, if you purchase a Resource-Based CUD inside Project A, it only applies to Project A.
  * When you enable **Discount Sharing** at the Cloud Billing Account level (*Billing → Commitments → Settings*), any unused commitment hours automatically float across **all projects** linked to that Billing Account running the same machine family in the same region!
* **Important Limitations**: Resource-Based CUDs are **non-cancelable** and **non-refundable**. If an engineering team migrates from `N2` to `C3` or moves from `us-central1` to `us-east4` mid-term, the old Resource-Based CUD becomes stranded waste (you keep paying for it every hour whether you use it or not).

---

## 3. Spend-Based (Flexible) Committed Use Discounts

**Spend-Based CUDs** commit to a consistent **hourly dollar spend** (e.g., `$25/hour` of eligible on-demand spend equivalent) for **1 year** or **3 years**, trading slightly lower discount percentages for dramatic architectural flexibility.

### Compute Flexible CUDs (The FinOps Workhorse)
* **Discount**: **28% off** (1-year) or **46% off** (3-year).
* **Scope**: Applies automatically across **ALL GCP regions**, **ALL eligible Compute Engine machine families** (E2, N1, N2, N2D, C2, C2D, C3, C3D, C4, N4, T2D, T2A), **GKE Standard & Autopilot**, **Cloud Run**, and **Compute Engine on Sole-Tenant Nodes**!
* **Why Architects Love Flexible CUDs**: Engineering teams remain completely free to modernize from `N2` VMs → `C4` VMs → **GKE Autopilot** → **Cloud Run** or shift workloads from US to EU regions without ever stranding a dollar of commitment.

### Service-Specific Spend-Based CUDs
Google Cloud also offers dedicated Spend-Based CUDs across major managed data and PaaS services:
* **Cloud SQL** (PostgreSQL, MySQL, SQL Server): **25% off** (1-yr) / **52% off** (3-yr) across regions & engines.
* **AlloyDB for PostgreSQL**: **25% off** (1-yr) / **52% off** (3-yr).
* **Cloud Spanner**: **20% off** (1-yr) / **40% off** (3-yr) compute capacity.
* **BigQuery Editions (Enterprise / Enterprise Plus)**: **20% off** (1-yr) / **40% off** (3-yr) slot commitments.
* **Memorystore (Redis / Valkey / Memcached)** & **Cloud Run** (standalone or via Compute Flexible CUDs).

---

## 4. Sustained Use Discounts (SUDs)

**Sustained Use Discounts** are automatic, zero-commitment monthly volume discounts applied when you run eligible Compute Engine VMs for more than **25% of a billing month** (~182.5 hours in a 730-hour month).

### Incremental Tiered Discount Math (N1 Example — Max 30% Effective Discount)

| Usage Portion of Billing Month | Incremental Rate Paid | Effective Cumulative Discount at End of Tier |
| :--- | :--- | :--- |
| 0% – 25% of month | 100% of On-Demand | 0% |
| 25% – 50% of month | 80% of On-Demand | 10% |
| 50% – 75% of month | 60% of On-Demand | 20% |
| 75% – 100% of month | 40% of On-Demand | **30%** (20% max for N2, N2D, C2, C2D) |

### CRITICAL Production & Certification Trap: SUD Machine Family Exclusions
Many engineers mistakenly assume *all* GCP VMs receive SUDs. In reality:
* **SUD-Eligible Families**: **N1, M1, M2** (up to 30% off) and **N2, N2D, C2, C2D** (up to 20% off).
* **NO SUDs (0% SUD)**: **E2, T2D, T2A, C3, C3D, C4, N4, G2, A2, A3, H3** do **NOT** receive Sustained Use Discounts! Their list pricing is already discounted relative to N1/N2, meaning running E2/C3/C4 24/7 on-demand without a CUD leaves 28–55% savings on the table.

---

## 5. Spot VMs & Custom Machine Types

### Spot VMs (Successor to Preemptible VMs)
* **Savings**: **60% to 91% off** on-demand prices for spare GCP compute capacity.
* **Key Upgrade Over Legacy Preemptible VMs**: **No 24-hour hard termination cap!** Spot VMs run indefinitely until Google needs to reclaim capacity in that zone.
* **Dynamic Pricing**: Prices adjust slowly (at most once every 30 days) while staying 60–91% cheaper than on-demand.
* **Preemption Lifecycle**: Google sends a **30-second ACPI G2 Soft Off** signal before termination. Configure a **shutdown script** (or Kubernetes `terminationGracePeriodSeconds: 25` + `preStop` hook) to flush logs, drain HTTP requests, and checkpoint batch jobs.
* **Ideal Workloads**: Stateless GKE worker node pools (paired with a small on-demand/CUD baseline pool via Node Affinity/Taints), CI/CD build runners, Dataproc/Spark worker nodes, ML training with checkpointing, media transcoding.

### Custom Machine Types & Extended Memory
Standard machine shapes lock you into rigid ratios (e.g., `n2-standard` is `1 vCPU : 4 GB RAM`). If an application needs `6 vCPUs` and `40 GB RAM`:
* Standard shape choice (`n2-highmem-8`): `8 vCPUs / 64 GB RAM` → **33% vCPU waste & 37.5% RAM waste!**
* Custom shape (`n2-custom-6-40960`): Exact `6 vCPUs / 40 GB RAM` (even with the small ~5% custom-shape surcharge, total cost drops by **~28%** immediately).
* **Extended Memory**: Allows exceeding the standard per-vCPU RAM ceiling (e.g., >8 GB/vCPU on N2) for an extended memory surcharge — cheaper than paying for idle vCPUs solely to get more RAM.

---

## 6. Master Discount Comparison & Breakeven Math

| Mechanism | Max Savings | Commitment Term | Lock-in Scope | Best Workload Fit |
| :--- | :--- | :--- | :--- | :--- |
| **Resource-Based CUD** | 37% (1-yr) / 55–70% (3-yr) | 1 or 3 years | Region + Machine Family | Predictable 24/7 steady-state core compute (e.g., long-lived DBs, static N2/C3 clusters) |
| **Compute Flexible CUD** | 28% (1-yr) / 46% (3-yr) | 1 or 3 years | None (All Regions + GCE/GKE/Cloud Run) | Dynamic orgs modernizing VM families, migrating to GKE Autopilot or Cloud Run |
| **Sustained Use (SUD)** | 20%–30% | None (Automatic) | N1/N2/N2D/C2/M1/M2 only | Uncommitted legacy/burst workloads running >25% of the month |
| **Spot VMs** | 60%–91% | None | Preemptible (30s notice) | Fault-tolerant batch, CI/CD, stateless GKE scale-out pools, ML checkpointing |
| **Custom Machine Types** | 15%–40% via right-sizing | None | Per VM shape | Apps with non-standard CPU:RAM ratios (e.g., Java caches, telemetry collectors) |

### Breakeven Utilization Math (Must Know for FinOps & Interviews!)
How long must a workload run (or what minimum utilization percentage is required) before a CUD saves money compared to on-demand?

$$\text{Breakeven Ratio} = 1 - \text{Discount Rate}$$

* **1-Year Resource-Based CUD (37% off)**: `1 - 0.37 = 0.63` → Breaks even at **63% utilization** (or **7.56 months** of a 12-month term).
* **3-Year Resource-Based CUD (55% off)**: `1 - 0.55 = 0.45` → Breaks even at **45% utilization** (or **16.2 months** of a 36-month term).
* **1-Year Compute Flexible CUD (28% off)**: `1 - 0.28 = 0.72` → Breaks even at **72% utilization** (or **8.64 months**).
* **3-Year Compute Flexible CUD (46% off)**: `1 - 0.46 = 0.54` → Breaks even at **54% utilization** (or **19.4 months**).

> **Portfolio Strategy ("Layered Barbell")**: Cover the rock-solid **50–60% baseline** of stable regional families with **Resource-Based CUDs** (max 55% savings), layer **20–30% dynamic workload floor** with **Compute Flexible CUDs** (zero migration risk), and absorb the spiky top **10–20%** with **Spot VMs** and On-Demand autoscaling!

---

## 7. CUD Utilization vs. Coverage & CLI / Terraform Operations

In **GCP FinOps Hub** and the **CUD Analysis Report** (*Console → Billing → Commitments*), track two complementary KPIs:
* **CUD Utilization** (`Consumed CUD / Purchased CUD`): Target **≥ 98%**. Anything under 95% means you are paying for idle stranded commitments.
* **CUD Coverage** (`CUD-Covered Usage / Total Eligible Usage`): Target **70–85%** for mature enterprises (targeting 100% creates waste during traffic valleys or weekend scale-downs).

### CLI: Creating Resource-Based Commitments & Spot VMs

```bash
# 1. Purchase a 1-year Resource-Based CUD for 64 N2 vCPUs & 256 GB RAM in us-central1
gcloud compute commitments create prod-n2-baseline-2026 \
  --region=us-central1 \
  --plan=12-month \
  --type=general-purpose-n2 \
  --resources=vcpu=64,memory=256GB

# 2. List active commitments in a region
gcloud compute commitments list --filter="region:us-central1"

# 3. Create a Spot VM with a Custom Machine Type (6 vCPU / 40 GB RAM)
gcloud compute instances create batch-worker-spot-01 \
  --zone=us-central1-a \
  --machine-type=n2-custom-6-40960 \
  --provisioning-model=SPOT \
  --instance-termination-action=STOP \
  --metadata=shutdown-script='#!/bin/bash
    echo "Preemption notice received; flushing checkpoint..." >> /var/log/spot.log'
```

### Terraform HCL: Regional Resource-Based CUD & GKE Spot Node Pool

```hcl
# Regional Resource-Based Commitment (1-year N2 baseline)
resource "google_compute_region_commitment" "n2_baseline" {
  name        = "prod-n2-baseline-1yr"
  region      = "us-central1"
  plan        = "TWELVE_MONTH"
  type        = "GENERAL_PURPOSE_N2"
  auto_renew  = false

  resources {
    type   = "VCPU"
    amount = "64"
  }

  resources {
    type   = "MEMORY"
    amount = "262144" # 256 GB in MiB
  }
}

# Stateless Spot Node Pool for GKE (60-91% cheaper for burst traffic)
resource "google_container_node_pool" "spot_workers" {
  name       = "spot-stateless-pool"
  location   = "us-central1"
  cluster    = google_container_cluster.prod.name

  autoscaling {
    min_node_count = 0
    max_node_count = 20
  }

  node_config {
    spot         = true
    machine_type = "c3-standard-8"

    taint {
      key    = "cloud.google.com/gke-spot"
      value  = "true"
      effect = "NO_SCHEDULE"
    }

    labels = {
      workload-tier = "spot-fault-tolerant"
      cost_center   = "cc-4010-payments"
    }
  }
}
```

---

## Key Takeaways

1. **Always Enable Billing Account Discount Sharing** before buying Resource-Based CUDs so commitments pool seamlessly across all linked projects.
2. **Use Flexible CUDs When Architecture Is Evolving**: If teams may migrate VM families (N2 → C3/C4) or adopt GKE Autopilot/Cloud Run within 1–3 years, Flexible CUDs protect you from stranded commitments.
3. **Never Assume SUDs Apply Everywhere**: Modern families (`E2`, `C3`, `C4`, `N4`, `T2D`, `G2`) earn **0% SUD**. Pair them with CUDs or Spot pricing.
4. **Combine Layered Commitments**: Target ~75–85% total CUD coverage (splitting Resource-Based for the stable core and Flexible CUDs for the dynamic layer) and run burst/stateless pools on **Spot VMs**.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Resource Labels and Cost Allocation in BigQuery Billing Export](./02-Resource-Labels-and-Cost-Allocation-in-BigQuery-Billing-Export.md) | [Index](../../../README.md) | [04 - Active Assist and Recommender Cost Optimization →](./04-Active-Assist-and-Recommender-Cost-Optimization.md) |
