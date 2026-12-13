# AZ-900 Domain 2: Zero Trust, Defense-in-Depth, Key Vault & Defender for Cloud

> **Certification Classification:** **Exam AZ-900: Microsoft Azure Fundamentals** — **Domain 2: Describe Azure architecture and services (35–40%)**, *Describe Azure identity, access, and security*.

---

## 1. Zero Trust Security Model *(Trust Nobody by Location Alone)*

**Old Perimeter Security:** *"Anyone inside the office/VPN network is safe; block outside."* (Fails in remote work & cloud!)  
**Zero Trust Model:** **"Never trust, always verify"** — assume your network is already breached and inspect every login, device, and request continuously.

### Three Core Zero Trust Principles (`AZ-900 Exam Must-Know!`)
1. **Verify Explicitly:** Always authenticate and authorize using *all* available signals (identity, location, device health, service, anomaly risk).
2. **Use Least Privilege Access:** Limit user access with **Just-In-Time (JIT)** & **Just-Enough-Access (JEA)**, risk-based policies, and data protection.
3. **Assume Breach:** Minimize blast radius via network micro-segmentation, verify end-to-end encryption, and monitor analytics for fast threat detection.

---

## 2. Defense-in-Depth *(Seven Onion Layers Protecting Your Data)*

**In simple words:** Don't rely on just one lock on the front door! **Defense-in-Depth** wraps **7 overlapping layers** around your data — if an attacker breaks one layer, the next layer slows them down and triggers alerts.

| Layer *(Outside -> Inside)* | Plain-English Protection | Key Azure / Security Controls |
|---|---|---|
| **1. Physical Security** | Protects physical buildings & hardware servers | Microsoft datacenter badges, cameras, biometric doors, locked server cages |
| **2. Identity & Access** | Verifies who gets through the door | **SSO, MFA**, Conditional Access, RBAC, sign-in auditing |
| **3. Perimeter** | Stops mass internet floods at the outer edge | **Azure DDoS Protection**, perimeter firewalls alerting on attacks |
| **4. Network** | Isolates internal traffic ("deny by default") | Subnets, **NSGs**, private peering, restricting inbound/outbound ports |
| **5. Compute** | Hardens VMs/servers against malware | OS security patching, Endpoint Protection (antimalware), secure SSH/RDP access |
| **6. Application** | Prevents code bugs & secret leaks | Secure SDLC coding, vulnerability scanning, storing secrets safely in **Key Vault** |
| **7. Data** *(Innermost Target!)* | Protects actual databases, disks & files | **Encryption at rest & in transit**, strict access classification |

---

## 3. Encryption & Key Management (`Azure Key Vault`)

| Encryption Form | Protects Data While... | Example |
|---|---|---|
| **Encryption at Rest** | Sitting **stored** on disks, databases, or Blob Storage | Storage Service Encryption, Azure Disk Encryption, Transparent Data Encryption |
| **Encryption in Transit** | **Moving** over networks between users, APIs & databases | **HTTPS / TLS / SSL** across internet & internal service links |

### What Azure Key Vault Stores & Why Teams Use It
**Azure Key Vault** is Azure's central digital safe storing three secret asset types (so developers **never hardcode passwords in Git/code**!):
1. **Secrets:** Passwords, SQL connection strings, API tokens *(apps fetch at runtime via **Managed Identities**!)*.
2. **Encryption Keys:** Cryptographic keys for data-at-rest / disk encryption.
3. **Certificates:** TLS/SSL web certificates with automated renewal alerts.

**Key Vault Security Benefits:** Strict RBAC/access separation (who views vs uses vs rotates keys), **automatic key rotation & expiration alerts**, and full **usage audit logging**.

---

## 4. Microsoft Defender for Cloud *(Security Posture & Threat Defense)*

**In simple words:** **Microsoft Defender for Cloud** is your unified cloud security command center that protects **Azure, on-premises servers (via Azure Arc), AND AWS/GCP**!

- **Multi-Cloud & Hybrid Reach:** Agentless **CSPM (Cloud Security Posture Management)** assesses Azure/AWS/GCP misconfigurations; Defender plans protect **Azure PaaS** (App Service, SQL, Storage), **AWS EC2 & EKS**, **GCP**, and **on-prem machines via Azure Arc**.

### Three Core Pillars: Assess -> Secure -> Defend

| Pillar | What It Does Simply | Key Features |
|---|---|---|
| **1. Continuously Assess** | Finds weaknesses across VMs, containers & SQL | Vulnerability assessments + **Microsoft Defender for Endpoint** integration + overall **Secure Score %** |
| **2. Secure** | Hardens setups using built-in Azure Policies | Evaluates resources against the **Microsoft Cloud Security Benchmark (MCSB)** with prioritized fix steps |
| **3. Defend** | Stops active attacks & correlates multi-step breaches | **Security Alerts** (with **kill-chain analysis** + automated **Logic App** playbooks) + **Just-In-Time (JIT) VM Access** (keeps RDP/SSH ports locked until approved!) & adaptive app controls |
