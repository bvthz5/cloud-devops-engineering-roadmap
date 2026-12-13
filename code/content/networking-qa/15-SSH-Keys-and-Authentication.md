# Chapter 15 — SSH Keys and Authentication

---

## ⚡ Chapter 15: Core Questions & Answers

### Q1. How do public-key and private-key concepts work in SSH?

**Difficulty:** Beginner | **Answer:** SSH uses an **asymmetric key pair**: a **public key** (`*.pub`) that you safely copy onto remote servers, and a **private key** that stays strictly on your local workstation (ideally encrypted with a passphrase). What the private key signs, *only* its matching public key can verify—proving your identity without ever sending your private key over the network.

- **Challenge-Response Proof:**
  1. Client tells the server which public key it wants to use.
  2. Server checks if that public key is listed in `~/.ssh/authorized_keys`.
  3. Client signs the unique **session hash** using its local **private key** and sends the signature.
  4. Server verifies the signature with the stored **public key** and grants access.

---

### Q2. How do you generate SSH keys?

**Difficulty:** Beginner | **Answer:** You generate an SSH key pair using **`ssh-keygen`**, specifying the algorithm (`-t ed25519` recommended), an optional comment/label (`-C`), and an output file path (`-f`). Always protect private keys with a strong passphrase in production.

```bash
# Generate modern Ed25519 key pair (recommended)
ssh-keygen -t ed25519 -C "binil@prod-laptop"

# Generate 4096-bit RSA key for legacy systems that lack Ed25519
ssh-keygen -t rsa -b 4096 -f ~/.ssh/id_rsa_legacy -C "legacy-access"
```

- **Generated Files in `~/.ssh/`:**
  - `id_ed25519` — **Private key** (NEVER share or upload this!).
  - `id_ed25519.pub` — **Public key** (safe to paste into servers, GitHub, AWS EC2, Azure VMs).

---

### Q3. How do RSA and Ed25519 compare?

**Difficulty:** Beginner | **Answer:** **Ed25519** (Edwards-curve Digital Signature Algorithm over Curve25519) is the modern OpenSSH default—offering stronger security, tiny 68-character keys, and dramatically faster key generation and signing than **RSA**, which requires 3072–4096-bit keys and is kept mainly for legacy compatibility.

| Feature | Ed25519 (`ssh-ed25519`) | RSA (`rsa-sha2-512` / `256`) |
| :--- | :--- | :--- |
| **Cryptographic Basis** | Elliptic Curve (Curve25519) | Integer factorization (`3072` or `4096` bits recommended) |
| **Security Level** | ~128-bit symmetric equivalent (stronger than RSA-2048) | RSA-3072 ≈ 128-bit; RSA-2048 is aging/minimum |
| **Key Size** | Compact fixed 256-bit (68 chars in `.pub`) | Huge multi-line key string |
| **Speed** | Extremely fast generation & verification | Much slower generation & signing |
| **Compatibility** | Supported by all modern Linux/OpenSSH 6.5+, GitHub, clouds | Needed only for very old hardware/FIPS-strict legacy boxes |

---

### Q4. What is `authorized_keys` and how is it used?

**Difficulty:** Beginner | **Answer:** **`~/.ssh/authorized_keys`** is the file on the **SSH server** inside each user's home directory that lists every **public key** permitted to log in as that user (one public key per line).

- **Installing Your Public Key Safely:**
  ```bash
  ssh-copy-id -i ~/.ssh/id_ed25519.pub ubuntu@10.0.1.15
  ```
- **Advanced Security Options Per Key Line:** You can restrict what a specific key (such as a CI/CD deploy key) is allowed to do directly in `authorized_keys`:
  ```text
  from="10.0.1.0/24",no-port-forwarding,no-X11-forwarding,command="/usr/local/bin/deploy.sh" ssh-ed25519 AAAA... ci-bot
  ```

---

### Q5. What is `known_hosts` and how does it protect you?

**Difficulty:** Beginner | **Answer:** **`~/.ssh/known_hosts`** is a file on the **SSH client** that caches the **public host keys** (and hostnames/IPs, often hashed with `|1|...`) of every SSH server you have previously trusted, protecting you from **Man-in-the-Middle (MitM)** servers pretending to be your host.

- **Key Management Commands:**
  ```bash
  # Remove an old entry after rebuilding a cloud VM with the same IP
  ssh-keygen -R 10.0.1.15

  # Pre-populate known_hosts in CI/CD pipelines (never disable checking permanently!)
  ssh-keyscan -H github.com >> ~/.ssh/known_hosts
  ```
- **Security Warning:** Avoid `StrictHostKeyChecking=no` in production scripts; prefer `StrictHostKeyChecking=accept-new` (only trusts unknown hosts on first sight, still blocks changed keys) or pre-seeded `known_hosts`.

---

### Q6. What is `ssh-agent`?

**Difficulty:** Beginner | **Answer:** **`ssh-agent`** is a background daemon running on your local workstation that securely holds your **decrypted private keys in RAM**, allowing you to unlock a passphrase-protected SSH key **once per login session** and authenticate across dozens of SSH servers and `git` operations without retyping the passphrase every time.

- **How It Works:**
  - `ssh-agent` exposes a Unix domain socket (`$SSH_AUTH_SOCK`).
  - When `ssh` needs to sign a server challenge, it asks `ssh-agent` over that socket to compute the signature—your private key never leaves the agent's memory.
- **Starting `ssh-agent` in a Shell:**
  ```bash
  eval "$(ssh-agent -s)"
  ```

---

### Q7. How does `ssh-add` work?

**Difficulty:** Beginner | **Answer:** **`ssh-add`** is the CLI utility used to load private keys into a running **`ssh-agent`**, list currently cached identities, or remove keys from memory when finished.

```bash
# Add default key (~/.ssh/id_ed25519) and prompt once for passphrase
ssh-add

# Add a specific key with a 4-hour lifetime timeout (-t) for security
ssh-add -t 4h ~/.ssh/id_ed25519_prod

# List fingerprints of keys currently held by ssh-agent
ssh-add -l

# Remove all keys from ssh-agent (e.g., before leaving workstation)
ssh-add -D
```

---

### Q8. How do password and public-key authentication compare?

**Difficulty:** Beginner | **Answer:** **Public-key authentication** uses cryptographic signatures (256-bit / 4096-bit secrets) and never transmits the secret credential across the network, making it virtually immune to brute-force guessing, whereas **password authentication** relies on human-memorable strings sent inside the tunnel that attackers routinely brute-force at scale.

| Dimension | Public-Key Authentication | Password Authentication |
| :--- | :--- | :--- |
| **Secret Transmitted?** | **No** (only a cryptographic signature is sent) | Yes (password sent inside encrypted tunnel) |
| **Brute-Force Resistance** | Practically unbreakable (`2^128+` security) | Vulnerable to dictionary & credential-stuffing attacks |
| **Automation / CI/CD Fit** | Ideal (automated pipelines, Ansible, Git) | Poor (hardcoding passwords is insecure) |
| **Revocation** | Remove one line from `authorized_keys` | Must change shared password |

---

### Q9. What SSH key and directory permissions are required?

**Difficulty:** Beginner | **Answer:** OpenSSH enforces strict filesystem permissions via **`StrictModes yes`** (default) and will **silently refuse public-key authentication** or reject your private key if home directories, `.ssh` folders, private keys, or `authorized_keys` are writable by other users.

- **Exact Required Permissions:**
  - **Client Side:**
    - `~/.ssh/` directory → **`700`** (`drwx------`)
    - Private key (`~/.ssh/id_ed25519`) → **`600`** (`-rw-------`)
    - Public key (`~/.ssh/id_ed25519.pub`) & `known_hosts` → **`644`** (`-rw-r--r--`)
    - `~/.ssh/config` → **`600`** (`-rw-------`)
  - **Server Side:**
    - User `$HOME` directory → **Not group/world-writable** (`755` or `700`)
    - `~/.ssh/` directory → **`700`**
    - `~/.ssh/authorized_keys` → **`600`** (`-rw-------`)

```bash
chmod 700 ~/.ssh
chmod 600 ~/.ssh/id_ed25519 ~/.ssh/authorized_keys ~/.ssh/config
chmod 644 ~/.ssh/*.pub ~/.ssh/known_hosts
```

---

### Q10. What are the best practices for SSH key security?

**Difficulty:** Intermediate | **Answer:** Production SSH security relies on **Ed25519 or hardware-backed FIDO2 keys**, **passphrase protection**, **SSH Certificates (short-lived ephemeral keys)** at scale, **disabling password/root login**, and **zero agent-forwarding on untrusted hosts**.

- **Top 7 Production SSH Key Practices:**
  1. **Use `ed25519` (or `ed25519-sk` hardware keys like YubiKey)** instead of legacy RSA-1024/2048 or DSA (deprecated/removed).
  2. **Always set a strong passphrase** on personal keys and manage them in memory with `ssh-agent` (`-t` timeout).
  3. **Use distinct keys per role/environment** (separate personal laptop key, production bastion key, and read-only CI deploy key).
  4. **Use `ProxyJump` (`-J`) instead of `ForwardAgent yes` (`-A`):** Agent forwarding exposes your local `ssh-agent` socket on intermediate servers where a compromised root user could hijack it.
  5. **Adopt Short-Lived SSH Certificates (e.g., HashiCorp Vault, Teleport, Smallstep, AWS SSM)** to eliminate manual `authorized_keys` sprawl and stale keys when employees leave.
  6. **Audit & rotate `authorized_keys`** regularly and restrict automation keys using `from="..."` and `command="..."`.
  7. **Enforce `StrictModes yes` and `PasswordAuthentication no`** on all servers.
