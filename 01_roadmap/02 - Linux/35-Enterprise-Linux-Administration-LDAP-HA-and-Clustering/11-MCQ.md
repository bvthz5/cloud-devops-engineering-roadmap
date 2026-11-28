# 11 — Multiple Choice Questions: Enterprise Linux, LDAP/AD, HA Clustering & DR

Test your mastery of Enterprise Linux administration, centralized identity, HA clustering, backup/DR architecture, and operational runbooks.

---

### Q1. Which enterprise Linux distribution was created specifically as a downstream, bug-for-bug RHEL-compatible community rebuild after CentOS Linux transitioned to upstream CentOS Stream?
- [ ] A) Fedora Server
- [ ] B) Rocky Linux
- [ ] C) Debian Sid
- [ ] D) Alpine Linux

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
<b>Rocky Linux</b> (alongside AlmaLinux as an ABI-compatible enterprise rebuild) emerged to fill the downstream 10-year enterprise RHEL-compatible gap after Red Hat shifted CentOS to upstream CentOS Stream.
</details>

---

### Q2. What underlying Linux kernel subsystem enables `canonical-livepatch` and `kpatch` to apply critical kernel CVE fixes without rebooting?
- [ ] A) `cgroups v2`
- [ ] B) `ftrace` / `CONFIG_LIVEPATCH` function redirection
- [ ] C) `seccomp-bpf`
- [ ] D) `systemd-nspawn`

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
Kernel live patching leverages the kernel's <code>ftrace</code> / <code>livepatch</code> framework to install a trampoline redirecting calls from a vulnerable kernel function to a patched function loaded via a kernel module in memory.
</details>

---

### Q3. Why should administrators run long-running OS upgrades or database migrations inside `tmux` or `screen` over SSH?
- [ ] A) It compresses SSH network traffic by 90%
- [ ] B) It prevents an accidental SSH disconnect (`SIGHUP`) from killing the running upgrade process mid-transaction
- [ ] C) It automatically elevates privileges to `root` without `sudo`
- [ ] D) It bypasses SELinux enforcement during package installation

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
<code>tmux</code> and <code>screen</code> decouple the pseudo-terminal from the SSH session so that if your network drops, the remote process continues running safely and you can reattach later.
</details>

---

### Q4. In an LDAP Distinguished Name `uid=alice,ou=Engineering,dc=corp,dc=example,dc=com`, what does `ou=Engineering` represent?
- [ ] A) Object UUID
- [ ] B) Organizational Unit (logical container inside the DIT)
- [ ] C) Operating User
- [ ] D) OpenLDAP URI

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
<code>OU</code> stands for <b>Organizational Unit</b>, a hierarchical folder in the Directory Information Tree (DIT) used to organize users, groups, hosts, or sudo rules.
</details>

---

### Q5. On an Active Directory–joined Linux host running SSSD, what happens if the server's clock drifts 8 minutes ahead of the Domain Controller?
- [ ] A) SSSD automatically adjusts the AD Domain Controller's clock
- [ ] B) Kerberos authentication fails with `KRB5KRB_AP_ERR_SKEW` because drift exceeds the ±5-minute tolerance
- [ ] C) Only `sudo` stops working, while SSH logins succeed normally
- [ ] D) The server automatically leaves the AD domain

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
Kerberos v5 rejects encrypted pre-authentication timestamps whose skew exceeds <b>5 minutes (300 seconds)</b> to prevent replay attacks. Always monitor <code>chrony</code>/NTP drift closely.
</details>

---

### Q6. Why must `enumerate = False` be kept in `/etc/sssd/sssd.conf` in large enterprise directories?
- [ ] A) Setting `enumerate = True` disables Kerberos encryption
- [ ] B) Setting `enumerate = True` forces every Linux host to periodically download all users and groups from AD/LDAP, overloading Domain Controllers
- [ ] C) SSSD refuses to start if `enumerate = True`
- [ ] D) `enumerate = True` disables offline credential caching

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
Enumerating an entire directory of tens of thousands of accounts across hundreds of Linux servers creates severe LDAP/DC load and cache bloat. On-demand lookups (<code>enumerate = False</code>) scale cleanly.
</details>

---

### Q7. How many simultaneous node failures can a 4-node quorum-based cluster tolerate before losing quorum?
- [ ] A) 0
- [ ] B) 1
- [ ] C) 2
- [ ] D) 3

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
Quorum is <code>floor(N / 2) + 1</code>. For <code>N = 4</code>, quorum requires <b>3 votes</b>, so it can only lose <b>1 node</b> — the exact same fault tolerance as a 3-node cluster, which is why production quorum clusters always use odd sizes (3, 5, 7).
</details>

---

### Q8. What is the maximum permissible downtime per year for a system guaranteeing **99.99% ("Four Nines")** availability?
- [ ] A) ~8 hours 46 minutes
- [ ] B) ~52 minutes 36 seconds
- [ ] C) ~5 minutes 15 seconds
- [ ] D) ~3.65 days

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
<code>0.0001 × 525,960 minutes/year ≈ 52.6 minutes</code>. Three 9s (99.9%) is ~8h 46m, and Five 9s (99.999%) is ~5m 15s.
</details>

---

### Q9. Which IP protocol number must be allowed through Linux firewalls for Keepalived VRRP heartbeats between peer nodes?
- [ ] A) TCP port 112
- [ ] B) UDP port 5405
- [ ] C) IP Protocol 112 (`vrrp`)
- [ ] D) ICMP Type 8

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: C</b><br>
VRRP is a Layer-3 transport protocol directly on top of IP using <b>IP Protocol 112</b> (not TCP or UDP). Note that UDP 5405 is used by Corosync, not Keepalived.
</details>

---

### Q10. Why is `net.ipv4.ip_nonlocal_bind = 1` configured on a Keepalived + HAProxy cluster?
- [ ] A) It enables VRRP multicast across Layer-3 cloud VPCs
- [ ] B) It allows HAProxy on the BACKUP node to bind to the floating VIP even while the VIP is currently held by the MASTER node
- [ ] C) It doubles TCP throughput by bonding two NICs
- [ ] D) It blocks spoofed Gratuitous ARP packets

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
Without <code>ip_nonlocal_bind = 1</code>, HAProxy fails to start on the BACKUP node because the VIP does not yet exist on its local network interface.
</details>

---

### Q11. In a Pacemaker + Corosync cluster, what is the primary purpose of STONITH fencing?
- [ ] A) Load balancing HTTP traffic evenly across all cluster nodes
- [ ] B) Forcibly powering off or isolating an unresponsive node so it cannot corrupt shared storage or cause Split-Brain
- [ ] C) Compressing Corosync heartbeat traffic
- [ ] D) Automatically upgrading RPM packages across cluster nodes

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
<b>STONITH</b> (Shoot The Other Node In The Head) guarantees an unresponsive/frozen node is completely isolated (via IPMI, Cloud API, or SBD watchdog) before resources like filesystems or databases start on a surviving node.
</details>

---

### Q12. Which Pacemaker constraint guarantees that `web_fs` (shared storage) is mounted *before* `web_svc` (Nginx) starts, and stopped *after* `web_svc` stops?
- [ ] A) Location constraint
- [ ] B) Colocation constraint
- [ ] C) Ordering constraint
- [ ] D) Stickiness constraint

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: C</b><br>
An <b>Ordering constraint</b> enforces startup sequence (and automatic reverse shutdown sequence), whereas a <b>Colocation constraint</b> ensures both resources run on the same physical host.
</details>

---

### Q13. In the modern **3-2-1-1-0** enterprise backup rule, what do the final **`1`** and **`0`** stand for?
- [ ] A) 1 full backup per year and 0 incremental backups
- [ ] B) 1 offline/air-gapped/immutable copy and 0 errors verified by automated restore testing
- [ ] C) 1 RAID-10 array and 0 compression overhead
- [ ] D) 1 cloud provider and 0 local copies

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
<b>3</b> copies, <b>2</b> different media types, <b>1</b> offsite copy, <b>1</b> offline/air-gapped/immutable copy (ransomware defense), and <b>0</b> errors confirmed through regular restore verification drills.
</details>

---

### Q14. A business states it can tolerate losing at most **15 minutes of transactions**, and the service must be back online within **1 hour** of a datacenter fire. What are its RPO and RTO?
- [ ] A) RPO = 1 hour, RTO = 15 minutes
- [ ] B) RPO = 15 minutes, RTO = 1 hour
- [ ] C) RPO = 0, RTO = 15 minutes
- [ ] D) RPO = 45 minutes, RTO = 1 hour

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
<b>RPO (Recovery Point Objective)</b> = max tolerable data loss (15 minutes). <b>RTO (Recovery Time Objective)</b> = max tolerable recovery downtime (1 hour).
</details>

---

### Q15. Which DRBD replication protocol guarantees zero data loss (`RPO = 0`) by acknowledging a local disk write *only after* both local and remote disks have written the block?
- [ ] A) Protocol A (Asynchronous)
- [ ] B) Protocol B (Memory Synchronous)
- [ ] C) Protocol C (Full Synchronous)
- [ ] D) Protocol D (Delayed Snapshot)

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: C</b><br>
<b>DRBD Protocol C</b> is fully synchronous: writes return success to the application only once persisted on both primary and secondary node disks, making it the standard for LAN HA clusters.
</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands-On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
