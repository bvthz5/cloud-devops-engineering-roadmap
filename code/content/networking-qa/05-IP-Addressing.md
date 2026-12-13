# Chapter 05 — IP Addressing

---

## ⚡ Chapter 05: Core Questions & Answers

### Q1. What is an IP address?

**Difficulty:** Beginner | **Answer:** An **IP (Internet Protocol) address** is a unique **Layer 3 logical numerical identifier** assigned to a network interface so packets can be routed across interconnected networks (subnets, VPCs, and the Internet) from a source host to a destination host.

- **Two Core Functions of an IP Address:**
  1. **Network Identification:** Identifies *which* network/subnet the device belongs to (used by routers to forward packets toward the right network).
  2. **Host Identification:** Identifies the *specific interface* inside that network.
- **Why IP Is Needed Alongside MAC:** MAC addresses are flat, hardware-bound, and only work on a local Layer 2 segment. IP addresses are **hierarchical and routable**, allowing routers worldwide to reach `142.250.x.x` without knowing billions of individual MAC addresses.

---

### Q2. What is the structure of an IPv4 address?

**Difficulty:** Beginner | **Answer:** An **IPv4 address** is a **32-bit binary number** divided into **4 octets** (4 bytes of 8 bits each), displayed in human-readable **dotted-decimal notation** (e.g., `192.168.10.25`), where each octet ranges from **`0` to `255`**.

- **Binary to Dotted-Decimal Breakdown:**
  - Total address space: $2^{32} = 4,294,967,296$ (~4.29 billion) addresses.
  - Every IPv4 address is logically split (by its subnet mask / prefix) into a **Network Portion** (leftmost bits) and a **Host Portion** (rightmost bits).

```text
Dotted Decimal:     192    .    168    .    10     .    25
Binary (32 bits): 11000000 . 10101000 . 00001010 . 00011001
                  └─────────── Network ──────────┘ └─ Host ─┘  (with /24 mask)
```

---

### Q3. What are IPv6 fundamentals?

**Difficulty:** Intermediate | **Answer:** **IPv6** is the modern **128-bit** version of the Internet Protocol created to solve IPv4 address exhaustion, simplify packet headers for faster hardware routing, and provide native stateless autoconfiguration (**SLAAC**) and built-in **IPsec** support.

- **Key IPv6 Structure & Syntax Rules:**
  - **Size:** **128 bits** ($2^{128} \approx 3.4 \times 10^{38}$ addresses), written as **eight 16-bit hexadecimal groups** separated by colons (e.g., `2001:0db8:0000:0000:0000:ff00:0042:8329`).
  - **Compression Rules:**
    1. Omit leading zeros in each group (`0db8` → `db8`, `0042` → `42`).
    2. Replace *one* contiguous run of all-zero groups with **`::`** (used at most once per address).
    - Compressed example: `2001:db8::ff00:42:8329`.
- **Important IPv6 Address Types:**
  - **Global Unicast (`2000::/3`):** Publicly routable on the Internet.
  - **Link-Local (`fe80::/10`):** Automatically configured on every IPv6 interface for local segment communication (neighbor discovery/routing).
  - **Unique Local (`fc00::/7` / `fd00::/8`):** Private internal routing (similar to RFC 1918 in IPv4).
  - **Loopback (`::1/128`):** Equivalent to IPv4 `127.0.0.1`.

---

### Q4. What is the difference between a public IP and a private IP?

**Difficulty:** Beginner | **Answer:** A **public IP address** is globally unique and directly routable over the public Internet (allocated by IANA/RIRs via ISPs or cloud providers), whereas a **private IP address** (defined in **RFC 1918**) is reserved strictly for internal LANs, corporate networks, and cloud VPCs and is **never routed on the public Internet**.

- **RFC 1918 Private IPv4 Ranges (Memorize These!):**
  - **`10.0.0.0/8`** (`10.0.0.0` – `10.255.255.255`) — ~16.7 million IPs (widely used in AWS/GCP/Azure VPCs).
  - **`172.16.0.0/12`** (`172.16.0.0` – `172.31.255.255`) — ~1.04 million IPs (Docker default `172.17.0.0/16` lives here).
  - **`192.168.0.0/16`** (`192.168.0.0` – `192.168.255.255`) — 65,536 IPs (common home/small-office LANs).
- **How Private Hosts Reach the Internet:** Routers/NAT Gateways use **NAT (Network Address Translation)** to translate private internal IPs into the router's public IP when traffic exits to the Internet.

| Dimension | Public IP Address | Private IP Address (RFC 1918) |
| :--- | :--- | :--- |
| **Uniqueness** | Globally unique worldwide | Unique only inside your LAN / VPC (reusable across orgs) |
| **Internet Routability** | Routable across the public Internet | Dropped by public Internet routers |
| **Cost & Allocation** | Leased from ISP / Cloud provider (scarce IPv4) | Free to assign internally in any subnet |
| **Security Exposure** | Directly reachable unless firewalled | Shielded behind NAT / firewall by default |

---

### Q5. What is the difference between a static IP and a dynamic IP?

**Difficulty:** Beginner | **Answer:** A **static IP address** is manually configured (or reserved) and stays permanently fixed on a device across reboots, whereas a **dynamic IP address** is temporarily leased from a **DHCP server** pool and can change when the lease expires or the device reconnects.

- **When to Use Static vs Dynamic:**
  - **Static IP:** Essential for infrastructure endpoints whose address clients or DNS records depend on—**routers/gateways, DNS servers, database hosts, Kubernetes control-plane nodes, load balancers, and printers**.
  - **Dynamic IP (DHCP):** Ideal for **laptops, phones, workstations, and auto-scaling cloud instances/pods** where manual IP tracking does not scale.
- **Best of Both Worlds:** **DHCP Reservations** automatically hand out the exact same static IP to a specific MAC address while keeping central management in DHCP.

---

### Q6. What are loopback and link-local addresses?

**Difficulty:** Beginner | **Answer:** A **loopback address** routes traffic internally back to the *same host* without ever touching a physical NIC, while a **link-local address** is valid *only on a single local Layer 2 link/subnet* and is never forwarded by routers.

- **Loopback Addresses (`127.0.0.0/8` in IPv4, `::1/128` in IPv6):**
  - Most commonly **`127.0.0.1`** (`localhost`).
  - Handled completely inside the OS kernel's loopback interface (`lo`) for local service testing (`curl http://127.0.0.1:8080`) and verifying the host's TCP/IP stack is healthy.
- **Link-Local Addresses (`169.254.0.0/16` in IPv4, `fe80::/10` in IPv6):**
  - Valid only within the directly attached broadcast domain; routers never forward packets with link-local source or destination IPs.
  - **Cloud DevOps Example:** **`169.254.169.254`** is the famous link-local **Cloud Instance Metadata Service (IMDS)** IP used by AWS EC2, GCP, and Azure VMs to fetch instance identity and IAM credentials locally!

---

### Q7. What is APIPA?

**Difficulty:** Beginner | **Answer:** **APIPA (Automatic Private IP Addressing)** is a fallback mechanism (defined in RFC 3927) where an OS automatically self-assigns an IPv4 link-local address from **`169.254.0.1` to `169.254.255.254`** (subnet mask `255.255.0.0`) when configured for DHCP but **no DHCP server responds**.

- **How APIPA Works:**
  1. A device sends DHCP Discover broadcasts and receives no DHCP Offer.
  2. The OS picks a random IP in `169.254.1.0` – `169.254.254.255` and sends ARP probes to verify no neighbor is using it.
  3. It assigns that IP with **no default gateway**, allowing local link communication with other APIPA hosts—but **no Internet or cross-subnet access**.
- **Troubleshooting Signal:** Seeing an IP like `169.254.x.x` on a host immediately tells you: *"This machine cannot reach its DHCP server"* (check VLANs, switch ports, DHCP daemon, or DHCP relay).

---

### Q8. What are IPv4 address classes and classless addressing?

**Difficulty:** Beginner | **Answer:** **Classful addressing** (the original 1981 IPv4 design) divided IP space into rigid fixed-size blocks (**Classes A, B, C, D, E**) based on the first octet, whereas **classless addressing (CIDR — Classless Inter-Domain Routing)** eliminated fixed class boundaries in 1993 to allow flexible, variable-length subnet masks.

- **Legacy IPv4 Address Classes:**
  - **Class A (`1.0.0.0` – `126.255.255.255`, default `/8`):** Huge networks (~16.7M hosts each); first bit `0`.
  - **Class B (`128.0.0.0` – `191.255.255.255`, default `/16`):** Medium networks (65,534 hosts); first bits `10`.
  - **Class C (`192.0.0.0` – `223.255.255.255`, default `/24`):** Small networks (254 hosts); first bits `110`.
  - **Class D (`224.0.0.0` – `239.255.255.255`):** Reserved for **Multicast**; first bits `1110`.
  - **Class E (`240.0.0.0` – `255.255.255.255`):** Reserved for experimental/research use (`255.255.255.255` = limited broadcast).
- **Why Classless (CIDR) Replaced Classes:** Classful boundaries caused massive IP waste (an organization needing 500 IPs had to take a Class B of 65,534 IPs!) and bloated Internet routing tables. Classless addressing allows exact sizing like `/23` (510 hosts) and **route aggregation (supernetting)**.

---

### Q9. What is CIDR notation?

**Difficulty:** Beginner | **Answer:** **CIDR (Classless Inter-Domain Routing) notation** represents an IP network by appending a slash and a **prefix length** (`/<bits>`) to an IP address—such as `10.20.0.0/16` or `192.168.1.0/24`—indicating exactly how many leading bits form the **Network ID** versus the **Host ID**.

- **How to Read CIDR Notation:**
  - In `192.168.1.0/24`:
    - **`/24`** means the first **24 bits** are the network prefix (`255.255.255.0`), and the remaining $32 - 24 = \mathbf{8\text{ bits}}$ identify hosts ($2^8 = 256$ total IPs, 254 usable).
  - In `10.0.0.0/16` (typical AWS/GCP VPC):
    - **`/16`** means **16 network bits** (`255.255.0.0`) and **16 host bits** ($2^{16} = 65,536$ IPs).
  - Special single-host CIDR: **`/32`** (`255.255.255.255`) represents **one exact IPv4 address** (commonly used in firewall rules and cloud security groups, e.g., `203.0.113.5/32`).
  - Default route CIDR: **`0.0.0.0/0`** matches **all IPv4 addresses**.

| CIDR Prefix | Subnet Mask | Host Bits | Total Addresses | Usable Host IPs |
| :--- | :--- | :--- | :--- | :--- |
| **`/24`** | `255.255.255.0` | 8 | 256 | 254 |
| **`/25`** | `255.255.255.128` | 7 | 128 | 126 |
| **`/26`** | `255.255.255.192` | 6 | 64 | 62 |
| **`/28`** | `255.255.255.240` | 4 | 16 | 14 |
| **`/30`** | `255.255.255.252` | 2 | 4 | 2 (Point-to-Point links) |
| **`/32`** | `255.255.255.255` | 0 | 1 | 1 (Single host route/ACL) |
