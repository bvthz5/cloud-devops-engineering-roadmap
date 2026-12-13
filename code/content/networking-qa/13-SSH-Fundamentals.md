# Chapter 13 — SSH Fundamentals

---

## ⚡ Chapter 13: Core Questions & Answers

### Q1. What is SSH?

**Difficulty:** Beginner | **Answer:** **SSH (Secure Shell)** is a cryptographic Layer 7 network protocol (standardized as **SSH-2** in RFCs 4251–4254) that provides **encrypted, authenticated remote terminal access, command execution, secure file transfers (`SCP`/`SFTP`), and TCP port forwarding** over untrusted networks like the Internet—replacing insecure plaintext protocols such as `Telnet`, `rlogin`, and `FTP`.

- **Core Security Guarantees:**
  1. **Confidentiality:** All keystrokes, passwords, command outputs, and files are encrypted end-to-end.
  2. **Integrity:** Cryptographic MACs/AEAD tags detect any in-transit packet tampering.
  3. **Authentication:** Verifies both the **server's identity** (via host keys) and the **user's identity** (via SSH keys or passwords).

---

### Q2. How do the SSH client and SSH server work together?

**Difficulty:** Beginner | **Answer:** SSH operates on a **client-server model**: the **SSH server daemon (`sshd`)** runs continuously in the background on the target host listening for incoming connections, while the **SSH client (`ssh`)** initiates the connection from the operator's machine, verifies the server, authenticates, and opens an interactive shell or command channel.

- **Common Implementations:**
  - **OpenSSH** (standard on Linux, macOS, BSD, and modern Windows 10/11): client binary `ssh`, server daemon `sshd`.
  - Other clients: PuTTY, WinSCP, MobaXterm, VS Code Remote-SSH, Git over SSH.
- **Process Flow:**
  - `sshd` binds to port `22` (by default), forks a dedicated handler per incoming client, verifies credentials against `/etc/passwd`/`PAM` and `~/.ssh/authorized_keys`, and spawns the user's login shell (`bash`/`zsh`).

---

### Q3. What is SSH architecture?

**Difficulty:** Intermediate | **Answer:** **SSH-2 architecture** is cleanly modularized into three layered protocol components running over a single TCP connection: the **Transport Layer**, the **User Authentication Layer**, and the **Connection Layer** (which multiplexes multiple logical channels over one encrypted session).

```text
┌──────────────────────────────────────────────────────────┐
│  SSH Connection Protocol (Channels: Shell, SFTP, Tunnel) │
├──────────────────────────────────────────────────────────┤
│  SSH User Authentication Protocol (Pubkey, Password)     │
├──────────────────────────────────────────────────────────┤
│  SSH Transport Layer Protocol (Handshake, Host Key, AES) │
├──────────────────────────────────────────────────────────┤
│  TCP/IP (Port 22 by default)                             │
└──────────────────────────────────────────────────────────┘
```

- **Why Multiplexing Matters:** Inside a single SSH connection, the Connection Layer can run an interactive PTY shell, an SFTP file transfer, and multiple port-forwarding tunnels simultaneously without re-authenticating.

---

### Q4. How does SSH work over TCP port 22?

**Difficulty:** Beginner | **Answer:** By IANA assignment, the SSH daemon **`sshd`** listens on **TCP port `22`** (chosen historically by SSH creator Tatu Ylönen between `Telnet` port `23` and `FTP` port `21`). TCP provides the reliable, ordered byte stream required by SSH's binary packet framing and cryptographic handshake.

- **Important Operational Notes:**
  - Port `22` is a convention, not a protocol requirement—admins can run `sshd` on any port via `Port 2222` in `/etc/ssh/sshd_config` and connect with `ssh -p 2222 user@host`.
  - Cloud firewalls (AWS Security Groups, Azure NSGs) must explicitly allow **inbound TCP `22`** from trusted admin CIDRs (never `0.0.0.0/0` in production).

---

### Q5. What is SSH protocol identification?

**Difficulty:** Intermediate | **Answer:** **SSH protocol identification** is the very first plaintext exchange right after the TCP 3-way handshake succeeds: both the client and server send a version banner string formatted as `SSH-<protoversion>-<softwareversion>\r\n` (e.g., `SSH-2.0-OpenSSH_9.6`) to confirm both support **SSH-2** before starting cryptographic negotiation.

- **Why Version `2.0` Matters:** Legacy **SSH-1** had critical cryptographic flaws (weak CRC-32 integrity checks and session insertion attacks) and is completely disabled in modern OpenSSH.
- **Quick Verification:**
  ```bash
  nc -w 2 127.0.0.1 22
  # Output: SSH-2.0-OpenSSH_9.6p1 Ubuntu-3ubuntu13
  ```

---

### Q6. Give an overview of SSH encryption.

**Difficulty:** Beginner | **Answer:** SSH uses **hybrid cryptography**: during connection setup, **asymmetric (public-key) cryptography** handles key exchange and server/user authentication, and then both sides switch to fast **symmetric encryption** (using a shared ephemeral session key) to encrypt all subsequent terminal and file traffic.

- **Three Cryptographic Pillars in SSH:**
  1. **Key Exchange (Asymmetric — e.g., `curve25519-sha256`):** Securely derives a shared secret over an untrusted network with **Forward Secrecy**.
  2. **Symmetric Encryption (e.g., `chacha20-poly1305`, `aes256-gcm`):** Encrypts the actual data stream rapidly in both directions.
  3. **Integrity / Authentication (AEAD or HMAC):** Guarantees attackers cannot alter encrypted bytes undetected.

---

### Q7. What are SSH host keys?

**Difficulty:** Beginner | **Answer:** **SSH host keys** are asymmetric public/private key pairs belonging to the **SSH server itself** (stored in `/etc/ssh/ssh_host_*_key`), used to cryptographically prove the server's identity to connecting clients and prevent **Man-in-the-Middle (MitM) impersonation attacks**.

- **How Verification Works:**
  - On first connection, the client displays the server's host-key fingerprint and saves it into **`~/.ssh/known_hosts`**.
  - On every subsequent connection, the server must sign the key-exchange hash with its private host key. If the presented host key ever changes unexpectedly, OpenSSH aborts with **`WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!`**

```bash
# List server host public keys
ls -l /etc/ssh/ssh_host_*.pub
```

---

### Q8. How does SSH password authentication work?

**Difficulty:** Beginner | **Answer:** In **SSH password authentication**, the client establishes the encrypted SSH Transport tunnel *first* (verifying the server's host key), and only then prompts for and sends the user's Linux account password securely inside that encrypted channel to `sshd` for validation via PAM/`/etc/shadow`.

- **Why It Is Still Discouraged in Production:**
  - Even though the password itself is encrypted on the wire (unlike Telnet), exposing password auth allows automated bots to run **brute-force and credential-stuffing attacks** against port `22`.
  - Production best practice is to disable `PasswordAuthentication` and enforce **SSH public-key authentication** (plus MFA or hardware keys).

---

### Q9. How does an interactive SSH remote shell work?

**Difficulty:** Beginner | **Answer:** When you run `ssh user@server` without a command argument, the SSH client requests a **PTY (pseudo-terminal)** and an interactive **`shell` channel** over the SSH Connection Layer, attaching your local keyboard and terminal window directly to the remote user's login shell (`bash`/`zsh`).

- **What Happens Behind the Scenes:**
  - `sshd` authenticates the user, checks `/etc/motd` / PAM session hooks, allocates `/dev/pts/X`, sets environment variables (`TERM`, `SSH_CONNECTION`, `SSH_CLIENT`), and launches the user's default shell from `/etc/passwd`.
  - Window resize signals (`SIGWINCH`), Ctrl+C (`SIGINT`), and ANSI colors are forwarded transparently inside the encrypted channel.

---

### Q10. How do you execute remote commands over SSH?

**Difficulty:** Beginner | **Answer:** You can run a single non-interactive command over SSH by passing it right after the host (`ssh user@host "command"`), which opens an **`exec` channel**, runs the command, streams `stdout`/`stderr` back to your local terminal, and exits with the remote command's exact exit code.

```bash
# Execute a single command remotely
ssh ubuntu@10.0.1.15 "uptime && df -h /"

# Run a multi-line script safely via stdin
ssh ubuntu@10.0.1.15 'bash -s' < ./healthcheck.sh

# Force PTY allocation (-t) when running interactive tools like sudo/top
ssh -t ubuntu@10.0.1.15 "sudo systemctl status nginx"
```

---

### Q11. What are the most important basic SSH commands?

**Difficulty:** Beginner | **Answer:** OpenSSH includes **`ssh`** for remote shells/commands, **`scp`** and **`sftp`** for encrypted file transfers, and **`ssh-keygen`** / **`ssh-copy-id`** for key management.

| Command | Purpose | Common Example |
| :--- | :--- | :--- |
| **`ssh`** | Connect to remote shell or run command | `ssh -i ~/.ssh/id_ed25519 -p 2222 ubuntu@10.0.1.15` |
| **`scp`** | Copy files/dirs securely over SSH | `scp -r ./app.tar.gz ubuntu@10.0.1.15:/opt/app/` |
| **`sftp`** | Interactive encrypted file transfer session | `sftp ubuntu@10.0.1.15` |
| **`rsync -e ssh`** | Delta-sync directories efficiently over SSH | `rsync -avz -e ssh ./dist/ ubuntu@10.0.1.15:/var/www/` |
| **`ssh-keygen`** | Generate public/private SSH key pairs | `ssh-keygen -t ed25519 -C "ops@company.com"` |
| **`ssh-copy-id`** | Install public key into remote `authorized_keys` | `ssh-copy-id -i ~/.ssh/id_ed25519.pub ubuntu@10.0.1.15` |

---

### Q12. What are the most common SSH errors and what do they mean?

**Difficulty:** Beginner | **Answer:** Most SSH errors point immediately to a specific layer—network/firewall blockage, daemon status, key permissions, or host-key mismatch.

| Error Message | Root Cause | Quick Fix |
| :--- | :--- | :--- |
| **`Connection timed out`** | Firewall / AWS Security Group blocking port `22`, wrong IP, or host down | Verify SG/NSG/UFW rules, routing, and target IP |
| **`Connection refused`** | Host reachable, but `sshd` is stopped or listening on a different port | Start `sshd` (`sudo systemctl start ssh`) or pass `-p <port>` |
| **`Permission denied (publickey)`** | Wrong username, wrong `-i` key, missing key in `authorized_keys`, or bad file permissions | Check `-v` logs, ensure `~/.ssh` is `700` & `authorized_keys` is `600` |
| **`REMOTE HOST IDENTIFICATION HAS CHANGED!`** | Server reinstalled/recreated (new host key) or active MitM attack | Verify server identity out-of-band; then `ssh-keygen -R <host>` |
| **`UNPROTECTED PRIVATE KEY FILE!`** | Local private key permissions are too permissive (readable by group/others) | Run `chmod 600 ~/.ssh/id_ed25519` |
