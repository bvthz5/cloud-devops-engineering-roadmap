# 05 — Split-Horizon DNS, Private Hosted Zones & DNS Server Fundamentals (BIND9, Unbound, dnsmasq)

Split-Horizon DNS provides different DNS responses to queries based on the network origin of the requesting client. Behind both cloud private zones and on-premises enterprise networks sit dedicated DNS servers—most commonly **BIND9**, **Unbound**, and **dnsmasq**.

---

## 1. Split-Horizon DNS Architecture

```text
Public Internet Client ──► Queries "api.company.com" ──► Resolves to Public ALB IP: 203.0.113.50
                                                                   ▲
                                                                   │ (Split Horizon)
                                                                   ▼
Internal Cloud VPC Host ──► Queries "api.company.com" ──► Resolves to Private VPC IP: 10.0.1.25
```

- **Benefits:** Internal microservices communicate over private cloud IP interconnects with zero internet data transfer costs and enhanced security, while external clients connect via public load balancers.
- **Cloud Implementation:** AWS Route 53 Private Hosted Zones, GCP Cloud DNS Private Zones, or Azure Private DNS Zones attached strictly to VPC/VNet IDs.

---

## 2. DNS Server Roles & Linux Implementations

### Caching/Recursive vs Authoritative DNS Servers

| Role | What It Does | Security Best Practice |
| :--- | :--- | :--- |
| **Authoritative DNS Server** | Holds the **source-of-truth zone files** (`SOA`, `NS`, `A`, `AAAA`, `MX`, `PTR`) for domains you own and answers queries strictly for those zones. | Disable public recursion (`recursion no;`) to prevent DNS amplification DDoS attacks! |
| **Recursive / Caching Resolver** | Accepts client queries, walks the Root → TLD → Authoritative tree (or forwards upstream), validates DNSSEC, and caches answers for TTL duration. | Restrict queries via ACL strictly to internal LAN/VPC clients (`allow-query { trusted; };`). |

### BIND9 vs Unbound vs dnsmasq

| DNS Software | Primary Role | Strengths | Ideal Use Case |
| :--- | :--- | :--- | :--- |
| **BIND9 (`named`)** | Authoritative + Recursive + Split-Horizon Views | Industry reference DNS implementation; supports Primary/Secondary AXFR/IXFR transfers, TSIG, DNSSEC, RPZ, and Split-Horizon `view`s. | Enterprise internal/external authoritative DNS & split-horizon infrastructure. |
| **Unbound** | Validating Recursive Resolver | Lean C codebase, hardened security, built-in **DNSSEC**, **DNS-over-TLS (DoT)**, **DNS-over-HTTPS (DoH)**, prefetching. | High-speed recursive caching resolvers for ISP, corporate LAN, or Pi-hole/OPNsense. |
| **dnsmasq** | Lightweight Forwarder + DHCP + TFTP/PXE | Single tiny config file, reads `/etc/hosts`, zero zone-file boilerplate. | Home labs, branch offices, KVM/libvirt VM networks, PXE boot environments. |

---

## 3. Deploying & Configuring BIND9 on Linux

### Step 1: Installation & Service Check
```bash
# Ubuntu / Debian
sudo apt-get update && sudo apt-get install -y bind9 bind9utils bind9-doc dnsutils
sudo systemctl enable --now named   # On older Debian/Ubuntu service name is bind9

# RHEL / Rocky Linux
# sudo dnf install -y bind bind-utils && sudo systemctl enable --now named
```

### Step 2: Global Options & ACLs (`/etc/bind/named.conf.options`)
```text
acl "internal_lan" {
    127.0.0.0/8;
    10.0.0.0/8;
    192.168.1.0/24;
};

options {
    directory "/var/cache/bind";

    // Restrict queries & recursion strictly to trusted internal networks
    allow-query     { internal_lan; };
    recursion       yes;
    allow-recursion { internal_lan; };

    // Forward unknown external domains to upstream recursive resolvers
    forwarders {
        1.1.1.1;
        8.8.8.8;
    };

    dnssec-validation auto;
    listen-on-v6 { any; };
};
```

### Step 3: Zone Declarations (`/etc/bind/named.conf.local`)
Declare both a **Forward Zone** (name → IP) and a **Reverse Zone** (IP → name using reversed octets under `in-addr.arpa`):
```text
zone "corp.internal" {
    type master;
    file "/etc/bind/zones/db.corp.internal";
    allow-transfer { 192.168.1.11; };   // Restrict AXFR strictly to Secondary DNS IP
};

zone "1.168.192.in-addr.arpa" {
    type master;
    file "/etc/bind/zones/db.192.168.1";
    allow-transfer { 192.168.1.11; };
};
```

### Step 4: Forward Zone File (`/etc/bind/zones/db.corp.internal`)
> **Critical Syntax Rule:** Every Fully Qualified Domain Name (FQDN) inside a zone file MUST end with a **trailing dot (`.`)**—omitting it causes BIND to append `$ORIGIN` automatically (turning `ns1.corp.internal` into `ns1.corp.internal.corp.internal`!). Always increment the **Serial** (`YYYYMMDDnn`) after edits so Secondary servers pull updates.

```text
$TTL    86400
@       IN      SOA     ns1.corp.internal. admin.corp.internal. (
                        2026112801      ; Serial (YYYYMMDDnn)
                        3600            ; Refresh (1h)
                        900             ; Retry (15m)
                        604800          ; Expire (7d)
                        300 )           ; Negative Cache TTL (5m)

; Name Servers (NS)
@       IN      NS      ns1.corp.internal.
@       IN      NS      ns2.corp.internal.

; Mail Exchanger (MX — lower priority number = higher preference)
@       IN      MX 10   mail.corp.internal.

; Address Records (IPv4 A & IPv6 AAAA)
ns1     IN      A       192.168.1.10
ns2     IN      A       192.168.1.11
mail    IN      A       192.168.1.20
api     IN      A       192.168.1.25
api     IN      AAAA    fd00:192:168:1::25

; Canonical Name Alias (CNAME) & Text Record (TXT)
www     IN      CNAME   api.corp.internal.
@       IN      TXT     "v=spf1 mx -all"
```

### Step 5: Reverse Zone File (`/etc/bind/zones/db.192.168.1`)
Maps the last octet of `192.168.1.x` back to FQDNs via **`PTR`** records (essential for mail server anti-spam checks and TLS/Kerberos logging):
```text
$TTL    86400
@       IN      SOA     ns1.corp.internal. admin.corp.internal. (
                        2026112801      ; Serial
                        3600            ; Refresh
                        900             ; Retry
                        604800          ; Expire
                        300 )           ; Negative Cache TTL

@       IN      NS      ns1.corp.internal.
10      IN      PTR     ns1.corp.internal.
11      IN      PTR     ns2.corp.internal.
20      IN      PTR     mail.corp.internal.
25      IN      PTR     api.corp.internal.
```

### Step 6: Implementing Split-Horizon DNS with BIND9 `view` Blocks
On-premises BIND9 achieves Split-Horizon DNS by wrapping zones inside **`view`** blocks matched against source IP ACLs:
```text
view "internal" {
    match-clients { internal_lan; };
    recursion yes;
    zone "company.com" {
        type master;
        file "/etc/bind/zones/db.company.com.internal";   // api -> 10.0.1.25
    };
};

view "external" {
    match-clients { any; };
    recursion no;                                         // NEVER allow external recursion!
    zone "company.com" {
        type master;
        file "/etc/bind/zones/db.company.com.external";   // api -> 203.0.113.50
    };
};
```

### Step 7: Pre-Reload Validation & Verification (`named-checkconf` / `named-checkzone`)
Always validate configuration and zone syntax **before** reloading `named`:
```bash
# 1. Validate named.conf syntax globally (zero output = valid!)
sudo named-checkconf

# 2. Validate forward and reverse zone files individually
sudo named-checkzone corp.internal /etc/bind/zones/db.corp.internal
sudo named-checkzone 1.168.192.in-addr.arpa /etc/bind/zones/db.192.168.1

# 3. Reload BIND9 cleanly without dropping active connections
sudo systemctl reload named

# 4. Test Forward (A/AAAA/CNAME/MX) and Reverse (PTR) resolution directly against local BIND9
dig @127.0.0.1 api.corp.internal A +short
dig @127.0.0.1 www.corp.internal CNAME +short
dig @127.0.0.1 corp.internal MX +short
dig @127.0.0.1 -x 192.168.1.25 +short
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - DHCP Protocol and DORA Process](./04-DHCP-Protocol-and-DORA-Process.md) | [Index](../../../README.md) | [06 - DNSSEC and DNS Security →](./06-DNSSEC-and-DNS-Security.md) |
