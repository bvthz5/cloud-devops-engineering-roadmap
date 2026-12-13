# Chapter 32 — HTTP, HTTPS and Web Fundamentals

---

## ⚡ Chapter 32: Core Questions & Answers

### Q1. How does the web work end-to-end (browser to web server)?

**Difficulty:** Beginner | **Answer:** When a user enters a URL like `https://app.example.com/orders`, the browser resolves the domain to an IP address via **DNS**, opens a **TCP** (or QUIC/UDP) connection, establishes an encrypted **TLS** session, sends an **HTTP request**, and renders the **HTTP response** returned by the web server or reverse proxy.

```text
Browser ──(1. DNS Lookup)──► IP (203.0.113.10)
   │
   ├──(2. TCP 3-Way Handshake: SYN → SYN-ACK → ACK)
   ├──(3. TLS Handshake: Verify Cert + Negotiate Session Keys)
   ├──(4. HTTP Request: GET /orders HTTP/2)────────────────► Web Server / Reverse Proxy
   │                                                               │
   └──(5. HTTP Response: 200 OK + HTML/JSON)◄──────────────────────┘
```

- **End-to-End Steps:**
  1. **URL Parsing & DNS Resolution:** Browser extracts scheme (`https`), host, port (`443`), and path (`/orders`), then queries DNS cache / recursive resolver (`A`/`AAAA` record).
  2. **Transport & Encryption:** TCP 3-way handshake connects to port `443`, followed by the TLS handshake to authenticate the server and encrypt traffic.
  3. **HTTP Request / Response:** Server routes the request (often through a CDN and load balancer to an app backend), returns HTML/JSON/assets, and the browser parses HTML/CSS/JS into the DOM.

---

### Q2. What is the structure of an HTTP request and HTTP response?

**Difficulty:** Beginner | **Answer:** Every HTTP/1.1 message is a plain-text (or binary-framed in HTTP/2 and HTTP/3) structure composed of a **start line**, **headers** (key-value metadata), an **empty blank line** (`\r\n`), and an optional **message body**.

- **HTTP Request Components:**
  1. **Request Line:** `<Method> <Path?Query> <Version>` (e.g., `POST /api/v1/users HTTP/1.1`).
  2. **Headers:** Metadata such as `Host`, `Authorization`, `Content-Type`, `Accept`, and `User-Agent`.
  3. **Body (Optional):** JSON, form data, or binary payload for `POST`/`PUT`/`PATCH`.
- **HTTP Response Components:**
  1. **Status Line:** `<Version> <Status-Code> <Reason>` (e.g., `HTTP/1.1 200 OK`).
  2. **Headers:** Metadata such as `Content-Type`, `Content-Length`, `Cache-Control`, and `Set-Cookie`.
  3. **Body:** Requested HTML, JSON payload, file bytes, or error details.

```http
# Request
GET /api/health HTTP/1.1
Host: api.example.com
Accept: application/json

# Response
HTTP/1.1 200 OK
Content-Type: application/json
Content-Length: 15

{"status":"ok"}
```

---

### Q3. What are the core HTTP methods (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`) and idempotency?

**Difficulty:** Beginner | **Answer:** **HTTP methods** define the action a client wants to perform on a resource. In distributed systems and APIs, understanding **safety** (no server state change) and **idempotency** (repeating the exact same request produces the same server state as sending it once) is critical for safe retries.

| Method | Purpose | Request Body? | Safe? | Idempotent? |
| :--- | :--- | :--- | :--- | :--- |
| **`GET`** | Retrieve a resource representation | No | Yes | Yes |
| **`HEAD`** | Retrieve only response headers (no body; health/size checks) | No | Yes | Yes |
| **`OPTIONS`** | Query allowed methods & CORS preflight permissions | No | Yes | Yes |
| **`POST`** | Create a new resource or trigger a non-idempotent action | Yes | No | **No** (retrying may create duplicates) |
| **`PUT`** | Replace an entire resource at a known URI | Yes | No | **Yes** |
| **`PATCH`** | Partially update specific fields of a resource | Yes | No | Usually No (depends on operation) |
| **`DELETE`** | Remove a resource | Optional | No | **Yes** (state remains deleted) |

---

### Q4. What are HTTP status code categories (`1xx`–`5xx`) and key codes?

**Difficulty:** Beginner | **Answer:** HTTP status codes are **3-digit integers** returned in every response to indicate whether a request succeeded, redirected, failed due to client input, or failed on the server—grouped into five classes (`1xx`–`5xx`).

| Class | Category | Key Codes You Must Know |
| :--- | :--- | :--- |
| **`1xx`** | Informational | `101 Switching Protocols` (HTTP upgrade to WebSockets) |
| **`2xx`** | Success | `200 OK`, `201 Created`, `204 No Content` |
| **`3xx`** | Redirection | `301 Moved Permanently`, `302 Found` (temporary), `304 Not Modified` (cache valid) |
| **`4xx`** | Client Error | `400 Bad Request`, `401 Unauthorized` (unauthenticated), `403 Forbidden` (no permission), `404 Not Found`, `413 Payload Too Large`, `429 Too Many Requests` |
| **`5xx`** | Server Error | `500 Internal Server Error`, `502 Bad Gateway`, `503 Service Unavailable`, `504 Gateway Timeout` |

- **Common Interview Distinction (`401` vs `403`):** `401 Unauthorized` actually means *unauthenticated* (missing/invalid credentials); `403 Forbidden` means the server knows who you are, but your role lacks permission.

---

### Q5. How do HTTP headers and cookies (`Set-Cookie`, `HttpOnly`, `Secure`, `SameSite`) work?

**Difficulty:** Intermediate | **Answer:** **HTTP headers** carry per-request/response metadata (auth tokens, caching rules, content types, CORS policies). Because HTTP is **stateless**, servers use the **`Set-Cookie`** response header to instruct browsers to store session identifiers and return them automatically via the **`Cookie`** header on subsequent requests.

- **Critical Cookie Security Attributes:**
  1. **`Secure`:** Browser sends the cookie **only over HTTPS**, never plain HTTP.
  2. **`HttpOnly`:** Blocks client-side JavaScript (`document.cookie`) from reading the cookie—mitigating **XSS (Cross-Site Scripting)** session theft.
  3. **`SameSite`:** Mitigates **CSRF (Cross-Site Request Forgery)**:
     - `Strict` — Never sent on cross-site requests.
     - `Lax` — Sent on top-level navigations (links), blocked on cross-site background POSTs (modern browser default).
     - `None` — Always sent cross-site (requires `Secure`).
  4. **`Domain` / `Path` / `Max-Age`:** Scope which hosts/paths receive the cookie and when it expires.

```http
Set-Cookie: sid=abc123xyz; Path=/; Max-Age=3600; Secure; HttpOnly; SameSite=Lax
```

---

### Q6. What is HTTPS and why is it mandatory in production?

**Difficulty:** Beginner | **Answer:** **HTTPS (HTTP over TLS)** wraps standard HTTP messages inside an encrypted **Transport Layer Security (TLS)** tunnel (port `443`), guaranteeing three security properties: **confidentiality** (encryption), **integrity** (tamper detection), and **authenticity** (cryptographic proof of server identity).

- **Why HTTPS Is Non-Negotiable in Production:**
  - **Prevents Eavesdropping & MitM Tampering:** Plain HTTP exposes passwords, session cookies, JWTs, and API payloads to anyone on Wi-Fi, ISPs, or compromised routers.
  - **Enables Modern Web Protocols & APIs:** **HTTP/2** and **HTTP/3** practically require TLS in browsers, and sensitive browser APIs (Service Workers, WebCrypto, Geolocation) are restricted to secure contexts (`https://`).
  - **Compliance, Trust & SEO:** Mandatory for PCI-DSS, SOC 2, HIPAA, and GDPR; browsers flag plain HTTP sites as *"Not Secure"* and search engines penalize them.

---

### Q7. How do TLS and SSL compare?

**Difficulty:** Beginner | **Answer:** **SSL (Secure Sockets Layer)** and **TLS (Transport Layer Security)** are cryptographic protocols that secure network communications; **TLS is the modern, standardized successor to SSL**. All SSL versions (`SSL 2.0`, `SSL 3.0`) and early TLS (`TLS 1.0`, `TLS 1.1`) are deprecated due to severe cryptographic vulnerabilities.

| Protocol | Status | Notes |
| :--- | :--- | :--- |
| **SSL 2.0 / 3.0** | **Deprecated / Broken** | Vulnerable to POODLE, DROWN; must be disabled everywhere |
| **TLS 1.0 / 1.1** | **Deprecated** | Vulnerable to BEAST/weak ciphers; prohibited by PCI-DSS & modern browsers |
| **TLS 1.2** | **Supported (Legacy-Safe)** | Secure when paired with AEAD ciphers (`AES-GCM`, `ChaCha20-Poly1305`) and ECDHE (Forward Secrecy); 2-RTT handshake |
| **TLS 1.3** | **Current Standard** | Removes weak algorithms, enforces **Forward Secrecy**, encrypts more of handshake, **1-RTT** (0-RTT resumption) |

- **Terminology Note:** People still casually say *"SSL certificate"* or *"SSL termination"*, even though production systems exclusively run **TLS 1.2 / 1.3**.

---

### Q8. How does the TLS handshake (TLS 1.2 vs TLS 1.3) work?

**Difficulty:** Intermediate | **Answer:** The **TLS handshake** authenticates the server (using its digital certificate and private key) and uses **asymmetric cryptography (ECDHE)** to agree on a shared **symmetric session key** used to encrypt all subsequent HTTP traffic fast.

```text
TLS 1.2 (2 Round Trips)                  TLS 1.3 (1 Round Trip)
Client                     Server        Client                     Server
  │── ClientHello ────────────►│           │── ClientHello + KeyShare ►│
  │◄─ ServerHello + Cert +     │           │◄─ ServerHello + KeyShare +│
  │   ServerKeyExchange ───────│           │   Encrypted Cert + Finish │
  │── ClientKeyExchange +      │           │── Finished + HTTP Data ──►│
  │   ChangeCipherSpec + Fin ─►│
  │◄─ ChangeCipherSpec + Fin ──│
```

- **Why TLS 1.3 Is Faster and Safer:**
  - **1-RTT Handshake:** Client sends its key-share parameters immediately in `ClientHello`, cutting handshake latency in half compared to TLS 1.2's 2-RTT flow.
  - **Mandatory Perfect Forward Secrecy (PFS):** Uses ephemeral key exchange (**ECDHE**) only—even if a server's private key is stolen years later, past recorded traffic cannot be decrypted.
  - **Removed Legacy Ciphers:** Drops RSA key transport, SHA-1, RC4, and CBC-mode ciphers entirely.

---

### Q9. What are digital certificates (X.509) and how are they validated?

**Difficulty:** Intermediate | **Answer:** An **X.509 digital certificate** binds a domain name (identity) to a **public key** and is cryptographically signed by a trusted **Certificate Authority (CA)**. Clients validate the certificate during the TLS handshake before sending any encrypted application data.

- **Key Fields Inside an X.509 Certificate:**
  - **Subject & Subject Alternative Name (SAN):** Exact domain(s) or wildcard (`*.example.com`) covered (modern browsers validate **SAN**, ignoring legacy CN alone).
  - **Public Key:** Server's RSA or ECDSA public key.
  - **Validity Period:** `Not Before` and `Not After` timestamps.
  - **Issuer & Digital Signature:** CA identity and signature proving authenticity.
- **How Clients Validate a Certificate:**
  1. **Signature Chain Check:** Verify signatures up to a trusted **Root CA** in the OS/browser trust store.
  2. **Hostname Match:** Requested hostname matches a `SAN` entry.
  3. **Expiration Check:** Current time is within `Not Before`–`Not After`.
  4. **Revocation Check:** Verify the certificate has not been revoked via **OCSP** (or OCSP Stapling) / **CRL**.

---

### Q10. What are Certificate Authorities (CAs) and the chain of trust (Let's Encrypt / ACME)?

**Difficulty:** Intermediate | **Answer:** A **Certificate Authority (CA)** is a trusted third-party organization (e.g., Let's Encrypt, DigiCert, Sectigo) that verifies domain ownership and issues X.509 certificates. Browsers trust certificates via a hierarchical **Chain of Trust** from a **Root CA** → **Intermediate CA** → **Leaf (Server) Certificate**.

```text
[ Root CA ] (Offline, pre-installed in OS/Browser Trust Store)
     │ signs
     ▼
[ Intermediate CA ] (Sent by web server in TLS handshake)
     │ signs
     ▼
[ Leaf Certificate: api.example.com ] (Installed on NGINX / ALB)
```

- **Chain of Trust Explained:** Root CA private keys are kept strictly offline for safety; instead, Roots sign **Intermediate CAs**, which issue day-to-day **Leaf certificates**. A server must send *both* its Leaf cert and Intermediate cert(s) (`fullchain.pem`), otherwise clients fail with *"unable to verify the first certificate"*.
- **Let's Encrypt & ACME Protocol:**
  - **Let's Encrypt** is a free, automated CA using the **ACME** protocol (via `certbot`, `acme.sh`, or Kubernetes `cert-manager`) to issue 90-day certificates.
  - **Domain Validation Challenges:**
    - **`HTTP-01`:** Proves control by serving a token at `http://<domain>/.well-known/acme-challenge/<token>`.
    - **`DNS-01`:** Proves control by creating a `_acme-challenge.<domain>` TXT record (required for **wildcard certs** like `*.example.com` and internal-only servers).