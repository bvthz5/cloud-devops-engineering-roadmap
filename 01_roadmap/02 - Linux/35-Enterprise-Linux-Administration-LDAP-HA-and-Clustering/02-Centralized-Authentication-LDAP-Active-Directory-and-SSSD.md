# 02 — Centralized Authentication: LDAP, Active Directory, and SSSD

Managing local user accounts in `/etc/passwd`, `/etc/shadow`, and `/etc/group` works on 3 servers—and becomes a catastrophic security and operational liability on 300 servers. Enterprise Linux environments centralize identity, authentication, and authorization using **LDAP**, **Kerberos**, **Active Directory (AD)** or **FreeIPA**, integrated into Linux via **SSSD**, **NSSwitch**, and **PAM**.

---

## 1. Why Centralized Identity Beats Local `/etc/passwd`

| Risk / Challenge | Local `/etc/passwd` & `/etc/shadow` | Centralized Identity (LDAP / AD / FreeIPA) |
| :--- | :--- | :--- |
| **Employee Offboarding** | Must revoke accounts/SSH keys across hundreds of hosts; missed hosts become backdoors | Disable one account in AD/FreeIPA → access revoked fleet-wide immediately |
| **UID / GID Consistency** | User `alice` might be UID `1002` on Server A and `1005` on Server B, breaking NFS file ownership | Deterministic global UID/GID mapping across every server and shared storage mount |
| **Password Policy & MFA** | Hard to enforce rotation, complexity, lockout, and MFA uniformly | Central password policy, Kerberos tickets, smartcard/MFA/SSO enforcement |
| **Audit & Compliance** | No central log of who had access to which server or `sudo` privileges | Single source of truth for RBAC, HBAC (Host-Based Access Control), and SOC 2/ISO audits |
| **Offline Resilience** | Always works locally | SSSD caches credentials securely (`cache_credentials = True`) so logins survive temporary DC outages |

---

## 2. Linux Authentication Stack Architecture

When a user connects via `ssh alice@prod-web-01`, Linux separates **Identity Lookup (NSS)** from **Authentication & Session Setup (PAM)**, delegating both to **SSSD (System Security Services Daemon)**:

```text
                       [ sshd / login / sudo ]
                         /                 \
           Identity Lookup                 Authentication / Access / Session
          (/etc/nsswitch.conf)                 (/etc/pam.d/*)
                   |                                 |
            libnss_sss.so                       pam_sss.so
                    \                               /
                     +-------------+---------------+
                                   v
                    +-----------------------------+
                    |   SSSD Daemon (/usr/sbin/   |
                    |   sssd) + Local LDB Cache   |
                    |   (/var/lib/sss/db/*.ldb)   |
                    +--------------+--------------+
                          /        |        \
             Kerberos (88)   LDAP/LDAPS    DNS SRV (53)
              AuthN (TGT)    (389 / 636)   Service Discovery
                    |          AuthZ/Attrs        |
                    v              v              v
           +---------------------------------------------+
           | Active Directory DC / FreeIPA / OpenLDAP    |
           +---------------------------------------------+
```

---

## 3. OpenLDAP Architecture: DIT, DN, RDN, CN, OU, and DC

**LDAP (Lightweight Directory Access Protocol)** is a hierarchical, read-optimized directory database (RFC 4511) organized as an inverted tree called the **DIT (Directory Information Tree)**.

```text
                    dc=example,dc=com              <-- Base DN (Root Domain)
                    /               \
          ou=People                   ou=Groups     <-- Organizational Units (OU)
          /        \                      |
  uid=alice        uid=bob          cn=devops-sre   <-- Leaf Entries (RDNs)
```

### Core LDAP Terminology
* **DC (Domain Component)**: Maps DNS domain parts (`corp.example.com` → `dc=corp,dc=example,dc=com`).
* **OU (Organizational Unit)**: Logical folder grouping users, hosts, groups, or sudo rules (`ou=People`, `ou=SUDOers`).
* **CN (Common Name)** / **UID (User ID)**: Identifier attribute for an object (`cn=Alice Smith` or `uid=alice`).
* **RDN (Relative Distinguished Name)**: The leaf segment uniquely identifying an entry within its parent (`uid=alice`).
* **DN (Distinguished Name)**: The complete unique path from leaf to root: `uid=alice,ou=People,dc=example,dc=com`.
* **LDIF (LDAP Data Interchange Format)**: Plain-text representation of LDAP entries and modifications.
* **Security**: Always use **LDAPS (TCP 636)** or **LDAP + StartTLS (TCP 389)** to prevent plaintext credential exposure.

### Querying OpenLDAP with `ldapsearch`

```bash
# Search for user "alice" over LDAPS using simple bind
ldapsearch -H ldaps://ldap.example.com:636 \
  -D "cn=readonly,dc=example,dc=com" -W \
  -b "ou=People,dc=example,dc=com" \
  "(uid=alice)" uid uidNumber gidNumber homeDirectory loginShell memberOf

# Query all members of the devops-sre group using GSSAPI (Kerberos) auth
ldapsearch -Y GSSAPI -H ldap://ipa01.example.com -ZZ \
  -b "cn=groups,cn=accounts,dc=example,dc=com" \
  "(cn=devops-sre)" member

# Inspect RootDSE (supported SASL mechanisms, naming contexts, LDAP version)
ldapsearch -x -H ldaps://ldap.example.com -s base -b "" namingContexts supportedSASLMechanisms
```

---

## 4. FreeIPA Overview (Linux-Native Enterprise Identity)

When an environment is predominantly Linux (or needs a Linux identity bridge with two-way AD forest trust), **FreeIPA** (upstream of Red Hat Identity Management / IdM) bundles an integrated suite:

* **389 Directory Server**: Enterprise LDAP directory storing users, groups, hosts, SSH public keys, and sudo rules.
* **MIT Kerberos KDC**: Single Sign-On (SSO) cryptographic ticket authentication.
* **Dogtag PKI**: Internal Certificate Authority for host/service TLS certificates.
* **Bind + DNSSEC**: Integrated DNS with automatic SRV record management.
* **HBAC (Host-Based Access Control)**: Fine-grained rules defining *which users/groups* can log into *which hostgroups* using *which PAM services* (e.g., `sshd`).
* **Centralized SSH Key & Sudo Management**: `sshd` fetches user public keys directly from FreeIPA via `AuthorizedKeysCommand /usr/bin/sss_ssh_authorizedkeys`.

```bash
# Enroll a Linux client into FreeIPA in one command
sudo ipa-client-install --mkhomedir --enable-dns-updates \
  --domain=corp.example.com --server=ipa01.corp.example.com \
  --principal=admin
```

---

## 5. Kerberos Authentication Flow (`/etc/krb5.conf`)

Active Directory and FreeIPA use **Kerberos v5** for authentication so passwords never traverse the network repeatedly. Kerberos relies on **symmetric cryptography, a trusted Key Distribution Center (KDC), and strict time synchronization (max ±5 minutes clock skew)**.

```text
1. AS-REQ / AS-REP (kinit / SSH login):
   Client ──(Encrypted Timestamp w/ Password Hash)──> KDC Authentication Service (AS)
   Client <──(TGT: Ticket Granting Ticket)─────────── KDC (valid ~10 hours)

2. TGS-REQ / TGS-REP (Accessing SSH/LDAP/NFS/HTTP):
   Client ──(TGT + Requested Service SPN)───────────> KDC Ticket Granting Service (TGS)
   Client <──(Service Ticket for host/web01)───────── KDC

3. AP-REQ (Authenticating to Target Service):
   Client ──(Service Ticket)────────────────────────> Target Linux Server (validates via /etc/krb5.keytab)
```

### Example `/etc/krb5.conf`

```ini
[libdefaults]
    default_realm = CORP.EXAMPLE.COM
    dns_lookup_realm = false
    dns_lookup_kdc = true
    ticket_lifetime = 10h
    renew_lifetime = 7d
    forwardable = true
    rdns = false
    default_ccache_name = KEYRING:persistent:%{uid}

[realms]
    CORP.EXAMPLE.COM = {
        kdc = dc01.corp.example.com
        kdc = dc02.corp.example.com
        admin_server = dc01.corp.example.com
    }

[domain_realm]
    .corp.example.com = CORP.EXAMPLE.COM
    corp.example.com = CORP.EXAMPLE.COM
```

### Essential Kerberos CLI Commands

```bash
# Obtain a Kerberos Ticket Granting Ticket (TGT)
kinit alice@CORP.EXAMPLE.COM

# Inspect active Kerberos tickets and expiration timestamps
klist -f

# Inspect the machine's keytab principals (created during domain join)
sudo klist -ket /etc/krb5.keytab

# Renew an existing renewable ticket
kinit -R

# Destroy active Kerberos tickets on logout
kdestroy
```

---

## 6. Joining Linux to Active Directory with `realmd` and `SSSD`

**`realmd`** automates DNS discovery, Kerberos configuration, machine account creation in AD (via `adcli` or `samba`), PAM/NSS wiring, and `sssd.conf` generation.

### Step 1: Prerequisites & Package Installation

```bash
# Verify DNS resolves AD SRV records (CRITICAL — domain join fails without AD DNS)
dig _ldap._tcp.corp.example.com SRV +short
dig _kerberos._tcp.corp.example.com SRV +short

# Verify NTP/Chrony time synchronization (must be within 5 min of AD DC)
chronyc tracking

# Install required packages (RHEL / Rocky / AlmaLinux)
sudo dnf install -y realmd sssd sssd-tools adcli oddjob oddjob-mkhomedir \
  samba-common-tools krb5-workstation

# Or Ubuntu / Debian
sudo apt update && sudo apt install -y realmd sssd sssd-tools adcli \
  libnss-sss libpam-sss krb5-user packagekit
```

### Step 2: Discover and Join the Domain

```bash
# Discover AD domain configuration via DNS SRV records
realm discover corp.example.com

# Join the Linux host into a specific Organizational Unit (OU) in AD
sudo realm join --user=ad_join_svc \
  --computer-ou="OU=LinuxServers,OU=Production,DC=corp,DC=example,DC=com" \
  corp.example.com

# Verify join status
realm list

# Restrict SSH login strictly to authorized AD security groups (Principle of Least Privilege)
sudo realm deny --all
sudo realm permit -g "Linux-SRE-Admins@corp.example.com" "App-Deployers@corp.example.com"
```

### Step 3: Production `/etc/sssd/sssd.conf`

Always enforce strict file permissions (`chmod 0600 /etc/sssd/sssd.conf` and `chown root:root`), or `sssd` will refuse to start!

```ini
[sssd]
domains = corp.example.com
config_file_version = 2
services = nss, pam, sudo, ssh

[nss]
filter_groups = root
filter_users = root
entry_cache_timeout = 300

[pam]
offline_credentials_expiration = 7

[domain/corp.example.com]
id_provider = ad
auth_provider = ad
access_provider = ad
chpass_provider = ad
sudo_provider = ad

ad_domain = corp.example.com
krb5_realm = CORP.EXAMPLE.COM
realmd_tags = manages-system joined-with-adcli

# Automatically map AD SIDs to deterministic POSIX UIDs/GIDs (set False if using AD RFC2307 uidNumber)
ldap_id_mapping = True

# Allow logging in as "alice" instead of "alice@corp.example.com" (only safe in single-domain setups)
use_fully_qualified_names = False
fallback_homedir = /home/%u@%d
default_shell = /bin/bash

# Performance & Resilience for large AD directories
cache_credentials = True
enumerate = False
ignore_group_members = False
krb5_store_password_if_offline = True

# Restrict login via AD GPO or LDAP filter (alternative to simple_allow_groups)
ad_gpo_access_control = permissive
access_provider = simple
simple_allow_groups = Linux-SRE-Admins, App-Deployers
```

> **Performance Tip**: **NEVER** set `enumerate = True` in large enterprises (thousands of users). Enumeration forces SSSD to download the entire Active Directory database on every host, causing severe DC CPU spikes and SSSD timeouts.

```bash
# Validate syntax, set permissions, and restart SSSD
sudo chmod 600 /etc/sssd/sssd.conf
sudo sssctl config-check
sudo systemctl restart sssd

# Test identity lookup
id alice
getent group Linux-SRE-Admins
sssctl domain-status corp.example.com
```

---

## 7. NSSwitch, PAM, and Centralized `sudo` Integration

### `/etc/nsswitch.conf`
Controls the lookup order for users, groups, and sudo rules (`files` is always checked first so local `root` and system daemons work even if the network is down):

```text
passwd:     files sss
shadow:     files sss
group:      files sss
sudoers:    files sss
```

### PAM Integration (`pam_sss` & Auto Home Directory Creation)
On **RHEL 9 / Rocky / Alma**, use `authselect` rather than hand-editing `/etc/pam.d/*`:

```bash
# Enable SSSD profile with automatic home directory creation on first login
sudo authselect select sssd with-mkhomedir --force
sudo systemctl enable --now oddjobd
```

On **Ubuntu / Debian**, enable `mkhomedir` cleanly via `pam-auth-update`:

```bash
sudo pam-auth-update --enable mkhomedir
```

### Centralized `sudo` Rules in AD / LDAP
Instead of copying `/etc/sudoers.d/` files manually, you have two enterprise approaches:

1. **AD Group Mapping in Local Sudoers (Simple & Popular via Ansible)**:
   Create `/etc/sudoers.d/10-ad-admins` (validate with `visudo -cf`):
   ```text
   %Linux-SRE-Admins ALL=(ALL) ALL
   %App-Deployers    ALL=(ALL) NOPASSWD: /usr/bin/systemctl restart myapp, /usr/bin/journalctl -u myapp*
   ```
2. **Native LDAP/AD `sudoRole` Objects (True Centralization)**:
   * Store `objectClass: sudoRole` entries under `ou=SUDOers,dc=corp,dc=example,dc=com` (or configure FreeIPA Sudo Rules).
   * Add `sudo` to `services = nss, pam, sudo` in `sssd.conf` and `sudoers: files sss` in `/etc/nsswitch.conf`.
   * SSSD caches the rules locally and enforces `sudoHost`, `sudoUser`, `sudoCommand`, and `sudoOption` automatically.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - Enterprise Linux Distributions and Production Server Administration](./01-Enterprise-Linux-Distributions-and-Production-Server-Administration.md) | [Index](../../../README.md) | [03 - High Availability Architecture and Failover Fundamentals →](./03-High-Availability-Architecture-and-Failover-Fundamentals.md) |
