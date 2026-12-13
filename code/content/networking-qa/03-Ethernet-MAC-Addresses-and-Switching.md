# Chapter 03 — Ethernet, MAC Addresses and Switching

---

## ⚡ Chapter 03: Core Questions & Answers

### Q1. What is Ethernet?

**Difficulty:** Beginner | **Answer:** **Ethernet** (standardized as **IEEE 802.3**) is the dominant wired Local Area Network (LAN) technology defining both **Layer 1 (Physical)** signaling (copper twisted-pair and optical fiber) and **Layer 2 (Data Link)** framing and MAC addressing for communication within a local network segment.

- **Key Evolution & Standards:**
  - Invented by Bob Metcalfe at Xerox PARC in the 1970s; evolved from shared coaxial bus networks using **CSMA/CD** (Carrier Sense Multiple Access with Collision Detection) to modern **full-duplex switched Ethernet** where collisions no longer occur.
  - Common link speeds: **100 Mbps** (`100BASE-TX`), **1 Gbps** (`1000BASE-T` over Cat5e/Cat6), **10 Gbps** (`10GBASE-T` / `10GBASE-SR` fiber), **25/40/100/400 Gbps** in modern cloud data centers.
- **Why It Dominates:** Simple plug-and-play operation, backward compatibility across speeds via **auto-negotiation**, low cost, and universal OS/switch/hypervisor support.

---

### Q2. What is an Ethernet frame and what fields does it contain?

**Difficulty:** Beginner | **Answer:** An **Ethernet frame** is the Layer 2 Data Link Protocol Data Unit (PDU) that wraps a Layer 3 IP packet for hop-by-hop delivery across a local network link.

- **Standard IEEE 802.3 / Ethernet II Frame Structure:**
  1. **Preamble + SFD (7 + 1 = 8 bytes):** Alternating `1010...` bits ending with Start Frame Delimiter (`10101011`) to synchronize the receiver's clock (stripped by the NIC).
  2. **Destination MAC Address (6 bytes):** Hardware address of the next-hop receiver (or broadcast `ff:ff:ff:ff:ff:ff`).
  3. **Source MAC Address (6 bytes):** Hardware address of the sending NIC.
  4. **802.1Q VLAN Tag (Optional, 4 bytes):** Inserted on trunk links to carry VLAN ID (`TPID 0x8100` + `VID`).
  5. **EtherType (2 bytes):** Identifies the encapsulated Layer 3 protocol (`0x0800` = IPv4, `0x86DD` = IPv6, `0x0806` = ARP).
  6. **Payload / Data (46 – 1500 bytes):** The encapsulated Layer 3 packet (padded to 46 bytes minimum so total frame is ≥ 64 bytes; jumbo frames extend payload up to ~9000 bytes).
  7. **FCS — Frame Check Sequence (4 bytes):** A 32-bit **CRC** checksum used by the receiving NIC/switch to detect corrupted frames and drop them silently.

```text
┌──────────┬──────────┬──────────┬───────────┬─────────────────┬─────────┐
│ Preamble │ Dest MAC │ Src MAC  │ EtherType │ Payload (L3)    │   FCS   │
│ (8 B)    │  (6 B)   │  (6 B)   │   (2 B)   │ (46 – 1500 B)   │  (4 B)  │
└──────────┴──────────┴──────────┴───────────┴─────────────────┴─────────┘
```

---

### Q3. What is a MAC address?

**Difficulty:** Beginner | **Answer:** A **MAC (Media Access Control) address** is a unique **48-bit (6-byte)** Layer 2 hardware identifier burned into a Network Interface Card (NIC) (or assigned to a virtual NIC/container `veth`), written as 12 hexadecimal digits such as `00:1A:2B:3C:4D:5E` or `00-1A-2B-3C-4D-5E`.

- **Anatomy of a 48-bit MAC Address:**
  - **First 24 bits (3 bytes) — OUI (Organizationally Unique Identifier):** Assigned by IEEE to the hardware vendor (e.g., Intel, Mellanox, VMware, QEMU).
  - **Last 24 bits (3 bytes) — NIC Specific:** Unique serial identifier assigned by the manufacturer.
  - **Special Control Bits in Byte 0:**
    - Bit 0 (LSB of first byte): `0` = Unicast, `1` = Multicast/Broadcast.
    - Bit 1: `0` = Universally Administered (UAA, burned-in), `1` = Locally Administered (LAA, software/VM/privacy MAC).
- **MAC vs IP Scope:** A MAC address is **flat and local**—it only matters within the current Layer 2 broadcast domain. An IP address is **hierarchical and global** across routed networks.

```bash
# Inspect MAC addresses on Linux
ip link show
```

---

### Q4. What is the difference between unicast, multicast, and broadcast?

**Difficulty:** Beginner | **Answer:** **Unicast**, **multicast**, and **broadcast** describe how a sender targets receivers on a network—one-to-one, one-to-many-subscribers, or one-to-all.

- **Detailed Comparison:**
  1. **Unicast (1-to-1):** A frame/packet sent from one source to a single specific destination MAC/IP (e.g., browser fetching HTTPS from a web server). Switches forward unicast frames out **only the single learned port**.
  2. **Multicast (1-to-Group):** Traffic sent once to a multicast group address (IPv4 `224.0.0.0/4`, Ethernet MAC starting with `01:00:5E:...`) and delivered *only* to hosts subscribed to that group (via **IGMP**). Used for video streaming, OSPF/VRRP routing updates, and service discovery (`mDNS`).
  3. **Broadcast (1-to-All):** Traffic delivered to *every* host in the same Layer 2 broadcast domain using MAC `ff:ff:ff:ff:ff:ff` (or subnet broadcast IP). Used by **ARP** and **DHCP Discover**. Switches flood broadcasts out all ports in the VLAN (except the ingress port); **routers block Layer 2 broadcasts**.

| Mode | Delivery Pattern | Layer 2 MAC Example | Layer 3 IPv4 Example | Switch Behavior |
| :--- | :--- | :--- | :--- | :--- |
| **Unicast** | One → One | `3c:52:82:1a:90:12` | `192.168.1.50` | Forwards to single port (floods only if unknown) |
| **Multicast** | One → Subscribed Group | `01:00:5e:00:00:05` | `224.0.0.5` (OSPF) | Forwards only to subscribed ports (with IGMP snooping) |
| **Broadcast** | One → All in Subnet/VLAN | `ff:ff:ff:ff:ff:ff` | `192.168.1.255` / `255.255.255.255` | Floods out all ports in same VLAN |

---

### Q5. How does switch architecture work?

**Difficulty:** Intermediate | **Answer:** A **network switch** is a high-speed, hardware-accelerated Layer 2 forwarding device built around **ASICs (Application-Specific Integrated Circuits)** and dedicated per-port **full-duplex** channels that inspect incoming Ethernet frames and switch them concurrently between ports at wire speed.

- **Key Architectural Components & Functions:**
  - **Control Plane (CPU):** Runs management OS, CLI/API, Spanning Tree Protocol (STP), LLDP, and LACP.
  - **Data Plane (Switching Fabric / ASICs):** Uses hardware TCAM/CAM tables to forward millions of frames per second with microsecond latency.
  - **Forwarding Modes:**
    - **Store-and-Forward (Standard):** Buffers the entire frame, validates the **FCS/CRC**, drops corrupted frames, then forwards.
    - **Cut-Through:** Reads just the destination MAC (first 14 bytes) and begins forwarding immediately for ultra-low latency (used in HFT/HPC fabrics).
  - **Domain Isolation:** Every switch port is its own separate **collision domain** (allowing simultaneous full-duplex send/receive), while all ports in the same VLAN share one **broadcast domain**.

---

### Q6. What is a MAC address table and how does a switch learn it?

**Difficulty:** Beginner | **Answer:** A **MAC address table** (also called a **CAM — Content Addressable Memory table**) is an in-memory lookup database maintained by a switch that maps each learned **MAC address** to the specific **switch port** (and VLAN) where that device resides.

- **The 4-Step Switch Forwarding Logic:**
  1. **Learn (Source MAC):** When a frame arrives on Port `Gi0/1`, the switch inspects the **Source MAC** and records `Source MAC -> Port Gi0/1` with an aging timer (typically 300 seconds).
  2. **Lookup (Destination MAC):** The switch checks the **Destination MAC** in its MAC table:
     - **Known Unicast (Hit):** Forwards the frame *only* out the mapped port.
     - **Unknown Unicast (Miss):** Floods the frame out all other ports in the same VLAN until the target replies and its MAC is learned.
     - **Broadcast / Multicast:** Floods out all other ports in the VLAN (unless filtered by IGMP snooping).

```text
MAC Address Table (Switch CAM):
┌───────────────────┬──────────┬──────┬──────────┐
│ MAC Address       │ Port     │ VLAN │ Aging    │
├───────────────────┼──────────┼──────┼──────────┤
│ aa:bb:cc:11:22:01 │ eth1     │  10  │ 280s     │
│ aa:bb:cc:11:22:02 │ eth2     │  10  │ 295s     │
└───────────────────┴──────────┴──────┴──────────┘
```

---

### Q7. What is ARP and how does address resolution work?

**Difficulty:** Beginner | **Answer:** **ARP (Address Resolution Protocol)** is a Layer 2/3 helper protocol for IPv4 that resolves a known **IPv4 address** on the local subnet into its corresponding **Layer 2 MAC address**, enabling the sender to construct an Ethernet frame. *(IPv6 replaces ARP with **NDP — Neighbor Discovery Protocol** over ICMPv6).*

- **Step-by-Step ARP Resolution (`10.0.0.10` wants to reach `10.0.0.20`):**
  1. Host `10.0.0.10` checks its local **ARP cache** (`ip neigh show` / `arp -a`). If missing:
  2. **ARP Request (Broadcast):** Host `10.0.0.10` broadcasts an Ethernet frame (`Dest MAC: ff:ff:ff:ff:ff:ff`): *"Who has IP `10.0.0.20`? Tell `10.0.0.10` (MAC `aa:aa:...`)."*
  3. **ARP Reply (Unicast):** Only `10.0.0.20` responds directly via unicast: *"I am `10.0.0.20`, my MAC is `bb:bb:...`."*
  4. Both hosts cache the IP ↔ MAC mapping temporarily in their ARP tables, and `10.0.0.10` transmits the queued IP packets.
- **Note on Remote Subnets:** If the target IP is on a *different* subnet (e.g., `8.8.8.8`), the host uses ARP to find the MAC address of its **Default Gateway (Router)**, not the remote server.

```bash
# View and test ARP neighbor cache on Linux
ip neigh show
arping -I eth0 10.0.0.20
```

---

### Q8. What are VLAN fundamentals?

**Difficulty:** Intermediate | **Answer:** A **VLAN (Virtual Local Area Network, IEEE 802.1Q)** logically segments a single physical switch (or group of switches) into multiple isolated Layer 2 **broadcast domains**, allowing devices in separate departments or security tiers (e.g., `Prod`, `DB`, `Guest`) to share switch hardware without seeing each other's Layer 2 traffic.

- **Why Organizations Use VLANs:**
  1. **Security & Isolation:** Broadcasts, ARP traffic, and lateral Layer 2 movement stay strictly inside each VLAN. Traffic between VLANs *must* pass through a **Router or Layer 3 Switch** (where firewall/ACL policies apply).
  2. **Broadcast Containment:** Shrinks the size of broadcast domains so ARP/broadcast storms do not saturate every host.
  3. **Logical Grouping Without Rewiring:** Ports on different physical floors can belong to the same VLAN (`VLAN 20 — Engineering`).
- **802.1Q Tagging:** When frames travel between switches, a **4-byte 802.1Q tag** carrying the 12-bit **VLAN ID (1–4094)** is inserted into the Ethernet header.

---

### Q9. What is the difference between access ports and trunk ports?

**Difficulty:** Beginner | **Answer:** An **access port** carries traffic for a **single VLAN** using standard untagged Ethernet frames (connecting end devices like servers, laptops, and printers), whereas a **trunk port** carries traffic for **multiple VLANs simultaneously** over a single physical link using **IEEE 802.1Q VLAN tags** (connecting switches to switches, routers, or hypervisor hosts).

- **How They Work Together:**
  - On an **Access Port**, the switch strips the VLAN tag before sending the frame to the endpoint, and tags incoming untagged frames internally with the port's configured VLAN ID.
  - On a **Trunk Port**, each frame keeps its 4-byte `802.1Q` header specifying which VLAN it belongs to (except the optional **Native VLAN**, which travels untagged).

```text
[Server A (VLAN 10)] ──(Access: Untagged)──► [ Switch 1 ] ═══(Trunk: 802.1Q Tags: 10, 20)═══► [ Switch 2 ]
[Server B (VLAN 20)] ──(Access: Untagged)──►                                                        │
                                                                          (Access VLAN 20) ◄────────┘
```

| Feature | Access Port | Trunk Port |
| :--- | :--- | :--- |
| **VLANs Carried** | Exactly **one** VLAN | **Multiple** VLANs (allowed VLAN list) |
| **Frame Tagging** | **Untagged** on the wire | **Tagged** with IEEE 802.1Q (4-byte header) |
| **Typical Connected Devices** | PCs, printers, bare-metal hosts, IP phones | Switch-to-switch uplinks, routers (Router-on-a-Stick), ESXi/KVM hypervisors |
| **Security Best Practice** | Disable DTP/negotiation; restrict MAC count (port security) | Restrict allowed VLANs; change/avoid default Native VLAN 1 |
