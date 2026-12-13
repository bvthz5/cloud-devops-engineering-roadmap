# Web Servers, Messaging & Build Tools Scenarios: Security & Disaster Recovery Scenarios

> **Interview Focus:** Real-world incident response, root-cause analysis (RCA), diagnostic toolchains, and articulate candidate verbal pitches.

---

## 📌 Scenario 7: ELK Stack (Elasticsearch, Logstash & Kibana) JVM Heap OOM, Red Cluster Status & Unassigned Shards During Log Burst

### 🚨 The Production Scenario
During a production microservices outage that generates 10× normal error log volume, Kibana stops loading dashboards (`503 Service Unavailable`), Logstash backpressures and drops events, and Elasticsearch reports `status: red` with 38 `UNASSIGNED` primary shards after two data nodes crash with `java.lang.OutOfMemoryError: Java heap space`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Several compounding ELK storage and JVM weaknesses surface under high-cardinality log bursts:
1. **JVM Heap Sizing & Fielddata / Mapping Explosion:** Heap was either set above 32 GB (breaking Compressed OOPs pointer compression and causing multi-second Stop-The-World GC pauses) or undersized against thousands of unbounded dynamic string mappings (`text` + `.keyword` field explosion) and un-bounded aggregations loading `fielddata` into JVM heap.
2. **Shard Oversharding & Disk Watermark Lockout:** Too many tiny daily indices/shards (e.g., > 20 shards per GB of heap) consume huge cluster state and Lucene segment memory overhead. Simultaneously, the log spike pushes disk utilization past `85%` (`flood_stage` `95%`), tripping Elasticsearch's `cluster.routing.allocation.disk.watermark` and locking indices read-only (`read_only_allow_delete`) while preventing replica/primary shard allocation (`UNASSIGNED`).
3. **Recovery / Retry Storm:** Once two data nodes OOM-crash, primary shards go missing (`RED` cluster), while Logstash retries bulk indexing (`429 EsRejectedExecutionException`), amplifying memory pressure on surviving nodes.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Query `/_cluster/health`, `/_cat/nodes?v`, and `/_cat/shards?v&h=index,shard,prirep,state,unassigned.reason` to isolate unassigned primary shards and disk/heap bottlenecks.
- Step 2: Check `/_cluster/allocation/explain` for the exact reason shards refuse to allocate (e.g., `node_left`, `disk_watermark`, `max_retry`).
- Step 3: Temporarily pause Logstash ingestion or drop noisy debug indices, free disk space (delete expired indices or snapshot-and-purge), and clear `read_only_allow_delete` blocks if disk watermarks tripped.
- Step 4: Tune JVM heap (`-Xms` == `-Xmx` at 50% of host RAM, strictly ≤ 30–31 GB to preserve Compressed OOPs), restart crashed data nodes, and trigger `/_cluster/reroute?retry_failed=true` if shards hit `MAX_RETRY`.
- Step 5: Prevent recurrence with Index Lifecycle Management (ILM) rollover (targeting 30–50 GB per shard), strict index templates (`dynamic: false` or bounded mappings), and Logstash persistent queues / DLQ.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect overall cluster health, node heap/disk %, and unassigned shard reasons
curl -s -u elastic:$ES_PASS "https://es-cluster:9200/_cluster/health?pretty"
curl -s -u elastic:$ES_PASS "https://es-cluster:9200/_cat/nodes?v&h=name,heap.percent,ram.percent,disk.used_percent,master,node.role"
curl -s -u elastic:$ES_PASS "https://es-cluster:9200/_cat/shards?v&h=index,shard,prirep,state,unassigned.reason" | grep UNASSIGNED

# 2. Ask Elasticsearch why a specific unassigned shard cannot be allocated
curl -s -u elastic:$ES_PASS -X GET "https://es-cluster:9200/_cluster/allocation/explain?pretty"

# 3. Clear read-only block after freeing disk space below flood_stage watermark (95%)
curl -s -u elastic:$ES_PASS -X PUT "https://es-cluster:9200/_all/_settings" \
  -H 'Content-Type: application/json' \
  -d '{"index.blocks.read_only_allow_delete": null}'

# 4. Retry allocation for shards stuck after hitting max allocation retries
curl -s -u elastic:$ES_PASS -X POST "https://es-cluster:9200/_cluster/reroute?retry_failed=true"
```

```properties
# /etc/elasticsearch/jvm.options.d/heap.options — Optimal heap sizing (50% RAM, <= 31g for Compressed OOPs)
-Xms16g
-Xmx16g
```

### 🔍 Command & Flag Breakdown
- `_cluster/health?pretty`: Returns overall cluster status (`green`/`yellow`/`red`), active nodes, and counts of `unassigned_shards`.
- `_cat/nodes?v&h=...`: Tabulates per-node JVM heap %, RAM %, disk utilization %, and master/data roles (`-v` adds column headers; `h=` selects fields).
- `_cat/shards?v&h=index,shard,prirep,state,unassigned.reason`: Pinpoints whether unassigned shards are primaries (`p`) or replicas (`r`) and prints the failure reason.
- `_cluster/allocation/explain?pretty`: Runs Elasticsearch's allocation decider diagnostic on the first unassigned shard to reveal exact blockers (`disk_watermark`, `node_left`, `max_retry`).
- `PUT /_all/_settings` (`"index.blocks.read_only_allow_delete": null`): Clears the automatic read-only lock triggered when disk usage previously crossed the 95% `flood_stage` watermark.
- `POST /_cluster/reroute?retry_failed=true`: Resets the `max_retry` counter on failed shard allocations so nodes attempt recovery immediately.
- `-Xms16g` / `-Xmx16g`: Sets equal initial and maximum JVM heap sizes at ≤ 31 GB to avoid dynamic heap resizing and preserve 32-bit Compressed OOPs pointers.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "A `RED` Elasticsearch cluster during a log burst typically combines JVM heap OOMs from shard/mapping explosion with disk watermark lockouts. I start by hitting `_cat/nodes`, `_cat/shards`, and `_cluster/allocation/explain` to pinpoint whether unassigned primary shards are blocked by dead nodes, `disk_watermark`, or `max_retry`. To recover, I throttle or pause Logstash ingestion, purge old indices to drop below the 85%/95% disk watermarks, clear `read_only_allow_delete` blocks, ensure `-Xms` and `-Xmx` are locked equally at 50% of RAM (never above 31 GB so Compressed OOPs stay active), bring nodes back, and run `_cluster/reroute?retry_failed=true`. Long-term, I enforce ILM shard sizing (30–50 GB/shard) and explicit index templates to prevent dynamic mapping explosion."

---

## 📌 Scenario 8: Azure DevOps YAML Pipeline Failure on Service Connection Expiry & Self-Hosted Agent Pool Queue Starvation

### 🚨 The Production Scenario
Every production CD pipeline in Azure DevOps starts failing mid-morning with `AADSTS7000222: The provided client secret keys for app '...' are expired` during `AzureCLI@2` deployment steps, while unrelated build pipelines remain stuck in `The agent request is queued and waiting for an agent to become available` for over 45 minutes.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Two distinct operational governance failures hit simultaneously:
1. **Service Principal Client Secret Expiry:** Legacy Azure Resource Manager (ARM) Service Connections use static App Registration client secrets (typically valid for 6–24 months) stored inside Azure DevOps. When the secret expires in Microsoft Entra ID (Azure AD) without automated rotation or Workload Identity Federation (OIDC), every pipeline using that Service Connection fails authentication with `AADSTS7000222`.
2. **Self-Hosted Agent Pool Queue Starvation:** Self-hosted VM/container agents share a single pool without capability isolation (`demands`) or job `timeoutInMinutes`. Several runaway integration-test jobs hung indefinitely (defaulting to or overriding high timeouts), or disk space filled up inside `_work/`, marking agents `Offline` or keeping all concurrency slots occupied indefinitely while high-priority production hotfixes queue behind them.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Confirm the exact failing Service Connection ID and Entra App ID from the pipeline's `AzureCLI@2` / `AzureResourceManagerTemplateDeployment@3` error log (`AADSTS7000222`).
- Step 2: Check Agent Pool status in Azure DevOps (`Project Settings → Agent Pools → Agents / Jobs`) and SSH/exec onto self-hosted agent VMs to inspect agent service logs (`_diag/`), active hung child processes, and disk usage (`df -h`).
- Step 3: Immediately restore deployments by migrating the Service Connection to **Workload Identity Federation (OIDC)** (recommended, zero-secret) or rotating the client secret in Entra ID and updating the Service Connection via Azure DevOps UI / REST API.
- Step 4: Unblock the agent queue by canceling stalled runaway jobs, pruning stale `_work/` build directories, restarting unhealthy agent services (`./svc.sh restart`), and scaling VMSS/AKS ephemeral agents.
- Step 5: Enforce `timeoutInMinutes` on all YAML jobs, separate `prod-deploy` vs. `pr-validation` agent pools (or use `demands` / ephemeral scale-set agents), and eliminate static secrets via Workload Identity Federation.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect Azure Entra App Registration credential expiry dates via Azure CLI
az ad app credential list --id "<APP_CLIENT_ID>" --query "[].{KeyId:keyId, EndDateTime:endDateTime}" -o table

# 2. Check Azure DevOps Service Connections & agent pool queue depth via az devops CLI
az devops service-endpoint list --organization "https://dev.azure.com/myorg" --project "CorePlatform" -o table
az pipelines pool list --organization "https://dev.azure.com/myorg" -o table

# 3. On a self-hosted Linux agent: check disk exhaustion, hung processes, and agent logs
df -h /azp/_work
ps aux --sort=-etime | head -n 20
tail -n 50 /azp/agent/_diag/Agent_*.log

# 4. Reclaim space from stale pipeline workspaces and restart the agent daemon cleanly
find /azp/_work -maxdepth 1 -type d -mtime +3 -exec rm -rf {} +
sudo /azp/agent/svc.sh restart
```

```yaml
# azure-pipelines.yml — Hardened timeout, workspace cleanup, and pool isolation
pool:
  name: 'SelfHosted-Prod-Deploy'
  demands:
    - Agent.OS -equals Linux
    - WorkloadTier -equals deployment

jobs:
  - deployment: DeployProduction
    timeoutInMinutes: 20          # Prevents hung tasks from starving the pool indefinitely
    cancelTimeoutInMinutes: 2
    workspace:
      clean: outputs                # Avoids unbounded _work directory disk bloat
    environment: 'production'
    strategy:
      runOnce:
        deploy:
          steps:
            - task: AzureCLI@2
              inputs:
                azureSubscription: 'prod-oidc-federated-conn' # Workload Identity Federation (no expiring secret)
                scriptType: 'bash'
                scriptLocation: 'inlineScript'
                inlineScript: |
                  az account show
```

### 🔍 Command & Flag Breakdown
- `az ad app credential list --id "<APP_CLIENT_ID>" --query ... -o table`: Lists client secret `keyId` and `endDateTime` values for the Entra ID App Registration to verify secret expiration.
- `az devops service-endpoint list` / `az pipelines pool list`: Enumerates Azure DevOps Service Connections and self-hosted agent pools via the Azure DevOps CLI extension.
- `df -h /azp/_work` / `ps aux --sort=-etime`: Checks agent workspace disk exhaustion (`-h` human-readable) and sorts running processes by longest elapsed runtime (`--sort=-etime`) to catch hung builds.
- `find /azp/_work -maxdepth 1 -type d -mtime +3 -exec rm -rf {} +`: Purges top-level build directories older than 3 days (`-mtime +3`) to restore disk headroom without deleting active builds.
- `sudo /azp/agent/svc.sh restart`: Restarts the systemd/launchd self-hosted Azure Pipelines agent service cleanly.
- `demands` / `timeoutInMinutes: 20` / `workspace: clean: outputs`: Routes jobs to dedicated deployment agents, prevents indefinite slot starvation, and keeps `_work` directories bounded while `azureSubscription` uses secretless OIDC.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "`AADSTS7000222` means the Entra ID App Registration secret backing the Azure DevOps Service Connection has expired, while agent queue starvation happens when hung jobs or full `_work` disks take self-hosted agents offline or exhaust concurrency slots. First, I check `az ad app credential list` to confirm the expired key and migrate the Service Connection to Workload Identity Federation (OIDC) so we eliminate expiring client secrets entirely—or rotate the secret as an immediate hotfix. In parallel, I inspect the Agent Pool queue and the host's `_diag` logs and `df -h`, cancel hung runs, purge old `_work` directories, and enforce strict `timeoutInMinutes` and isolated deployment pools in YAML."

---

## 📌 Scenario 9: HashiCorp Packer Cloud Image Build Failing on `apt` Lock Contention & `cloud-init` Race Condition

### 🚨 The Production Scenario
An automated HashiCorp Packer pipeline building hardened Ubuntu golden AMIs in AWS fails intermittently (~40% of runs) during the `shell` provisioner step with `E: Could not get lock /var/lib/dpkg/lock-frontend. It is held by process 1423 (unattended-upgr)` and occasionally produces images that fail to initialize SSH keys or user-data when launched in production.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Two classic cloud-image boot race conditions occur during Packer provisioning:
1. **`apt` / `dpkg` Lock Contention:** As soon as the temporary builder VM boots from the base Ubuntu AMI, `systemd` launches `apt-daily.service` and `unattended-upgrades.service` in the background. Because Packer connects via SSH the instant port 22 opens, its `shell` provisioner runs `apt-get update && apt-get install` concurrently with `unattended-upgrades`, colliding on `/var/lib/dpkg/lock-frontend`.
2. **`cloud-init` Race Condition & Dirty Machine State:** Packer starts provisioning *before* `cloud-init` finishes configuring repositories, network interfaces, and SSH host keys (`cloud-init status --wait` was omitted). Worse, if Packer does not run `cloud-init clean --logs --machine-id` (or zero `/etc/machine-id`) at the end of the build, cloned AMIs retain the builder instance's `cloud-init` semaphore files (`/var/lib/cloud/instances/`) and `machine-id`, causing newly launched production instances to skip first-boot `user-data` execution or collide on DHCP/monitoring IDs.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Reproduce with `PACKER_LOG=1` or inspect the failing provisioner output to verify `lock-frontend` holder PID (`unattended-upgr` / `apt.systemd.daily`) and `cloud-init` boot timing.
- Step 2: Add an explicit barrier at the very start of the Packer `shell` provisioner: `cloud-init status --wait` followed by polling/waiting for `apt-daily` systemd units and `flock`/`fuser` locks to release.
- Step 3: Export `DEBIAN_FRONTEND=noninteractive` and use `-o DPkg::Lock::Timeout=120` in `apt-get` commands so `apt` natively waits for locks instead of failing immediately.
- Step 4: Add a final cleanup/sysprep provisioner step running `sudo cloud-init clean --logs --seed` and truncating `/etc/machine-id` before Packer snapshots the AMI.
- Step 5: Launch a test instance from the resulting AMI with custom `user-data` and verify `cloud-init status` completes cleanly and SSH keys/scripts execute on first boot.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Run Packer with verbose debug logging to inspect SSH readiness and provisioner failure timing
PACKER_LOG=1 packer build -var-file=prod.pkrvars.hcl ubuntu-hardened.pkr.hcl

# 2. Check which systemd service or PID holds dpkg/apt locks on a running builder instance
sudo fuser -v /var/lib/dpkg/lock-frontend /var/lib/apt/lists/lock
systemctl status apt-daily.service unattended-upgrades.service
```

```hcl
# ubuntu-hardened.pkr.hcl — Race-free provisioning and sysprep cleanup
build {
  sources = ["source.amazon-ebs.ubuntu"]

  provisioner "shell" {
    environment_vars = [
      "DEBIAN_FRONTEND=noninteractive"
    ]
    inline = [
      # 1. Block until cloud-init finishes initial network/repo setup
      "sudo cloud-init status --wait || true",

      # 2. Wait for background apt-daily/unattended-upgrades locks to clear safely
      "while sudo fuser /var/lib/dpkg/lock-frontend >/dev/null 2>&1; do echo 'Waiting for dpkg lock...'; sleep 5; done",

      # 3. Install packages with native DPkg lock timeout fallback
      "sudo apt-get -o DPkg::Lock::Timeout=120 update",
      "sudo apt-get -o DPkg::Lock::Timeout=120 install -y nginx jq fail2ban",

      # 4. Sysprep: wipe cloud-init state and machine-id so launched clones run first-boot user-data
      "sudo cloud-init clean --logs --seed",
      "sudo truncate -s 0 /etc/machine-id",
      "sudo rm -f /var/lib/dbus/machine-id"
    ]
  }
}
```

### 🔍 Command & Flag Breakdown
- `PACKER_LOG=1 packer build -var-file=...`: Enables verbose Packer debug logging (`1`) to trace SSH handshake timing and provisioner stdout/stderr.
- `sudo fuser -v /var/lib/dpkg/lock-frontend ...`: Identifies the exact PID (`-v` verbose) holding the `dpkg` or `apt` lock file.
- `DEBIAN_FRONTEND=noninteractive`: Suppresses interactive `debconf` prompts (timezone, service restarts) that hang automated Packer shell provisioners.
- `cloud-init status --wait`: Blocks provisioning until initial boot configuration, apt mirrors, and network setup complete.
- `-o DPkg::Lock::Timeout=120`: Instructs `apt-get` to wait up to 120 seconds for `dpkg` locks to clear instead of failing immediately.
- `cloud-init clean --logs --seed` / `truncate -s 0 /etc/machine-id`: Removes per-instance cloud-init semaphores, seed data, and machine UUIDs so cloned VMs run first-boot `user-data` cleanly.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "Packer connects the moment SSH comes up, which races directly against `cloud-init` finalizing repositories and `unattended-upgrades` grabbing `/var/lib/dpkg/lock-frontend`. And if you don't clean `cloud-init` state before snapshotting, production VMs launched from that AMI think they have already booted once and silently skip `user-data`. I fix this deterministically in the HCL provisioner by running `cloud-init status --wait` first, passing `-o DPkg::Lock::Timeout=120` with `DEBIAN_FRONTEND=noninteractive` (or polling `fuser` on the lock file), and ending the build with `cloud-init clean --logs --seed` and truncating `/etc/machine-id` so every spawned instance initializes cleanly."
