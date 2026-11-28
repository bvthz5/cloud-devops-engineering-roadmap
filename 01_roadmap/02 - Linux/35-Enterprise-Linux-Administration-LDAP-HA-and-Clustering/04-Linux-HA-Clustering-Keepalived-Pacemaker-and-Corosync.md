# 04 — Linux HA Clustering: Keepalived, Pacemaker, and Corosync

Linux provides two flagship High Availability clustering stacks, each designed for a distinct operational tier:

* **Keepalived (VRRP)**: Lightweight, fast Layer-3/4 Virtual IP (VIP) failover—ideal for redundant **Load Balancers (HAProxy, Nginx), NAT gateways, and reverse proxies**.
* **Pacemaker + Corosync**: Full-featured, quorum-aware cluster resource manager with STONITH fencing—mandatory for **stateful clustered services (NFS servers, shared filesystems, DRBD block devices, databases, SAP, Samba)**.

---

## 1. Keepalived & The VRRP Protocol

**Keepalived** implements **VRRP (Virtual Router Redundancy Protocol, RFC 5798)** using **IP Protocol 112** (neither TCP nor UDP). One node acts as `MASTER` and sends periodic VRRP advertisements (default every `1` second) to `BACKUP` nodes. If `BACKUP` stops receiving advertisements for `3 × advert_int + skew` (~3.6 seconds), it promotes itself to `MASTER`, attaches the VIP, and broadcasts Gratuitous ARP.

```text
                           VIP: 10.10.20.100/24
                       (Floats to Active MASTER)
                              /          \
                             v            \
        +--------------------------+       +--------------------------+
        |  lb-01 (10.10.20.11)     |       |  lb-02 (10.10.20.12)     |
        |  State: MASTER (Prio 110)|       |  State: BACKUP (Prio 100)|
        |  [Keepalived] <-> [HAProxy] ===> |  [Keepalived] <-> [HAProxy]
        +--------------------------+ VRRP  +--------------------------+
             |          |          (Proto 112)        |          |
             v          v                             v          v
       [ App-01 ]  [ App-02 ]                   [ App-01 ]  [ App-02 ]
```

### Critical Kernel Requirement: `ip_nonlocal_bind`
Before HAProxy or Nginx can bind to the VIP (`10.10.20.100:443`) on the **BACKUP** node (which does not currently hold the VIP on its NIC), you must enable non-local IP binding on **both nodes**:

```bash
cat <<'EOF' | sudo tee /etc/sysctl.d/99-keepalived.conf
net.ipv4.ip_nonlocal_bind = 1
EOF
sudo sysctl --system
```

### Firewall Rule for VRRP (IP Protocol 112)

```bash
# RHEL / Rocky / Alma (firewalld)
sudo firewall-cmd --permanent --add-rich-rule='rule protocol value="vrrp" accept'
sudo firewall-cmd --reload

# Ubuntu (UFW) — allow VRRP on internal interface
sudo ufw allow in on eth0 proto vrrp
```

### Production `/etc/keepalived/keepalived.conf` (MASTER Node — `lb-01`)

Using **unicast (`unicast_src_ip` / `unicast_peer`)** instead of multicast `224.0.0.18` is strongly recommended in modern virtualized/cloud networks where multicast is throttled or blocked.

```conf
global_defs {
    router_id LB_PROD_01
    enable_script_security
    script_user keepalived_script
}

# Health check script: monitors HAProxy process every 2 seconds
vrrp_script chk_haproxy {
    script "/usr/local/bin/check_haproxy.sh"
    interval 2          # Run every 2 seconds
    timeout 2           # Fail if script hangs > 2s
    fall 2              # Require 2 consecutive failures to mark DOWN
    rise 2              # Require 2 consecutive successes to mark UP
    weight -30          # Subtract 30 from priority on failure (110 -> 80 < 100!)
}

vrrp_instance VI_WEB_PROD {
    state BACKUP                # Best practice: both start as BACKUP + nopreempt
    interface eth0
    virtual_router_id 51        # Must match on all nodes (1–255), unique per VLAN!
    priority 110                # Higher priority wins election (lb-01 = 110, lb-02 = 100)
    advert_int 1
    nopreempt                   # Prevents unnecessary VIP flap back when lb-01 recovers

    unicast_src_ip 10.10.20.11
    unicast_peer {
        10.10.20.12
    }

    authentication {
        auth_type PASS
        auth_pass S3cur3Vrrp!
    }

    virtual_ipaddress {
        10.10.20.100/24 dev eth0 label eth0:vip
    }

    track_script {
        chk_haproxy
    }

    notify_master "/usr/local/bin/keepalived_notify.sh MASTER"
    notify_backup "/usr/local/bin/keepalived_notify.sh BACKUP"
    notify_fault  "/usr/local/bin/keepalived_notify.sh FAULT"
}
```

### BACKUP Node (`lb-02`) Differences
On `lb-02`, keep the exact same `virtual_router_id 51`, `auth_pass`, and `virtual_ipaddress`, changing only:
* `router_id LB_PROD_02`
* `priority 100`
* `unicast_src_ip 10.10.20.12` and `unicast_peer { 10.10.20.11 }`

> **Why `state BACKUP` + `nopreempt` on both nodes?** If `lb-01` crashes and recovers 2 minutes later, automatic preemption would trigger a **second VIP cutover** (dropping active connections again) right after traffic stabilized on `lb-02`. With `nopreempt`, `lb-02` continues serving cleanly until an engineer verifies `lb-01` health and performs a planned failback.

### HAProxy Health Check Script (`/usr/local/bin/check_haproxy.sh`)

```bash
#!/usr/bin/env bash
# Returns 0 if HAProxy is active and responding on its local health port, else 1
set -euo pipefail

if ! pidof haproxy >/dev/null 2>&1; then
    exit 1
fi

curl -fsS --max-time 1 http://127.0.0.1:8404/healthz >/dev/null 2>&1
```

```bash
# Create unprivileged script user and lock down permissions
sudo useradd -r -s /sbin/nologin keepalived_script
sudo chmod 0755 /usr/local/bin/check_haproxy.sh
sudo systemctl enable --now keepalived
```

---

## 2. Pacemaker + Corosync Cluster Stack

When managing **stateful workloads** (shared storage mounts, DRBD primary/secondary promotion, NFS exports, PostgreSQL instances), Keepalived is insufficient because it lacks **quorum awareness, dependency ordering, and STONITH fencing**. That is the job of the **Pacemaker + Corosync** stack.

```text
+----------------------------------------------------------------------+
|  CLI / Management:  pcs (RHEL/Rocky/Ubuntu)  |  crmsh (SUSE/Ubuntu)  |
+----------------------------------------------------------------------+
|  PACEMAKER (Cluster Resource Manager — The "Brain")                  |
|   • Policy Engine (PE): computes cluster state transitions           |
|   • Controller (pacemaker-controld): orchestrates start/stop/move    |
|   • Fencer (pacemaker-fenced): executes STONITH agents               |
|   • Resource Agents: OCF (/usr/lib/ocf), systemd, LSB, stonith       |
+----------------------------------------------------------------------+
|  COROSYNC (Cluster Messaging & Quorum — The "Nervous System")        |
|   • Totem Ring Protocol: reliable ordered node-to-node heartbeats    |
|   • VoteQuorum: maintains strict cluster membership & quorum count   |
|   • Optional QDevice (corosync-qnetd): 3rd-party tie-breaker         |
+----------------------------------------------------------------------+
```

---

## 3. Building a Production Pacemaker Cluster with `pcs`

Assume a 3-node cluster (`node1`, `node2`, `node3`) running RHEL/Rocky 9 (or Ubuntu 22.04/24.04).

### Step 1: Install Packages & Configure Firewall

```bash
# RHEL / Rocky / AlmaLinux (enable HighAvailability repo first)
sudo dnf config-manager --set-enabled highavailability
sudo dnf install -y pacemaker pcs fence-agents-all resource-agents

# Open cluster ports (Corosync 5405/udp, pcsd 2224/tcp, DLM 21064/tcp)
sudo firewall-cmd --permanent --add-service=high-availability
sudo firewall-cmd --reload

# Set identical password for the cluster management user 'hacluster' on ALL nodes
echo 'StrongClusterPass!2026' | sudo passwd --stdin hacluster
sudo systemctl enable --now pcsd
```

### Step 2: Authenticate Nodes & Bootstrap the Cluster (Run on `node1` Only)

```bash
# Authenticate pcsd across all three cluster nodes
sudo pcs host auth node1 node2 node3 -u hacluster -p 'StrongClusterPass!2026'

# Create Corosync configuration (/etc/corosync/corosync.conf) and sync to all nodes
sudo pcs cluster setup prod_ha_cluster \
  node1 addr=10.10.30.11 \
  node2 addr=10.10.30.12 \
  node3 addr=10.10.30.13

# Start and enable cluster stack on all nodes
sudo pcs cluster start --all
sudo pcs cluster enable --all

# Verify Corosync ring & quorum status
sudo corosync-quorumtool -s
sudo pcs status
```

---

## 4. Configuring STONITH Fencing

Before adding production workloads, configure hardware or cloud STONITH fencing so Pacemaker can isolate hung nodes cleanly.

### Example A: IPMI / iDRAC / iLO Power Fencing

```bash
sudo pcs stonith create fence_node1 fence_ipmilan \
  pcmk_host_list="node1" ip="10.10.99.11" \
  username="ipmi_fence" password="BmcPassword!" lanplus=1 \
  op monitor interval=60s

sudo pcs stonith create fence_node2 fence_ipmilan \
  pcmk_host_list="node2" ip="10.10.99.12" \
  username="ipmi_fence" password="BmcPassword!" lanplus=1 \
  op monitor interval=60s

sudo pcs stonith create fence_node3 fence_ipmilan \
  pcmk_host_list="node3" ip="10.10.99.13" \
  username="ipmi_fence" password="BmcPassword!" lanplus=1 \
  op monitor interval=60s

# Ensure fencing is globally enabled (never disable in production!)
sudo pcs property set stonith-enabled=true

# Prevent a node from running its own fence agent unnecessarily
sudo pcs constraint location fence_node1 avoids node1=INFINITY
sudo pcs constraint location fence_node2 avoids node2=INFINITY
sudo pcs constraint location fence_node3 avoids node3=INFINITY
```

### Example B: AWS EC2 Cloud Fencing (`fence_aws`)

```bash
sudo pcs stonith create fence_ec2 fence_aws \
  region=us-east-1 \
  pcmk_host_map="node1:i-0a1b2c3d4e5f00001;node2:i-0a1b2c3d4e5f00002;node3:i-0a1b2c3d4e5f00003" \
  power_timeout=240 pcmk_reboot_retries=4 pcmk_reboot_timeout=480
```

> **Test Fencing Before Go-Live!** Run `sudo pcs stonith fence node3` during staging validation and verify `node3` hard-reboots and rejoins cleanly. An untested STONITH configuration is just as dangerous as no STONITH at all.

---

## 5. Cluster Resources, Groups, and Constraints

Pacemaker manages individual services via **Resource Agents** (primarily **OCF** scripts in `/usr/lib/ocf/resource.d/heartbeat/` or native `systemd` units).

### Creating Resources (VIP + Shared Filesystem + Nginx)

```bash
# 1. Floating Virtual IP resource (OCF heartbeat agent)
sudo pcs resource create cluster_vip ocf:heartbeat:IPaddr2 \
  ip=10.10.30.100 cidr_netmask=24 nic=eth0 \
  op monitor interval=10s timeout=20s

# 2. Shared SAN/iSCSI XFS Filesystem mount resource
sudo pcs resource create web_fs ocf:heartbeat:Filesystem \
  device="/dev/vg_shared/lv_webdata" directory="/var/www/html" fstype="xfs" \
  op monitor interval=20s timeout=40s

# 3. Web Server resource (systemd agent — keep disabled in systemd so Pacemaker owns it!)
sudo systemctl disable nginx   # Run on all nodes
sudo pcs resource create web_svc systemd:nginx \
  op monitor interval=15s timeout=30s
```

### Understanding the 3 Constraint Types

| Constraint Type | Purpose | Example |
| :--- | :--- | :--- |
| **Location** | Controls *which node* a resource prefers or avoids (`score`: `+INFINITY` forces, `-INFINITY` bans) | Prefer `node1` (`score=100`); never run on `node3` (`-INFINITY`) |
| **Colocation** | Guarantees two resources run on the **same node** (or separate nodes with `-INFINITY`) | `web_svc` must run on the exact same host as `web_fs` and `cluster_vip` |
| **Ordering** | Enforces strict **startup and reverse-shutdown sequence** | Start `web_fs` → then `cluster_vip` → then `web_svc` (Stop in reverse!) |

```bash
# Option 1 (Cleanest): Bundle into a Resource Group (automatically enforces colocation + order!)
sudo pcs resource group add web_stack_grp web_fs cluster_vip web_svc

# Option 2: Explicit Constraints (required for complex topologies like Promotable DRBD/DB)
sudo pcs constraint colocation add web_svc with web_fs INFINITY
sudo pcs constraint colocation add cluster_vip with web_svc INFINITY
sudo pcs constraint order start web_fs then start cluster_vip
sudo pcs constraint order start cluster_vip then start web_svc

# Set Resource Stickiness to prevent unnecessary failback flaps after a dead node recovers
sudo pcs resource defaults update resource-stickiness=100

# Verify configuration and constraints
sudo pcs config show
sudo pcs status resources
```

---

## 6. Essential Day-2 Pacemaker Operations

```bash
# Gracefully drain a node for kernel patching or hardware maintenance
sudo pcs node standby node1

# Confirm all resources migrated cleanly to node2/node3
sudo pcs status

# Bring node1 back into the eligible pool after reboot
sudo pcs node unstandby node1

# Freeze cluster monitoring during major manual intervention (DO NOT forget to unset!)
sudo pcs property set maintenance-mode=true
# ... perform manual repair ...
sudo pcs property set maintenance-mode=false

# Clear resource failure counts after resolving an underlying outage
sudo pcs resource cleanup web_svc

# Live watch cluster state (refreshes automatically on events)
sudo crm_mon -rf
```

---

## 7. Keepalived vs Pacemaker + Corosync: When to Use Which?

| Criteria | Keepalived (VRRP) | Pacemaker + Corosync |
| :--- | :--- | :--- |
| **Setup Complexity** | Low (single config file, ~40 lines) | Medium–High (quorum, Corosync ring, STONITH, constraints) |
| **Primary Job** | Floating VIP failover & L4 IPVS load balancing | Orchestrating multi-tier stateful services & storage |
| **Quorum & Fencing** | None (vulnerable to split-brain if managing storage) | Full VoteQuorum + STONITH fencing |
| **Best Use Cases** | HAProxy/Nginx load balancers, routers, firewalls | Shared SAN/NFS, DRBD storage, PostgreSQL/MariaDB, SAP |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - High Availability Architecture and Failover Fundamentals](./03-High-Availability-Architecture-and-Failover-Fundamentals.md) | [Index](../../../README.md) | [05 - Enterprise Backup Strategies, Replication, and Disaster Recovery →](./05-Enterprise-Backup-Strategies-Replication-and-Disaster-Recovery.md) |
