# 10 — Hands-On Practice Labs: DNS & BIND9

---

## Lab 1: Deep Root-to-Leaf DNS Tracing

```bash
# Trace delegation path for kernel.org
dig +trace kernel.org

# Observe:
# 1. Query to Root (.) servers
# 2. Delegation to .org TLD servers
# 3. Delegation to kernel.org Authoritative servers
# 4. Final Answer
```

---

## Lab 2: Building an Authoritative Forward & Reverse BIND9 DNS Server

### Objective
Deploy a live **BIND9** authoritative & caching DNS server on an Ubuntu/Debian VM serving a private domain (`lab.internal`) with `SOA`, `NS`, `A`, `AAAA`, `CNAME`, `MX`, and reverse `PTR` records, then validate and test every record type.

### Step 1: Install BIND9 & Utilities
```bash
sudo apt-get update && sudo apt-get install -y bind9 bind9utils dnsutils
sudo mkdir -p /etc/bind/zones
```

### Step 2: Configure Options & Forwarders (`/etc/bind/named.conf.options`)
```bash
sudo tee /etc/bind/named.conf.options > /dev/null <<'EOF'
acl "lab_clients" {
    127.0.0.0/8;
    10.10.10.0/24;
    192.168.0.0/16;
};

options {
    directory "/var/cache/bind";
    allow-query     { lab_clients; };
    recursion       yes;
    allow-recursion { lab_clients; };
    forwarders {
        1.1.1.1;
        8.8.8.8;
    };
    dnssec-validation auto;
    listen-on-v6 { any; };
};
EOF
```

### Step 3: Declare Forward & Reverse Zones (`/etc/bind/named.conf.local`)
```bash
sudo tee /etc/bind/named.conf.local > /dev/null <<'EOF'
zone "lab.internal" {
    type master;
    file "/etc/bind/zones/db.lab.internal";
};

zone "10.10.10.in-addr.arpa" {
    type master;
    file "/etc/bind/zones/db.10.10.10";
};
EOF
```

### Step 4: Create the Forward Zone File (`/etc/bind/zones/db.lab.internal`)
```bash
sudo tee /etc/bind/zones/db.lab.internal > /dev/null <<'EOF'
$TTL    86400
@       IN      SOA     ns1.lab.internal. admin.lab.internal. (
                        2026112801 ; Serial
                        3600       ; Refresh
                        900        ; Retry
                        604800     ; Expire
                        300 )      ; Negative Cache TTL

@       IN      NS      ns1.lab.internal.
@       IN      MX 10   mail.lab.internal.

ns1     IN      A       10.10.10.10
mail    IN      A       10.10.10.20
app     IN      A       10.10.10.50
app     IN      AAAA    fd00:10:10:10::50
web     IN      CNAME   app.lab.internal.
EOF
```

### Step 5: Create the Reverse Zone File (`/etc/bind/zones/db.10.10.10`)
```bash
sudo tee /etc/bind/zones/db.10.10.10 > /dev/null <<'EOF'
$TTL    86400
@       IN      SOA     ns1.lab.internal. admin.lab.internal. (
                        2026112801 ; Serial
                        3600       ; Refresh
                        900        ; Retry
                        604800     ; Expire
                        300 )      ; Negative Cache TTL

@       IN      NS      ns1.lab.internal.
10      IN      PTR     ns1.lab.internal.
20      IN      PTR     mail.lab.internal.
50      IN      PTR     app.lab.internal.
EOF
```

### Step 6: Validate, Restart & Verify Every Record Type
```bash
# 1. Run mandatory syntax checks BEFORE starting/reloading BIND9
sudo named-checkconf
sudo named-checkzone lab.internal /etc/bind/zones/db.lab.internal
sudo named-checkzone 10.10.10.in-addr.arpa /etc/bind/zones/db.10.10.10

# 2. Restart BIND9 and confirm active status
sudo systemctl restart named
sudo systemctl status named --no-pager

# 3. Verify Forward A, AAAA, CNAME, MX, and Reverse PTR lookups
dig @127.0.0.1 app.lab.internal A +short       # Expected: 10.10.10.50
dig @127.0.0.1 app.lab.internal AAAA +short    # Expected: fd00:10:10:10::50
dig @127.0.0.1 web.lab.internal +short         # Expected: app.lab.internal. -> 10.10.10.50
dig @127.0.0.1 lab.internal MX +short          # Expected: 10 mail.lab.internal.
dig @127.0.0.1 -x 10.10.10.50 +short           # Expected: app.lab.internal.

# 4. Verify recursive forwarding works for public internet domains
dig @127.0.0.1 example.com A +short
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
