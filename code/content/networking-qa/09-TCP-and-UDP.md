# Chapter 09 — TCP and UDP

---

## ⚡ Chapter 09: Core Questions & Answers

### Q1. What is TCP?

**Difficulty:** Beginner | **Answer:** **TCP (Transmission Control Protocol)** is a Layer 4 **connection-oriented, reliable, byte-stream** transport protocol that guarantees data arrives **complete, uncorrupted, deduplicated, and in exact order** between two application processes identified by port numbers.

- **Key Guarantees Provided by TCP:**
  - **Explicit Connection Setup & Teardown:** Three-way handshake before sending application data.
  - **Ordered & Reliable Delivery:** Uses **Sequence Numbers**, **Acknowledgments (`ACK`)**, checksums, and automatic retransmissions if packets drop.
  - **Flow & Congestion Control:** Prevents fast senders from overwhelming slow receivers or congested network links.
- **When It Is Used:** Web traffic (`HTTP/1.1`, `HTTP/2`, `HTTPS`), `SSH`, database connections (`PostgreSQL`, `MySQL`), `SMTP`, and REST/gRPC APIs where missing bytes are unacceptable.

---

### Q2. What is UDP?

**Difficulty:** Beginner | **Answer:** **UDP (User Datagram Protocol)** is a Layer 4 **connectionless, lightweight, best-effort** transport protocol that sends discrete datagrams directly to a destination port with **no handshake, no delivery guarantees, no ordering, and no congestion control**.

- **Header Simplicity:** Only **8 bytes** (Source Port, Destination Port, Length, Checksum) compared to TCP's minimum **20 bytes**.
- **Why Applications Choose UDP Over TCP:**
  - **Minimal Latency:** Zero handshake delay and zero head-of-line blocking (a dropped packet does not stall subsequent packets).
  - **Broadcast & Multicast Support:** UDP supports 1-to-many traffic (`DHCP`, `mDNS`).
- **When It Is Used:** **DNS** lookups, **DHCP**, **NTP**, real-time voice/video (**VoIP/WebRTC**), online gaming, **WireGuard VPN**, and **QUIC (HTTP/3)** (which builds its own reliability on top of UDP).

---

### Q3. How does the TCP three-way handshake work?

**Difficulty:** Beginner | **Answer:** Before transmitting application data, TCP establishes a synchronized bidirectional connection using a **three-way handshake (`SYN` → `SYN-ACK` → `ACK`)** so both client and server agree on initial **sequence numbers (ISN)** and window parameters.

```text
  Client                                              Server (LISTEN)
    │                                                       │
    ├──── 1. SYN (seq=x) ──────────────────────────────────►│  (SYN-SENT → SYN-RECEIVED)
    │                                                       │
    │◄─── 2. SYN-ACK (seq=y, ack=x+1) ─────────────────────┤  Acknowledges client ISN + sends server ISN
    │                                                       │
    ├──── 3. ACK (seq=x+1, ack=y+1) ───────────────────────►│  (ESTABLISHED)
    │                                                       │
    │════ Bidirectional Data Transfer Begins ═══════════════│
```

- **Step-by-Step:**
  1. **`SYN`:** Client sends a segment with the `SYN` flag set and a random Initial Sequence Number (`x`).
  2. **`SYN-ACK`:** Server replies with `SYN` + `ACK`, setting `ack = x + 1` and choosing its own random sequence number (`y`).
  3. **`ACK`:** Client sends `ACK` with `ack = y + 1`. Both sides transition to **`ESTABLISHED`**.
- **Security Note (`SYN Flood`):** Attackers sending thousands of `SYN` packets without completing step 3 fill the server's `SYN` backlog queue—mitigated by **SYN Cookies** (`net.ipv4.tcp_syncookies = 1`).

---

### Q4. How does TCP connection termination work?

**Difficulty:** Intermediate | **Answer:** Because TCP connections are **full-duplex** (two independent send/receive streams), closing a connection cleanly requires a **four-way handshake (`FIN` → `ACK` → `FIN` → `ACK`)** (or 3 packets if the second side combines `FIN+ACK`), followed by a brief **`TIME_WAIT`** state on the active closer.

- **4-Step Graceful Close:**
  1. **Side A → `FIN`:** Side A finishes sending data and sends a `FIN` (`FIN_WAIT_1`).
  2. **Side B → `ACK`:** Side B acknowledges receipt (`CLOSE_WAIT`), while Side B may still finish sending remaining data.
  3. **Side B → `FIN`:** Side B finishes sending and sends its own `FIN` (`LAST_ACK`).
  4. **Side A → `ACK`:** Side A acknowledges (`TIME_WAIT` for $2 \times \text{MSL}$, typically 60 seconds) to catch any delayed duplicate packets before fully closing (`CLOSED`).
- **Abrupt Reset (`RST`):** Sending a **`RST` (Reset)** packet immediately tears down a connection without waiting (used when connecting to a closed port or aborting a crashed socket).
- **DevOps Triage Tip:** Many sockets stuck in **`CLOSE_WAIT`** indicate an **application bug** (local app forgot to call `close()` on the socket after the remote peer closed!). Many sockets in **`TIME_WAIT`** are normal under high short-lived connection churn.

---

### Q5. How do TCP reliability and retransmission work?

**Difficulty:** Intermediate | **Answer:** TCP guarantees reliable, ordered delivery using **Sequence Numbers**, **Cumulative/Selective Acknowledgments (`ACK` / `SACK`)**, **Checksums**, and **Retransmission Timers (RTO)** so any lost or corrupted segment is detected and resent automatically.

- **Key Mechanisms:**
  1. **Sequence & ACK Numbers:** Every byte sent has a sequence number; the receiver confirms the next expected byte (`ACK = received_seq + len`).
  2. **Checksum Verification:** Corrupted segments fail the TCP checksum and are silently dropped by the receiver (triggering retransmission).
  3. **Retransmission Timeout (RTO):** If the sender does not receive an `ACK` within the dynamically calculated **RTO**, it retransmits the unacknowledged segment.
  4. **Fast Retransmit & SACK:** Receiving **3 duplicate `ACK`s** for the same sequence number signals a lost packet immediately without waiting for RTO expiration, and **SACK (Selective ACK)** tells the sender *exactly* which out-of-order blocks arrived so only missing segments are resent.

---

### Q6. What are TCP flow control and congestion control?

**Difficulty:** Intermediate | **Answer:** **Flow control** prevents a fast sender from overflowing a *specific receiver's* memory buffer, whereas **congestion control** prevents a sender from saturating *shared intermediate network links and routers*.

- **1. Flow Control (End-to-End — Sliding Window `rwnd`):**
  - The receiver advertises its remaining free receive buffer space in every TCP header's **Window Size (`rwnd`)** field.
  - The sender may never have more unacknowledged bytes in flight than `rwnd`. If the receiver's app stalls and `rwnd` hits `0` (**Zero Window**), the sender pauses until space opens.
- **2. Congestion Control (Network-Wide — `cwnd`):**
  - The sender maintains a **Congestion Window (`cwnd`)** and caps in-flight bytes to $\min(\text{cwnd}, \text{rwnd})$.
  - **Classic Phases:** **Slow Start** (exponential growth) → **Congestion Avoidance** (linear growth) → **Loss/ECN Reaction** (halving or adjusting rate on packet loss or delay).
  - **Algorithms:** Linux defaults to **CUBIC** (loss-based) or **BBR** (Google's Bottleneck Bandwidth and RTT model, superior on high-speed/lossy WANs).

---

### Q7. How do TCP and UDP compare?

**Difficulty:** Beginner | **Answer:** **TCP** prioritizes **accuracy and reliability** (connection handshake, ordered byte stream, retransmissions, flow/congestion control), while **UDP** prioritizes **speed and minimal overhead** (connectionless datagrams, 8-byte header, no retransmissions).

| Feature | TCP | UDP |
| :--- | :--- | :--- |
| **Connection Model** | Connection-oriented (3-way handshake) | Connectionless (fire-and-forget) |
| **Reliability** | Guaranteed delivery with ACKs & retries | Best-effort (packets may drop or duplicate) |
| **Ordering** | Strict byte-stream ordering | No ordering guarantee |
| **Header Overhead** | 20–60 bytes | 8 bytes |
| **Speed / Latency** | Higher overhead (handshake + head-of-line blocking) | Minimal overhead & lowest latency |
| **Flow & Congestion Control** | Built-in (`rwnd` + `cwnd`) | None (app must manage if needed) |
| **Broadcast / Multicast** | Unicast only | Supports unicast, multicast, broadcast |
| **Common Use Cases** | HTTPS, SSH, SQL DBs, SMTP, FTP, APIs | DNS, DHCP, NTP, VoIP, gaming, WireGuard, HTTP/3 (QUIC) |

---

### Q8. What are the most common transport-layer port numbers?

**Difficulty:** Beginner | **Answer:** Transport-layer **ports** are 16-bit numbers (`0`–`65535`) used by TCP and UDP to multiplex network traffic to the right application process on a host. Ports `0`–`1023` are **Well-Known Ports**, `1024`–`49151` are **Registered Ports**, and `49152`–`65535` are **Ephemeral (dynamic client) Ports**.

| Port | Protocol | Service / Purpose |
| :--- | :--- | :--- |
| **`20 / 21`** | TCP | FTP Data / Control |
| **`22`** | TCP | **SSH** (Secure Shell, SCP, SFTP) |
| **`25 / 587`** | TCP | SMTP (Email relay / authenticated submission) |
| **`53`** | UDP / TCP | **DNS** (Queries over UDP; zone transfers/large replies over TCP) |
| **`67 / 68`** | UDP | **DHCP** (Server `67` / Client `68`) |
| **`80`** | TCP | **HTTP** (Unencrypted web) |
| **`123`** | UDP | **NTP** (Network Time Protocol) |
| **`443`** | TCP / UDP | **HTTPS** (TLS over TCP; HTTP/3 QUIC over UDP) |
| **`3306 / 5432`** | TCP | MySQL (`3306`) / PostgreSQL (`5432`) |
| **`6379 / 27017`** | TCP | Redis (`6379`) / MongoDB (`27017`) |
| **`6443`** | TCP | Kubernetes API Server |
