# Chapter 08 — DNS and Name Resolution

---

## ⚡ Chapter 08: Core Questions & Answers

### Q1. What is DNS?

**Difficulty:** Beginner | **Answer:** **DNS (Domain Name System)** is the distributed, hierarchical naming database of the Internet—often called the "phonebook of the Internet"—that translates human-readable domain names (such as `api.github.com`) into machine-routable **IP addresses** (`IPv4`/`IPv6`) and service metadata.

- **Key Facts:**
  - Operates at **Layer 7 (Application)**, primarily over **UDP port `53`** for fast single-packet queries and **TCP port `53`** for zone transfers (`AXFR`) or large responses (>512 bytes / DNSSEC).
  - Modern encrypted variants include **DoT** (DNS over TLS, port `853`) and **DoH** (DNS over HTTPS, port `443`).
  - Eliminates the need for humans or applications to hardcode IP addresses that frequently change behind load balancers and CDNs.

---

### Q2. How is the DNS hierarchy structured?

**Difficulty:** Beginner | **Answer:** The **DNS namespace** is organized as an **inverted tree** starting from an unnamed **Root (`.`)** at the top, branching down into **Top-Level Domains (TLDs)**, **Second-Level Domains**, and **Subdomains/Hosts**, read from right to left.

- **Anatomy of a FQDN (`api.prod.example.com.`):**
  1. **`.` (Root Domain):** The top of the tree (managed by 13 logical Root Server clusters `a.root-servers.net` – `m.root-servers.net` replicated worldwide via Anycast).
  2. **`.com` (Top-Level Domain / TLD):** Generic (`.com`, `.org`, `.io`, `.dev`) or Country-Code (`.uk`, `.in`, `.de`).
  3. **`example.com` (Second-Level Domain):** Registered domain purchased from a registrar and delegated to authoritative nameservers.
  4. **`prod` / `api` (Subdomains / Hostnames):** Managed inside the owner's DNS zone file.

```text
                      [ . ]  (Root)
                        │
        ┌───────────────┼───────────────┐
     [ .com ]        [ .org ]        [ .io ]   (TLDs)
        │
  [ example.com ]                              (Second-Level Domain)
        │
  ┌─────┴─────┐
[ www ]    [ api ]                             (Subdomains / Hosts)
```

---

### Q3. What are Root, TLD, and Authoritative DNS servers?

**Difficulty:** Beginner | **Answer:** DNS resolution relies on three distinct tiers of nameservers working together: **Root servers** know where TLD servers live, **TLD servers** know which authoritative nameserver owns each domain, and **Authoritative servers** hold the actual DNS records (`A`, `AAAA`, `MX`, `TXT`) for a domain.

| Server Tier | What It Knows | Example Query Response |
| :--- | :--- | :--- |
| **Root Nameserver (`.`)** | Locations of every TLD nameserver (`.com`, `.org`, `.net`) | *"I don't know `api.example.com`, ask the `.com` TLD servers."* |
| **TLD Nameserver (`.com`)** | Which authoritative nameservers (`NS` records) manage `example.com` | *"Ask `ns1.awsdns.org` for `example.com`."* |
| **Authoritative Nameserver** | Final DNS zone records (`A`, `AAAA`, `CNAME`, `MX`, `TXT`) | *"`api.example.com` has IP `203.0.113.45` (TTL 300)."* |

---

### Q4. What is the difference between recursive and iterative DNS queries?

**Difficulty:** Intermediate | **Answer:** In a **recursive query**, the client demands a *final answer* (the resolved IP or an error) from the DNS resolver, forcing the resolver to do all the legwork. In an **iterative query**, a nameserver returns either the answer or a **referral** pointing to the next nameserver closer to the domain.

- **How They Work Together in Practice:**
  - **Client → Recursive Resolver (e.g., `1.1.1.1`, `8.8.8.8`, ISP, or VPC DNS):** Uses a **recursive query** (*"Give me the IP for `example.com`, whatever it takes"*).
  - **Recursive Resolver → Root / TLD / Authoritative Servers:** Uses **iterative queries** (*"Tell me if you know `example.com`, otherwise refer me to who does"*).

```text
[Client] ──(Recursive: Give final IP)──► [Recursive Resolver]
                                              ├──(Iterative)──► [Root] (Refers to .com)
                                              ├──(Iterative)──► [TLD]  (Refers to ns1)
                                              └──(Iterative)──► [Auth] (Returns IP)
```

---

### Q5. Walk through the end-to-end DNS resolution process.

**Difficulty:** Beginner | **Answer:** When a browser or CLI tool resolves `www.example.com`, the OS checks local caches first and—on a cache miss—delegates the lookup to a recursive resolver that walks the DNS hierarchy from Root → TLD → Authoritative server.

- **8-Step Resolution Flow:**
  1. **Browser & OS Cache Check:** Checks browser DNS cache, OS DNS cache, and `/etc/hosts` (`C:\Windows\System32\drivers\etc\hosts`).
  2. **Query Recursive Resolver:** OS sends a recursive UDP `53` query to its configured resolver (from `/etc/resolv.conf`).
  3. **Resolver Cache Check:** If cached and within **TTL**, the resolver returns the IP immediately.
  4. **Query Root Server:** On cache miss, resolver asks Root (`.`), which returns the `.com` TLD nameserver addresses.
  5. **Query TLD Server:** Resolver asks `.com` TLD, which returns the authoritative `NS` records for `example.com` (e.g., Route 53 / Cloudflare).
  6. **Query Authoritative Server:** Resolver asks the authoritative server for `www.example.com` and receives the final `A`/`AAAA` record + TTL.
  7. **Cache & Return:** Resolver caches the answer for `TTL` seconds and replies to the client.
  8. **Client Connects:** Browser opens a TCP/TLS connection to the returned IP.

---

### Q6. What are A, AAAA, CNAME, MX, TXT, and NS DNS records?

**Difficulty:** Beginner | **Answer:** DNS zones store typed **Resource Records (RRs)**, where each record type serves a specific purpose—mapping names to IPv4/IPv6 addresses, aliasing domains, routing email, verifying ownership, or delegating DNS authority.

| Record Type | Full Name | Purpose & Value | Example |
| :--- | :--- | :--- | :--- |
| **`A`** | Address (IPv4) | Maps a hostname to a **32-bit IPv4** address | `api.example.com → 203.0.113.10` |
| **`AAAA`** | Quad-A (IPv6) | Maps a hostname to a **128-bit IPv6** address | `api.example.com → 2001:db8::10` |
| **`CNAME`** | Canonical Name | Aliases one hostname to another hostname (cannot coexist with other records at zone apex `@`) | `www.example.com → example.com` |
| **`MX`** | Mail Exchanger | Specifies mail servers accepting email for the domain, with priority (lower = higher priority) | `10 mail1.example.com` |
| **`TXT`** | Text Record | Stores arbitrary text for domain verification, **SPF**, **DKIM**, and **DMARC** email security | `"v=spf1 include:_spf.google.com ~all"` |
| **`NS`** | Nameserver | Delegates a domain or subdomain to its authoritative DNS servers | `example.com → ns1.cloudflare.com` |

---

### Q7. How do DNS caching and TTL work?

**Difficulty:** Beginner | **Answer:** **DNS caching** temporarily stores resolved DNS records at multiple hops (browser, OS, recursive resolver) to reduce lookup latency and shield root/authoritative servers from billions of duplicate queries. **TTL (Time to Live)** is a per-record countdown in **seconds** set by the domain owner that tells caches how long they may reuse that record before re-querying.

- **Operational Trade-offs:**
  - **High TTL (e.g., `3600`–`86400` s):** Faster average response times and lower DNS query bills, but slow failover when an IP changes.
  - **Low TTL (e.g., `60`–`300` s):** Rapid propagation during blue-green cutovers, failovers, or IP migrations, at the cost of slightly more DNS queries.
- **DevOps Best Practice:** Always lower the TTL (e.g., to `60` seconds) **at least 24 hours before** migrating a server or load balancer IP, then raise it again after cutover.
- **Negative Caching:** Even `NXDOMAIN` ("domain does not exist") responses are cached using the zone's SOA minimum TTL.

---

### Q8. What is Reverse DNS (rDNS)?

**Difficulty:** Intermediate | **Answer:** **Reverse DNS (rDNS)** maps an **IP address back to a domain name** (the opposite of an `A`/`AAAA` lookup) using **`PTR` (Pointer) records** inside special reverse zones: **`in-addr.arpa`** for IPv4 and **`ip6.arpa`** for IPv6.

- **How IPv4 Reverse Lookup Works:**
  - To look up `203.0.113.45`, the octets are reversed and appended to `.in-addr.arpa`: **`45.113.0.203.in-addr.arpa`**.
  - The ISP or cloud provider that owns the IP block controls the authoritative `PTR` zone.
- **Real-World Uses:**
  - **Email Anti-Spam Checks:** Mail servers reject or flag SMTP senders whose IP lacks a matching `PTR` record (Forward-Confirmed rDNS / FCrDNS).
  - **Logging & Diagnostics:** Tools like `traceroute`, `tcpdump`, and SSH logs resolve client IPs to readable hostnames.
  ```bash
  dig -x 8.8.8.8 +short
  # dns.google.
  ```

---

### Q9. How do you troubleshoot DNS issues on Linux?

**Difficulty:** Intermediate | **Answer:** Troubleshooting DNS on Linux requires checking local resolver config (`/etc/resolv.conf` and `/etc/nsswitch.conf`), querying specific nameservers directly with **`dig`**, verifying TCP/UDP port `53` reachability, and flushing local DNS caches (`systemd-resolved`).

- **Step-by-Step Linux DNS Triage:**
  1. **Check Local Hosts & Resolver Config:**
     ```bash
     cat /etc/hosts
     cat /etc/resolv.conf
     resolvectl status 2>/dev/null
     ```
  2. **Query Default vs External DNS (`dig`):** Compare your configured resolver against a known-good resolver (`8.8.8.8` / `1.1.1.1`) to separate local resolver failures from domain issues.
     ```bash
     dig api.github.com
     dig @8.8.8.8 api.github.com +short
     dig example.com MX +short
     ```
  3. **Trace Full Delegation Chain (Bypass Caches):**
     ```bash
     dig +trace example.com
     ```
  4. **Check Port 53 Connectivity & Flush Cache:**
     ```bash
     nc -vz 8.8.8.8 53
     sudo resolvectl flush-caches
     ```
  5. **Common Linux Pitfalls:** Missing `ndots` awareness in Kubernetes (`/etc/resolv.conf` `ndots:5` causing extra search-domain queries), broken `systemd-resolved` stub `127.0.0.53`, or firewall blocking `UDP/TCP 53`.
