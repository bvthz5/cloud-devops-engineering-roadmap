# 09 — Enterprise Linux, LDAP/AD, HA Clustering & DR Interview Q&A

Twelve high-frequency Senior Linux Administrator, DevOps, and SRE interview questions with production-grade technical answers.

---

### Q1. How does Linux kernel live patching (`canonical-livepatch` / `kpatch`) work under the hood, and why does it NOT eliminate server reboots forever?
**Answer:**
Kernel live patching uses the kernel's `ftrace` infrastructure (`CONFIG_LIVEPATCH`). When a livepatch kernel module loads, it places a function trampoline at the prologue of a vulnerable kernel function, redirecting execution in memory to the patched replacement function once each thread reaches a safe consistency point (no active call stack frame inside the old function).
However, it does **not** eliminate reboots because:
1. It only hotfixes Critical/High security CVEs, not hardware drivers or performance improvements.
2. Patches altering core kernel data structures (`struct task_struct`, memory layouts) or user-space libraries (`glibc`, `OpenSSL`, `systemd`) cannot be safely live-patched into running processes without restarts/reboots.
3. Livepatch streams are maintained only for a rolling window per kernel version; you still reboot during planned quarterly/monthly maintenance windows.

---

### Q2. Walk through what happens under the hood when an Active Directory user runs `ssh alice@linux-prod-01`.
**Answer:**
1. **NSS Identity Resolution**: `sshd` calls `getpwnam("alice")`. `/etc/nsswitch.conf` (`passwd: files sss`) checks `/etc/passwd` first; not found, so `libnss_sss.so` queries `sssd`. SSSD returns `alice`'s UID, GID, home directory, and shell from its local LDB cache or via LDAP/AD.
2. **PAM Authentication**: `sshd` invokes the PAM stack (`/etc/pam.d/sshd`), calling `pam_sss.so`. SSSD spawns `krb5_child`, which performs a Kerberos **AS-REQ** to the AD Domain Controller (using DNS SRV `_kerberos._tcp` records) and validates the returned **TGT** against the host's `/etc/krb5.keytab` (preventing KDC spoofing).
3. **PAM Authorization (Access Check)**: `pam_sss` checks `access_provider` rules (e.g., `realm permit` / `simple_allow_groups` / AD GPO / FreeIPA HBAC) to confirm `alice` is allowed on this specific server.
4. **PAM Session Setup**: `pam_mkhomedir` / `pam_oddjob_mkhomedir` creates `/home/alice` on first login if missing, and SSSD stores the Kerberos TGT in the user's credential cache (`KEYRING` or `/tmp/krb5cc_*`).

---

### Q3. Why does `id alice` succeed on an AD-joined Linux host while `ssh alice@host` fails with `Permission denied`?
**Answer:**
Because **Identity Lookup (NSS)** and **Authentication/Access Control (PAM)** are completely separate pipelines:
* `id alice` only exercises **NSS + LDAP/Cache** (reading UID/GID/groups).
* `ssh` additionally exercises **Kerberos authentication**, **PAM access control**, and **`sshd_config` restrictions**.
Common root causes to check in order:
1. **Kerberos clock skew** (> 5 minutes drift → check `chronyc tracking` and `/var/log/sssd/krb5_child.log`).
2. **Access denial**: User is not in `realm permit` / `simple_allow_groups` / `AllowGroups` in `sshd_config`, or AD GPO denied remote interactive logon.
3. **Expired/Locked AD account** or broken host keytab (`/etc/krb5.keytab`).

---

### Q4. Why is setting `enumerate = True` in `/etc/sssd/sssd.conf` considered a severe anti-pattern in large enterprises?
**Answer:**
`enumerate = True` forces SSSD on every Linux server to periodically download and cache *every single user and group* in the entire LDAP/Active Directory forest (so commands like `getent passwd` list all 50,000 employees). Across 500 Linux hosts, this creates massive LDAP query storms, saturates Domain Controller CPU/network, bloats `/var/lib/sss/db/`, and causes login timeouts. With `enumerate = False` (default), SSSD resolves and caches users **on-demand** as they log in or are queried.

---

### Q5. What is Split-Brain in an HA cluster, why do quorum clusters prefer odd node counts (3 or 5), and why is STONITH mandatory?
**Answer:**
**Split-Brain** occurs when a network partition separates healthy cluster nodes so each partition assumes the other is dead and simultaneously promotes itself to Primary—corrupting shared storage or creating diverging databases.
* **Quorum** ($\lfloor N/2 \rfloor + 1$) guarantees at most **one** partition can hold a majority of votes and run resources. An even number like 4 nodes requires 3 votes (tolerating only 1 failure)—the exact same fault tolerance as 3 nodes, but with higher cost and larger blast radius. For 2-node clusters, add a lightweight 3rd tie-breaker (`corosync-qnetd` QDevice).
* **STONITH (Fencing)** is still mandatory *even with quorum*, because a node that stops sending heartbeats might simply be frozen (kernel lockup/GC pause), not powered off. STONITH forcibly powers off or isolates the unresponsive node via IPMI/BMC, Cloud API, or SBD watchdog *before* another node mounts the shared filesystem or promotes the database.

---

### Q6. When should you choose Keepalived over Pacemaker + Corosync (and vice versa)?
**Answer:**
* Use **Keepalived (VRRP)** when you only need fast, lightweight **floating Virtual IP (VIP)** failover across stateless infrastructure like **HAProxy, Nginx, or NAT gateways**. It takes minutes to configure and fails over in ~3 seconds via Gratuitous ARP.
* Use **Pacemaker + Corosync** when orchestrating **stateful services with complex dependencies** (DRBD block devices, shared SAN/NFS mounts, databases, ordered startup chains) where **quorum** and **STONITH fencing** are strictly required to prevent data corruption.

---

### Q7. Why must `net.ipv4.ip_nonlocal_bind = 1` be configured on Keepalived + HAProxy/Nginx nodes?
**Answer:**
By default, the Linux kernel rejects `bind()` syscalls for an IP address that is not currently assigned to any local network interface (`EADDRNOTAVAIL`). On a Keepalived **BACKUP** node, the floating VIP is *not* present on `eth0` until failover occurs. Setting `net.ipv4.ip_nonlocal_bind = 1` allows HAProxy/Nginx to bind to `VIP:80`/`VIP:443` at boot on both nodes so that the instant Keepalived attaches the VIP during failover, the proxy is already listening with zero restart delay.

---

### Q8. Why does standard Keepalived VRRP fail in AWS/GCP/Azure VPCs, and how do you architect HA load balancing in the cloud instead?
**Answer:**
Public cloud VPCs use software-defined Layer-3 virtual networks that **drop Layer-2 multicast (`224.0.0.18`) and ignore Gratuitous ARP broadcasts** (preventing IP spoofing).
* **Best Practice**: Use cloud-native managed HA Load Balancers (**AWS ALB/NLB, GCP Cloud Load Balancing, Azure LB**) spanning multiple Availability Zones.
* **If self-managed VRRP is strictly required** (e.g., virtual firewall appliances): Configure Keepalived with **`unicast_src_ip` / `unicast_peer`**, disable Source/Destination checks on the network interfaces, and use a **`notify_master`** script that calls the Cloud API (`aws ec2 assign-private-ip-addresses` or `replace-route`) to re-point the VIP route to the newly promoted Master ENI.

---

### Q9. Why are RAID and synchronous database replication NOT considered backups? Explain the 3-2-1-1-0 rule.
**Answer:**
RAID protects only against **physical disk failure**; synchronous replication protects only against **node/AZ failure**. Neither protects against **human error** (`DROP DATABASE`, `rm -rf`), **application bugs corrupting records**, or **ransomware**—all of which replicate instantaneously across every mirror and standby.
The **3-2-1-1-0 rule** guarantees recoverability:
* **3** total copies of data (1 prod + 2 backups)
* **2** different storage media/technologies
* **1** copy stored offsite (separate region/account)
* **1** copy offline, air-gapped, or immutable (e.g., S3 Object Lock WORM / Borg append-only)
* **0** verification errors confirmed via automated restore tests.

---

### Q10. Calculate the annual downtime for 99.9% vs 99.99% availability, and calculate the composite availability of 3 serial tiers each rated at 99.9%.
**Answer:**
* **99.9% (Three 9s)**: $0.001 \times 365.25 \times 24 \times 60 \approx \mathbf{8\text{ hrs } 46\text{ min / year}}$ (~43.8 min/month).
* **99.99% (Four 9s)**: $0.0001 \times 525{,}960\text{ min} \approx \mathbf{52.6\text{ min / year}}$ (~4.4 min/month).
* **3 Serial Tiers at 99.9%**: In series, probabilities multiply:
  $A_{\text{total}} = 0.999 \times 0.999 \times 0.999 = 0.997003 \approx \mathbf{99.7\%}$ (**~26.3 hours/year** downtime!).
  To hit 99.99% end-to-end, every tier must be architected with parallel redundancy (`1 - (1 - A1)(1 - A2)`).

---

### Q11. How do modern tools like `restic` and `borgbackup` outperform traditional `tar` + incremental scripts?
**Answer:**
Both use **Content-Defined Chunking (CDC)** (rolling hash / Rabin fingerprinting / Buzhash):
1. Large files (VM disks, SQL dumps) are sliced into variable-length chunks; if 1 KB is inserted at the start of a 10 GB file, only that tiny chunk changes rather than shifting every block offset.
2. **Global Deduplication** stores each unique chunk exactly once across all directories and snapshots.
3. **Client-Side Authenticated Encryption** (`AES-256` + `Poly1305`/HMAC) protects data before leaving the host.
4. **Independent Snapshots**: You can prune any older snapshot (`forget --prune`) without breaking a fragile incremental chain.

---

### Q12. How do you design a zero-downtime patching strategy for a fleet of 200 production Linux servers?
**Answer:**
1. **Concentric Patch Rings**: Roll out updates sequentially across `Ring 0 (Canary) → Ring 1 (Dev) → Ring 2 (Staging) → Ring 3A (Prod Wave A) → Ring 3B (Prod Wave B)` with 24–72 hour soak periods and automated error/latency abort gates.
2. **HA Anti-Correlation**: Never place both peers of a Keepalived/Pacemaker/DB cluster in the same patch wave.
3. **Graceful Drain & Livepatch**: Use `canonical-livepatch`/`kpatch` for urgent zero-day CVEs between windows; during planned kernel reboots, drain traffic (`pcs node standby` or HAProxy `MAINT` mode) via Ansible before rebooting, validate health checks, and rejoin.
4. **Fast Rollback**: Capture pre-change `/etc` state (`etckeeper`), package transaction IDs (`dnf history`), or immutable Packer golden images to revert in minutes if regressions appear.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands-On Practice →](./10-Hands-On-Practice.md) |
