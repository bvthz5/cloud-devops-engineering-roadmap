# 11 - MCQ: Azure Security (Key Vault, Policy, Defender, Sentinel & WAF)

> **Exam Alignment:** AZ-500 (Azure Security Engineer Associate), AZ-104, and AZ-305.

---

#### Q1. Which Azure Key Vault protection mechanism prevents ANY user—including Subscription Owners—from permanently deleting a soft-deleted vault or encryption key before its retention period expires?
- [ ] A) Resource Read-Only Lock
- [x] B) Purge Protection
- [ ] C) Vault Access Policy
- [ ] D) Key Rotation Policy

<details><summary>Explanation</summary>**Purge Protection** (paired with Soft-Delete) makes it impossible to forcibly purge a deleted Key Vault or key until the 7–90 day retention window elapses, protecting against ransomware and catastrophic Customer-Managed Key (CMK) loss.</details>

---

#### Q2. A Subscription **Owner** creates a new Azure Key Vault configured with the **Azure RBAC permission model** and immediately runs `az keyvault secret set`. Azure returns `403 Forbidden`. Why?
- [ ] A) Key Vault RBAC does not support Azure CLI
- [x] B) Management Plane roles (`Owner`/`Contributor`) do NOT grant Data Plane access to Key Vault secrets; an explicit Data Plane role like **`Key Vault Secrets Officer`** is required
- [ ] C) Soft-Delete is enabled
- [ ] D) The Key Vault must be Premium tier

<details><summary>Explanation</summary>Under Key Vault RBAC, management-plane and data-plane permissions are strictly separated. Even Subscription Owners must be explicitly granted **`Key Vault Secrets Officer`** (manage) or **`Key Vault Secrets User`** (read) to access secrets.</details>

---

#### Q3. Which Key Vault permission model allows you to grant an application read access to **ONE single secret** (`DbPassword`) while blocking it from reading all other secrets inside the same Key Vault?
- [ ] A) Legacy Vault Access Policies
- [x] B) **Azure Role-Based Access Control (RBAC)** scoped to the individual secret resource ID
- [ ] C) Network Firewall IP Allowlist
- [ ] D) Shared Access Signature (SAS)

<details><summary>Explanation</summary>Legacy Vault Access Policies apply only to the entire vault. **Azure RBAC** supports fine-grained role assignments down to an individual secret, key, or certificate scope (`/vaults/<kv>/secrets/<name>`).</details>

---

#### Q4. You want Azure to **automatically deploy Diagnostic Settings** onto any newly created or existing Key Vault that is missing logging, sending audit events to your central Log Analytics Workspace. Which Azure Policy Effect should you use?
- [ ] A) `Deny`
- [ ] B) `Audit`
- [x] C) `DeployIfNotExists` (paired with a Managed Identity & Remediation Task)
- [ ] D) `Disabled`

<details><summary>Explanation</summary>**`DeployIfNotExists` (DINE)** evaluates whether a required companion resource (like Diagnostic Settings) exists and executes an ARM template via a Managed Identity to deploy it automatically.</details>

---

#### Q5. Which Azure Policy concept groups 35 related HIPAA / PCI-DSS Policy Definitions into a single assignable compliance package with unified progress tracking?
- [ ] A) Policy Exemption
- [x] B) **Policy Initiative (Policy Set Definition)**
- [ ] C) Management Group Lock
- [ ] D) Action Group

<details><summary>Explanation</summary>An **Azure Policy Initiative** (Policy Set) bundles multiple Policy Definitions together so they can be assigned, parameterized, and tracked for compliance as one cohesive unit.</details>

---

#### Q6. A security team wants to prevent anyone from deploying Azure resources outside `East US` and `West Europe`—even users holding the `Owner` role on their subscriptions. Where and what should they configure?
- [ ] A) Assign `Reader` RBAC role at the Root Management Group
- [x] B) Assign the built-in **`Allowed locations`** Azure Policy with `Deny` effect at the parent **Management Group**
- [ ] C) Configure an NSG rule on every VNet
- [ ] D) Enable Defender for Cloud Free tier

<details><summary>Explanation</summary>Azure Policy **`Deny`** assignments assigned at a parent Management Group cannot be bypassed even by Subscription Owners, strictly enforcing regional data residency across all child subscriptions.</details>

---

#### Q7. Which Microsoft Defender for Cloud capability maps chained attack vectors (e.g., *Internet-exposed VM ➔ Stored Credential ➔ Key Vault Admin*) across your cloud environment so SecOps fixes the highest-risk vulnerabilities first?
- [ ] A) Azure Advisor
- [x] B) **Defender CSPM Attack Path Analysis**
- [ ] C) Activity Log Alert
- [ ] D) Azure Bastion

<details><summary>Explanation</summary>**Defender CSPM** constructs a Cloud Security Graph and executes **Attack Path Analysis** to surface exploitable multi-hop lateral-movement chains instead of treating every vulnerability in isolation.</details>

---

#### Q8. How does **Just-In-Time (JIT) VM Access** protect SSH (port 22) and RDP (port 3389) on Azure VMs?
- [ ] A) It replaces SSH with HTTP Basic Auth
- [x] B) It locks down ports 22/3389 with an NSG Deny rule and dynamically opens a temporary, single-source-IP Allow rule ONLY for approved RBAC requests
- [ ] C) It automatically deletes the VM after 3 hours
- [ ] D) It encrypts the OS disk with BitLocker

<details><summary>Explanation</summary>**JIT VM Access** (in Defender for Servers Plan 2) minimizes brute-force exposure by keeping management ports closed until an authorized admin requests a time-bounded, IP-restricted NSG exception.</details>

---

#### Q9. Which cloud-native Microsoft service acts as your **SIEM + SOAR**—correlating logs across Azure, AWS, Entra ID, M365, and on-prem firewalls while running automated Logic App incident-response **Playbooks**?
- [ ] A) Azure Key Vault
- [ ] B) Azure Policy
- [x] C) **Microsoft Sentinel**
- [ ] D) Azure Bastion

<details><summary>Explanation</summary>**Microsoft Sentinel** is Azure's cloud-native SIEM (log ingestion, KQL Analytics Rules, Threat Hunting) and SOAR (automated Logic App Playbooks for incident containment and remediation).</details>

---

#### Q10. After switching Azure Application Gateway WAF v2 from **Detection** to **Prevention** mode, a legitimate JSON API payload is blocked with `HTTP 403` by OWASP rule `942430` on header `X-Custom-Token`. What is the RECOMMENDED fix?
- [ ] A) Switch the entire WAF Policy back to `Detection` mode permanently
- [ ] B) Disable the entire OWASP 3.2 rule group
- [x] C) Add a scoped **WAF Exclusion** targeting ONLY `RequestHeaderNames equals X-Custom-Token` for rule `942430`
- [ ] D) Enable DDoS IP Protection

<details><summary>Explanation</summary>Always handle WAF false positives with surgical precision—add a targeted **WAF Exclusion** for the specific header/cookie/argument triggering the rule rather than weakening global SQLi/XSS protection.</details>

---

#### Q11. What key financial and operational benefit does **Azure DDoS Network Protection** provide over the free default **DDoS Infrastructure Protection**?
- [ ] A) Free unlimited Azure Firewall bandwidth
- [x] B) Application-tuned ML mitigation thresholds, real-time Sentinel/Monitor attack telemetry, 24/7 DDoS Rapid Response access, and **DDoS Cost Protection** (autoscaling credit)
- [ ] C) Automatic Layer 7 SQL Injection filtering
- [ ] D) Free TLS certificates for App Service

<details><summary>Explanation</summary>Paid **DDoS Network Protection** adds adaptive workload-specific thresholds, detailed mitigation telemetry, 24/7 DRR support, and **Cost Protection** to reimburse compute scale-out costs incurred during a documented DDoS attack.</details>

---

#### Q12. Which Key Vault tier or product is required if your regulatory auditor demands **single-tenant, dedicated FIPS 140-3 Level 3 Hardware Security Modules** exclusively isolated to your organization?
- [ ] A) Key Vault Standard
- [ ] B) Key Vault Premium
- [x] C) **Azure Key Vault Managed HSM**
- [ ] D) Azure Dedicated Host

<details><summary>Explanation</summary>Key Vault **Premium** uses shared multi-tenant HSMs, whereas **Azure Key Vault Managed HSM** provisions a dedicated, single-tenant FIPS 140-3 Level 3 HSM cluster with full cryptographic tenant isolation.</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
