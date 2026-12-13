# Chapter 07 — DHCP

---

## ⚡ Chapter 07: Core Questions & Answers

### Q1. What is DHCP?

**Difficulty:** Beginner | **Answer:** **DHCP (Dynamic Host Configuration Protocol)** is a Layer 7 (Application) client-server protocol running over **UDP** (Server port **`67`**, Client port **`68`**) that automatically assigns **IP addresses, subnet masks, default gateways, DNS servers, and lease durations** to devices joining a network—eliminating manual IP configuration and IP conflicts.

- **Key Benefits:**
  - **Zero-Touch Onboarding:** Laptops, VMs, IoT devices, and servers obtain valid network settings automatically upon boot.
  - **Prevents Duplicate IPs:** The DHCP server tracks active leases in a central pool so two clients do not receive the same IP.
  - **Centralized Updates:** Changing a DNS server or gateway IP in DHCP automatically propagates to all clients on renewal.

---

### Q2. What is DHCP architecture?

**Difficulty:** Beginner | **Answer:** **DHCP architecture** consists of three main components working across local or routed subnets: **DHCP Clients** (endpoints requesting IP config), **DHCP Servers** (maintaining address scopes, reservations, and lease databases), and optional **DHCP Relay Agents** (forwarding DHCP broadcasts across routers).

- **Core Components:**
  1. **DHCP Client:** Host NIC/OS daemon (e.g., `dhclient`, `systemd-networkd`, `NetworkManager`) sending requests on UDP port `68`.
  2. **DHCP Server:** Authoritative service (router, `isc-dhcp-server`/`kea`, `dnsmasq`, Windows DHCP, or cloud VPC DHCP) listening on UDP port `67`, managing **Scopes (IP pools)**, **Exclusions**, **Options** (Router `3`, DNS `6`), and **Lease tables**.
  3. **DHCP Relay Agent (RFC 1542 / `ip helper-address`):** Converts Layer 2 client broadcasts into **unicast** UDP packets forwarded to a centralized DHCP server in another subnet.

---

### Q3. What is the DHCP DORA process?

**Difficulty:** Beginner | **Answer:** **DORA** is the 4-step message exchange used by a DHCP client to obtain a new IP lease from a DHCP server: **D**iscover → **O**ffer → **R**equest → **A**cknowledgment.

```text
  DHCP Client (UDP :68)                              DHCP Server (UDP :67)
         │                                                    │
         ├──── 1. DHCPDISCOVER (Broadcast 255.255.255.255) ──►│  "Any DHCP server out there?"
         │                                                    │
         │◄─── 2. DHCPOFFER    (IP + Mask + GW + Lease) ──────┤  "Here is 192.168.1.50 for 24h"
         │                                                    │
         ├──── 3. DHCPREQUEST  (Broadcast: Accept .50) ──────►│  "I accept 192.168.1.50!"
         │                                                    │
         │◄─── 4. DHCPACK      (Final confirmation) ──────────┤  "Lease committed. All yours!"
```

- **Why Step 3 (`DHCPREQUEST`) Is Still Broadcast:** Multiple DHCP servers may reply with `DHCPOFFER`s. Broadcasting the `DHCPREQUEST` with the chosen server's identifier tells the winning server to commit the lease *and* notifies all other DHCP servers to withdraw their unchosen offers back to their pools.

---

### Q4. How do DHCP Discover and DHCP Offer work?

**Difficulty:** Beginner | **Answer:** **DHCP Discover** and **DHCP Offer** form the initial discovery phase of DORA, allowing an unconfigured host (which does not yet have an IP address) to locate available DHCP servers and receive proposed IP configurations.

- **1. `DHCPDISCOVER` (Client → Broadcast):**
  - Source IP: **`0.0.0.0`** (client has no IP yet), Source Port: `UDP 68`.
  - Destination IP: **`255.255.255.255`** (Layer 2 MAC `ff:ff:ff:ff:ff:ff`), Destination Port: `UDP 67`.
  - Contains the client's **MAC address** and a random **Transaction ID (`xid`)** so the client can match replies.
- **2. `DHCPOFFER` (Server → Client):**
  - Every reachable DHCP server selects an available IP from its pool (often verifying via ICMP ping that it isn't already taken) and replies with a **`DHCPOFFER`** containing:
    - Offered IPv4 address (`yiaddr`)
    - Subnet mask, Default Gateway (Option `3`), DNS servers (Option `6`)
    - Lease duration (Option `51`) and Server Identifier (Option `54`).

---

### Q5. How do DHCP Request and DHCP Acknowledgement work?

**Difficulty:** Beginner | **Answer:** **DHCP Request** and **DHCP Acknowledgement (`DHCPACK`)** finalize the lease agreement so the client can legally configure its NIC and start sending IP traffic.

- **3. `DHCPREQUEST` (Client → Broadcast):**
  - The client selects one `DHCPOFFER` and broadcasts a `DHCPREQUEST` containing the chosen server's IP (Option `54`) and the requested IP (Option `50`).
  - All other DHCP servers see they were *not* chosen and return their offered IPs to their available pools.
- **4. `DHCPACK` (or `DHCPNAK`) (Server → Client):**
  - The selected server marks the IP as **leased** in its lease database (bound to the client's MAC and lease expiry timestamp) and returns **`DHCPACK`**.
  - Upon receiving `DHCPACK`, the client runs a quick **Gratuitous ARP** check to confirm zero IP conflicts, then binds the IP, mask, route, and DNS to its interface.
  - *(If the requested IP is invalid or already taken, the server sends **`DHCPNAK`**, forcing the client to restart DORA.)*

---

### Q6. How do DHCP lease and renewal work?

**Difficulty:** Intermediate | **Answer:** A **DHCP lease** grants a client temporary permission to use an IP address for a fixed duration (e.g., 1 hour to 7 days). To keep its IP seamlessly without dropping active TCP connections, the client follows two automatic timers: **T1 (50% of lease)** and **T2 (87.5% of lease)**.

- **The Renewal Timeline:**
  1. **T1 Timer (50% of Lease Time Elapsed):** The client sends a **unicast `DHCPREQUEST`** directly to the *original* DHCP server asking to extend the lease. If the server replies with `DHCPACK`, the lease timer resets to 100%.
  2. **T2 Timer (87.5% of Lease Time Elapsed — Rebinding State):** If the original server never answered T1 (e.g., it crashed), the client **broadcasts `DHCPREQUEST`** so *any* backup DHCP server on the subnet can renew or re-issue a valid lease.
  3. **100% Lease Expiration:** If neither T1 nor T2 succeeds before expiry, the client must **immediately unbind the IP** (`0.0.0.0` or APIPA `169.254.x.x`) and restart DORA from scratch.
- **Explicit Release:** When shutting down cleanly, a client may send **`DHCPRELEASE`** so the server frees the IP immediately.

---

### Q7. What is a DHCP reservation?

**Difficulty:** Beginner | **Answer:** A **DHCP reservation** (also called a **static DHCP lease**) binds a specific IP address permanently to a device's **MAC address** inside the DHCP server configuration, ensuring that device receives the **exact same IP every time** it runs DORA while still receiving central gateway/DNS option updates automatically.

- **Key Advantages Over Manual Static IPs:**
  - **Centralized Control:** All IP assignments live in one DHCP config file/database rather than scattered across individual hosts.
  - **Zero Risk of Collision:** The DHCP server never assigns a reserved IP to any other dynamic client.
  - **Ideal Targets:** Network printers, NAS boxes, hypervisors, lab servers, and IoT gateways.

```ini
# Example in dnsmasq (/etc/dnsmasq.conf)
dhcp-host=aa:bb:cc:11:22:33,192.168.10.50,db-node-01
```

---

### Q8. What is a DHCP relay agent and why is it needed?

**Difficulty:** Intermediate | **Answer:** A **DHCP relay agent** is a router or host service that listens for local Layer 2 **`DHCPDISCOVER` broadcasts** on a subnet without a DHCP server and forwards them as **unicast packets** across routed networks to a centralized DHCP server in another subnet.

- **Why It Is Needed:** Routers block Layer 2 broadcasts (`255.255.255.255`) by default. Without a relay agent, every single VLAN/subnet in an enterprise would require its own dedicated DHCP server.
- **How Relaying Works (`giaddr`):**
  1. Client on Subnet A (`10.1.10.0/24`) broadcasts `DHCPDISCOVER`.
  2. Subnet A's router (configured with `ip helper-address 10.1.99.5` or `dhcrelay`) intercepts the broadcast, stamps its own Subnet A interface IP into the **`giaddr` (Gateway IP Address)** field, and forwards it via **unicast** to the central DHCP server (`10.1.99.5`).
  3. The DHCP server reads **`giaddr` (`10.1.10.1`)** to automatically select an IP from the matching `10.1.10.0/24` pool and sends `DHCPOFFER` back to the relay agent, which delivers it onto Subnet A.

---

### Q9. How do you troubleshoot DHCP issues on Linux?

**Difficulty:** Intermediate | **Answer:** Troubleshooting DHCP on Linux involves checking whether the client actually received an IP (vs falling back to **APIPA `169.254.x.x`**), inspecting the active DHCP client daemon (`dhclient`, `NetworkManager`, `systemd-networkd`), releasing/renewing the lease, and capturing UDP ports `67`/`68` with `tcpdump`.

- **Step-by-Step Linux DHCP Triage:**
  1. **Check Current IP & Lease Files:**
     ```bash
     ip -br addr show
     # Inspect leases (paths vary by distro/client)
     cat /var/lib/dhcp/dhclient.leases 2>/dev/null || ls /run/systemd/netif/leases/
     ```
  2. **Force Release & Renew with `dhclient` (or `nmcli`):**
     ```bash
     sudo dhclient -r eth0 && sudo dhclient -v eth0
     # Or via NetworkManager:
     nmcli connection up "Wired connection 1"
     ```
  3. **Check DHCP Client Logs:**
     ```bash
     journalctl -u NetworkManager -u systemd-networkd --since "15 minutes ago"
     ```
  4. **Packet Capture DORA on the Wire (UDP 67 & 68):**
     - If you see `Discover` going out with **no `Offer` returning**, check switch VLAN/port config, DHCP server health/pool exhaustion, or DHCP relay (`giaddr`).
     ```bash
     sudo tcpdump -i eth0 -n -v port 67 or port 68
     ```
  5. **Verify Firewall Rules (Server/Host):** Ensure local `ufw`/`iptables`/`nftables` is not blocking inbound `UDP 68` (on clients) or `UDP 67` (on DHCP servers).
