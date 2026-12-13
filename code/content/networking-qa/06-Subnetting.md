# Chapter 06 — Subnetting

---

## ⚡ Chapter 06: Core Questions & Answers

### Q1. What is subnetting and why is it used?

**Difficulty:** Beginner | **Answer:** **Subnetting** is the practice of dividing a larger IP network block into multiple smaller, logically isolated subnetworks (**subnets**) by borrowing bits from the host portion of the address and adding them to the network prefix.

- **Key Benefits of Subnetting:**
  1. **Reduces IP Waste:** Allocates right-sized blocks (e.g., `/28` for a small database subnet instead of wasting a full `/24`).
  2. **Isolates Broadcast Domains:** Limits Layer 2 broadcast traffic (ARP, DHCP) to each subnet, improving network performance.
  3. **Enforces Security Boundaries:** Allows routers, firewalls, and cloud NACLs/Security Groups to separate **public**, **private application**, and **isolated database** tiers.
  4. **Simplifies Routing (Route Summarization):** Contiguous subnets aggregate cleanly into a single parent CIDR entry in routing tables.

---

### Q2. What is a subnet mask?

**Difficulty:** Beginner | **Answer:** A **subnet mask** is a 32-bit value paired with an IPv4 address (e.g., `255.255.255.0`) consisting of a contiguous string of binary **`1`s** (marking the **Network/Subnet bits**) followed by binary **`0`s** (marking the **Host bits**).

- **How an OS Uses the Subnet Mask:**
  - When a host sends a packet to a target IP, the OS performs a **bitwise `AND`** between its own IP and its subnet mask, and between the destination IP and its subnet mask.
  - **Same Network Result:** Target is on the local LAN → send directly via ARP + Layer 2 frame.
  - **Different Network Result:** Target is remote → forward the packet to the **Default Gateway (Router)**.

```text
Subnet Mask /26 = 255.255.255.192
Binary: 11111111.11111111.11111111.11000000
        └──────── 26 Network Bits ─┘└─6 Host─┘
```

---

### Q3. What are the Network ID and Host ID?

**Difficulty:** Beginner | **Answer:** Every IP address is partitioned by its subnet mask into two parts: the **Network ID** (the leading bits shared by all devices in that subnet) and the **Host ID** (the trailing bits uniquely identifying a specific interface inside that subnet).

- **Example (`192.168.10.45/24`):**
  - **Subnet Mask:** `255.255.255.0` (`/24`).
  - **Network ID:** `192.168.10.0` (calculated via `IP AND Mask`).
  - **Host ID:** `.45` (host bits `00101101`).
- **Rule:** Two devices can communicate directly at Layer 2 **only** if they share the exact same Network ID (and VLAN).

---

### Q4. What are network and broadcast addresses in a subnet?

**Difficulty:** Beginner | **Answer:** Within any IPv4 subnet, the **first** address (all host bits = `0`) is reserved as the **Network Address**, and the **last** address (all host bits = `1`) is reserved as the **Broadcast Address**; neither may be assigned to a regular host interface.

- **Example for `192.168.1.64/26` (Block size = 64):**
  - **Network Address (First IP):** `192.168.1.64` (host bits `000000`) — identifies the subnet in routing tables.
  - **Usable Host Range:** `192.168.1.65` – `192.168.1.126` (62 usable IPs).
  - **Broadcast Address (Last IP):** `192.168.1.127` (host bits `111111`) — delivers packets to every host inside that `/26` subnet.
- *(Note: Cloud providers like AWS/GCP/Azure also reserve 2–3 additional IPs per subnet for the VPC router, DNS, and future use.)*

---

### Q5. How do you calculate host capacity for a subnet?

**Difficulty:** Beginner | **Answer:** To calculate the number of hosts a subnet can hold, determine the number of **host bits** ($h = 32 - \text{prefix}$): **Total IPs** $= 2^h$, and **Usable Host IPs** $= 2^h - 2$ (subtracting the Network and Broadcast addresses).

- **Step-by-Step Formula & Examples:**
  - **For `/24`:** $h = 32 - 24 = 8$ bits → $2^8 - 2 = 256 - 2 = \mathbf{254}$ usable hosts.
  - **For `/26`:** $h = 32 - 26 = 6$ bits → $2^6 - 2 = 64 - 2 = \mathbf{62}$ usable hosts.
  - **For `/28`:** $h = 32 - 28 = 4$ bits → $2^4 - 2 = 16 - 2 = \mathbf{14}$ usable hosts.
  - **For `/30`:** $h = 32 - 30 = 2$ bits → $2^2 - 2 = 4 - 2 = \mathbf{2}$ usable hosts (ideal for point-to-point router links).
- **Reverse Question ("Need $N$ hosts, what prefix?"):** Find the smallest $h$ where $2^h - 2 \ge N$, then Prefix $= 32 - h$.
  - *Example:* Need **50 hosts** → $2^5 - 2 = 30$ (too small), $2^6 - 2 = 62 \ge 50$ → $h = 6$ → **`/26` (`255.255.255.192`)**.

---

### Q6. How do you perform CIDR calculations quickly?

**Difficulty:** Intermediate | **Answer:** The fastest way to solve any CIDR problem mentally is the **Magic Number (Block Size) Method**: find the "interesting octet" (the octet where the mask is not `255` or `0`), compute **`Block Size = 256 - MaskOctet`**, and list multiples of that block size.

- **4-Step Mental Method (`172.16.45.138/27`):**
  1. **Convert `/27` to Mask:** 24 bits (`255.255.255`) + 3 bits in the 4th octet (`11100000` = `128+64+32 = 224`) → **`255.255.255.224`**.
  2. **Find Block Size:** $256 - 224 = \mathbf{32}$ (in the 4th octet).
  3. **Find Subnet Boundaries (multiples of 32):** `0, 32, 64, 96, 128, 160, ...` Since `138` falls between `128` and `160`:
     - **Network ID:** `172.16.45.128`
     - **Next Subnet:** `172.16.45.160`
  4. **Broadcast & Usable Range:**
     - **Broadcast Address:** `172.16.45.159` (one less than next subnet `160`)
     - **Usable Hosts:** `172.16.45.129` – `172.16.45.158` (**30 usable hosts**).

---

### Q7. What is VLSM (Variable Length Subnet Masking)?

**Difficulty:** Intermediate | **Answer:** **VLSM (Variable Length Subnet Masking)** is the technique of subnetting a parent network into **sub-blocks of different prefix lengths** (different sizes) to match each segment's exact host requirements without wasting IP addresses.

- **VLSM Allocation Rule:** Always allocate subnets in **descending order of host count (largest requirement first)** so blocks align cleanly on binary power-of-2 boundaries without overlapping.
- **Example — Splitting `192.168.10.0/24` with VLSM:**
  1. **App Tier (needs 100 hosts) → `/25` (128 IPs, 126 usable):** `192.168.10.0/25` (`192.168.10.0` – `.127`).
  2. **DB Tier (needs 50 hosts) → `/26` (64 IPs, 62 usable):** `192.168.10.128/26` (`192.168.10.128` – `.191`).
  3. **Mgmt Tier (needs 20 hosts) → `/27` (32 IPs, 30 usable):** `192.168.10.192/27` (`192.168.10.192` – `.223`).
  4. **Router P2P Link (needs 2 hosts) → `/30` (4 IPs, 2 usable):** `192.168.10.224/30` (`192.168.10.224` – `.227`).
  - *Remaining unallocated space:* `192.168.10.228` – `.255` preserved for future growth!

---

### Q8. Walk through practical subnetting exercises.

**Difficulty:** Intermediate | **Answer:** Practicing concrete scenarios builds speed for interviews and cloud VPC design. Below are three real-world subnetting exercises solved step by step.

- **Exercise 1 — Analyze `10.1.8.200/22`:**
  - `/22` = `255.255.252.0` (mask splits the **3rd octet**: `252`).
  - Block size in 3rd octet = $256 - 252 = \mathbf{4}$ (`0, 4, 8, 12, ...`).
  - **Network ID:** `10.1.8.0` | **Next Network:** `10.1.12.0`
  - **Broadcast:** `10.1.11.255`
  - **Usable Range:** `10.1.8.1` – `10.1.11.254` ($2^{10} - 2 = \mathbf{1022}$ usable hosts).

- **Exercise 2 — Split `10.0.0.0/16` into 4 Equal VPC Subnets (2 Public, 2 Private):**
  - Need 4 subnets → borrow **2 bits** ($2^2 = 4$) → new prefix $= 16 + 2 = \mathbf{/18}$ (`255.255.192.0`, block size `64` in the 2nd octet, 16,382 usable IPs each):
    1. `10.0.0.0/18` (`10.0.0.0` – `10.0.63.255`) — Public Subnet AZ-1
    2. `10.0.64.0/18` (`10.0.64.0` – `10.0.127.255`) — Public Subnet AZ-2
    3. `10.0.128.0/18` (`10.0.128.0` – `10.0.191.255`) — Private Subnet AZ-1
    4. `10.0.192.0/18` (`10.0.192.0` – `10.0.255.255`) — Private Subnet AZ-2

- **Exercise 3 — Are `192.168.5.70/26` and `192.168.5.120/26` on the same subnet?**
  - `/26` block size = $256 - 192 = 64$ (`0, 64, 128, ...`).
  - `70` is in `192.168.5.64/26` (`.64` to `.127`).
  - `120` is also in `192.168.5.64/26` (`.64` to `.127`).
  - **Result:** **Yes**, both hosts share the same subnet (`192.168.5.64/26`) and can reach each other directly without a router!
