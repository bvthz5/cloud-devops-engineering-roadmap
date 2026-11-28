# Cloud Armor: DDoS Protection, WAF and IP Rate Limiting

Google Cloud Armor is Google Cloud's globally distributed **Web Application Firewall (WAF)** and **DDoS defense** platform. Unlike appliance-based virtual firewalls that sit inside your VPC (where volumetric attacks still saturate your subnets and VM NICs), Cloud Armor executes directly at the **Google Front End (GFE)**—the same planet-scale edge infrastructure protecting Google Search, Gmail, and YouTube. Malicious L3/L4 floods and L7 exploits are dropped at the edge closest to the attacker before traffic ever traverses Google's backbone into your VPC.

---

## 1. Global Edge Security Architecture

```text
Internet Clients / Botnets / Attackers
                 │
                 ▼ (Anycast Global IP)
+-------------------------------------------------------------------------+
|              GOOGLE FRONT END (GFE) — 100+ Global Edge PoPs             |
|                                                                         |
|  1. Always-On L3/L4 Volumetric & Protocol DDoS Mitigation (SYN/UDP)     |
|  2. Cloud Armor EDGE Security Policy  ──► Evaluated BEFORE Cloud CDN!   |
|  3. Cloud CDN Cache Lookup            ──► Cache Hit? Serve from Edge    |
|  4. Cloud Armor BACKEND Security Policy (on Cache Miss / Dynamic API)   |
|     ├── Threat Intelligence & Geo-Fencing (CEL)                         |
|     ├── Rate Limiting (Throttle / Rate-Based Ban)                       |
|     ├── Preconfigured OWASP ModSecurity CRS WAF (SQLi/XSS/LFI/RCE)      |
|     ├── Adaptive Protection ML L7 DDoS Mitigation (Enterprise)          |
|     └── reCAPTCHA Enterprise Bot Challenge & Token Scoring              |
+-------------------------------------------------------------------------+
                 │  (Only Clean, Authenticated, Rate-Compliant Traffic)
                 ▼
+-------------------------------------------------------------------------+
|  Global / Regional External Application Load Balancer / Network LB      |
|  ──► Backend Services: GCE MIGs | GKE NEGs | Cloud Run Serverless NEGs  |
+-------------------------------------------------------------------------+
```

### Supported Load Balancers & Attachment Targets
- **Global External Application Load Balancer** (`EXTERNAL_MANAGED`) & Classic Application LB (Backend & Edge policies).
- **Regional External Application Load Balancer** (Regional Backend Security Policies).
- **External Proxy Network Load Balancer** (TCP/SSL proxy).
- **External Passthrough Network Load Balancer / Protocol Forwarding / VMs with External IPs** (Network Edge Security Policies — requires Cloud Armor Enterprise).

---

## 2. Cloud Armor Standard vs Cloud Armor Enterprise

| Capability | Cloud Armor Standard | Cloud Armor Enterprise (formerly Managed Protection Plus) |
| :--- | :--- | :--- |
| **Pricing Model** | Pay-as-you-go (per policy, per rule, per million requests) | Subscription (Annual or Paygo) + discounted/included policies & rules |
| **L3/L4 DDoS Protection (HTTP/S & Proxy LB)** | Always-on standard GFE defense | Always-on **Advanced Network DDoS Protection** |
| **Network LB / Protocol Forwarding / Public VM IP DDoS** | Basic L3/L4 only | **Advanced Network DDoS** with customizable thresholds & Network Edge policies |
| **Adaptive Protection (ML L7 DDoS)** | Detection alerts only (limited) | **Full ML Anomaly Detection + Auto-Generated Custom WAF Mitigation Rules** |
| **DDoS Bill Protection** | Not included | **Included** — financial protection credits for verified DDoS autoscaling/egress spikes |
| **Google Threat Intelligence Lists** | Not included | **Included** (`iplist-tor-exit-nodes`, `iplist-known-malicious-ips`, `iplist-anon-proxies`, `iplist-search-engines-crawlers`) |
| **Named IP Lists (Third-Party CDNs)** | Included (Cloudflare, Fastly, etc.) | Included |
| **24/7 DDoS Response Support** | Standard support only | **Dedicated Google Cloud DDoS Response Team** |

---

## 3. Security Policy Scopes: Backend vs Edge vs Network Edge

Choosing the right policy type is a frequent architecture and exam decision:

| Policy Type (`--type`) | Attached To | When Evaluated | Primary Use Cases |
| :--- | :--- | :--- | :--- |
| **Backend Security Policy** (`CLOUD_ARMOR`) | Backend Services (GCE, GKE, Cloud Run, Hybrid NEGs) | **After** Cloud CDN cache miss (for dynamic requests reaching backends) | Full OWASP WAF (headers + POST body), rate limiting, Adaptive Protection, reCAPTCHA Enterprise, custom CEL. |
| **Edge Security Policy** (`CLOUD_ARMOR_EDGE`) | Cloud Storage **Backend Buckets** & Cloud CDN-enabled Backend Services | **Before** Cloud CDN cache lookup at the edge | Geo-fencing static media/downloads, blocking malicious IPs/Tor before serving cached assets, protecting against cache-egress abuse. (No full POST body WAF inspection.) |
| **Network Edge Security Policy** (`CLOUD_ARMOR_NETWORK`) | Region-level External Passthrough NLB, target pools, external VM IPs | At network edge (L3/L4) | Protecting non-HTTP protocols (gaming UDP, VoIP, custom TCP) from volumetric floods (requires Enterprise). |

> **Key Exam Rule:** If you attach a **Backend Security Policy** to a Cloud CDN-enabled service, a blocked country or IP can *still* fetch cached responses unless you also enforce geo/IP blocking in an **Edge Security Policy**!

---

## 4. Preconfigured OWASP ModSecurity CRS WAF Rules

Cloud Armor ships with curated, Google-maintained rules based on the **OWASP ModSecurity Core Rule Set (CRS) v3.3**:

| Rule Set Name | Threat Mitigated | Example Attack Signature |
| :--- | :--- | :--- |
| `sqli-v33-stable` | SQL Injection | `' OR 1=1 --`, `UNION SELECT` |
| `xss-v33-stable` | Cross-Site Scripting | `<script>alert(1)</script>`, `javascript:` |
| `lfi-v33-stable` | Local File Inclusion | `../../../../etc/passwd` |
| `rfi-v33-stable` | Remote File Inclusion | `?page=http://evil.com/shell.txt` |
| `rce-v33-stable` | Remote Code Execution | `; cat /etc/shadow`, OS command injection |
| `methodenforcement-v33-stable` | Unauthorized HTTP Methods | `TRACE`, `CONNECT`, malformed verbs |
| `scannerdetection-v33-stable` | Automated Vulnerability Scanners | Nikto, sqlmap, Nessus, Acunetix probes |
| `protocolattack-v33-stable` | HTTP Request Smuggling / Splitting | CRLF injection, duplicate Content-Length |
| `cve-canary` | Rapid Zero-Day Exploits | Log4Shell (`CVE-2021-44228`), Spring4Shell, critical CVEs |

### Sensitivity Levels (1 to 4) & False-Positive Tuning
Each preconfigured WAF rule supports **Sensitivity Levels 1–4**:
- **Sensitivity 1:** Highest-confidence signatures only — lowest false-positive risk (best starting point for production APIs).
- **Sensitivity 2–3:** Stricter inspection of headers, cookies, and JSON bodies.
- **Sensitivity 4:** Paranoid mode — maximum security, highest false positives; requires tuning.

To eliminate false positives without disabling the entire SQLi/XSS rule set, use **`opt_out_rule_ids`** (disable one noisy signature ID like `owasp-crs-v030301-id942251-sqli`) or **`exclude_request_field`** (e.g., skip inspecting a specific JWT cookie or rich-text JSON field).

---

## 5. Custom CEL Expressions & Rule Evaluation Order

Cloud Armor evaluates rules strictly in **ascending numeric priority order** (`0` = highest priority down to `2147483647` = mandatory default rule). **First match wins** (except `evaluateAdaptiveProtection` / preview logging).

### Production CEL Expression Examples
```cel
# 1. Geo-block specific countries (ISO 3166-1 alpha-2)
origin.region_code == 'KP' || origin.region_code == 'IR'

# 2. Restrict /admin path to Corporate Office CIDR only
request.path.startsWith('/admin') && !inIpRange(origin.ip, '198.51.100.0/24')

# 3. Block empty User-Agent or known attack tools
!has(request.headers['user-agent']) || request.headers['user-agent'].lower().contains('sqlmap')

# 4. Require a shared secret header from an upstream CDN (e.g., Cloudflare origin lock)
request.headers['x-origin-verify'] != 's3cr3t-edge-token-99'

# 5. Block known Tor exit nodes and malicious IPs (Cloud Armor Enterprise)
evaluateThreatIntelligence('iplist-tor-exit-nodes') || evaluateThreatIntelligence('iplist-known-malicious-ips')

# 6. Combine OWASP SQLi WAF rule at Sensitivity 2 excluding one noisy signature
evaluatePreconfiguredWaf('sqli-v33-stable', {'sensitivity': 2, 'opt_out_rule_ids': ['owasp-crs-v030301-id942251-sqli']})
```

---

## 6. Rate Limiting: Throttle vs Rate-Based Ban

Cloud Armor rate limiting protects login endpoints, search APIs, and checkout flows against credential stuffing, scraping, and L7 floods.

| Action | Behavior When Threshold Exceeded | HTTP Status Returned | Best Used For |
| :--- | :--- | :--- | :--- |
| **`throttle`** | Smoothly enforces the rate cap; excess requests are dropped while compliant requests within the interval still succeed. | `429 Too Many Requests` (configurable) | Legitimate API quota enforcement, bursty SaaS clients |
| **`rate_based_ban`** | Once `rate_limit_threshold` (or higher `ban_threshold`) is breached, **completely bans the offending key** for `ban_duration_sec` (e.g., 600s). | `403 Forbidden` or `429` (configurable) | Stopping credential stuffing, brute-force logins, aggressive scrapers |

### Enforce-On-Key Options (`--enforce-on-key`)
- **`IP`**: Client source IP seen by the GFE (default; beware shared corporate NAT or upstream CDN proxies!).
- **`XFF_IP`**: First public client IP from `X-Forwarded-For` — **critical** when sitting behind an upstream CDN/proxy.
- **`HTTP_HEADER`**: Rate-limit per API tenant using a header like `X-API-Key` (`--enforce-on-key-name="X-API-Key"`).
- **`HTTP_COOKIE`**: Rate-limit per session cookie.
- **`ALL`**: Global aggregate request ceiling across all clients protecting a fragile backend.
- **`TLS_JA3_FINGERPRINT`** / **`REGION_CODE`** / **Composite Keys**: Combine e.g. `IP` + `HTTP_PATH` for precision control.

---

## 7. Safe Rollout: Preview Mode & reCAPTCHA Enterprise

### Preview Mode (Shadow Logging)
Never deploy a new WAF or rate-limiting rule directly into blocking mode on a live API:
1. Create the rule with `--preview` (`preview = true` in Terraform).
2. Cloud Armor evaluates every request against the rule and writes matching events into Cloud Logging under `jsonPayload.enforcedSecurityPolicy` vs **`jsonPayload.previewSecurityPolicy`** without dropping traffic.
3. Monitor for 24–72 hours, tune out false-positive signature IDs, and then disable preview mode to enforce.

### reCAPTCHA Enterprise Integration
For sophisticated headless-browser bots that evade simple IP rate limits:
- **Redirect Challenge (`redirect_type = "GOOGLE_RECAPTCHA"`):** Automatically intercepts suspicious requests, serves a transparent reCAPTCHA interstitial, and sets a signed exemption cookie upon passing.
- **Action / Session Token Scoring:** Frontend JS attaches a reCAPTCHA Enterprise token; Cloud Armor inspects `token.recaptcha_action.score < 0.5` inside a CEL rule to throttle or block automated checkout scalpers and credential-stuffing bots.

---

## 8. Implementation: Console UI, gcloud CLI & Terraform

### Google Cloud Console Path
1. Navigate to **Network Security -> Cloud Armor policies** (`console.cloud.google.com/net-security/securitypolicies/list`).
2. Click **+ Create policy** -> choose **Backend security policy** (or **Edge security policy**), set default rule action (**Allow** for allow-all/blocklist model, or **Deny 403** for strict allowlist model).
3. Click **Add Rule** -> switch between **Basic mode** (IPs) and **Advanced mode** (CEL expressions, preconfigured WAF, rate limiting), check **Preview only** during initial tuning.
4. Open **Targets -> Apply policy to new target** -> attach to your Load Balancer Backend Service.

### gcloud CLI Reference
```bash
POLICY="prod-web-waf-policy"

# 1. Create Backend Security Policy with Adaptive Protection enabled (Enterprise)
gcloud compute security-policies create "${POLICY}" \
  --type="CLOUD_ARMOR" \
  --description="Production OWASP WAF + Rate Limiting + Geo Defense" \
  --enable-layer7-ddos-defense

# 2. Priority 1000: Block SQLi & XSS (Sensitivity 2, starting in Preview Mode!)
gcloud compute security-policies rules create 1000 \
  --security-policy="${POLICY}" \
  --expression="evaluatePreconfiguredWaf('sqli-v33-stable', {'sensitivity': 2}) || evaluatePreconfiguredWaf('xss-v33-stable', {'sensitivity': 2})" \
  --action="deny-403" \
  --preview \
  --description="Block OWASP SQLi and XSS attacks"

# 3. Priority 1100: Block LFI, RCE, and Zero-Day CVEs
gcloud compute security-policies rules create 1100 \
  --security-policy="${POLICY}" \
  --expression="evaluatePreconfiguredWaf('lfi-v33-stable') || evaluatePreconfiguredWaf('rce-v33-stable') || evaluatePreconfiguredWaf('cve-canary')" \
  --action="deny-403" \
  --description="Block LFI, RCE, and critical zero-day CVEs"

# 4. Priority 1200: Rate-based ban on /api/login (10 req/min per IP -> 10-minute ban)
gcloud compute security-policies rules create 1200 \
  --security-policy="${POLICY}" \
  --expression="request.path.startsWith('/api/login')" \
  --action="rate-based-ban" \
  --rate-limit-threshold-count=10 \
  --rate-limit-threshold-interval-sec=60 \
  --conform-action="allow" \
  --exceed-action="deny-429" \
  --enforce-on-key="IP" \
  --ban-duration-sec=600 \
  --description="Mitigate credential stuffing on login endpoint"

# 5. Attach Security Policy to Load Balancer Backend Service
gcloud compute backend-services update "prod-api-backend" \
  --security-policy="${POLICY}" \
  --global
```

### Terraform Configuration
```hcl
resource "google_compute_security_policy" "prod_waf" {
  name        = "prod-web-waf-policy"
  description = "Production Cloud Armor Backend WAF & Rate Limiting Policy"
  type        = "CLOUD_ARMOR"

  adaptive_protection_config {
    layer_7_ddos_defense_config {
      enable          = true
      rule_visibility = "STANDARD"
    }
  }

  # Rule 1000: OWASP SQLi with false-positive signature opt-out
  rule {
    action      = "deny(403)"
    priority    = 1000
    preview     = false
    description = "OWASP ModSecurity CRS SQLi protection"

    match {
      expr {
        expression = "evaluatePreconfiguredWaf('sqli-v33-stable', {'sensitivity': 2, 'opt_out_rule_ids': ['owasp-crs-v030301-id942251-sqli']})"
      }
    }
  }

  # Rule 1100: OWASP XSS + LFI + RCE
  rule {
    action      = "deny(403)"
    priority    = 1100
    preview     = false
    description = "OWASP XSS, LFI, and RCE protection"

    match {
      expr {
        expression = "evaluatePreconfiguredWaf('xss-v33-stable', {'sensitivity': 1}) || evaluatePreconfiguredWaf('lfi-v33-stable') || evaluatePreconfiguredWaf('rce-v33-stable')"
      }
    }
  }

  # Rule 1200: Rate-based ban on /api/login using XFF_IP
  rule {
    action      = "rate_based_ban"
    priority    = 1200
    description = "Ban abusive login IPs for 10 minutes"

    match {
      expr {
        expression = "request.path.startsWith('/api/login')"
      }
    }

    rate_limit_options {
      conform_action   = "allow"
      exceed_action    = "deny(429)"
      enforce_on_key   = "XFF_IP"
      ban_duration_sec = 600

      rate_limit_threshold {
        count        = 10
        interval_sec = 60
      }
    }
  }

  # Mandatory Default Rule (Priority 2147483647)
  rule {
    action      = "allow"
    priority    = 2147483647
    description = "Default allow rule"

    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - CMEK Customer Managed Encryption Keys vs CSEK](./02-CMEK-Customer-Managed-Encryption-Keys-vs-CSEK.md) | [Index](../../../README.md) | [04 - Security Command Center SCC Asset Discovery Vulnerability Scanning →](./04-Security-Command-Center-SCC-Asset-Discovery-Vulnerability-Scanning.md) |
