# Chapter 10 — Routing and Gateways

---

## ⚡ Chapter 10: Core Questions & Answers

### Q1. What is routing?

**Difficulty:** Beginner | **Answer:** **Routing** is the **Layer 3 (Network)** process of selecting optimal paths across multiple interconnected IP networks and forwarding IP packets hop-by-hop from a source subnet to a destination subnet using routing tables.

- **How Routing Differs from Switching:**
  - **Switching (L2):** Moves frames *within* the same local subnet/VLAN using **MAC addresses**.
  - **Routing (L3):** Moves packets *between different* IP subnets using **IP addresses**—decrementing the packet's **TTL** by 1 at each router hop and rewriting the Layer 2 frame's source/destination MAC addresses for each link.

---

### Q2. What is a default gateway?

**Difficulty:** Beginner | **Answer:** A **default gateway** is the local router IP address on a host's subnet (matching the **`0.0.0.0/0`** fallback route) to which the host sends all traffic destined for **IP addresses outside its own local subnet**.

- **How It Works:**
  1. Host `192.168.1.50/24` wants to reach `8.8.8.8`.
  2. Comparing `8.8.8.8` against its `/24` mask shows it is *not* in `192.168.1.0/24`.
  3. The host checks its routing table, matches `default via 192.168.1.1`, resolves `192.168.1.1`'s MAC via ARP, and sends the packet (with `Dst IP = 8.8.8.8`, `Dst MAC = Router MAC`) to the gateway for forwarding.
- **Note:** Without a valid default gateway, a host can talk to peers on its own LAN but has **zero Internet or cross-subnet connectivity**.

---

### Q3. What is a routing table and what fields does it contain?

**Difficulty:** Beginner | **Answer:** A **routing table** is a lookup table stored in the kernel of every host and router that lists known destination networks and specifies **which next-hop gateway or exit interface** to use for forwarding packets toward each destination.

- **Key Columns in a Routing Table (`ip route show`):**
  1. **Destination Prefix (CIDR):** Target network (e.g., `10.20.0.0/16` or `default` = `0.0.0.0/0`).
  2. **Next Hop (`via`):** IP address of the next router (`192.168.1.1`), or directly connected if on-link.
  3. **Exit Interface (`dev`):** Outbound NIC (`eth0`, `ens5`, `wg0`).
  4. **Protocol / Source (`proto`):** How the route was learned (`kernel`, `dhcp`, `static`, `bgp`, `ospf`).
  5. **Metric:** Tie-breaker cost when multiple routes have identical prefix lengths (lower wins).

```text
default via 192.168.1.1 dev eth0 proto dhcp metric 100
10.244.0.0/16 via 192.168.1.20 dev eth0 proto static
192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.50
```

---

### Q4. What is static routing?

**Difficulty:** Beginner | **Answer:** **Static routing** is the manual configuration of fixed routes in a router or host routing table by an administrator (`ip route add ...`), defining exact paths that do not change unless manually edited.

- **Pros:** Zero CPU/bandwidth overhead for routing protocols, completely deterministic paths, and simple to audit in small networks or stub subnets (e.g., default route to NAT/Internet Gateway).
- **Cons:** Does not automatically adapt if a link or router fails (requires manual updates or health-checked scripts), and becomes unmanageable in large multi-path topologies.

---

### Q5. What is dynamic routing?

**Difficulty:** Intermediate | **Answer:** **Dynamic routing** uses automated **routing protocols** (such as **OSPF**, **BGP**, or **RIP**) running on routers to exchange network reachability updates, automatically compute optimal paths, and **reroute traffic around link or node failures** in real time.

- **Pros:** Self-healing failover, scales effortlessly across hundreds of routers/clouds (e.g., AWS Transit Gateway / BGP peering), and adapts automatically to topology changes.
- **Cons:** Consumes modest router CPU/memory and control-plane bandwidth, and misconfigured dynamic routing policies (like BGP route leaks) can impact large networks.

---

### Q6. What are routing metrics (and Administrative Distance)?

**Difficulty:** Intermediate | **Answer:** A **routing metric** is a numerical cost assigned to a route by a routing protocol (where **lower metric = preferred path**) to break ties when multiple paths exist to the exact same destination prefix.

- **Common Metric Factors by Protocol:**
  - **RIP:** **Hop count** (number of routers crossed; max 15).
  - **OSPF:** **Cost** inversely proportional to interface **bandwidth** ($\text{Reference Bandwidth} / \text{Interface Bandwidth}$).
  - **BGP:** Rich path attributes (**AS-Path length**, Local Preference, MED) reflecting policy and business agreements.
  - **Linux Kernel:** Integer `metric` parameter (e.g., wired `eth0` metric `100` preferred over Wi-Fi `wlan0` metric `600`).
- **Administrative Distance (AD):** When *two different* routing sources advertise the exact same prefix (e.g., Static vs OSPF vs BGP), routers pick the source with the lowest **Administrative Distance** (Directly Connected = `0`, Static = `1`, eBGP = `20`, OSPF = `110`, RIP = `120`).

---

### Q7. What is longest prefix match?

**Difficulty:** Intermediate | **Answer:** **Longest Prefix Match (LPM)** is the fundamental forwarding rule used by all IP routers and OS kernels: when a destination IP matches **multiple routes** in the routing table, the router *always* selects the **most specific route**—the one with the **largest CIDR prefix length** (highest `/n` mask)—regardless of metric.

- **Worked Example:** Suppose a routing table has:
  - `0.0.0.0/0` → `via 10.0.0.1` (Gateway A — matches everything)
  - `10.20.0.0/16` → `via 10.0.0.2` (Gateway B — matches `10.20.x.x`)
  - `10.20.5.0/24` → `via 10.0.0.3` (Gateway C — matches `10.20.5.x`)
  - **Packet arrives for `10.20.5.42`:** All three routes match, so LPM picks **`10.20.5.0/24` (`via 10.0.0.3`)** because `/24` is longer (more specific) than `/16` and `/0`!

---

### Q8. What is inter-VLAN routing?

**Difficulty:** Intermediate | **Answer:** Because each **VLAN** is an isolated Layer 2 broadcast domain (and normally its own IP subnet), hosts in different VLANs cannot communicate directly at Layer 2; **inter-VLAN routing** uses a **Layer 3 Router or Layer 3 Switch** to route IP traffic between VLANs while enforcing ACL/firewall policies.

- **Two Classic Implementations:**
  1. **Router-on-a-Stick:** A single physical router link configured as an **802.1Q trunk** with virtual **sub-interfaces** (e.g., `eth0.10` for VLAN 10, `eth0.20` for VLAN 20), each holding that VLAN's gateway IP. Simple, though all inter-VLAN traffic shares one physical uplink.
  2. **Layer 3 Switch (SVI — Switched Virtual Interface):** Hardware ASICs route between virtual VLAN interfaces (`interface Vlan10`, `interface Vlan20`) internally at full wire speed without hairpinning out to an external router.

---

### Q9. What are the essential Linux routing commands?

**Difficulty:** Beginner | **Answer:** Modern Linux uses **`ip route`** (from `iproute2`, replacing legacy `route -n`) to view, add, delete, and test kernel routing decisions, along with `sysctl` to enable IP packet forwarding when acting as a router/gateway.

```bash
# View IPv4 and IPv6 routing tables
ip route show
ip -6 route show

# Ask the kernel WHICH route & source IP it will choose for a destination
ip route get 8.8.8.8

# Add and remove a static route temporarily
sudo ip route add 10.50.0.0/16 via 192.168.1.254 dev eth0
sudo ip route del 10.50.0.0/16

# Enable IPv4 routing/forwarding on a Linux router or NAT gateway
sudo sysctl -w net.ipv4.ip_forward=1
```

---

### Q10. What are the fundamentals of BGP, OSPF, and RIP?

**Difficulty:** Intermediate | **Answer:** **RIP**, **OSPF**, and **BGP** are the three classic dynamic routing protocols: **RIP** and **OSPF** are **IGPs** (Interior Gateway Protocols used *inside* one organization/AS), while **BGP** is the **EGP** (Exterior Gateway Protocol) that routes traffic *between* independent networks across the global Internet and cloud providers.

| Protocol | Type & Algorithm | Metric | Key Characteristics & Modern Usage |
| :--- | :--- | :--- | :--- |
| **RIP** (v2/ng) | IGP — Distance Vector (Bellman-Ford) | Hop count (max **15** hops) | Periodic full-table broadcasts every 30s; slow convergence; legacy/lab use only |
| **OSPF** | IGP — Link-State (Dijkstra SPF) | Interface **Bandwidth Cost** | Fast convergence; builds full topology map divided into **Areas** (`Area 0` backbone); standard inside enterprises/DCs |
| **BGP** (BGP-4) | EGP — Path Vector (TCP port **`179`**) | **AS-Path** & Policy Attributes | Routes between **Autonomous Systems (ASN)**; powers the global Internet, CDNs, AWS Direct Connect, and Kubernetes Calico/Cilium |
