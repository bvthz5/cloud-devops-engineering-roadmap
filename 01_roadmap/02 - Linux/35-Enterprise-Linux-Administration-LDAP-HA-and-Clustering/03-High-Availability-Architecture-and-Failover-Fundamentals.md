# 03 — High Availability Architecture and Failover Fundamentals

High Availability (HA) is the engineering discipline of designing systems that continue operating reliably—with minimal or zero perceptible interruption—despite hardware failures, software crashes, network partitions, or planned OS maintenance. True HA is not achieved by buying a bigger server; it is achieved by **eliminating Single Points of Failure (SPOFs)** and automating safe failover.

---

## 1. Eliminating Single Points of Failure (SPOF)

A **Single Point of Failure (SPOF)** is any component whose failure brings down the entire service. You must audit every tier of the stack from physical power to DNS:

```text
Layer 7: DNS / Global Traffic   [ Multi-Region DNS Health Checks / Anycast ]
                                        |
Layer 6: Load Balancers         [ LB-01 (Active) <=== VRRP ===> LB-02 (Standby) ]
                                    /         \                  /         \
Layer 5: Application Tier       [ App-01 ]  [ App-02 ]       [ App-03 ]  [ App-04 ]
                                        \       |               |       /
Layer 4: Database Tier          [ DB Primary ] === Sync WAL ===> [ DB Standby ]
                                        |                             |
Layer 3: Storage / Network      [ Dual NIC LACP Bond + Dual ToR Switches + Dual PDUs + RAID/SAN ]
```

### Common Hidden SPOFs in Production
* **The Single Load Balancer Anti-Pattern**: Running 10 web servers behind 1 HAProxy/Nginx node still has 1 SPOF.
* **Shared Rack / Power / Switch**: Placing Primary and Standby VMs on the same ESXi/KVM hypervisor or same availability zone (AZ) turns one host outage into a dual-node outage (use **anti-affinity rules**!).
* **Shared External Dependencies**: A single internal DNS server, single NTP server, single certificate/vault instance, or single NAT Gateway.

---

## 2. Active-Active vs Active-Passive Architectures

### Architecture Topology Comparison

```text
ACTIVE-PASSIVE (Failover / Hot Standby)          ACTIVE-ACTIVE (Load-Balanced)
=======================================          =============================
           [ Client Traffic ]                          [ Client Traffic ]
                   |                                           |
            (Virtual IP / VIP)                         [ Load Balancer / ECMP ]
             /            \                                /              \
            v              x (Idle / Standby)             v                v
    +--------------+    +--------------+          +--------------+  +--------------+
    |   Node A     |    |   Node B     |          |   Node A     |  |   Node B     |
    |   (MASTER)   |--->|   (BACKUP)   |          |   (ACTIVE)   |  |   (ACTIVE)   |
    |  100% Load   |Sync|   0% Load    |          |   50% Load   |  |   50% Load   |
    +--------------+    +--------------+          +--------------+  +--------------+
```

| Characteristic | Active-Passive (Hot/Warm/Cold Standby) | Active-Active |
| :--- | :--- | :--- |
| **Traffic Handling** | Active handles 100%; Passive takes over only on failure | All nodes serve live traffic simultaneously |
| **Failover Time** | Seconds (Hot Standby) to minutes (Warm/Cold) | Near-instant (milliseconds — failing node removed from pool) |
| **Resource Utilization** | Lower (standby capacity sits idle — 50% efficiency in 2-node) | Higher (all nodes share load; size for N-1 headroom!) |
| **State Complexity** | Simpler for stateful services (RDBMS, NFS, single-writer apps) | Requires stateless design, shared session store (Redis), or multi-master sync |
| **Typical Use Cases** | PostgreSQL/MySQL primary-standby, Keepalived VIP, Pacemaker NFS/DRBD | Stateless web/API tiers, DNS servers, Kafka/Elasticsearch/Cassandra clusters |

> **Capacity Rule (N+1 / N+2 Headroom)**: In an Active-Active 2-node cluster, each node must stay below **~40–45% peak utilization**. If both run at 75% CPU and Node A fails, Node B immediately gets hit with 150% load and suffers a **cascading failure**.

---

## 3. Virtual IP (VIP) and Failover Mechanics

Clients should never hardcode the physical IP of a single load balancer or database host. Instead, they connect to a **floating Virtual IP (VIP)** that moves automatically to whichever node is currently healthy and elected primary.

### How VIP Failover Works on a Local Layer-2 Network (Gratuitous ARP)
1. `lb-01` (`10.0.1.11`) holds the floating VIP `10.0.1.100` on interface `eth0`.
2. Upstream routers and clients cache `10.0.1.100 -> MAC(lb-01)` in their ARP tables.
3. `lb-01` crashes or its HAProxy health check fails.
4. `lb-02` (`10.0.1.12`) stops receiving VRRP heartbeats (after ~3 seconds) and transitions to `MASTER`.
5. `lb-02` adds `10.0.1.100/24` to `eth0` and broadcasts a **Gratuitous ARP (GARP)** packet: *"10.0.1.100 is now at MAC(lb-02)!"*
6. Switches and routers immediately update their MAC/ARP tables and route packets to `lb-02`.

### Cloud VPC Failover Reality (AWS / GCP / Azure)
Public cloud VPCs are software-defined Layer-3 networks that **do not allow multicast VRRP or arbitrary Gratuitous ARP spoofing**. Instead, VIP failover in cloud environments uses:
* Managed Cloud Load Balancers (ALB/NLB, Cloud Load Balancing) — preferred whenever possible.
* Cloud API Elastic IP / Secondary IP reassignment (Keepalived `notify_master` script or Pacemaker `fence_aws` / `aws-vpc-move-ip` resource agent updating VPC route tables).
* **BGP ECMP / Anycast** (e.g., FRR / BIRD / MetalLB) announcing the VIP `/32` route to upstream routers.

---

## 4. The Split-Brain Problem

**Split-Brain** is the single most dangerous failure mode in clustered systems. It occurs when the **heartbeat network link between healthy cluster nodes breaks**, causing each isolated partition to believe the other node is dead—and **both nodes simultaneously promote themselves to Primary/Master**.

```text
           [ Heartbeat Link Severed / Firewall Dropped / Switch Flap ]
      +----------------------------- X -----------------------------+
      |                                                             |
      v                                                             v
+------------------------+                                +------------------------+
| Node A (Thinks B dead) |                                | Node B (Thinks A dead) |
| Promotes to PRIMARY    |                                | Promotes to PRIMARY    |
| Mounts /data RW        |                                | Mounts /data RW        |
| Writes TX #1001, #1002 |                                | Writes TX #1001, #1003 |
+-----------+------------+                                +------------+-----------+
            |                                                          |
            +---------------------> [ Shared Disk / DB ] <-------------+
                                  !!! DATA CORRUPTION !!!
```

### Consequences of Split-Brain
* **Shared Block Storage (SAN/iSCSI/FC)**: Two kernels mount an `ext4`/`xfs` filesystem read-write simultaneously without a cluster-aware filesystem → **instant filesystem metadata corruption**.
* **Databases**: Two primaries accept diverging writes → **irreconcilable data divergence** requiring painful manual reconciliation or point-in-time restore.
* **Network VIP**: Both nodes advertise the same VIP → flapping ARP tables and broken TCP connections.

---

## 5. Quorum Mathematics and Fencing (STONITH)

Two mechanisms work together to make Split-Brain mathematically impossible: **Quorum** (who is allowed to lead) and **Fencing / STONITH** (guaranteeing the suspected dead node is *truly* dead before taking over its resources).

### Quorum Formula
A partition has **quorum** only if it holds strictly more than half of the total configured cluster votes:

$$\text{Quorum} = \left\lfloor \frac{N}{2} \right\rfloor + 1$$

| Total Nodes ($N$) | Votes Needed for Quorum | Max Simultaneous Node Failures Tolerated | Recommendation |
| :---: | :---: | :---: | :--- |
| **1** | 1 | 0 | No HA |
| **2** | 2 (cannot tolerate 1 failure without special rules!) | **0** (without tie-breaker) | **Avoid without QDevice/Witness + STONITH** |
| **3** | 2 | **1** | Standard minimum HA quorum (etcd, Pacemaker, ZooKeeper, Patroni) |
| **4** | 3 | **1** | Worse than 3! (Higher cost, same 1-node fault tolerance) |
| **5** | 3 | **2** | Production critical quorum (tolerates 1 maintenance + 1 unplanned outage) |
| **7** | 4 | **3** | Large geo-distributed consensus clusters |

> **Why odd node counts?** A 4-node cluster needs 3 votes for quorum, so it can only lose 1 node—the exact same fault tolerance as a 3-node cluster, while increasing network overhead and failure probability! For 2-node Pacemaker clusters, deploy a lightweight 3rd tie-breaker host running **`corosync-qnetd`** (QDevice) in a third failure domain.

### Fencing and STONITH (Shoot The Other Node In The Head)
Even if Node A stops responding to heartbeats, Node A might not be powered off—it could just be **frozen in a kernel/GC pause or suffering a jammed NIC**. If Node B starts the database while Node A unfreezes 5 seconds later and flushes buffered dirty pages to disk, corruption occurs.

**STONITH** solves this by forcibly isolating or powering off the unresponsive node *before* recovering resources:

1. **Power Fencing (Most Common)**: Cluster connects out-of-band to Node A's BMC (**IPMI / Dell iDRAC / HPE iLO**) or Smart PDU and issues a hard power-off/reboot.
2. **Cloud API Fencing**: Cluster calls AWS EC2 (`fence_aws`), GCP (`fence_gce`), Azure (`fence_azure_arm`), or vSphere (`fence_vmware_soap`) API to stop/terminate the instance.
3. **Storage / Fabric Fencing**: Revokes Node A's SCSI-3 Persistent Reservation key (`fence_scsi`) or Fibre Channel switch port so it can no longer write to shared LUNs.
4. **SBD (STONITH Block Device / Watchdog Poison Pill)**: Node A polls a shared disk slot or hardware watchdog (`/dev/watchdog`); if isolated or written a "reset" poison pill, Node A self-fences (commits kernel panic/reboot) within milliseconds.

> **Golden Rule of Pacemaker Clustering**: *"No STONITH = No Supported HA."* Disabling STONITH (`stonith-enabled=false`) in production stateful clusters guarantees eventual data corruption.

---

## 6. Availability "Nines" & Reliability Mathematics

Availability is expressed as a percentage of uptime over a measured window, derived from **MTBF** (Mean Time Between Failures) and **MTTR** (Mean Time To Recovery):

$$\text{Availability} = \frac{\text{MTBF}}{\text{MTBF} + \text{MTTR}} \times 100\%$$

### The "Nines" Downtime Table

| Availability % | "Nines" | Max Downtime / Year | Max Downtime / Month (30d) | Max Downtime / Week | Typical Architecture Required |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **99%** | Two 9s | 3.65 days (87.6 hrs) | 7.20 hours | 1.68 hours | Single server with tested backups |
| **99.5%** | Two-and-a-half 9s | 1.83 days (43.8 hrs) | 3.60 hours | 50.4 minutes | Single AZ VM + automated restart/monitoring |
| **99.9%** | Three 9s | **8 hrs 45 min 57 sec** | 43 min 12 sec | 10 min 5 sec | Redundant nodes (Active-Passive / Multi-AZ) |
| **99.95%** | Three-and-a-half 9s | **4 hrs 22 min 58 sec** | 21 min 36 sec | 5 min 2 sec | Automated failover + zero-downtime deployments |
| **99.99%** | Four 9s | **52 min 36 sec** | **4 min 19 sec** | 1 min 0 sec | Multi-AZ Active-Active + automated DB failover + chaos testing |
| **99.999%** | Five 9s | **5 min 15 sec** | **25.9 seconds** | 6.05 seconds | Multi-Region Active-Active + zero manual intervention + strict SRE error budgets |

### Composite Availability Math (Series vs Parallel)

1. **Components in Series** (Every tier must work — e.g., Load Balancer → App → Database):
   $$A_{\text{series}} = A_1 \times A_2 \times \dots \times A_n$$
   *Example*: Three independent tiers each at **99.9%** (`0.999`):
   $$0.999 \times 0.999 \times 0.999 = 0.997003 \approx \mathbf{99.7\%} \text{ (26.3 hours/year downtime!)}$$
   *Lesson*: Adding more serial dependencies *reduces* overall availability!

2. **Components in Parallel** (Redundant failover nodes — service stays up if *at least one* works):
   $$A_{\text{parallel}} = 1 - (1 - A_1) \times (1 - A_2)$$
   *Example*: Two independent servers each at **99.0%** (`0.99`) behind an HA load balancer:
   $$1 - (1 - 0.99) \times (1 - 0.99) = 1 - (0.01 \times 0.01) = 1 - 0.0001 = \mathbf{99.99\%}$$

> **Key SRE Insight**: Reducing **MTTR** (via automated failover, fast detection/MTTD, and tested runbooks) improves availability far faster and cheaper than trying to buy hardware with infinite MTBF.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Centralized Authentication: LDAP, Active Directory, and SSSD](./02-Centralized-Authentication-LDAP-Active-Directory-and-SSSD.md) | [Index](../../../README.md) | [04 - Linux HA Clustering: Keepalived, Pacemaker, and Corosync →](./04-Linux-HA-Clustering-Keepalived-Pacemaker-and-Corosync.md) |
