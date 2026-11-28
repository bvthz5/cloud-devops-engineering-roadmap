# 08 — Enterprise Linux, LDAP/SSSD, HA Clustering & Backup Troubleshooting

A systematic troubleshooting playbook for diagnosing the five most frequent enterprise Linux failure domains.

---

## 1. SSSD Cache Corruption & Stale Group Memberships

### Symptoms
* A user was added to an Active Directory/LDAP `sudo` group 20 minutes ago, but `id alice` on Linux still shows old groups.
* `getent passwd alice` hangs or returns empty even though the Domain Controller is reachable.
* `sssd` crashes or logs `ldb_tdb` / `Corrupt database` errors.

### Diagnostic & Fix Workflow

```bash
# 1. Check SSSD domain connectivity & active DC server
sudo sssctl domain-status corp.example.com

# 2. Verify specific user resolution & access control rules
sudo sssctl user-checks alice

# 3. Soft cache invalidation (forces SSSD to re-fetch from AD/LDAP on next query)
sudo sss_cache -E              # Invalidate all entries
sudo sss_cache -u alice        # Invalidate single user

# 4. Hard cache rebuild (ONLY if LDB cache files are genuinely corrupted!)
sudo systemctl stop sssd
sudo rm -rf /var/lib/sss/db/*
sudo systemctl start sssd

# 5. Live debug logging without restarting SSSD (levels 1–9; 7 is ideal)
sudo sssctl debug-level 7
sudo tail -f /var/log/sssd/sssd_corp.example.com.log /var/log/sssd/krb5_child.log
# Always reset debug level afterward to avoid filling /var/log!
sudo sssctl debug-level 0
```

---

## 2. Kerberos Clock Skew & Expired Machine Keytab

### Symptoms
* `kinit` or SSH password login fails with `Clock skew too great` or `Preauthentication failed`.
* SSSD logs `Client 'HOST$@CORP.EXAMPLE.COM' not found in Kerberos database` or `Key table entry not found` (machine password out of sync with AD after VM snapshot revert!).

### Diagnostic & Fix Workflow

```bash
# 1. Inspect NTP offset (must be strictly within ±300 seconds of AD DC)
chronyc tracking
chronyc sources -v

# 2. Force immediate clock step if drifted
sudo chronyc -a makestep

# 3. Verify machine keytab validity against AD KDC
sudo klist -ket /etc/krb5.keytab
sudo kinit -k 'PROD-WEB-01$@CORP.EXAMPLE.COM'

# 4. If machine trust broke (e.g., after restoring an old VM snapshot), refresh AD machine password
sudo adcli update --domain=corp.example.com --verbose

# 5. Last resort: cleanly leave and rejoin the domain
sudo realm leave corp.example.com
sudo realm join --user=ad_join_svc corp.example.com
```

---

## 3. Keepalived VRRP Blocked by Firewall or Cloud Multicast Limits

### Symptoms
* **Both `lb-01` and `lb-02` enter `MASTER` state simultaneously** (dual-master VIP split-brain!) and both attach the floating VIP on `ip addr`.
* `journalctl -u keepalived` on `lb-02` shows `Entering MASTER STATE` immediately after starting because it receives zero VRRP advertisements from `lb-01`.

### Diagnostic & Fix Workflow

```bash
# 1. Sniff IP Protocol 112 (VRRP) packets on both nodes simultaneously
sudo tcpdump -ni eth0 proto 112
# Healthy: lb-01 sends VRRPv2/3 advertisements every 1s; lb-02 receives them!
# Broken:  lb-01 sends, lb-02 sees NOTHING (firewall or cloud VPC multicast drop).

# 2. Check firewall rules on BOTH nodes
sudo firewall-cmd --list-all | grep vrrp       # RHEL/Rocky
sudo nft list ruleset | grep -E "112|vrrp"     # nftables

# 3. Allow VRRP (IP Protocol 112) in firewalld
sudo firewall-cmd --permanent --add-rich-rule='rule protocol value="vrrp" accept'
sudo firewall-cmd --reload

# 4. If on Cloud / Hypervisor vSwitch blocking multicast 224.0.0.18:
# Switch keepalived.conf to explicit unicast_src_ip + unicast_peer { <PEER_IP> }
# Check SELinux denials if custom chk_haproxy script fails with exit code 1:
sudo ausearch -m avc -ts recent | grep keepalived
```

> **AWS / GCP / Azure Note**: Even with `unicast_peer`, cloud networks require disabling **Source/Destination Check** on the ENI and using a `notify_master` script that calls the Cloud API (`aws ec2 assign-private-ip-addresses` or `replace-route`) to route traffic for the VIP to the new Master ENI.

---

## 4. Pacemaker Node Fenced / `UNCLEAN` State & Resource Failcounts

### Symptoms
* `pcs status` displays `Node node2: UNCLEAN (offline)` or `Pending Fencing`.
* A resource refuses to start on `node1` with `Failed Resource Actions: ... exitreason='not running'` or `INFINITY` failcount lockout.
* Cluster refuses to start any resources because `Quorate: No`.

### Diagnostic & Fix Workflow

```bash
# 1. Inspect full cluster status, failcounts, and recent STONITH history
sudo pcs status --full
sudo pcs stonith history
sudo crm_mon -1rf

# 2. Check Corosync ring communication & quorum votes
sudo corosync-cfgtool -s       # Must show "no faults" on Ring 0 (and redundant Ring 1)
sudo corosync-quorumtool -s    # Verify Expected votes vs Total votes & Quorate: Yes

# 3. Diagnose WHY a node is stuck in UNCLEAN state:
#    Almost always because STONITH failed to power off the dead node (wrong IPMI password,
#    BMC unreachable, or cloud IAM permission denied!).
sudo journalctl -u pacemaker -u corosync --since "30 min ago" | grep -iE "fence|stonith|error"

# 4. Test STONITH agent connectivity manually
sudo fence_ipmilan -a 10.10.99.12 -l ipmi_fence -p 'BmcPassword!' -P -o status

# 5. ONLY if you have PHYSICALLY verified node2 is powered OFF and isolated, clear manual fence:
sudo pcs stonith confirm node2

# 6. After fixing an underlying app/config error, reset Pacemaker resource failcounts:
sudo pcs resource cleanup web_svc
```

---

## 5. Slow Backup Windows, I/O Starvation & Repository Lock Contention

### Symptoms
* Nightly `borg` or `restic` jobs fail immediately with `Failed to create/acquire the lock` / `repository is already locked by PID 4812`.
* Application database latency spikes dramatically at 02:00 UTC whenever backups run.
* Backups run past morning business hours (exceeding the backup window).

### Diagnostic & Fix Workflow

```bash
# 1. Lock Contention: NEVER blindly break a lock while a real backup is still running!
#    First verify whether the locking process is actually alive on the client host:
ps aux | grep -E "restic|borg"
restic list locks --verbose

# 2. Only if the previous backup crashed/rebooted mid-run (stale lock confirmed):
restic unlock                 # Restic removes stale locks safely
borg break-lock "$BORG_REPO"  # Borg removes dead lock (verify no active client first!)

# 3. Fix I/O & CPU Starvation on Production Servers:
#    Throttle CPU (nice), disk I/O (ionice), and network bandwidth:
nice -n 19 ionice -c 3 restic backup /srv/data --limit-upload 50000   # 50 MB/s cap

# 4. Speed up slow backup windows:
#    • Exclude ephemeral caches, container overlay layers, and swap (/var/cache, /tmp, *.sock)
#    • Use --one-file-system to avoid accidentally walking NFS/FUSE mounts
#    • Verify Borg/Restic local cache directory (~/.cache/restic) is preserved between runs!
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real-World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview Q&A →](./09-Interview-QA.md) |
