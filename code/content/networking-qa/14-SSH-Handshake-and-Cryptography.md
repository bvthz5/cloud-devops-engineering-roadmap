# Chapter 14 — SSH Handshake and Cryptography

---

## ⚡ Chapter 14: Core Questions & Answers

### Q1. What is the SSH connection lifecycle?

**Difficulty:** Intermediate | **Answer:** An SSH session progresses through **five sequential phases**: (1) TCP connection & plaintext version banner exchange, (2) Algorithm negotiation, (3) Ephemeral key exchange & server host-key verification, (4) Encrypted user authentication, and (5) Multiplexed channel sessions until disconnect.

- **Lifecycle Summary:**
  1. **TCP + Banner:** Client connects to port `22`; both exchange `SSH-2.0-...`.
  2. **KEXINIT:** Client and server exchange supported cipher, KEX, host-key, and MAC lists.
  3. **Key Exchange & Host Auth:** Both derive shared symmetric session keys via ECDH/Curve25519 and verify the server's host signature.
  4. **User Auth:** Inside the encrypted tunnel, client proves user identity (`publickey`, `password`, or `keyboard-interactive`).
  5. **Channels & Teardown:** Interactive shell, `exec`, `sftp`, or port-forwarding channels run until `exit` or TCP `FIN`.

---

### Q2. How does SSH algorithm negotiation work?

**Difficulty:** Intermediate | **Answer:** Immediately after version banners, both the client and server send an **`SSH_MSG_KEXINIT`** packet listing their preferred algorithms (ordered from most preferred to least preferred) across four categories: **Key Exchange (KEX)**, **Server Host Key**, **Symmetric Encryption Ciphers**, and **MAC / Compression**; both sides deterministically pick the **first algorithm on the client's list that the server also supports**.

- **Why Client-List Priority Matters:**
  - If the client lists `sntrup761x25519-sha512,curve25519-sha256` and the server supports `curve25519-sha256`, both agree on `curve25519-sha256`.
  - If there is *no* overlapping algorithm in any required category (common when connecting modern OpenSSH to legacy routers), the handshake fails immediately with **`no matching key exchange method found`**.

---

### Q3. How does SSH key exchange work?

**Difficulty:** Intermediate | **Answer:** **SSH key exchange** uses an ephemeral **Diffie-Hellman** variant (most commonly **`curve25519-sha256`** or `ecdh-sha2-nistp256`, plus post-quantum hybrid `mlkem768x25519-sha256` in newest OpenSSH) so client and server independently compute the **exact same shared secret ($K$)** over an unencrypted network without ever transmitting $K$ on the wire.

- **Perfect Forward Secrecy (PFS):**
  - Because both sides generate brand-new **ephemeral** key pairs for every single SSH session and discard them afterward, even if an attacker steals the server's long-term private host key years later, they **cannot decrypt previously recorded SSH packet captures**.

---

### Q4. How does server host authentication work during the handshake?

**Difficulty:** Intermediate | **Answer:** During key exchange, the server proves it truly owns its advertised identity by **signing the cryptographic exchange hash ($H$)**—computed over both banners, `KEXINIT` payloads, ephemeral public keys, and shared secret $K$—with its **private host key** and sending its public host key + signature to the client.

- **Client Verification Steps:**
  1. Client checks whether the server's public host key matches the fingerprint stored in **`~/.ssh/known_hosts`** (or asks the user to confirm on first connection—*Trust On First Use / TOFU*).
  2. Client verifies the server's digital signature over $H$ using that public host key.
  3. Because $H$ binds the ephemeral key-exchange values to the server's signature, a MitM proxy cannot intercept or alter the Diffie-Hellman keys without failing signature verification!

---

### Q5. How is the SSH session key established?

**Difficulty:** Intermediate | **Answer:** Using the shared Diffie-Hellman secret **$K$**, the exchange hash **$H$**, and the **session identifier** (equal to $H$ from the first key exchange), both client and server run a deterministic **Key Derivation Function (KDF)** using SHA-256/SHA-512 to derive **six distinct symmetric keys**—separate encryption keys, initialization vectors (IVs), and integrity keys for client-to-server and server-to-client directions.

- **Why Separate Directional Keys?**
  - Using independent keys (`C→S` vs `S→C`) prevents reflection attacks and cryptographic nonce reuse.
  - After sending **`SSH_MSG_NEWKEYS`**, all subsequent SSH packets switch immediately to encrypted framing.
  - Long-lived sessions automatically perform **re-keying** (default: every 1 GB or 1 hour) to refresh symmetric session keys.

---

### Q6. Which encryption algorithms are used in SSH?

**Difficulty:** Intermediate | **Answer:** Once `NEWKEYS` completes, SSH encrypts all payload traffic using high-speed **symmetric ciphers**—modern OpenSSH defaults to **AEAD (Authenticated Encryption with Associated Data)** algorithms such as **`chacha20-poly1305@openssh.com`** and **`aes256-gcm@openssh.com`**, along with **`aes256-ctr`** / **`aes128-ctr`**.

| Cipher | Type | Security & Performance Notes |
| :--- | :--- | :--- |
| **`chacha20-poly1305@openssh.com`** | AEAD Stream Cipher | Default in modern OpenSSH; immune to padding-oracle attacks; fast on CPUs without AES-NI |
| **`aes256-gcm@openssh.com`** | AEAD Block Cipher | Hardware-accelerated via CPU **AES-NI** instructions; combines encryption + integrity |
| **`aes256-ctr` / `aes128-ctr`** | Counter Mode Block | Secure standard cipher paired with separate HMAC (`hmac-sha2-256-etm`) |
| *`3des-cbc`, `arcfour`, `aes-cbc`* | Legacy *(Disabled)* | Vulnerable to Sweet32 / bias / CBC plaintext recovery attacks—never enable |

---

### Q7. How do MAC and integrity protection work in SSH?

**Difficulty:** Intermediate | **Answer:** **Integrity protection** guarantees that no attacker can flip, inject, or replay encrypted SSH packets in transit. SSH achieves this either natively via **AEAD ciphers** (`chacha20-poly1305`, `aes-gcm`) or via **Encrypt-then-MAC (`-etm@openssh.com`)** using `hmac-sha2-256` or `hmac-sha2-512` keyed with the session integrity key and an implicit **32-bit packet sequence number**.

- **Why Encrypt-then-MAC (`-etm`) Is Critical:**
  - Older MAC-then-Encrypt modes forced the server to decrypt potentially tampered ciphertext before checking the MAC, enabling padding/length oracle side-channels.
  - **Encrypt-then-MAC** authenticates the *ciphertext and packet length* first; if the MAC tag fails, `sshd` drops the connection immediately without decrypting malicious bytes.
- **Replay Protection:** Including the monotonically incrementing packet sequence number inside every MAC/AEAD calculation makes replaying captured packets impossible.

---

### Q8. What are the three SSH protocol layers?

**Difficulty:** Intermediate | **Answer:** RFC 4251 splits SSH-2 into three clean protocol layers: (1) **SSH Transport Layer (`SSH-TRANS`, RFC 4253)**, (2) **SSH User Authentication Layer (`SSH-USERAUTH`, RFC 4252)**, and (3) **SSH Connection Layer (`SSH-CONNECT`, RFC 4254)**.

| Protocol Layer | RFC | Core Responsibilities |
| :--- | :--- | :--- |
| **1. SSH Transport Layer** | RFC 4253 | TCP framing, algorithm negotiation, KEX, server host-key authentication, symmetric encryption, MAC integrity, compression |
| **2. SSH User Authentication** | RFC 4252 | Runs inside encrypted Transport; authenticates the client user via `publickey`, `password`, `hostbased`, or `keyboard-interactive` |
| **3. SSH Connection Layer** | RFC 4254 | Multiplexes independent logical **channels** (`session` for shell/exec, `sftp`, `direct-tcpip` / `forwarded-tcpip` tunnels) over the single authenticated tunnel |

---

### Q9. Walk through a complete SSH handshake step by step.

**Difficulty:** Intermediate | **Answer:** A complete OpenSSH handshake connects over TCP `22`, negotiates cryptography, establishes forward-secret session keys, authenticates the server, authenticates the user, and opens an interactive shell channel—inspectable live using `ssh -vvv`.

```text
Client                                                       Server (sshd :22)
  │──── 1. TCP 3-Way Handshake (SYN / SYN-ACK / ACK) ─────────────►│
  │◄─── 2. Version Exchange (SSH-2.0-OpenSSH_...) ────────────────►│
  │◄─── 3. SSH_MSG_KEXINIT (Cipher / KEX / HostKey / MAC lists) ──►│
  │──── 4. Ephemeral Pubkey (Curve25519) ─────────────────────────►│
  │◄─── 5. Server Ephemeral Pubkey + Host Pubkey + Sig(H) ─────────│
  │        [Client verifies Host Key in ~/.ssh/known_hosts]        │
  │◄─── 6. SSH_MSG_NEWKEYS (Switch to Encrypted Symmetric Keys) ──►│
  │════ 7. Encrypted Tunnel: SSH_USERAUTH (Pubkey Signature) ═════►│
  │◄═══ 8. SSH_MSG_USERAUTH_SUCCESS ═══════════════════════════════│
  │════ 9. SSH_CONNECT: Open Channel ("session" + "pty-req" + "shell")
```

- **Observe It Live:**
  ```bash
  ssh -v ubuntu@10.0.1.15
  ```
