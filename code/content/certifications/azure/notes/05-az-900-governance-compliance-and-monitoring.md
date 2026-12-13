# AZ-900 Domain 3: Governance & Compliance Tools

> **Certification Classification:** **Exam AZ-900: Microsoft Azure Fundamentals** — **Domain 3: Describe Azure management and governance (30–35%)**, *Describe features and tools in Azure for governance and compliance*.

---

## 1. Microsoft Purview *(Data Governance, Risk & Compliance)*

**In simple words:** **Microsoft Purview** acts like a **smart X-ray map for all your company's data** — whether data lives in Azure, Microsoft 365, on-premises SQL servers, or even AWS S3.

### Two Main Solution Areas
1. **Risk & Compliance (Microsoft 365 focus):** Monitors data across Microsoft Teams, OneDrive, and Exchange to spot sensitive files, protect data across devices/apps, and support regulatory compliance.
2. **Unified Data Governance:** Scans Azure databases, local SQL/Hive servers, and even other clouds like Amazon S3 to give you:
   - **Automated data discovery** (finds where data lives)
   - **Sensitive data classification** (tags PII, financial records, etc.)
   - **End-to-end data lineage** (maps where data came from and where it moves)

---

## 2. Azure Policy & Initiatives *(Automated Resource Guardrails)*

**In simple words:** **Azure Policy** acts like an automated inspector checking Azure resources against your company's rules — blocking non-compliant creations and flagging (or fixing) existing resources.

| Concept | Simple Meaning & Example |
|---|---|
| **Policy Definition** | **One rule** — e.g., *"Allow only specific VM sizes"*, *"Require `AppName` tag"*, or *"Allow deployments only in approved regions"* |
| **Policy Initiative** | A **bundle/group of related policies** tracked together for one bigger goal — e.g., **Enable Monitoring in Azure Security Center** (includes 100+ policies checking unencrypted SQL, OS vulnerabilities, missing endpoint protection) |
| **Inheritance & Exceptions** | Assign at Management Group, Subscription, Resource Group, or Resource level — policies **inherit downward automatically**. Specific resources can still be marked as **Exemptions/Exceptions**. |
| **Auto-Remediation & AI Guardrails** | Can auto-add missing tags (like `AppName`), integrate with Azure DevOps CI/CD pipelines, and enforce rules even on **Copilot / AI-assisted changes**! |

---

## 3. Resource Locks *(Preventing Accidental Deletion or Edits)*

**In simple words:** Even with RBAC roles configured, someone with permissions might accidentally delete or break a critical resource. **Resource Locks** add a safety padlock on a **Subscription, Resource Group, or Resource** (and locks **inherit downward** to everything inside!).

| Lock Type | Can Read? | Can Modify / Update Settings? | Can Delete? |
|---|---|---|---|
| **Delete (`CanNotDelete`)** | Yes | Yes | **NO** |
| **ReadOnly** | Yes *(behaves like restricting everyone to `Reader` role)* | **NO** *(blocked)* | **NO** |

> **Important Two-Step Rule:** Resource locks apply **regardless of RBAC permissions** — even a Subscription **Owner** cannot delete/edit a locked resource until they **first remove the lock**, apply the change, and put the lock back.

---

## 4. Microsoft Service Trust Portal *(Compliance Reports & Audits)*

**In simple words:** Need independent proof that Microsoft's cloud datacenters meet security, privacy, and compliance standards (ISO, SOC, GDPR, etc.)? Check **`https://servicetrust.microsoft.com/`**!

- **Sign-in & NDA:** Requires logging in with an authenticated Microsoft Entra work/school account and accepting the NDA for compliance audit materials.
- **Main Menu Tools:**
  - **All Documents:** Browse and pin Microsoft compliance reports and whitepapers.
  - **My Library:** Save pinned documents and subscribe to update alerts.
  - **Retention:** Published audit reports remain available to download for **at least 12 months** (or until replaced by a newer version).
