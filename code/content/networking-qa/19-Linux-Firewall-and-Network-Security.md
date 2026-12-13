# Chapter 19 — Linux Firewall and Network Security

---

## ⚡ Chapter 19: Core Questions & Answers

### Q1. What is a firewall?

**Difficulty:** Beginner | **Answer:** A **firewall** is a network security system (hardware appliance, cloud virtual filter, or host OS kernel module like Linux **Netfilter**) that monitors and filters incoming and outgoing network traffic based on explicit security rules—allowing legitimate connections while blocking unauthorized ports, IP addresses, or malicious payloads.

- **Two Layers of Defense:**
  - **Network/Perimeter Firewall (Cloud Security Groups, NACLs, Edge Appliances):** Filters traffic between subnets, VPCs, and the Internet.
  - **Host-Based Firewall (Linux `nftables`/`iptables`, `UFW`, `firewalld`):** Runs directly inside the Linux kernel of each server to enforce **defense-in-depth** even if perimeter rules are misconfigured.

---

### Q2. What is the difference between a stateful and a stateless firewall?

**Difficulty:** Beginner | **Answer:** A **stateless firewall** evaluates every single packet independently using static header fields (source/destination IP, port, protocol) with zero memory of past packets, whereas a **stateful firewall** tracks active connections in a **connection tracking (`conntrack`) table** and automatically allows legitimate return traffic belonging to an established session.

| Dimension | Stateful Firewall | Stateless Firewall |
| :--- | :--- | :--- |
| **Connection Memory** | Tracks connection states (`NEW`, `ESTABLISHED`, `RELATED`) | None — inspects each packet in isolation |
| **Return Traffic Handling** | **Automatically allowed** for established sessions | Must write explicit inbound + outbound rules (including ephemeral ports `1024–65535`) |
| **Performance & Resources** | Uses RAM/CPU for `conntrack` state table | Extremely fast line-rate evaluation (zero state memory) |
| **Examples** | **AWS Security Groups**, Linux `conntrack` (`UFW`, `firewalld`), NGFWs | **AWS Network ACLs (NACLs)**, basic router ACLs |

---

### Q3. What is `iptables`?

**Difficulty:** Intermediate | **Answer:** **`iptables`** is the classic Linux user-space CLI utility for configuring packet filtering, NAT, and packet mangling rules inside the kernel's **Netfilter** framework using ordered **tables** (`filter`, `nat`, `mangle`, `raw`) and **chains** (`INPUT`, `OUTPUT`, `FORWARD`, `PREROUTING`, `POSTROUTING`).

- **How `iptables` Evaluates Rules:** Top-down **first-match-wins** inside each chain; if no rule matches, the chain's **default policy** (`ACCEPT` or `DROP`) applies.
- **Essential `iptables` Commands:**
  ```bash
  # List active filter rules with line numbers & packet counters
  sudo iptables -L -n -v --line-numbers

  # Allow established return traffic and inbound SSH/HTTPS
  sudo iptables -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
  sudo iptables -A INPUT -p tcp --dport 22 -j ACCEPT
  sudo iptables -A INPUT -p tcp --dport 443 -j ACCEPT
  ```
- *(Note: On modern Ubuntu/Debian/RHEL, `iptables` is often `iptables-nft`, translating `iptables` syntax onto the newer **`nftables`** kernel subsystem.)*

---

### Q4. What is `nftables`?

**Difficulty:** Intermediate | **Answer:** **`nftables`** (`nft`) is the modern Linux kernel packet-filtering engine (introduced in Linux 3.13) designed to **replace `iptables`, `ip6tables`, `arptables`, and `ebtables`** with a unified architecture, faster rule lookups via sets/maps, atomic rule updates, and cleaner syntax.

- **Why `nftables` Replaced `iptables`:**
  - Single framework handles **IPv4, IPv6 (`inet` family), ARP, and Bridge** filtering together.
  - Supports **atomic rule reloads** (no brief unprotected window during reload) and native **hash sets/maps** (matching 10,000 blocked IPs in $O(1)$ instead of scanning 10,000 linear rules).
- **Quick `nft` Inspection & Config:**
  ```bash
  # Inspect the entire active nftables ruleset
  sudo nft list ruleset
  ```

---

### Q5. What is UFW (Uncomplicated Firewall)?

**Difficulty:** Beginner | **Answer:** **UFW (Uncomplicated Firewall)** is the user-friendly frontend CLI for Netfilter (`iptables`/`nftables`) shipped by default on **Ubuntu and Debian**, giving administrators simple human-readable commands (`ufw allow`, `ufw deny`) while automatically handling stateful connection tracking and IPv4/IPv6 parity.

```bash
# 1. Set secure defaults (deny inbound, allow outbound)
sudo ufw default deny incoming
sudo ufw default allow outgoing

# 2. ALWAYS allow SSH BEFORE enabling UFW!
sudo ufw allow OpenSSH         # or: sudo ufw allow from 203.0.113.0/24 to any port 22

# 3. Allow HTTPS and enable firewall
sudo ufw allow 443/tcp
sudo ufw enable

# 4. Check status & numbered rules
sudo ufw status verbose
sudo ufw status numbered
```

---

### Q6. What is `firewalld`?

**Difficulty:** Intermediate | **Answer:** **`firewalld`** is the dynamic, zone-based firewall daemon used by default on **RHEL, Rocky Linux, AlmaLinux, CentOS, and Fedora**. It organizes network interfaces into trust **zones** (`public`, `internal`, `dmz`, `trusted`) and supports **runtime vs `--permanent`** rule changes without dropping active connections.

```bash
# Check active zones and allowed services
sudo firewall-cmd --get-active-zones
sudo firewall-cmd --list-all

# Allow HTTPS persistently and apply immediately
sudo firewall-cmd --zone=public --add-service=https --permanent
sudo firewall-cmd --reload
```

- **Key Concept:** Changes made *without* `--permanent` apply immediately but vanish on reboot; changes *with* `--permanent` survive reboots but require `--reload` to take effect!

---

### Q7. What is the difference between inbound and outbound firewall rules?

**Difficulty:** Beginner | **Answer:** **Inbound (Ingress) rules** control external traffic *entering* a host or subnet (protecting listening services from unauthorized access), whereas **outbound (Egress) rules** control traffic *leaving* the host (preventing compromised workloads from exfiltrating data, contacting C2 servers, or scanning internal networks).

- **Best-Practice Model:**
  - **Inbound:** **Default Deny**—open *only* explicitly required ports (`443`, restricted `22`) to the narrowest source CIDR possible.
  - **Outbound:** Standard servers often allow outbound (`ACCEPT`) for OS updates/APIs, while **high-security / regulated workloads** restrict egress strictly to approved endpoints (DNS `:53`, HTTPS `:443`, internal DB ports, or egress proxy).

---

### Q8. How do firewall chains and policies work in Linux Netfilter?

**Difficulty:** Intermediate | **Answer:** In Linux Netfilter (`iptables`/`nftables`), packets traverse specific **hook chains** depending on whether traffic is destined *for the local host*, *originating from the local host*, or *routed through the host*; each chain ends with a **default policy** (`ACCEPT` or `DROP`) applied if no rule matched.

- **The 3 Core Filter Chains:**
  1. **`INPUT`:** Packets whose final destination IP belongs to *this* Linux host.
  2. **`OUTPUT`:** Packets generated locally by processes running on *this* Linux host.
  3. **`FORWARD`:** Packets arriving on one NIC and routed out another NIC (routers, NAT gateways, Docker bridges).

```text
Incoming Packet ──► [PREROUTING] ──► Routing Decision
                                        ├── For this host? ──► [INPUT] ──► Local Process
                                        └── For another host? ► [FORWARD] ──► [POSTROUTING] ──► Out

Local Process ────► Routing Decision ──► [OUTPUT] ──► [POSTROUTING] ──► Out
```

---

### Q9. What is Network Access Control (NAC) and defense-in-depth?

**Difficulty:** Intermediate | **Answer:** **Network Access Control** enforces **least-privilege connectivity** across users, devices, and workloads—combining **network segmentation** (VLANs, VPC subnets, Kubernetes `NetworkPolicy`), **stateful/stateless perimeter filters** (Security Groups, NACLs), **host firewalls**, and **identity-aware Zero Trust** checks before permitting access.

- **Key Principles:**
  - **Zero Trust / Micro-Segmentation:** Never trust traffic solely because it originates inside a private LAN—require explicit allow rules between web → app → database tiers (e.g., DB port `5432` allows *only* the App tier Security Group).
  - **802.1X / Device Posture (Campus NAC):** Authenticates physical/Wi-Fi devices via RADIUS/certificates before assigning them to corporate VLANs.

---

### Q10. How do you troubleshoot Linux firewall issues?

**Difficulty:** Intermediate | **Answer:** Firewall troubleshooting systematically verifies whether packets are being dropped by a **cloud/upstream firewall**, by **local `INPUT`/`FORWARD` rules**, or because **no service is actually listening on the target port**.

- **5-Step Firewall Triage Playbook:**
  1. **Confirm the Service Is Listening Locally:** Don't blame the firewall if the app is bound only to `127.0.0.1` or stopped!
     ```bash
     sudo ss -tulnp | grep 443
     ```
  2. **Check Active Host Firewall Rules & Counters:** Look at *both* `ufw`/`firewalld` and raw `nftables`/`iptables` (Docker and Kubernetes inject rules directly into `iptables`/`nftables`!).
     ```bash
     sudo ufw status verbose 2>/dev/null || sudo firewall-cmd --list-all 2>/dev/null
     sudo nft list ruleset | head -n 60
     sudo iptables -L -n -v
     ```
  3. **Watch Packet/Byte Counters Increment:** Run `watch -n 1 "iptables -L -n -v"` while testing `nc -vz <ip> <port>` to see *which exact rule* matches and drops packets.
  4. **Check Kernel Drop Logs:** Enable temporary logging rules or inspect `dmesg` / `journalctl -k | grep -i ufw`.
  5. **Verify Upstream Cloud Controls:** Even if the Linux firewall is open, **AWS Security Groups / NACLs, Azure NSGs, or GCP Firewall Rules** drop packets silently before they ever reach the VM's NIC (`tcpdump -nn port <port>` shows zero arriving packets!).
