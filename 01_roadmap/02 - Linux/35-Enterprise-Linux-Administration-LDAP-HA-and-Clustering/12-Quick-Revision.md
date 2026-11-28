# 12 — Quick Revision Cheat Sheet: Enterprise Linux, LDAP/AD, HA & DR

High-density command reference and enterprise math tables for day-to-day operations, incident response, and interviews.

---

## 1. Enterprise OS Patching, Livepatch & Bastion Admin

```bash
# Ubuntu Kernel Livepatch (Ubuntu Pro)
sudo pro attach <TOKEN> && sudo pro enable livepatch
canonical-livepatch status --verbose

# RHEL / Rocky / Alma Kernel Livepatch
sudo dnf kpatch auto
sudo kpatch list && ls /sys/kernel/livepatch/

# Check if reboot is required after patching
ls /var/run/reboot-required 2>/dev/null      # Ubuntu/Debian
sudo needs-restarting -r                     # RHEL/Rocky/Alma (exit 1 = reboot needed)

# Safe Bastion Jump & Persistent Maintenance Session
ssh -J user@bastion.corp.example.com user@10.20.1.50
tmux new -s maint-$(date +%F)                # Detach: Ctrl+b d | Reattach: tmux a -t maint-...
```

---

## 2. Centralized Auth: `realm`, `sssctl`, `ldapsearch`, `kinit` & `chronyc`

```bash
# Active Directory Domain Join via realmd
dig _ldap._tcp.corp.example.com SRV +short
realm discover corp.example.com
sudo realm join -U ad_join_svc corp.example.com
sudo realm deny --all && sudo realm permit -g "Linux-SRE-Admins@corp.example.com"
realm list

# SSSD Inspection & Cache Management
sudo sssctl config-check                     # Validate /etc/sssd/sssd.conf (must be 0600!)
sudo sssctl domain-status corp.example.com   # Online/offline status & active DC
sudo sssctl user-checks alice                # Trace NSS + PAM access rules
sudo sss_cache -E                            # Soft flush all SSSD cache entries
sudo sssctl debug-level 7                    # Live debug logging (reset to 0 after!)

# Kerberos & Time Sync (Max ±5 min skew!)
kinit alice@CORP.EXAMPLE.COM                 # Request TGT
klist -f                                     # List tickets & flags
sudo klist -ket /etc/krb5.keytab             # Inspect host machine keytab
kdestroy                                     # Clear tickets
chronyc tracking && chronyc sources -v       # Verify NTP offset
sudo chronyc -a makestep                     # Force immediate clock step

# OpenLDAP Query over LDAPS
ldapsearch -H ldaps://ldap.example.com:636 -D "cn=ro,dc=example,dc=com" -W \
  -b "ou=People,dc=example,dc=com" "(uid=alice)" uid uidNumber memberOf
```

---

## 3. Keepalived (VRRP) & Pacemaker / Corosync (`pcs`)

```bash
# Keepalived VRRP Essentials (IP Protocol 112)
sudo sysctl -w net.ipv4.ip_nonlocal_bind=1   # Allow BACKUP HAProxy/Nginx to bind VIP
sudo keepalived -t -f /etc/keepalived/keepalived.conf
sudo tcpdump -ni eth0 proto 112              # Sniff live VRRP heartbeats
ip -br addr show eth0                        # Verify which node holds floating VIP

# Pacemaker + Corosync Cluster Setup & Operations
sudo pcs host auth node1 node2 node3 -u hacluster
sudo pcs cluster setup ha_prod node1 node2 node3
sudo pcs cluster start --all && sudo pcs cluster enable --all
sudo pcs status --full                       # Full nodes, resources, failcounts, STONITH
sudo crm_mon -rf                             # Live event-driven cluster monitor
sudo corosync-quorumtool -s                  # Verify Quorate: Yes & vote count
sudo corosync-cfgtool -s                     # Verify Corosync ring health

# Safe Maintenance, Cleanup & Fencing
sudo pcs node standby node1                  # Drain node1 gracefully for patching
sudo pcs node unstandby node1                # Rejoin node1 after reboot
sudo pcs resource cleanup <RES_NAME>         # Clear resource failure counts
sudo pcs stonith history                     # Inspect recent fencing events
sudo pcs property set maintenance-mode=true  # Freeze cluster actions (UNSET when done!)
```

---

## 4. Automated Backups (`restic`, `borg`, `rsync`)

```bash
# Restic (S3 / SFTP / Local — AES-256 + Poly1305)
restic init
nice -n 19 ionice -c 3 restic backup /etc /srv/data --tag daily
restic snapshots
restic forget --prune --keep-daily 7 --keep-weekly 4 --keep-monthly 12
restic check --read-data-subset=5%
restic restore latest --target /tmp/dr-verify
restic unlock                                # Clear stale lock from crashed backup

# BorgBackup (SSH / Local — zstd + repokey-blake2)
borg init --encryption=repokey-blake2 "$BORG_REPO"
borg key export "$BORG_REPO" /secure-escrow/borg.key
borg create --stats --compression auto,zstd,6 "$BORG_REPO::prod-{now:%F}" /etc /srv
borg prune --keep-daily=7 --keep-weekly=4 "$BORG_REPO" && borg compact "$BORG_REPO"

# Hard-Link Incremental rsync Snapshot
rsync -aHAX --numeric-ids --delete --link-dest=/backup/latest /srv/ /backup/$(date +%F)/
```

---

## 5. High Availability, Quorum & DR Reference Tables

### Availability "Nines" Downtime Table

| Availability | Nines | Downtime / Year | Downtime / Month | Downtime / Week |
| :--- | :---: | :--- | :--- | :--- |
| **99%** | 2 | 3.65 days | 7.20 hours | 1.68 hours |
| **99.9%** | 3 | 8 hrs 46 min | 43.8 min | 10.1 min |
| **99.95%** | 3.5 | 4 hrs 23 min | 21.9 min | 5.0 min |
| **99.99%** | 4 | 52 min 36 sec | 4 min 23 sec | 1 min 0 sec |
| **99.999%** | 5 | 5 min 15 sec | 26.3 sec | 6.0 sec |

* **Series Availability**: $A_{\text{series}} = A_1 \times A_2 \times \dots \times A_n$
* **Parallel Availability**: $A_{\text{parallel}} = 1 - (1 - A_1)(1 - A_2)$

### Quorum & Fault Tolerance Reference ($\lfloor N/2 \rfloor + 1$)

| Nodes ($N$) | Quorum Votes | Max Failures | Production Guidance |
| :---: | :---: | :---: | :--- |
| **2** | 2 | 0 | Must add 3rd QDevice (`corosync-qnetd`) + STONITH |
| **3** | 2 | 1 | Standard minimum HA cluster |
| **5** | 3 | 2 | High-criticality cluster (survives 1 maint + 1 outage) |

### 3-2-1-1-0 Backup & RPO/RTO Summary
* **3-2-1-1-0**: **3** copies | **2** media types | **1** offsite | **1** offline/immutable (WORM) | **0** errors (verified restores).
* **RPO** = Max tolerable **data loss** (backwards from disaster) → drives backup/WAL frequency.
* **RTO** = Max tolerable **downtime** (forwards from disaster) → drives restore speed & warm/hot standby.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (36-Linux-Systems-Programming-C-POSIX-and-Kernel-Dev) →](../36-Linux-Systems-Programming-C-POSIX-and-Kernel-Dev/01-C-Programming-POSIX-and-System-Calls.md) |
