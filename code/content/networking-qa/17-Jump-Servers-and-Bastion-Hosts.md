# Chapter 17 — Jump Servers and Bastion Hosts

---

## ⚡ Chapter 17: Core Questions & Answers

### Q1. What is a jump server?

**Difficulty:** Beginner | **Answer:** A **jump server** (or **jump box**) is an intermediate gateway host positioned between two security zones (for example, between a corporate network or public Internet and an isolated private VPC/DMZ) through which administrators **hop ("jump")** to reach internal servers that have no public IP addresses or direct external connectivity.

- **Core Purpose:** Centralizes administrative ingress through a single monitored choke point rather than exposing SSH/RDP ports on dozens of backend application and database nodes.

---

### Q2. What is a bastion host?

**Difficulty:** Beginner | **Answer:** A **bastion host** is a **purpose-built, heavily hardened jump server** placed on the perimeter (DMZ or public subnet) specifically engineered to withstand direct exposure to untrusted networks—running the bare minimum of software, strict firewall allowlists, MFA/key authentication, and centralized audit logging.

- **Jump Server vs Bastion Host:**
  - Every **bastion host** functions as a **jump server**, but "bastion" emphasizes **maximum perimeter hardening and minimal attack surface** (often stateless/ephemeral with zero business data or secret keys stored on disk).
  - A **jump server** can also sit internally between two private trust zones (e.g., corporate LAN → PCI-DSS cardholder zone).

---

### Q3. How does jump server / bastion architecture work?

**Difficulty:** Beginner | **Answer:** In a standard cloud or enterprise **bastion architecture**, all application servers and databases reside inside **private subnets** whose Security Groups accept TCP port `22` *only* from the bastion's private IP/Security Group, while only the **bastion host** sits in a public subnet (or behind an identity-aware proxy) accepting restricted admin connections.

```text
[Admin Laptop] ──(SSH :22 from Office CIDR)──► [Bastion Host (Public Subnet)]
                                                       │ (Internal SSH :22 via SG Rule)
                                                       ▼
                                           [App / DB Servers (Private Subnet)]
```

- **Key Architectural Principle:** Backend servers have **no public IP** and **no inbound route from `0.0.0.0/0`**. Even if an attacker discovers an app server's private IP, there is no network path to reach it directly.

---

### Q4. How does public vs private server access work?

**Difficulty:** Beginner | **Answer:** **Public server access** exposes an endpoint directly in a public subnet with a routable public IP (appropriate for load balancers, NAT gateways, and hardened bastions), whereas **private server access** keeps workloads on RFC 1918 private IPs with **zero direct Internet ingress**—reachable only via a **bastion host, VPN, or cloud identity tunnel** (such as AWS SSM Session Manager or Azure Bastion).

| Dimension | Public Server Access | Private Server Access |
| :--- | :--- | :--- |
| **Subnet & IP** | Public subnet + Public IP + IGW route | Private subnet + Private IP only |
| **Attack Surface** | Directly reachable by global Internet scanners | Unreachable from public Internet |
| **Admin Access Path** | Direct `ssh user@public-ip` (if SG allows) | Via **Bastion (`ProxyJump`)**, **VPN**, or **SSM/Azure Bastion** |
| **Best Practice** | Limit strictly to edge LBs & hardened gateways | Default for all app nodes, K8s workers, and databases |

---

### Q5. How does SSH `ProxyJump` work?

**Difficulty:** Beginner | **Answer:** **`ProxyJump` (`ssh -J`)** is OpenSSH's built-in, secure single-command jump mechanism that establishes an SSH tunnel to the bastion host and then **nests a second end-to-end encrypted SSH connection** directly from your local laptop to the private target server—without ever copying your private keys onto the bastion or enabling risky `ssh-agent` forwarding (`-A`).

```bash
# Single command jump via bastion to a private backend host
ssh -J ops@203.0.113.10 ubuntu@10.0.2.45
```

- **Equivalent `~/.ssh/config` (Recommended):**
  ```sshconfig
  Host bastion
    HostName 203.0.113.10
    User ops

  Host app-private
    HostName 10.0.2.45
    User ubuntu
    ProxyJump bastion
  ```
- **Why `ProxyJump` Beats Legacy `ssh -A` (Agent Forwarding):** With `ProxyJump`, the bastion only forwards raw encrypted TCP bytes (`direct-tcpip`)—it **cannot inspect your session** and **cannot hijack your `ssh-agent` socket**!

---

### Q6. How does multi-hop SSH work?

**Difficulty:** Intermediate | **Answer:** **Multi-hop SSH** chains two or more intermediate jump/bastion hosts sequentially to reach deeply segmented networks (such as an isolated PCI/OT/air-gapped VPC), easily expressed in OpenSSH by comma-separating jump hosts in `-J` or `ProxyJump`.

```bash
# Hop through Jump1 -> Jump2 -> Final Target
ssh -J user1@jump1.example.com,user2@10.1.0.5 ubuntu@10.99.5.20
```

- **In `~/.ssh/config` (Clean Chaining):**
  ```sshconfig
  Host jump1
    HostName jump1.example.com
    User user1

  Host jump2
    HostName 10.1.0.5
    User user2
    ProxyJump jump1

  Host deep-db
    HostName 10.99.5.20
    User ubuntu
    ProxyJump jump2
  ```
- Every hop preserves **end-to-end encryption** between your local laptop and `deep-db`—neither `jump1` nor `jump2` can read the inner terminal session!

---

### Q7. How do you secure a bastion host?

**Difficulty:** Intermediate | **Answer:** Because a bastion sits on the network perimeter, it must follow **least privilege, zero-trust identity, minimal software footprint, and full auditability**—storing **no private keys or sensitive data** on the bastion disk.

- **Bastion Hardening Checklist:**
  1. **Restrict Source IPs:** Allow inbound port `22` *only* from corporate office static IPs or VPN CIDR (never `0.0.0.0/0`).
  2. **Enforce Key / Certificate Auth + MFA:** Disable `PasswordAuthentication` and `PermitRootLogin`; ideally issue short-lived SSH certificates or hardware FIDO2 keys.
  3. **Zero Stored Secrets:** Never save backend `.pem` keys on the bastion; require `ProxyJump` from client laptops.
  4. **Minimal OS & Auto-Patching:** Remove compilers/browsers/unnecessary tools; enable unattended security updates and **Fail2Ban**.
  5. **Centralized Audit Logging:** Stream `/var/log/auth.log` / `auditd` / session recordings to an external SIEM (CloudWatch/Splunk/Loki) so attackers cannot erase local logs.
  6. **Enable `AllowTcpForwarding` Only as Needed:** Required for `ProxyJump`, while disabling `X11Forwarding` and `PermitTunnel`.

---

### Q8. How do Azure Bastion and AWS Bastion architectures work?

**Difficulty:** Intermediate | **Answer:** Both AWS and Azure support traditional VM-based bastions as well as **modern managed, zero-public-IP bastion/session services** that eliminate managing bastion OS patches and opening port `22` to the Internet.

- **AWS Architectures:**
  1. **Traditional EC2 Bastion:** Hardened EC2 inside a Public Subnet with SG allowing TCP `22` from office IPs → routes to Private Subnets.
  2. **AWS Systems Manager (SSM) Session Manager (Modern Best Practice):** An outbound-only **`ssm-agent`** on private EC2 instances connects over HTTPS (`443`) to AWS SSM endpoints. Admins run `aws ssm start-session` (or SSH-over-SSM via `ProxyCommand`)—**zero public IPs, zero bastion VMs, zero open port `22`, full IAM + CloudTrail session logging**!
  3. **EC2 Instance Connect Endpoint (EICE):** Managed AWS VPC endpoint allowing private SSH/RDP without a public bastion VM.
- **Azure Architecture:**
  - **Azure Bastion (PaaS):** Fully managed Microsoft service deployed inside a dedicated **`AzureBastionSubnet`** (`/26` minimum) in your VNet. Admins authenticate via **Azure Portal (HTTPS `443` browser HTML5 SSH/RDP)** or `az network bastion ssh`—private VMs need **zero public IPs** and **zero NSG exposure to the Internet**.

---

### Q9. How do you troubleshoot jump server connections?

**Difficulty:** Intermediate | **Answer:** Troubleshooting a failing `ProxyJump` connection requires splitting the problem in two: first verify **Hop 1 (Laptop → Bastion)**, then verify **Hop 2 (Bastion → Private Target)**, plus check whether **`AllowTcpForwarding`** is blocked on the bastion!

- **4-Step Jump Triage:**
  1. **Run Verbose `ProxyJump` (`-vvv`):** Shows clearly whether failure occurred connecting to the bastion or forwarding to the target.
     ```bash
     ssh -vvv -J ops@bastion ubuntu@10.0.2.45
     ```
  2. **Test Hop 1 Alone:**
     ```bash
     ssh ops@bastion
     ```
  3. **Test Hop 2 Network Reachability from Bastion (`nc`):** From inside the bastion, verify TCP `22` reaches the private target (checks Security Groups / routing / target `sshd`).
     ```bash
     nc -vz 10.0.2.45 22
     ```
  4. **Check `AllowTcpForwarding` on the Bastion:** `ProxyJump` uses SSH TCP forwarding (`direct-tcpip`). If the bastion's `/etc/ssh/sshd_config` has `AllowTcpForwarding no`, `ProxyJump` fails with **`channel 0: open failed: administratively prohibited`**! Set `AllowTcpForwarding yes` (or `local`) on the bastion.
