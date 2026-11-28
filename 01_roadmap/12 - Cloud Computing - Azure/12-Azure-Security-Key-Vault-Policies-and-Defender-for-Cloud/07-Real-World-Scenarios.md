# 07 - Real-World Scenarios: Governance, Zero-Trust Secrets & Cloud Security Posture

> **Focus:** Enterprise Azure Security architectures illustrating Management Group Policy Guardrails, Zero-Trust Key Vault with RBAC + Private Link + CMK, and Defender for Cloud + Microsoft Sentinel SOAR automation.

---

## 🛡️ Scenario 1: Zero-Drift Enterprise Governance with Azure Policy Initiatives at Management Group Scope

### Business Context & Constraints
A multinational healthcare organization operating **45 Azure Subscriptions** across 4 regions must enforce HIPAA & ISO 27001 controls automatically. Relying on manual security reviews failed repeatedly—engineers spun up public Storage Accounts, unencrypted disks, and exposed SSH ports (`0.0.0.0/0` on port 22) faster than SecOps could audit them.

### Guardrail Architecture (Preventive + Detective + Auto-Remediating Policies)
```text
Root Management Group (mg-healthcare-root)
 ├── Policy Initiative: "Healthcare-Baseline-Guardrails"
 │     ├── [Deny]   Block Public Blob Access on all Storage Accounts
 │     ├── [Deny]   Allowed Locations (Only East US 2, Central US, West Europe)
 │     ├── [Deny]   Key Vaults MUST enable Purge Protection & RBAC Permission Model
 │     ├── [Modify] Auto-inherit 'CostCenter' & 'DataClassification' tags from RG
 │     └── [DeployIfNotExists] Auto-attach Diagnostic Settings -> Central Sentinel LAW
 │
 ├── MG: Production (mg-prod)     ──▶ Strict Deny + Defender CSPM & Defender for Servers P2
 └── MG: Sandbox    (mg-sandbox)  ──▶ Audit-Only for experimentation + $200 Budget cap
```

### Why Azure Policy Beats RBAC Alone
- Even a **Subscription Owner** cannot create a public Blob container or deploy into an unapproved sovereign region when a **`Deny` Policy** is assigned at the parent Management Group!
- For legacy non-compliant resources created before policy rollout, **`DeployIfNotExists` (DINE) Remediation Tasks** execute automatically using a System-Assigned Managed Identity to enable Diagnostic Settings and Encryption across all 45 subscriptions without manual intervention.

---

## 🔐 Scenario 2: Zero-Trust Secrets, Automated Certificate Rotation & CMK with Azure Key Vault

### Business Context & Constraints
A Tier-1 banking API handles regulated PII in Azure SQL and Blob Storage. Auditors require:
1. **Zero passwords/connection strings** stored in code, App Settings, or CI/CD variables.
2. **Customer-Managed Keys (CMK)** stored inside FIPS 140-3 Level 3 HSMs with automated 90-day rotation.
3. **Zero public internet exposure** of Key Vault endpoints and strict **per-secret least privilege**.

### Architecture Flow
```text
AKS Pod (Workload Identity) / App Service (User-Assigned MI)
        │  1. Entra ID OAuth Token (No Secrets!)
        ▼
Private Endpoint (privatelink.vaultcore.azure.net — Public Access: DISABLED)
        ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ Azure Key Vault Premium (HSM-Backed + RBAC Model + Soft-Delete + PurgeProt)│
│ ├── Scope-level RBAC: App A -> 'Key Vault Secrets User' ONLY on /secrets/db│
│ ├── Auto-Rotation Policy: CMK RSA-HSM-4096 rotates every 90 days           │
│ ├── Integrated CA (DigiCert): Auto-renews TLS certs 30 days before expiry  │
│ └── Event Grid -> SecretNearExpiry -> Teams Alert + Logic App Auto-Rotate  │
└────────────────────────────────────────────────────────────────────────────┘
        │ AuditEvent Diagnostic Logs
        ▼
Microsoft Sentinel (Alerts on anomalous bulk secret listing or failed 403s)
```

### Outcomes
- **Zero certificate expiry outages** across 180+ microservices via Key Vault automated CA renewal + App Gateway / AKS CSI Secrets Store Driver auto-rotation.
- **Per-secret RBAC scoping** eliminated lateral movement (compromising App A's identity cannot read App B's secrets inside the same Key Vault!).

---

## 🚨 Scenario 3: Automated Cloud Defense — WAF v2 + Defender for Cloud + Microsoft Sentinel SOAR

### Business Context & Constraints
A public e-commerce portal hosted behind Azure Application Gateway suffered automated SQL injection probing, credential stuffing from botnets, and a compromised staging VM running a cryptominer.

### Defense-in-Depth Flow
1. **Perimeter Protection (Azure DDoS Network Protection + App Gateway WAF v2):**
   - **WAF Policy in Prevention Mode** running **OWASP DRS 2.1 / CRS 3.2** blocks SQLi (`' OR 1=1--`), XSS, and Path Traversal at Layer 7 before traffic ever touches backend servers.
   - **Custom Rate-Limiting Rule** throttles any client IP exceeding `100 requests / 1 min` on `/api/login` (`429 Too Many Requests`), plus **Bot Manager** rule set drops known malicious scrapers.
2. **Workload Protection (Microsoft Defender for Cloud):**
   - **Defender for Servers Plan 2** detects the cryptominer binary execution via Defender for Endpoint EDR + enforces **Just-In-Time (JIT) VM Access** (eliminating permanently open RDP/SSH ports on NSGs).
   - **Defender Cloud Security Posture Management (CSPM)** runs **Attack Path Analysis**, highlighting an internet-exposed VM with a high-privilege Managed Identity before attackers can chain it.
3. **SIEM + Automated SOAR (Microsoft Sentinel):**
   - Ingests WAF logs (`AzureDiagnostics`), Entra ID Sign-In logs, Key Vault `AuditEvent`, and Defender alerts.
   - Triggers an automated **Sentinel Playbook (Logic App)** whenever a High-Severity credential-stuffing or cryptomining incident fires: automatically revokes the compromised user's Entra ID refresh tokens, isolates the VM via Defender for Endpoint, adds the attacker IP to a WAF Custom Block rule, and posts an actionable incident card to SOC Teams!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Azure Web Application Firewall WAF and DDoS Protection](./06-Azure-Web-Application-Firewall-WAF-and-DDoS-Protection.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
