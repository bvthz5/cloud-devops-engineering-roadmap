# AZ-900 Domain 2: Identity, Entra ID, Authentication & Azure RBAC

> **Certification Classification:** **Exam AZ-900: Microsoft Azure Fundamentals** — **Domain 2: Describe Azure architecture and services (35–40%)**, *Describe Azure identity, access, and security*. *(These concepts also bridge directly to **SC-900** and **AZ-104**.)*

---

## 1. Azure Directory Services (`Microsoft Entra ID` & `Domain Services`)

![Microsoft Entra ID Ecosystem](../../../../../../assets/certifications/azure/04-entra-id-ecosystem.png)

### Microsoft Entra ID *(Cloud Identity & Access Management)*
**In simple words:** **Microsoft Entra ID** *(formerly Azure AD)* is the global login gatekeeper for Microsoft 365, Azure, Dynamics 365, and custom apps. Microsoft guarantees global uptime while **you** manage users, passwords, and permissions — including **free suspicious sign-in detection** (unusual location/unknown device)!

- **4 Core Capabilities:** **Authentication** (MFA, SSPR, smart lockout, banned password lists), **Single Sign-On (SSO)**, **App Management** (SaaS, Application Proxy, My Apps portal), and **Device Management** (registration + Microsoft Intune compliance checks).

### Connecting On-Prem Active Directory & Legacy Apps

| Tool | Plain-English Purpose | Sync & Exam Trap |
|---|---|---|
| **Microsoft Entra Connect** | Bridges **on-prem Active Directory (AD DS)** and cloud **Microsoft Entra ID** | Syncs user accounts so users get consistent SSO, MFA, and SSPR across cloud & on-prem |
| **Microsoft Entra Domain Services** | Gives **managed Domain Controllers** (2 Windows Server DCs encrypted via Azure Disk Encryption) providing **Domain Join, Group Policy (GPO), LDAP, Kerberos & NTLM** without you patching/managing AD servers! | **ONE-WAY sync ONLY (`Entra ID -> Domain Services`)!** Resources created inside Domain Services do **NOT** sync back up to Entra ID! |

---

## 2. Authentication Methods *(Security vs Convenience)*

| Method | Simple Explanation | Security vs Convenience |
|---|---|---|
| **Passwords Only** | Type username + secret string | Low security, high convenience *(risk: phishing/leaks)* |
| **Single Sign-On (SSO)** | Log in **once** -> automatically access all trusted apps (fewer passwords & easier offboarding) | *(Warning: SSO is only as strong as the initial login factor!)* |
| **Multifactor Authentication (MFA)** | Require **2+ factors** across 3 types:<br>1. **Something you KNOW** (password/PIN)<br>2. **Something you HAVE** (phone prompt/token)<br>3. **Something you ARE** (fingerprint/face) | Strong protection even if password is stolen |
| **Passwordless** *(Best Both Worlds!)* | Eliminates typing passwords completely — uses a **trusted device + biometric/PIN**! | **Highest Security AND Highest Convenience!** |

### Three Microsoft Passwordless Methods
1. **Windows Hello for Business:** Biometric/PIN tied strictly to the employee's assigned **Windows PC** (with PKI + SSO).
2. **Microsoft Authenticator App:** Turns an iOS/Android phone into a passwordless token via **number-matching + fingerprint/face/PIN**.
3. **FIDO2 Security Keys:** Unphishable hardware **USB / Bluetooth / NFC keys** (`WebAuthn` open standard) — no username or password typed!

---

## 3. External Identities (`Microsoft Entra External ID`)

Let partners, vendors, contractors, or customers sign in using **their own existing work/school/social/gov accounts** while you enforce authorization inside Azure:

| Capability | Who Is It For? | Guest Account Inside Your Directory? |
|---|---|---|
| **B2B Collaboration** | Vendors, partners, suppliers accessing your SaaS/internal apps | **YES** (created as Guest users; audit regularly with **Access Reviews** to clean up stale guests!) |
| **B2B Direct Connect** | Mutual 2-way trust between two Entra tenants (e.g., **Microsoft Teams shared channels**) | **NO** (stays in home tenant, monitored in Teams Admin Center) |
| **External ID for Customers** *(formerly Azure AD B2C)* | Public **consumers/customers** logging into non-Microsoft custom SaaS/mobile apps (Google/Facebook/email logins) | Managed inside a **separate customer tenant** |

---

## 4. Microsoft Entra Conditional Access *(If-Then Smart Firewall for Logins)*

**In simple words:** Instead of treating every login the same, **Conditional Access** checks **context signals** before deciding what to do:

```
SIGNALS (Who + Where + Device Health + App + Risk)
   --->  DECISION ENGINE
      --->  ENFORCEMENT (Allow | Require MFA | Managed Device Only | Approved App Only | Block!)
```

- **Simple Example:** Signing in from a corporate office laptop? Allow seamlessly. Admin signing in from an unrecognized country or jailbroken personal phone? **Require MFA / Block immediately!**

---

## 5. Azure Role-Based Access Control (`Azure RBAC`)

**In simple words:** **Azure RBAC** enforces the **Principle of Least Privilege** (give users *only* the minimum access they need — like `Reader`, `Contributor`, or `Owner` — preferably via Entra **Groups** rather than individual accounts).

### Three Key RBAC Exam Rules
1. **Four Scopes (Top-Down Inheritance):** `Management Group` -> `Subscription` -> `Resource Group` -> `Resource`. Granting a role at a parent scope automatically inherits downward to all children!
2. **Additive "Allow" Model (`Exam Favorite!`):** If a user holds **Role 1 (`Read`)** AND **Role 2 (`Write`)**, their effective permission is **Read AND Write** (roles combine additively!).
3. **Enforced at ARM Layer:** Controls actions flowing through **Azure Resource Manager** (Portal, CLI, PowerShell, Cloud Shell) — application/database internal permissions are configured separately unless data-plane RBAC applies.
