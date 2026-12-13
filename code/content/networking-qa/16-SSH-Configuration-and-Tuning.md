# Chapter 16 — SSH Configuration and Tuning

---

## ⚡ Chapter 16: Core Questions & Answers

### Q1. What is `/etc/ssh/sshd_config`?

**Difficulty:** Beginner | **Answer:** **`/etc/ssh/sshd_config`** (plus drop-in files in `/etc/ssh/sshd_config.d/*.conf` on modern Ubuntu/RHEL) is the main configuration file for the **OpenSSH server daemon (`sshd`)**, controlling listening ports, authentication methods, allowed users/groups, timeouts, cryptography, and logging.

- **Safe Editing Workflow (Never Lock Yourself Out!):**
  ```bash
  # 1. Validate syntax BEFORE reloading sshd (-t = test mode)
  sudo sshd -t

  # 2. Reload sshd gracefully (existing SSH sessions stay alive!)
  sudo systemctl reload sshd   # or 'ssh' on Debian/Ubuntu
  ```
- **Pro Tip:** Always keep one already-authenticated root/sudo SSH terminal open while testing changes in a second terminal!

---

### Q2. What is `~/.ssh/config`?

**Difficulty:** Beginner | **Answer:** **`~/.ssh/config`** is the **per-user SSH client configuration file** that lets you define clean host aliases, default usernames, custom ports, private key paths, `ProxyJump` bastions, and keepalive options so you can simply type `ssh prod-db` instead of long flags.

```sshconfig
# ~/.ssh/config (permissions must be 600)
Host bastion
  HostName 203.0.113.10
  User ops
  IdentityFile ~/.ssh/id_ed25519_bastion

Host prod-*
  User ubuntu
  IdentityFile ~/.ssh/id_ed25519_prod
  ProxyJump bastion
  ServerAliveInterval 60
  ServerAliveCountMax 3

Host *
  AddKeysToAgent yes
  IdentitiesOnly yes
```

- **Why `IdentitiesOnly yes` Is Important:** Prevents OpenSSH from trying every key loaded in `ssh-agent` one by one and triggering `Too many authentication failures` before reaching the right key.

---

### Q3. Why and how do you change the SSH port?

**Difficulty:** Beginner | **Answer:** Changing the SSH listening port from `22` to a custom port (e.g., `2222`) in `/etc/ssh/sshd_config` reduces noisy automated port-22 scanner logs, though it is **security-by-obscurity** and must be paired with real controls (keys, firewalls, Fail2Ban).

- **Safe Port-Change Checklist (Prevent Lockouts):**
  1. Edit `/etc/ssh/sshd_config`: set `Port 2222`.
  2. **Open the new port FIRST** in cloud Security Groups / `ufw` / `firewalld` (and update **SELinux** if enabled: `sudo semanage port -a -t ssh_port_t -p tcp 2222`).
  3. Run `sudo sshd -t && sudo systemctl reload sshd` (on Ubuntu 22.04+/24.04 with socket activation, also inspect `ssh.socket`!).
  4. Test `ssh -p 2222 user@host` in a **new terminal** before closing old sessions or removing port `22`.

---

### Q4. How do you disable SSH password authentication?

**Difficulty:** Beginner | **Answer:** To eliminate password brute-force attacks, verify your public-key login works first, then set **`PasswordAuthentication no`** (and `KbdInteractiveAuthentication no`) in `/etc/ssh/sshd_config` (checking `/etc/ssh/sshd_config.d/` for overrides like cloud-init `50-cloud-init.conf`!) and reload `sshd`.

```text
# Inside /etc/ssh/sshd_config (or /etc/ssh/sshd_config.d/99-hardening.conf)
PubkeyAuthentication yes
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitEmptyPasswords no
```

- **Ubuntu Cloud-Init Gotcha:** On AWS/Azure Ubuntu images, `/etc/ssh/sshd_config.d/50-cloud-init.conf` often overrides `PasswordAuthentication`! Use `sudo sshd -T | grep passwordauthentication` to verify the *effective* runtime value.

---

### Q5. How do you restrict root login over SSH?

**Difficulty:** Beginner | **Answer:** Directly logging in as `root` weakens audit trails (no individual accountability) and exposes the highest-privilege target to brute force. Set **`PermitRootLogin no`** in `/etc/ssh/sshd_config` so admins must log in as named non-root users and elevate with audited `sudo`.

- **Available `PermitRootLogin` Values:**
  - **`no` (Recommended):** Completely blocks direct SSH login as `root`.
  - **`prohibit-password`:** Allows `root` login *only* via SSH keys (blocks passwords; common default for initial cloud provisioning).
  - **`forced-commands-only`:** Allows `root` key login *only* when paired with a `command="..."` restriction in `authorized_keys` (e.g., automated backup scripts).

---

### Q6. How do SSH connection timeout settings work?

**Difficulty:** Intermediate | **Answer:** OpenSSH server timeout directives terminate idle, half-open, or stalled unauthenticated connections automatically so attackers or dropped clients cannot hold scarce `sshd` slots open indefinitely.

- **Key `sshd_config` Timeout Directives:**
  - **`LoginGraceTime 30s`:** Max time allowed for a client to complete authentication after opening TCP port `22` (limits unauthenticated `MaxStartups` slot exhaustion).
  - **`MaxAuthTries 3`:** Maximum failed authentication attempts per connection before disconnecting.
  - **`ClientAliveInterval 300`** + **`ClientAliveCountMax 2`:** Server sends an encrypted null packet after 300s of client silence; if missed twice (total ~10 minutes idle), `sshd` cleanly terminates the dead/idle session.

---

### Q7. How do `KeepAlive` and `ServerAlive` options work?

**Difficulty:** Beginner | **Answer:** NAT routers and stateful cloud firewalls drop idle TCP mappings after ~5–15 minutes of zero traffic, freezing open SSH terminals. **`ServerAliveInterval`** (client-side) and **`ClientAliveInterval`** (server-side) send encrypted SSH-layer heartbeat probes to keep NAT tables alive and detect dead peers cleanly—unlike **`TCPKeepAlive`** alone, which operates at TCP level and can be spoofed or ignored.

```sshconfig
# Client-side (~/.ssh/config): send encrypted heartbeat every 60s, drop after 3 missed
Host *
  ServerAliveInterval 60
  ServerAliveCountMax 3
  TCPKeepAlive yes
```

- **Contrast:**
  - **`ServerAliveInterval` / `ClientAliveInterval`:** Encrypted inside the SSH tunnel—works reliably across NATs/firewalls and triggers immediate disconnect if the tunnel breaks.
  - **`TCPKeepAlive yes`:** Sends unencrypted TCP ACK probes at OS socket level (helpful for dead-peer cleanup, less reliable across some stateful proxies).

---

### Q8. How do you perform SSH logging and debugging?

**Difficulty:** Beginner | **Answer:** You debug SSH from the **client side** using verbose flags (**`-v`, `-vv`, `-vvv`**) and from the **server side** by inspecting systemd logs (`journalctl -u sshd` / `/var/log/auth.log` or `/var/log/secure`) and checking effective `sshd` config with **`sshd -T`**.

```bash
# Client-side: step-by-step handshake, key selection & auth failure trace
ssh -vvv ubuntu@10.0.1.15

# Server-side: view auth logs in real time
sudo journalctl -u ssh -u sshd -f

# Print effective compiled sshd configuration (including .d/ drop-ins)
sudo sshd -T | grep -E "port|permitroot|passwordauth|pubkey|allowusers"

# Run a temporary debug sshd on port 2222 in foreground without touching production sshd
sudo /usr/sbin/sshd -d -p 2222
```

---

### Q9. What is a complete SSH hardening checklist?

**Difficulty:** Intermediate | **Answer:** Hardening OpenSSH eliminates weak authentication, unnecessary forwarding, legacy ciphers, and unrestricted account access while preserving safe admin manageability.

- **Production `/etc/ssh/sshd_config` Hardening Baseline:**
  ```text
  Protocol 2
  PermitRootLogin no
  PasswordAuthentication no
  KbdInteractiveAuthentication no
  PubkeyAuthentication yes
  PermitEmptyPasswords no
  MaxAuthTries 3
  LoginGraceTime 30
  X11Forwarding no
  AllowAgentForwarding no
  AllowTcpForwarding no     # Enable only on designated Bastions
  ClientAliveInterval 300
  ClientAliveCountMax 2
  AllowUsers ops deploy     # Or AllowGroups ssh-users
  LogLevel VERBOSE          # Logs key fingerprints on every login!
  ```
- **Perimeter Defense:** Pair hardened `sshd` with **Firewall/Security Group allowlists**, **Fail2Ban** (if public-facing), or eliminate public SSH ports altogether via **Private Bastions / AWS SSM Session Manager / WireGuard VPN**.
