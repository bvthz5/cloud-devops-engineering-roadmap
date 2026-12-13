# Chapter 12 — Network Troubleshooting

---

## ⚡ Chapter 12: Core Questions & Answers

### Q1. What are `ping` and ICMP?

**Difficulty:** Beginner | **Answer:** **`ping`** is the foundational network reachability and latency diagnostic tool powered by **ICMP (Internet Control Message Protocol)** at **Layer 3 (Network)**. It sends **ICMP Echo Request** (Type `8`) packets to a target IP and measures **Round-Trip Time (RTT)** and packet loss from returning **ICMP Echo Reply** (Type `0`) packets.

- **Key Practical Usage:**
  ```bash
  # Send 4 pings without reverse-DNS slowdown (-n)
  ping -c 4 -n 8.8.8.8
  ```
- **Important Caveat:** A successful `ping` proves **Layer 3 IP reachability** in both directions, *not* that an application port (like TCP `443`) is open. Conversely, a failed `ping` does *not* always mean a host is down—many firewalls and cloud security groups block ICMP while still allowing HTTPS!

---

### Q2. What are `traceroute` and `tracepath`?

**Difficulty:** Beginner | **Answer:** **`traceroute`** and **`tracepath`** map the exact **hop-by-hop Layer 3 router path** from your host to a destination by sending packets with incrementing **TTL (Time-To-Live)** values (`1, 2, 3, ...`) and recording the **ICMP Time Exceeded** replies returned by each intermediate router.

- **Key Differences:**
  - **`traceroute`:** Supports UDP (default on Linux), ICMP (`-I`), or TCP (`-T -p 443`, great when firewalls block UDP/ICMP!). Requires install (`traceroute` package) and root for `-I`/`-T`.
  - **`tracepath`:** Built into modern Linux (`iputils`), requires **no root privileges**, and automatically discovers **Path MTU** (detecting packet fragmentation bottlenecks!).
  - **`mtr` (My Traceroute):** Combines `ping` + `traceroute` continuously to spot intermittent per-hop packet loss.
- **Note on `* * *`:** Asterisks on a middle hop usually mean that router deprioritizes or blocks ICMP Time Exceeded replies—only worry if packet loss persists across *all subsequent hops* through the destination!

```bash
tracepath -n 8.8.8.8
sudo traceroute -T -p 443 github.com
```

---

### Q3. How do `ip` and `ifconfig` compare?

**Difficulty:** Beginner | **Answer:** **`ip`** (from **`iproute2`**) is the modern, actively maintained Linux utility for inspecting and configuring network interfaces, IP addresses, routes, VLANs, bridges, and ARP neighbors; **`ifconfig`** (from `net-tools`) is deprecated, lacks support for modern features (multiple IPs per interface, namespaces, VXLANs, policy routing), and is no longer pre-installed on many distributions.

| Task | Modern `ip` (`iproute2`) | Legacy `net-tools` |
| :--- | :--- | :--- |
| **List Interfaces & IPs** | `ip -br addr show` / `ip a` | `ifconfig -a` |
| **Bring Interface Up/Down** | `sudo ip link set eth0 up` | `sudo ifconfig eth0 up` |
| **Show Routing Table** | `ip route show` | `route -n` |
| **Show Neighbor / ARP Cache** | `ip neigh show` | `arp -n` |
| **Inspect Network Namespaces** | `ip netns exec ns1 ip a` | *(Not supported)* |

---

### Q4. How do `ss` and `netstat` compare?

**Difficulty:** Beginner | **Answer:** **`ss` (Socket Statistics)** is the modern replacement for **`netstat`** that queries the Linux kernel directly via **Netlink (`tcp_diag`)** to inspect listening ports, active TCP/UDP connections, socket states (`ESTABLISHED`, `TIME_WAIT`, `CLOSE_WAIT`), and owning PIDs—executing orders of magnitude faster on busy servers than `netstat` (which parses `/proc/net/*`).

- **Must-Know `ss` Commands:**
  ```bash
  # Show all listening TCP & UDP sockets with numeric ports and process names
  sudo ss -tulnp

  # Show established TCP connections with timers & memory queues
  ss -tnp state established

  # Summary count of sockets by state (spot CLOSE_WAIT or SYN-RECV spikes)
  ss -s
  ```
- **Flag Mnemonic (`-tulnp`):** `-t` (TCP), `-u` (UDP), `-l` (Listening), `-n` (Numeric ports/IPs—no slow DNS), `-p` (Owning Process/PID).

---

### Q5. How do `nslookup` and `dig` compare?

**Difficulty:** Beginner | **Answer:** Both **`nslookup`** and **`dig`** query DNS records, but **`dig` (Domain Information Groper)** is the industry-standard Linux/DevOps tool because it returns full, unambiguous DNS headers, TTLs, flags (`NOERROR`, `NXDOMAIN`, `SERVFAIL`), and query timings directly from `/etc/resolv.conf` or any specified nameserver.

- **Essential `dig` Commands:**
  ```bash
  # Standard lookup with clean IP-only output
  dig +short example.com A

  # Query a specific DNS server directly (bypass local resolver)
  dig @1.1.1.1 example.com A

  # Trace full resolution from Root -> TLD -> Authoritative
  dig +trace example.com

  # Query MX, TXT, NS, or Reverse PTR records
  dig example.com TXT +short
  dig -x 8.8.8.8 +short
  ```
- *Note:* `nslookup` remains handy when hopping onto minimal Windows or legacy containers where `dig` is unavailable.

---

### Q6. How do you use `tcpdump` for packet capture?

**Difficulty:** Intermediate | **Answer:** **`tcpdump`** is a powerful command-line packet analyzer for Linux that captures live frames/packets on any network interface, applies **BPF (Berkeley Packet Filter)** expressions to isolate exact traffic, and displays packet headers in real time or saves `.pcap` files for deep inspection in Wireshark.

- **Essential `tcpdump` One-Liners:**
  ```bash
  # Capture ICMP & ARP on eth0 without DNS resolution (-nn)
  sudo tcpdump -i eth0 -nn "icmp or arp"

  # Capture HTTPS traffic to/from a specific host
  sudo tcpdump -i any -nn "host 203.0.113.10 and port 443"

  # Save full packets (-s 0) to a .pcap file for Wireshark analysis
  sudo tcpdump -i eth0 -nn -s 0 -w /tmp/capture.pcap port 80 or port 443

  # Print ASCII HTTP/plaintext payloads (-A) on port 80
  sudo tcpdump -i eth0 -nn -A port 80
  ```
- **Pro Tip:** Always pass **`-nn`** (disables IP and port name resolution) so `tcpdump` doesn't stall generating reverse-DNS lookups during a production outage!

---

### Q7. What are Wireshark fundamentals?

**Difficulty:** Intermediate | **Answer:** **Wireshark** is the premier graphical packet analyzer used to open `.pcap`/`.pcapng` captures (or sniff live interfaces), dissect hundreds of protocols down to every bit, reconstruct full **TCP/HTTP streams**, and pinpoint subtle issues like **TCP retransmissions, Zero Window stalls, TLS handshake failures, and DNS timeouts**.

- **Core Wireshark Workflow & Display Filters (Different from `tcpdump` Capture Syntax!):**
  - Filter by IP: `ip.addr == 10.0.1.50` or `ip.src == 10.0.1.50`
  - Filter by Port / Protocol: `tcp.port == 443`, `dns`, `http`, `tls.handshake`
  - Spot TCP Problems Instantly: `tcp.analysis.flags` (highlights **retransmissions**, **duplicate ACKs**, **out-of-order**, and **zero window** in black/red!)
  - **Follow Stream:** Right-click any packet → *Follow → TCP Stream / TLS Stream* to view the complete conversation chronologically.

---

### Q8. How do `arp` and `ip neigh` work?

**Difficulty:** Beginner | **Answer:** **`ip neigh`** (modern `iproute2`) and **`arp`** (legacy `net-tools`) inspect and manage the Linux kernel's **Layer 2 neighbor cache** (ARP table for IPv4, NDP table for IPv6), which maps local subnet IP addresses to hardware MAC addresses.

- **Neighbor Cache States (`ip neigh show`):**
  - **`REACHABLE`:** Valid, recently verified IP ↔ MAC mapping.
  - **`STALE`:** Cached entry that hasn't been confirmed recently (still usable, will re-verify on next send).
  - **`INCOMPLETE` / `FAILED`:** Host sent ARP Requests and received **no ARP Reply**—a strong indicator of a down host, wrong VLAN, or wrong subnet mask!
- **Useful Commands:**
  ```bash
  ip neigh show
  # Flush stale ARP entries on eth0
  sudo ip neigh flush dev eth0
  ```

---

### Q9. What is a structured network troubleshooting methodology?

**Difficulty:** Intermediate | **Answer:** Rather than guessing randomly, engineers follow a **layered bottom-up (OSI L1 → L7) or split-path troubleshooting methodology**—isolating *where* communication breaks (local host, Layer 2 LAN, DNS, Layer 3 routing/NAT, Layer 4 firewall/port, or Layer 7 TLS/app) using fast targeted checks.

- **6-Step Production Network Triage Playbook:**
  1. **L1 / L2 — Link & Local Neighbor:** Is the interface `UP` with a valid IP and mask? (`ip -br a`, `ethtool eth0`, `ip neigh`).
  2. **L3 — Routing & Reachability:** Can you reach your Default Gateway, and does `ip route get <target>` pick the right path? (`ip route`, `ping`, `tracepath`).
  3. **L7 (Control) — DNS Resolution:** Does the hostname resolve to the expected IP? (`dig +short`, `/etc/resolv.conf`).
  4. **L4 — Port & Firewall Check:** Is the target process actually listening (`ss -tulnp`), and is the TCP handshake succeeding across firewalls/Security Groups? (`nc -vz host port`, `curl -v`).
  5. **L6 / L7 — TLS & Application Protocol:** Do certificates, SNI, host headers, and HTTP status codes succeed? (`openssl s_client -connect host:443`, `curl -Iv`).
  6. **Packet Proof:** If behavior is ambiguous, capture on both ends simultaneously with **`tcpdump -nn`** to prove whether packets never left, were dropped in transit, or were rejected by the target.
