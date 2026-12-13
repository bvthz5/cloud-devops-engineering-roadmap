# Chapter 20 — VPN and Secure Networking

---

## ⚡ Chapter 20: Core Questions & Answers

### Q1. What is a VPN (Virtual Private Network)?

**Difficulty:** Beginner | **Answer:** A **VPN (Virtual Private Network)** creates an **encrypted, authenticated virtual tunnel** over an untrusted public network (such as the Internet or public Wi-Fi), allowing remote users or separate branch/cloud networks to communicate privately as if they were directly plugged into the same protected private network.

- **Three Core Functions of a VPN:**
  1. **Confidentiality:** Encrypts all IP packets inside the tunnel so ISPs and attackers on public Wi-Fi cannot read payloads.
  2. **Integrity & Authentication:** Verifies peer identities (via certificates, pre-shared keys, or public keys) and prevents packet tampering.
  3. **Private Network Reachability:** Routes private RFC 1918 subnets cleanly across the public Internet.

---

### Q2. What is a Remote Access VPN?

**Difficulty:** Beginner | **Answer:** A **Remote Access (Client-to-Site) VPN** connects an **individual user's endpoint** (laptop, phone, workstation running a VPN client like WireGuard, OpenVPN, or AWS Client VPN) securely over the Internet to a corporate or cloud **VPN gateway**, granting that user access to internal private servers, databases, and intranets.

- **Key Features:**
  - Assigns the laptop a virtual tunnel IP (e.g., `10.8.0.15` on `tun0`/`wg0`) while connected.
  - Supports **Split Tunneling** (only corporate traffic goes through the VPN; normal web browsing uses local ISP) vs **Full Tunneling** (100% of traffic routes via corporate VPN for security compliance).

---

### Q3. What is a Site-to-Site VPN?

**Difficulty:** Beginner | **Answer:** A **Site-to-Site VPN** establishes a persistent, encrypted tunnel directly between **two network gateways/routers** (such as an on-premises office firewall and an **AWS Transit Gateway / Azure VPN Gateway**), seamlessly connecting entire private subnets at both locations without requiring VPN client software on individual servers or laptops.

```text
[Office LAN: 192.168.10.0/24] ── [Office Router] ═══(IPsec Tunnel over Internet)═══ [Cloud VPN GW] ── [VPC: 10.20.0.0/16]
```

- **Common Enterprise Uses:** Hybrid cloud connectivity (on-prem datacenter ↔ AWS/Azure/GCP VPC), multi-branch retail/office links, or temporary backup connectivity alongside AWS Direct Connect / Azure ExpressRoute.

---

### Q4. How does VPN tunnelling work?

**Difficulty:** Intermediate | **Answer:** **VPN tunnelling** works through **encapsulation**: the VPN software takes a complete original private IP packet (including its private `10.x` source/destination headers), **encrypts and authenticates** it, and wraps it inside a **new outer public IP/UDP (or ESP) packet** addressed between the two VPN endpoints' public IPs.

```text
Original Packet:  [ Src: 192.168.10.5 | Dst: 10.20.1.50 | TCP/HTTP Payload ]
                                         │
                             (Encrypt + Encapsulate)
                                         ▼
On the Wire:      [ Outer Public IP | UDP/ESP | Encrypted(Inner IP + TCP + Payload) | Auth Tag ]
```

- When the outer packet reaches the remote VPN gateway, the gateway verifies the authentication tag, decrypts the inner IP packet, and routes it onto the destination private subnet.

---

### Q5. What is IPsec?

**Difficulty:** Intermediate | **Answer:** **IPsec (Internet Protocol Security)** is a standardized Layer 3 cryptographic protocol suite used widely in **Site-to-Site enterprise and cloud VPNs** (AWS/Azure/GCP VPN Gateways) that authenticates and encrypts entire IP packets between gateways.

- **Key IPsec Protocols & Modes:**
  1. **IKEv2 (Internet Key Exchange — UDP `500` / `4500` NAT-T):** Negotiates cryptographic algorithms, authenticates peers (PSKs or X.509 certificates), and derives symmetric session keys.
  2. **ESP (Encapsulating Security Payload — IP Protocol `50`):** Provides **encryption + integrity + authentication** (the standard IPsec payload protocol; **AH** only authenticates without encryption and breaks behind NAT).
  3. **Tunnel Mode vs Transport Mode:** **Tunnel Mode** (default for Site-to-Site VPNs) encrypts the *entire* original IP packet and adds a new outer IP header; **Transport Mode** encrypts only the payload while keeping the original IP header.

---

### Q6. What is WireGuard?

**Difficulty:** Beginner | **Answer:** **WireGuard** is a modern, ultra-fast, open-source VPN protocol built directly into the **Linux kernel (since Linux 5.6)** using only ~4,000 lines of code and state-of-the-art cryptography (**Noise protocol framework, Curve25519, ChaCha20-Poly1305, BLAKE2s**) over **UDP** (default port `51820`).

- **Why DevOps Teams Love WireGuard:**
  - **Simplicity & Speed:** Configured like SSH keys—each peer has a **Public Key**, **Endpoint IP:Port**, and **`AllowedIPs`** (acting as both routing table and cryptographic ACL!).
  - **Instant Roaming & Stateless Feel:** No long IKE handshake delays; laptops switching from Wi-Fi to 5G roam seamlessly without dropping SSH sessions.
  - **High Throughput:** Kernel-space execution easily saturates multi-Gbps links with minimal CPU overhead.

```ini
# Minimal WireGuard peer (/etc/wireguard/wg0.conf)
[Interface]
PrivateKey = <server-private-key>
Address = 10.8.0.1/24
ListenPort = 51820

[Peer]
PublicKey = <client-public-key>
AllowedIPs = 10.8.0.2/32
```

---

### Q7. What is OpenVPN?

**Difficulty:** Beginner | **Answer:** **OpenVPN** is a mature, battle-tested open-source SSL/TLS VPN solution operating in user space over **UDP (default port `1194`)** or **TCP (`443`)**, supporting rich enterprise features such as X.509 PKI certificates, username/password + MFA/LDAP integration, and pushing dynamic routes and DNS settings to clients.

- **WireGuard vs OpenVPN vs IPsec:**
  - **OpenVPN:** Great for legacy compatibility and running over **TCP `443`** to traverse restrictive hotel/corporate firewalls that block UDP, though slower than kernel WireGuard.
  - **WireGuard:** Faster, simpler, smaller codebase, best for Linux/cloud overlays (Tailscale, Cilium) and modern remote access.
  - **IPsec (IKEv2):** Industry standard for hardware routers and managed Cloud Site-to-Site VPNs.

---

### Q8. How do VPN routing and DNS work?

**Difficulty:** Intermediate | **Answer:** Establishing an encrypted tunnel alone isn't enough—the client/gateway must also update **OS routing tables** (so traffic for remote private subnets enters `wg0`/`tun0`) and configure **DNS resolution** (so internal domain names resolve via private DNS servers without leaking queries to public ISPs).

- **VPN Routing Modes:**
  - **Split-Tunnel Routing:** Only target CIDRs (e.g., `10.20.0.0/16`) route through `wg0`/`tun0`; all other traffic exits your normal `eth0`/`wlan0` default gateway.
  - **Full-Tunnel Routing (`0.0.0.0/0`):** All traffic routes through the VPN gateway (requires adding a specific `/32` host route for the VPN server's *public IP* via your local physical gateway so encrypted outer packets don't loop back into the tunnel!).
- **Split-Horizon DNS & DNS Leaks:** Push internal DNS (`DNS = 10.20.0.2` in WireGuard or `dhcp-option DNS` in OpenVPN) so `db.internal.corp` resolves inside the tunnel instead of leaking to ISP resolvers.

---

### Q9. How do you troubleshoot VPN issues?

**Difficulty:** Intermediate | **Answer:** VPN troubleshooting separates **tunnel establishment failures** (handshake, keys, UDP/TCP port blocked) from **post-connect routing/MTU/DNS failures** (tunnel is up, but internal hosts won't load or SSH stalls).

- **5-Step VPN Triage Checklist:**
  1. **Check Tunnel Interface & Handshake State:**
     ```bash
     # WireGuard: verify latest handshake timestamp and RX/TX bytes
     sudo wg show
     ip -br addr show wg0
     ```
     *(If `latest handshake` is missing or RX = `0 B`, firewall/NAT is blocking UDP `51820` or keys don't match.)*
  2. **Verify Routing Table & `ip route get`:** Confirm packets for the private CIDR actually route into `wg0`/`tun0`, and confirm **IP forwarding** (`net.ipv4.ip_forward=1`) + SNAT/routes exist on the VPN gateway!
     ```bash
     ip route get 10.20.1.50
     ```
  3. **Inspect Firewall & `UDP` Port Reachability:** Check Cloud Security Groups and host `ufw`/`nftables` for `UDP 51820` (WireGuard), `UDP 1194` (OpenVPN), or `UDP 500/4500 + ESP` (IPsec).
  4. **Check MTU Fragmentation ("Ping works, SSH/HTTPS hangs!"):** Tunnel headers shrink available payload size (WireGuard overhead ≈ 60–80 bytes). Lower tunnel MTU (e.g., `MTU = 1420` or `1380`) or clamp TCP MSS if large HTTPS/SSH packets stall.
  5. **Test DNS Separately from IP:** Ping an internal IP directly first; if IP works but hostname fails, inspect `/etc/resolv.conf` / `resolvectl` for missing split-DNS settings.
