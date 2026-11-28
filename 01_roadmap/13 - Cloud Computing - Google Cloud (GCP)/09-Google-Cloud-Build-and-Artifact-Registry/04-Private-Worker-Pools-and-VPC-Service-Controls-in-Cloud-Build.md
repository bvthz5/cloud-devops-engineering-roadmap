# Private Worker Pools and VPC Service Controls in Cloud Build

> **Module**: Google Cloud Build & Artifact Registry  
> **Level**: Production & Deep-Dive  

---

## Executive Summary

By default, Cloud Build executes builds on Google's **Default Pool**, where ephemeral workers run in a public Google-managed environment with public external IP addresses and **zero network visibility** into private VPC resources. Regulated enterprises, financial institutions, and security-conscious platform teams cannot expose private GKE control planes, internal GitLab/Bitbucket servers, self-hosted Nexus/Artifactory mirrors, or private Cloud SQL integration-test databases to the public internet.

**Cloud Build Private Worker Pools** solve this by provisioning dedicated, customizable worker VMs inside a Google-managed tenant project peered to your VPC network via **Private Service Access (`servicenetworking.googleapis.com`)**, with optional complete public internet egress blocking (`NO_PUBLIC_EGRESS`) and seamless compliance with **VPC Service Controls (VPC-SC)** perimeters.

---

## Default Pool vs. Private Worker Pools

| Capability | Default Worker Pool | Private Worker Pool |
| :--- | :--- | :--- |
| **Network Isolation** | Public Google-managed network with external IPs | Dedicated tenant project peered to your VPC via Private Service Access |
| **Access to Private VPC Resources** | None (public internet endpoints only) | Native RFC 1918 reachability to GCE VMs, Internal Load Balancers (ILBs), PSC endpoints |
| **Public Internet Egress Control** | Always has public external IP | Configurable: `NO_PUBLIC_EGRESS` (no external IP) or `PUBLIC_EGRESS` |
| **Machine Types** | Fixed subset (`e2-medium`, `E2_HIGHCPU_8/32`, `N1_HIGHCPU_8/32`) | Broad custom GCE machine types (`e2-standard-8`, `e2-highmem-16`, `n1-highcpu-32`, etc.) |
| **Disk Size (`diskSizeGb`)** | Fixed 100 GB (default pool limit 2,000 GB on select options) | Customizable up to **4,000 GB** (for massive monorepos, Android/AOSP, ML containers) |
| **VPC Service Controls (VPC-SC)** | Incompatible for private perimeter access | **Fully supported** inside a VPC-SC Service Perimeter |
| **Concurrency & Quotas** | Shared regional concurrency limits | Dedicated pool concurrency up to 100+ concurrent workers (configurable) |
| **Pricing** | 2,500 free build-minutes/mo (`e2-medium`) | Paid per build-minute based on selected machine type + disk (no idle VM charges!) |

> **Important Architecture Clarification**: Private Worker Pools are **still serverless**—you are NOT billed for idle workers sitting around waiting for commits. Google maintains warm pools in the tenant project and bills you solely for build execution minutes.

---

## Private Service Access & The Transitive Peering Architecture

Understanding VPC peering mechanics is the single most critical architectural detail when designing Private Worker Pools.

```
+-----------------------------------------------------------------------------------------+
|          PRIVATE WORKER POOL + VPC-SC + TRANSITIVE PEERING SOLUTION ARCHITECTURE        |
+-----------------------------------------------------------------------------------------+
|                                                                                         |
|  [Google-Managed Cloud Build Tenant Project]                                            |
|   +------------------------------------------+                                          |
|   | Private Pool Workers (e.g. 10.240.0.0/24)|                                          |
|   | egressOption: NO_PUBLIC_EGRESS           |                                          |
|   | Machine: e2-standard-8 | Disk: 500 GB    |                                          |
|   +--------------------+---------------------+                                          |
|                        |                                                                |
|                        |  VPC Peering #1 (Private Service Access:                       |
|                        |  servicenetworking.googleapis.com, min /24 allocation)         |
|                        v                                                                |
|  +-----------------------------------------------------------------------------------+  |
|  | CUSTOMER VPC NETWORK (inside VPC-SC Perimeter)                                    |  |
|  |                                                                                   |  |
|  |  DIRECTLY REACHABLE (1 Hop):                 NOT DIRECTLY REACHABLE (2 Peering    |  |
|  |   - Internal LB / Envoy Proxy VM  --------->  Hops = Blocked by Non-Transitivity):|  |
|  |   - Private Service Connect (PSC) --------->   * Private GKE Control Plane        |  |
|  |   - GCE self-hosted GitLab / Nexus             * Cloud SQL Private IP             |  |
|  |   - Cloud Router (HA VPN / Interconnect)       * Another Peered Spoke VPC         |  |
|  |     (requires custom route export +                                               |  |
|  |      on-prem BGP advertisement for 10.240.0.0/24!)                                |  |
|  +-----------------------------------------------------------------------------------+  |
|                        |                                                                |
|                        | Private Google Access / restricted.googleapis.com              |
|                        v                                                                |
|  +-----------------------------------------------------------------------------------+  |
|  | VPC-SC PROTECTED APIs: Cloud Build | Artifact Registry | GCS | Secret Manager     |  |
|  +-----------------------------------------------------------------------------------+  |
+-----------------------------------------------------------------------------------------+
```

### The Transitive Peering Caveat (And How to Solve It)
Google Cloud VPC Network Peering is **strictly non-transitive**: if Network A (Cloud Build Private Pool tenant VPC) is peered with Network B (your Customer VPC), and Network B is peered with Network C (a **Private GKE Control Plane** tenant VPC or **Cloud SQL Private IP** tenant VPC), Network A **cannot** directly route packets to Network C.

#### Production Patterns to Reach Non-Transitive Targets
1. **Reaching a Private GKE Control Plane**:
   - **Option A — Private Service Connect / GKE Control Plane DNS Endpoint**: Modern GKE clusters (v1.29+) support DNS-based control plane endpoints with IAM authorization, eliminating VPC peering restrictions entirely.
   - **Option B — Lightweight Proxy VM / Internal Load Balancer in Customer VPC**: Deploy a tiny MIG or Envoy/Tinyproxy/SOCKS5 proxy VM inside your Customer VPC with an internal IP in the GKE `masterAuthorizedNetworksConfig`. Cloud Build steps set `HTTPS_PROXY=http://10.10.2.5:8888` when running `kubectl` or `helm`—turning a 2-hop peering path into two valid 1-hop connections!
   - **Option C — Offload Deployment to Cloud Deploy**: Have Cloud Build only build, test, and push images to Artifact Registry, then hand off deployment to **Cloud Deploy** (which can use its own execution environment or delegate to an in-cluster **ArgoCD / Config Sync** pull agent).
2. **Reaching Private Cloud SQL During Integration Tests**:
   - Deploy **Cloud SQL Auth Proxy** behind an Internal Passthrough Network Load Balancer in your Customer VPC, or enable **Private Service Connect (PSC)** on the Cloud SQL instance and create a PSC forwarding rule (an RFC 1918 IP inside your Customer VPC, directly 1-hop reachable by Private Pool workers!).
3. **Reaching On-Premises GitLab / Bitbucket / Nexus over HA VPN or Cloud Interconnect**:
   - Enable `export_custom_routes = true` on your Customer VPC side of the `servicenetworking-googleapis-com` peering (`gcloud compute networks peerings update servicenetworking-googleapis-com --export-custom-routes`).
   - Advertise the Private Pool's allocated CIDR range (e.g., `10.240.0.0/24`) as a **Custom Advertised Route** on your Cloud Router BGP session so your on-premises firewall knows how to route return traffic back to the Cloud Build tenant VPC.
4. **Outbound Internet Access with `NO_PUBLIC_EGRESS`**:
   - Note that **Cloud NAT in your Customer VPC does NOT NAT traffic originating from a peered VPC** (Cloud Build tenant project). If you disable public egress (`NO_PUBLIC_EGRESS`) on a Private Pool, workers have zero direct internet access—to fetch external dependencies you must either route through **Artifact Registry Remote Repositories** (recommended!) or an explicit HTTP forward proxy VM inside your Customer VPC that traverses Cloud NAT.

---

## VPC Service Controls (VPC-SC) Perimeter Integration

In high-security environments (PCI-DSS, HIPAA, FedRAMP), **VPC Service Controls** creates an identity-and-network perimeter around sensitive GCP APIs to block data exfiltration (for example, preventing a compromised credential from pulling proprietary images from Artifact Registry into an attacker's personal GCP project).

### Required Services Inside the Perimeter
To run a completely perimeter-sealed CI/CD workflow, include all of these restricted services in your VPC-SC Service Perimeter:
- `cloudbuild.googleapis.com`
- `artifactregistry.googleapis.com`
- `storage.googleapis.com` (for GCS source staging buckets and regional build logs buckets)
- `secretmanager.googleapis.com` (for build secrets and 2nd Gen Git connection tokens)
- `cloudkms.googleapis.com` (if using CMEK or Binary Authorization signing keys)
- `containeranalysis.googleapis.com` (for vulnerability scanning & attestations)

### Mandatory VPC-SC Requirements for Cloud Build
1. **Must Use Regional Private Pools with `NO_PUBLIC_EGRESS`**: Default pools cannot operate inside strict VPC-SC perimeters because they live outside your VPC perimeter boundary.
2. **User-Owned Regional Logs Bucket**: Configure `options.defaultLogsBucketBehavior: REGIONAL_USER_OWNED_BUCKET` (or `logging: CLOUD_LOGGING_ONLY`) so logs are never written to Google's default global bucket outside the perimeter.
3. **Ingress / Egress Rules**: If builds are triggered by external GitHub.com webhooks or accessed from corporate developer laptops, define strict **VPC-SC Ingress Rules** scoped to specific identities/Access Levels (device trust via Chrome Enterprise / BeyondCorp) and specific source projects, rather than opening broad exceptions.
4. **Private DNS for `restricted.googleapis.com` (`199.36.153.4/30`)**: Configure a Cloud DNS private zone for `*.googleapis.com` and `*.pkg.dev` resolving to the `restricted.googleapis.com` VIPs so Private Pool traffic to Artifact Registry and Secret Manager stays exclusively on Google's private backbone and is validated by VPC-SC.

---

## Sizing Machine Types, Disks & IP Allocation Math

- **Minimum Peered IP Allocation**: Cloud Build Private Service Access requires at least a **`/24` IP block** (256 IPs). Each concurrent worker VM consumes an IP address from the pool's sub-allocation; if you run high-concurrency monorepo builds (e.g., 100+ concurrent workers) or share the `servicenetworking` allocation with Cloud SQL and Memorystore, reserve a `/20` or `/21` overall block and assign a `/24` specifically via `peeredNetworkIpRange: "/24"` to your worker pool.
- **Custom Machine Types**: Unlike default pools (which force `highcpu` 1:1 CPU-to-RAM ratios), Private Pools allow `e2-standard-*` (4 GB RAM per vCPU) or `e2-highmem-*` (8 GB RAM per vCPU)—essential for JVM/Gradle, Webpack/Next.js, and Rust linkers that OOM on 8 GB `E2_HIGHCPU_8` default workers.
- **Disk Size**: Specify `diskSizeGb` from `100` up to **`4000` GB** when building multi-GB ML/CUDA containers or compiling Android/C++ codebases.

---

## Hands-On Configuration: Console, CLI & Terraform

### Google Cloud Console Steps
1. Ensure the **Service Networking API** (`servicenetworking.googleapis.com`) and **Cloud Build API** (`cloudbuild.googleapis.com`) are enabled.
2. Navigate to **VPC Network → VPC networks → [Your Network] → Private service connection → Allocated IP ranges for services**, allocate an internal range (minimum `/24`), and establish the private connection to Google services.
3. Navigate to **Cloud Build → Settings → Worker pools → Create**, select your **Region** (`us-central1`), pick **Machine type** (`e2-standard-8`) and **Disk size** (`500 GB`), select your peered **VPC network**, check **Disable external IP addresses (`NO_PUBLIC_EGRESS`)**, and create the pool.
4. Reference the pool in your `cloudbuild.yaml` under `options.pool.name`.

### `gcloud` CLI Setup & Usage
```bash
# 1. Allocate a /24 internal IP range for Private Service Access
gcloud compute addresses create psa-cloudbuild-range \
  --global \
  --purpose=VPC_PEERING \
  --addresses=10.240.0.0 \
  --prefix-length=24 \
  --network=vpc-platform-cicd

# 2. Establish Private Service Access peering with servicenetworking.googleapis.com
gcloud services vpc-peerings connect \
  --service=servicenetworking.googleapis.com \
  --ranges=psa-cloudbuild-range \
  --network=vpc-platform-cicd

# 3. Export custom routes (required ONLY if Private Pool must reach on-prem VPN/Interconnect)
gcloud compute networks peerings update servicenetworking-googleapis-com \
  --network=vpc-platform-cicd \
  --export-custom-routes \
  --import-custom-routes

# 4. Create Private Worker Pool YAML configuration
cat <<EOF > workerpool-config.yaml
privatePoolV1Config:
  workerConfig:
    machineType: 'e2-standard-8'
    diskSizeGb: 500
  networkConfig:
    peeredNetwork: 'projects/${PROJECT_ID}/global/networks/vpc-platform-cicd'
    peeredNetworkIpRange: '/24'
    egressOption: 'NO_PUBLIC_EGRESS'
EOF

# 5. Provision the Private Worker Pool in us-central1
gcloud builds worker-pools create cb-pool-secure-uscentral1 \
  --region=us-central1 \
  --config-from-file=workerpool-config.yaml

# 6. Target the Private Pool inside cloudbuild.yaml
# options:
#   pool:
#     name: 'projects/PROJECT_ID/locations/us-central1/workerPools/cb-pool-secure-uscentral1'
#   logging: 'CLOUD_LOGGING_ONLY'
```

### Terraform Infrastructure as Code (`google_cloudbuild_worker_pool` + PSA)
```hcl
data "google_compute_network" "cicd_net" {
  project = var.host_project_id
  name    = var.vpc_network_name
}

# Allocate /24 IP range for Cloud Build Private Service Access
resource "google_compute_global_address" "cb_psa_range" {
  project       = var.host_project_id
  name          = "psa-cloudbuild-uscentral1-range"
  purpose       = "VPC_PEERING"
  address_type  = "INTERNAL"
  address       = "10.240.0.0"
  prefix_length = 24
  network       = data.google_compute_network.cicd_net.id
}

# Create Private Service Access peering connection
resource "google_service_networking_connection" "psa_connection" {
  network                 = data.google_compute_network.cicd_net.id
  service                 = "servicenetworking.googleapis.com"
  reserved_peering_ranges = [google_compute_global_address.cb_psa_range.name]
}

# Export custom routes over peering for on-prem GitLab / Artifactory access via HA VPN
resource "google_compute_network_peering_routes_config" "psa_routes" {
  project              = var.host_project_id
  peering              = google_service_networking_connection.psa_connection.peering
  network              = data.google_compute_network.cicd_net.name
  import_custom_routes = true
  export_custom_routes = true
}

# Provision the Cloud Build Private Worker Pool (NO_PUBLIC_EGRESS)
resource "google_cloudbuild_worker_pool" "secure_pool" {
  project  = var.build_project_id
  name     = "cb-pool-secure-uscentral1"
  location = "us-central1"

  worker_config {
    machine_type = "e2-standard-8"
    disk_size_gb = 500
  }

  network_config {
    peered_network          = data.google_compute_network.cicd_net.id
    peered_network_ip_range = "/24"
    egress_option           = "NO_PUBLIC_EGRESS"
  }

  depends_on = [google_service_networking_connection.psa_connection]
}
```

---

## Production Best Practices

- **Use `NO_PUBLIC_EGRESS` + Artifact Registry Remote Repos**: Disabling public external IPs eliminates accidental data exfiltration from compromised npm/PyPI build scripts, while Artifact Registry Remote Repositories safely satisfy open-source dependency downloads inside Google's private network.
- **Assign Separate VPC-SC Perimeters (or Explicit Egress Rules) for Non-Prod vs. Prod**: Never share a single Private Pool or Artifact Registry between untrusted PR builds and production deployment pipelines inside a single VPC-SC perimeter.
- **Avoid Overlapping RFC 1918 CIDRs**: Coordinate your Private Service Access `/24` allocation with your central IPAM team so it never conflicts with on-premises data center subnets or GKE Pod/Service secondary CIDR ranges.
- **Restrict Who Can Target the Private Pool**: Lock down `roles/cloudbuild.workerPoolUser` so only authorized CI service accounts and platform triggers can schedule builds on your private network-connected pool.
- **Use Organization Policy `constraints/cloudbuild.allowedWorkerPools`**: Enforce at the GCP Folder or Project level that **all** builds in regulated environments MUST run exclusively on your approved Private Worker Pool—blocking developers from bypassing VPC-SC via the Default Pool.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - Artifact Registry Docker Helm Maven npm Package Management](./03-Artifact-Registry-Docker-Helm-Maven-npm-Package-Management.md) | [Index](../../../README.md) | [05 - Binary Authorization Supply Chain Security and Attestations →](./05-Binary-Authorization-Supply-Chain-Security-and-Attestations.md) |
