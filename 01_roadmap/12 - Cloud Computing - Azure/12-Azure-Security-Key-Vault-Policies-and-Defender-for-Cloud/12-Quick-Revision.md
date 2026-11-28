# 12 - Quick Revision: Azure Security Cheat Sheet

> **Rapid Review:** Key Vault (RBAC vs. Access Policies, HSM, Purge Protection), Azure Policy Effects, Defender for Cloud, Microsoft Sentinel, WAF v2, and DDoS Protection.

---

## 🔐 1. Azure Key Vault Quick Reference

| Aspect | Best Practice / Key Fact |
| :--- | :--- |
| **3 Object Types** | **Secrets** (passwords, conn strings), **Keys** (RSA/EC/HSM encryption, CMK), **Certificates** (X.509 TLS + auto-renewal CA integration) |
| **Permission Model** | Always choose **Azure RBAC** (per-secret granularity, PIM support, separation of duties) over legacy Vault Access Policies |
| **Core Data Plane Roles** | `Key Vault Secrets User` (Read only — Apps), `Key Vault Secrets Officer` (Full secret CRUD — Admins/CI), `Key Vault Crypto Service Encryption User` (CMK) |
| **Data Protection** | **Soft-Delete** (mandatory, 7–90d) + **Purge Protection** (irreversible; mandatory in Production & for CMK!) |
| **SKUs** | **Standard** (Software keys) ➔ **Premium** (Shared FIPS 140-3 L3 HSM) ➔ **Managed HSM** (Dedicated single-tenant FIPS 140-3 L3 HSM) |
| **Networking** | Disable Public Access ➔ **Private Endpoint** (`privatelink.vaultcore.azure.net`) + enable `Bypass: AzureServices` for ARM/Backup |

---

## 📜 2. Azure Policy vs. Azure RBAC & Policy Effects

- **RBAC = WHO can act** on resources | **Azure Policy = WHAT properties** resources must have (blocks even Subscription `Owner`!).
- **Hierarchy:** `Policy Definition` ➔ bundled into `Policy Initiative` ➔ enforced via `Policy Assignment` (Management Group / Sub / RG) ➔ time-bound exceptions via `Policy Exemptions`.

| Policy Effect | When It Runs | Needs Managed Identity? | Primary Use Case |
| :--- | :--- | :---: | :--- |
| **`Deny`** | At ARM create/update | No | Hard guardrails (Allowed Regions, HTTPS-only, No Public Blobs) |
| **`Audit`** | Create/update + compliance scan | No | Safe visibility before flipping to `Deny` |
| **`Modify`** | Create/update + Remediation Task | **Yes** | Auto-add/inherit FinOps tags (`CostCenter`, `Environment`) |
| **`Append`** | At ARM create/update | No | Inject default firewall rules or properties |
| **`DeployIfNotExists`** | After deploy + Remediation Task | **Yes** | Auto-deploy Diagnostic Settings, AMA agent, Encryption |

---

## 🛡️ 3. Defender for Cloud vs. Microsoft Sentinel

| Capability | Microsoft Defender for Cloud (CNAPP) | Microsoft Sentinel (SIEM + SOAR) |
| :--- | :--- | :--- |
| **Core Mission** | Prevent misconfigurations (**CSPM**) & protect cloud workloads (**CWPP**) | Aggregate cross-cloud/on-prem logs, correlate multi-stage attacks (**SIEM**) & auto-remediate (**SOAR**) |
| **Key Features** | **Secure Score**, **Attack Path Analysis** (Defender CSPM), **JIT VM Access** (Servers P2), Malware Scanning (Storage), Container Scanning | **Data Connectors**, **KQL Analytics Rules**, **UEBA**, **Threat Hunting**, **Playbooks (Logic Apps)** |
| **Storage Engine** | Built-in Azure Security Graph | Runs directly on top of a **Log Analytics Workspace** |

---

## 🔥 4. Perimeter Defense: WAF v2 vs. Azure Firewall vs. DDoS Protection

| Service | OSI Layer | Primary Threat Mitigated | Deployment Scope |
| :--- | :--- | :--- | :--- |
| **Azure WAF (Front Door)** | Layer 7 (HTTP/S) | OWASP Top 10 (SQLi, XSS), Bots, Geo-blocking, Rate Limiting | **Global Edge** (190+ PoPs — best for public apps) |
| **Azure WAF (App Gateway)** | Layer 7 (HTTP/S) | OWASP Top 10 (SQLi, XSS) + custom URI exclusions | **Regional / Inside VNet** (public & internal private apps) |
| **Azure Firewall (Premium)** | Layer 3–7 | East-West / North-South VNet inspection, FQDN filtering, **IDPS**, TLS inspection | **Hub VNet** (centralized egress/ingress firewall) |
| **DDoS Network / IP Protection** | Layer 3–4 | Volumetric SYN/UDP floods + **DDoS Cost Protection SLA** | VNet Public IPs (Network = bundle; IP = per-IP) |

---

## 💻 5. Essential Security CLI Commands

```bash
# Create RBAC Key Vault & grant Least-Privilege Read to a Managed Identity on ONE secret
az keyvault create -n kv-prod-01 -g rg-sec --enable-rbac-authorization true --enable-purge-protection true
az role assignment create --role "Key Vault Secrets User" --assignee <MI_OID> --scope "<KV_ID>/secrets/DbConn"

# Trigger On-Demand Azure Policy Compliance Scan & List Non-Compliant Resources
az policy state trigger-scan -g rg-sec --no-wait
az policy state list -g rg-sec --filter "ComplianceState eq 'NonCompliant'" -o table

# Inspect Defender Secure Score
az security secure-scores list -o table
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (13-Azure-Hybrid-Cloud-and-Azure-Arc) →](../13-Azure-Hybrid-Cloud-and-Azure-Arc/01-Azure-Hybrid-Cloud-Strategy-and-Overview.md) |
