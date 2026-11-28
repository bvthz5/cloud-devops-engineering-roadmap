# 09 - Interview Q&A: Azure Security, Key Vault, Policy & Defender

> **Focus:** Cloud Security Engineer, Azure Architect, and AZ-500 interview questions covering Key Vault RBAC vs. Access Policies, Azure Policy vs. RBAC, Policy Effects, Defender for Cloud, Microsoft Sentinel, WAF, and DDoS Protection.

---

### Q1: What is the difference between **Azure RBAC** and **Azure Policy**? Why do enterprises need both?
**Answer:**
- **Azure RBAC (Who can do WHAT):** Controls **user/identity actions** on Azure resources (e.g., *"Alice can create VMs in `rg-dev`"* or *"App A can read secrets from Key Vault"*).
- **Azure Policy (WHAT properties resources MUST have):** Controls **resource state and compliance** regardless of who deploys them (e.g., *"No VM in `rg-dev` may use expensive GPU SKUs"*, *"All Storage Accounts must enforce TLS 1.2 & deny public blobs"*, *"All resources must have a `CostCenter` tag"*).
- **Together:** Even if a developer has **Contributor** or **Owner** RBAC on a subscription, an Azure Policy `Deny` assignment at a parent Management Group still blocks them from violating security or compliance rules!

---

### Q2: Why does Microsoft recommend **Azure RBAC** over legacy **Vault Access Policies** for Azure Key Vault?
**Answer:**
1. **Per-Object Granularity:** Legacy Access Policies only grant permissions at the **entire vault level** (giving an app access to *every* secret in the vault). **Azure RBAC** lets you scope `Key Vault Secrets User` to a **single specific secret, key, or certificate**!
2. **Unified Governance & PIM:** Integrates natively with **Entra ID Privileged Identity Management (PIM)** for time-bound Just-In-Time (JIT) access and unified Access Reviews.
3. **Management Group / Subscription Inheritance:** Allows security auditors (`Key Vault Reader`) or break-glass roles to inherit cleanly across hundreds of vaults without updating every vault individually.
4. **Separation of Duties:** Subscription `Owner`/`Contributor` gets **zero** data-plane secret access by default until explicitly granted a Key Vault Data Plane role.

---

### Q3: Explain Key Vault **Soft-Delete** vs. **Purge Protection** vs. **Key Vault Managed HSM**.
**Answer:**
- **Soft-Delete (Enabled by default, mandatory):** Retains deleted vaults and secrets/keys for **7–90 days** in a recoverable state to protect against accidental deletion.
- **Purge Protection (Optional, irreversible once enabled):** Prevents **anyone** (even Subscription Owners or attackers with stolen credentials) from forcibly purging a soft-deleted vault or key before the retention period expires—essential for **ransomware defense** and **Customer-Managed Keys (CMK)**.
- **Key Vault Standard vs. Premium vs. Managed HSM:**
  - *Standard:* Software-protected keys.
  - *Premium:* Shared multi-tenant **FIPS 140-3 Level 3 HSM-backed keys** (`RSA-HSM`, `EC-HSM`).
  - *Managed HSM:* Dedicated **single-tenant** FIPS 140-3 Level 3 HSM pool with full administrative control for strict banking/government compliance.

---

### Q4: List and explain the core **Azure Policy Effects** and their evaluation order.
**Answer:**
1. **`Disabled`:** Policy rule is not evaluated (testing/staging toggle).
2. **`Append`:** Automatically adds fields (e.g., an allowed IP range or tag) to a resource request during creation/update.
3. **`Modify`:** Adds, updates, or **removes** tags/properties during creation OR via **Remediation Tasks** on existing resources (requires Managed Identity).
4. **`Deny`:** Blocks non-compliant creation/update requests outright at ARM admission time (`RequestDisallowedByPolicy`).
5. **`Audit`:** Allows deployment to succeed, but flags the resource as `NonCompliant` in Policy Compliance & Activity Logs.
6. **`DeployIfNotExists` (DINE):** Audits existing/new resources and automatically deploys a companion ARM template (e.g., attaching Diagnostic Settings or installing Azure Monitor Agent) via a Managed Identity.
7. **`AuditIfNotExists` (AINE):** Audits whether a required related resource exists (e.g., SQL Auditing enabled).

> **Interview Tip:** Evaluation order matters: `Disabled` ➔ `Append` / `Modify` ➔ `Deny` ➔ `Audit` ➔ `AuditIfNotExists` / `DeployIfNotExists`.

---

### Q5: What is the difference between **Foundational CSPM (Free)** and **Defender CSPM (Paid)** + **Workload Protection Plans** in Microsoft Defender for Cloud?
**Answer:**
- **Foundational CSPM (Free):** Enabled automatically across subscriptions. Provides **Secure Score**, basic cloud security recommendations (MCSB — Microsoft Cloud Security Benchmark), and asset inventory.
- **Defender CSPM (Paid):** Adds **Cloud Security Graph**, **Attack Path Analysis** (maps chained vulnerabilities from internet exposure to crown-jewel data), **Agentless VM Vulnerability & Secret Scanning**, **Data-Aware Security Posture**, and **Governance Rules** (assigning remediation owners + SLAs).
- **Cloud Workload Protection Platforms (CWPP — Paid per resource):** Real-time threat detection & runtime defense via specialized plans: *Defender for Servers (P1/P2 with JIT VM Access & EDR)*, *Defender for Containers (AKS + ACR scanning)*, *Defender for Storage (Malware Scanning)*, *Defender for Key Vault*, and *Defender for SQL*.

---

### Q6: How do **Microsoft Defender for Cloud** and **Microsoft Sentinel** complement each other?
**Answer:**
- **Microsoft Defender for Cloud** is your **CNAPP (CSPM + CWPP)**—it prevents misconfigurations (Secure Score) and detects runtime threats on Azure, AWS, GCP, and hybrid resources.
- **Microsoft Sentinel** is your **Cloud-Native SIEM + SOAR**—built on top of Log Analytics. It ingests alerts *from* Defender for Cloud alongside **Entra ID Sign-In logs, Microsoft 365, Palo Alto/Fortinet firewalls, AWS CloudTrail, and WAF logs** to correlate cross-domain multi-stage attacks (**Analytics Rules**), hunt threats with KQL, and run automated incident-response **Playbooks (Azure Logic Apps)**.

---

### Q7: Compare **Azure WAF on Azure Front Door** vs. **Azure WAF on Application Gateway**.
**Answer:**
- **WAF on Azure Front Door (Global Edge):** Runs at **190+ global Microsoft Edge PoPs**, blocking malicious traffic, Layer 7 DDoS, and botnets as close to the attacker as possible *before* packets ever reach your Azure region. Supports global geo-filtering, rate limiting, and Bot Manager across multi-region backends.
- **WAF on Azure Application Gateway (Regional / VNet):** Runs **inside your regional VNet** (can inspect both public and strictly **internal private VNet** apps!). Supports per-site/per-URI WAF policies and deep integration with private AKS Ingress Controllers (AGIC).
- **Defense-in-Depth Pattern:** Many enterprises place **Front Door Premium + Global WAF** at the edge and lock down **Application Gateway / App Service** inbound strictly via **Private Link** (`X-Azure-FDID` validation) so attackers cannot bypass the global edge WAF!

---

### Q8: What is **Just-In-Time (JIT) VM Access**, and how does it harden IaaS VMs?
**Answer:** JIT VM Access (part of **Defender for Servers Plan 2**) eliminates permanently exposed management ports (`TCP 22` SSH / `TCP 3389` RDP) that attackers continuously brute-force.
1. JIT places an explicit **`Deny All`** NSG rule for ports `22`/`3389` at default state.
2. When an admin needs emergency access, they request JIT approval via Portal/CLI (governed by RBAC).
3. Defender dynamically injects a temporary high-priority **`Allow`** NSG rule scoped **strictly to the admin's single source IP** for a short window (e.g., 1–3 hours), after which it automatically deletes the rule! *(Note: For zero-public-IP management, pair or replace with **Azure Bastion**.)*

---

### Q9: Explain **Azure DDoS Protection** tiers: Infrastructure Protection vs. Network Protection vs. IP Protection.
**Answer:**
- **DDoS Infrastructure Protection (Free, Always-On):** Protects Azure's global backbone against massive volumetric Layer 3/4 attacks using high platform thresholds (no custom telemetry, no cost protection SLA).
- **DDoS Network Protection (Enterprise Fixed Monthly Fee, up to 100 Public IPs across VNets):** Provides **adaptive ML-tuned mitigation policies** customized to your app's baseline traffic, real-time mitigation logs/metrics in Azure Monitor/Sentinel, **24/7 DDoS Rapid Response (DRR)** engineering access, and **DDoS Cost Protection** (credits back autoscaling compute spikes incurred during a verified DDoS attack!).
- **DDoS IP Protection (Pay-Per-Protected Public IP):** Same adaptive L3/L4 protection and telemetry priced **per individual Public IP**—ideal for SMBs protecting 1–10 public IPs without paying the full Network Protection bundle fee.

---

### Q10: How do **Azure Policy Exemptions** differ from **Policy Exclusions (`notScopes`)**?
**Answer:**
- **Scope Exclusions (`notScopes`):** Permanently removes an entire child Subscription or Resource Group from policy evaluation—lacks expiration tracking and audit justification.
- **Policy Exemptions (`Waiver` or `Mitigated`):** Preferred enterprise governance mechanism! Exempts a specific resource/RG with a **mandatory justification category**, **optional automatic expiration date**, and full visibility in Policy Compliance dashboards for auditors to review.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
