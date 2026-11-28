# 02 — Modern Network Configuration (iproute2, VLANs, Bonding, PBR & Traffic Control)

The legacy `net-tools` suite (`ifconfig`, `route`, `netstat`, `arp`) was declared obsolete in 2009. Modern Linux administration, automation, and container environments rely strictly on the `iproute2` suite (`ip`, `ss`, `tc`, `bridge`), communicating directly with the kernel via Netlink sockets.

---

## 1. Why `iproute2` Replaced `net-tools`

| Feature | Legacy (`net-tools`) | Modern (`iproute2`) | Why `iproute2` Wins |
| :--- | :--- | :--- | :--- |
| **Kernel Interface** | Obsolete `ioctl()` calls | Linux Netlink Sockets | Netlink is asynchronous, bi-directional, and non-blocking. |
| **Address Handling** | Aliases required (`eth0:0`) | Secondary IPs natively on one device | Supports multiple IPs per interface without dummy aliases. |
| **Routing Tables** | Single routing table only | Multiple routing tables (Policy Routing) | Enables source-based routing, multi-NIC egress, and VPN routing. |
| **Network Namespaces**| Not supported | Fully supported (`ip netns`) | Essential for Docker, Podman, and Kubernetes CNI. |

---

## 2. Managing Link Layer (`ip link`)

`ip link` inspects and manages the physical or virtual network device state (Layer 2).

```bash
# List all network interfaces with MAC addresses and status
ip link show

# Display interface statistics (dropped packets, errors, collisions)
ip -s link show dev eth0

# Bring an interface up or down
sudo ip link set dev eth0 up
sudo ip link set dev eth0 down

# Change MTU (Maximum Transmission Unit)
sudo ip link set dev eth0 mtu 9000

# Change MAC address (must bring link down first)
sudo ip link set dev eth0 down
sudo ip link set dev eth0 address 00:11:22:33:44:55
sudo ip link set dev eth0 up

# Rename an interface
sudo ip link set dev eth1 name private0
```

---

## 3. Managing IP Addresses (`ip addr` / `ip a`)

`ip addr` manages IPv4 and IPv6 addresses attached to interfaces (Layer 3).

```bash
# Show all assigned IP addresses
ip addr show
ip -4 addr show   # IPv4 only
ip -6 addr show   # IPv6 only

# Add a static IP address with CIDR netmask
sudo ip addr add 192.168.1.150/24 dev eth0

# Add a secondary IP to the same interface (no alias needed!)
sudo ip addr add 10.0.0.50/24 dev eth0

# Remove an assigned IP address
sudo ip addr del 192.168.1.150/24 dev eth0

# Flush all IP addresses on an interface
sudo ip addr flush dev eth0
```

---

## 4. Managing Routing (`ip route` / `ip r`)

`ip route` displays and manipulates the kernel IP routing table.

```bash
# Display the active routing table
ip route show

# Add a default gateway (all non-local traffic exits via 192.168.1.1)
sudo ip route add default via 192.168.1.1 dev eth0

# Add a static route for a private subnet via a specific gateway
sudo ip route add 10.100.0.0/16 via 192.168.1.254 dev eth0

# Add a blackhole route (drops packets immediately with zero network overhead)
sudo ip route add blackhole 198.51.100.0/24

# Delete a route
sudo ip route del 10.100.0.0/16

# Determine which route and interface the kernel will select for a destination
ip route get 8.8.8.8
# Example output:
# 8.8.8.8 via 192.168.1.1 dev eth0 src 192.168.1.150 uid 1000 cache
```

---

## 5. Neighbor Discovery & ARP (`ip neigh`)

Replaces the legacy `arp` command to manage Layer 2 to Layer 3 mappings.

```bash
# Show ARP cache (IP to MAC mapping)
ip neigh show

# Flush the ARP cache (forces re-discovery of gateways)
sudo ip neigh flush all

# Manually insert a static ARP entry
sudo ip neigh add 192.168.1.1 lladdr 00:aa:bb:cc:dd:ee dev eth0 nud permanent
```

---

## 6. VLAN Tagging (IEEE 802.1Q)

**802.1Q VLANs** allow a single physical NIC connected to a switch trunk port to carry multiple logically isolated Layer 2 broadcast domains (e.g., VLAN 100 for app traffic, VLAN 200 for storage/iSCSI) by inserting a 4-byte VLAN tag into Ethernet frames.

### Ephemeral Runtime Setup (`iproute2`)
```bash
# 1. Load the Linux 802.1Q kernel module (and persist across reboots)
sudo modprobe 8021q
echo "8021q" | sudo tee /etc/modules-load.d/8021q.conf

# 2. Create VLAN 100 sub-interface on physical trunk eth0
sudo ip link add link eth0 name eth0.100 type vlan id 100

# 3. Assign IP and bring the VLAN interface UP
sudo ip addr add 10.100.0.15/24 dev eth0.100
sudo ip link set dev eth0.100 up

# 4. Inspect VLAN tag metadata and active VLAN table
ip -d link show dev eth0.100
cat /proc/net/vlan/config
```

### Persistent Configuration (Netplan on Ubuntu & `nmcli` on RHEL/Rocky)
```yaml
# /etc/netplan/60-vlans.yaml (Ubuntu Server)
network:
  version: 2
  ethernets:
    eth0:
      dhcp4: false
  vlans:
    vlan100:
      id: 100
      link: eth0
      addresses: [10.100.0.15/24]
```
```bash
# Apply safely with auto-rollback if SSH drops
sudo netplan try

# RHEL / Rocky Linux persistent VLAN via nmcli
sudo nmcli connection add type vlan con-name eth0.100 ifname eth0.100 dev eth0 id 100 \
  ipv4.method manual ipv4.addresses 10.100.0.15/24
sudo nmcli connection up eth0.100
```

---

## 7. NIC Bonding & Teaming (High Availability & Link Aggregation)

**NIC Bonding** aggregates two or more physical NICs (`eth0`, `eth1`) into a single logical interface (`bond0`) for **hardware failover** (surviving a dead cable, NIC, or Top-of-Rack switch) and/or **increased aggregate throughput**.

### Linux Bonding Modes (0–6)

| Mode | Name | Fault Tolerance | Load Balancing | Switch Config Required? | Production Verdict |
| :---: | :--- | :---: | :---: | :---: | :--- |
| **0** | `balance-rr` (Round-Robin) | Yes | Yes (per-packet) | Static EtherChannel | Rarely used (causes out-of-order TCP packets). |
| **1** | **`active-backup`** | **Yes** | No (1 active NIC) | **None** | **Gold standard** when switches do not support LACP/MLAG. |
| **2** | `balance-xor` | Yes | Yes (MAC/IP hash) | Static Port-Channel | Legacy static aggregation. |
| **3** | `broadcast` | Yes | No (duplicates all frames) | None | Specialized niche redundancy only. |
| **4** | **`802.3ad` (LACP)** | **Yes** | **Yes (Dynamic LACP)** | **Yes (802.3ad / LACP)** | **Enterprise data-center gold standard** for HA + bandwidth! |
| **5** | `balance-tlb` | Yes | TX only | None | Adaptive transmit load balancing without switch config. |
| **6** | `balance-alb` | Yes | TX + RX (ARP tricks) | None | Switchless LB; can confuse virtualized/SDN fabrics. |

### Persistent Bonding Examples (Netplan & `nmcli`)
```yaml
# /etc/netplan/50-bond.yaml (Ubuntu — LACP Mode 4 with Layer 3+4 hash)
network:
  version: 2
  ethernets:
    ens3f0: {}
    ens3f1: {}
  bonds:
    bond0:
      interfaces: [ens3f0, ens3f1]
      addresses: [10.10.20.10/24]
      routes:
        - to: default
          via: 10.10.20.1
      parameters:
        mode: 802.3ad
        lacp-rate: fast
        mii-monitor-interval: 100
        transmit-hash-policy: layer3+4
```

```bash
# RHEL / Rocky Linux — Active-Backup Mode 1 via nmcli
sudo nmcli connection add type bond con-name bond0 ifname bond0 \
  bond.options "mode=active-backup,miimon=100" \
  ipv4.method manual ipv4.addresses 10.10.20.10/24 ipv4.gateway 10.10.20.1
sudo nmcli connection add type ethernet slave-type bond con-name bond0-p1 ifname ens3f0 master bond0
sudo nmcli connection add type ethernet slave-type bond con-name bond0-p2 ifname ens3f1 master bond0
sudo nmcli connection up bond0

# Inspect live bond state, active slave, LACP partner info, and link failure counters
cat /proc/net/bonding/bond0
```

---

## 8. Policy-Based Routing (PBR) & Fixing Asymmetric Routing

By default, Linux routes purely by **destination IP** using the `main` table. On a **multi-homed server** with two NICs on different subnets (e.g., `eth0 = 10.0.1.10/24` with default gateway `10.0.1.1` and `eth1 = 10.0.2.10/24` with gateway `10.0.2.1`), an inbound request arriving on `eth1` will try to reply via `eth0`'s default gateway—causing firewalls (`rp_filter` / stateful NAT) to drop the asymmetric reply!

```
  Client ──► arrives on eth1 (10.0.2.10) ──► WITHOUT PBR: replies via default gw on eth0 (DROPPED!)
                                         └── WITH PBR: ip rule matches "from 10.0.2.10" ──► table 100 ──► exits eth1 (WORKS!)
```

### Configuring Source-Based Policy Routing
```bash
# 1. Register a named custom routing table in /etc/iproute2/rt_tables
echo "100 mgmt_net" | sudo tee -a /etc/iproute2/rt_tables

# 2. Populate table 100 (mgmt_net) with eth1's subnet and dedicated default gateway
sudo ip route add 10.0.2.0/24 dev eth1 src 10.0.2.10 table 100
sudo ip route add default via 10.0.2.1 dev eth1 table 100

# 3. Add a Policy Rule: any packet sourced from 10.0.2.10 uses table 100
sudo ip rule add from 10.0.2.10/32 table 100 priority 1000

# 4. Verify rule priority order and test exact kernel route selection
ip rule show
ip route show table 100
ip route get 8.8.8.8 from 10.0.2.10
```

### Persistent PBR in Netplan
```yaml
network:
  version: 2
  ethernets:
    eth1:
      addresses: [10.0.2.10/24]
      routes:
        - to: default
          via: 10.0.2.1
          table: 100
      routing-policy:
        - from: 10.0.2.10
          table: 100
```

---

## 9. Linux Traffic Control (`tc`) & QoS / Chaos Engineering

Linux's **`tc` (Traffic Control)** subsystem manages packet queuing disciplines (**qdiscs**), rate limiting, QoS prioritization, and artificial network impairment directly inside the kernel egress path.

### Essential Qdiscs Compared

| Qdisc | Classless / Classful | Purpose |
| :--- | :--- | :--- |
| **`fq_codel`** | Classless | Modern Linux default! Fair Queuing + Controlled Delay eliminates **bufferbloat** automatically. |
| **`tbf`** | Classless | **Token Bucket Filter** — enforces a hard egress bandwidth ceiling (e.g., cap backup NIC to 50 Mbps). |
| **`htb`** | Classful | **Hierarchical Token Bucket** — splits bandwidth into prioritized classes (e.g., guarantee 40% to SSH/DB, cap backups to 20%). |
| **`prio`** | Classless/Classful | Strict priority bands (Band 0 drained before Band 1/2) for low-latency control traffic. |
| **`netem`** | Classless | **Network Emulator** — injects deterministic latency, jitter, packet loss, duplication, or corruption for resilience testing! |

### Practical `tc` Commands
```bash
# 1. Inspect active qdiscs and drop/overlimit statistics on eth0
tc -s qdisc show dev eth0

# 2. Bandwidth Shaping (TBF): cap egress throughput to 20 Mbit/s with 32KB burst and 400ms max queue latency
sudo tc qdisc replace dev eth0 root tbf rate 20mbit burst 32kbit latency 400ms

# 3. Hierarchical QoS (HTB): carve a 100 Mbit link into high-priority (class 1:10) and bulk traffic (class 1:20)
sudo tc qdisc add dev eth0 root handle 1: htb default 20
sudo tc class add dev eth0 parent 1: classid 1:1 htb rate 100mbit
sudo tc class add dev eth0 parent 1:1 classid 1:10 htb rate 70mbit ceil 100mbit prio 1
sudo tc class add dev eth0 parent 1:1 classid 1:20 htb rate 30mbit ceil 50mbit prio 2

# 4. Chaos Engineering (netem): inject 100ms +/- 10ms latency and 2% packet loss to test microservice timeouts
sudo tc qdisc add dev eth0 root netem delay 100ms 10ms distribution normal loss 2%

# 5. ALWAYS clean up / remove custom qdiscs after testing (restores kernel default fq_codel)
sudo tc qdisc del dev eth0 root
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - Linux Network Stack and Device Model](./01-Linux-Network-Stack-and-Device-Model.md) | [Index](../../../README.md) | [03 - Socket and Port Inspection ss and netstat →](./03-Socket-and-Port-Inspection-ss-and-netstat.md) |
