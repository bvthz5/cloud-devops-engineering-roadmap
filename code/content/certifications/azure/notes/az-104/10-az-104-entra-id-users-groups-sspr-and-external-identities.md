# AZ-104 Identity (`Domain 1`): Entra ID Users, Groups, Units, Guests & SSPR

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Domain 1: Manage Azure identities and governance (20–25%)* — *Manage Microsoft Entra ID users and groups* (Users, Bulk CSV operations, Dynamic & M365 Groups, Administrative Units, B2B External Guests, Group-Based Licensing, Self-Service Password Reset `SSPR`).

![AZ-104 Identity and Governance: Entra ID, RBAC and Azure Policy](../../../../../../assets/certifications/azure/14-az104-entra-id-rbac-governance.jpg)

---

## 1. Managing Microsoft Entra ID Users & Bulk Operations

**In simple words:** **Microsoft Entra ID** *(formerly Azure AD)* stores your cloud identities (`Users`, `Groups`, `Service Principals`). In AZ-104, you manage accounts at scale, control guest access, and delegate scoped administration cleanly.

| Identity Feature | Exact Purpose & AZ-104 Rules |
|---|---|
| **Member vs. Guest User** | **Members** belong to your home tenant (`alice@contoso.com`); **Guests** are B2B external identities (`bob_partner.com#EXT#@contoso.onmicrosoft.com`) |
| **User Properties** | Controls sign-in blocking (`Account enabled`), `Usage location` (**MUST be set before assigning a Microsoft license!**), job title, and department (used by **Dynamic Groups!**) |
| **Deleted Users Retention** | Deleted users enter **Deleted users** recycle bin for **`30 days`** (soft delete) — can be restored with SID/object ID intact within 30 days, then permanently purged |
| **Bulk Operations (`CSV`)** | Portal supports bulk **Create**, **Invite**, and **Delete** via downloadable **CSV template** (includes header + sample syntax) |

### Step-by-Step: Bulk Create Users via Portal or CLI
1. In Azure Portal -> **Microsoft Entra ID -> Users -> Bulk operations -> Bulk create**.
2. Click **Download** to get the CSV template (`Name`, `User name`, `Initial password`, `Block sign in`, `Department`, `Usage location`, etc.).
3. Populate rows -> upload CSV -> click **Submit** and verify status in **Bulk operation results**.
4. **Azure CLI equivalent:**
```bash
az ad user create \
  --display-name "Maya Patel" \
  --user-principal-name "maya@contoso.onmicrosoft.com" \
  --mail-nickname "maya" \
  --password "StrongTempPassword!2026" \
  --force-change-password-next-sign-in true
```

---

## 2. Entra ID Groups, Dynamic Membership & Administrative Units

### Group Types & Membership Assignment

| Setting | Options & Rules (`Critical Exam Knowledge!`) |
|---|---|
| **Group Type** | - **Security Group:** Assigns permissions to Azure RBAC resources, apps, conditional access, and devices<br>- **Microsoft 365 Group:** Provides collaboration (Teams, SharePoint, shared mailbox) **plus** can grant resource access |
| **Membership Type** | - **Assigned:** Manually add/remove users or devices<br>- **Dynamic User / Dynamic Device:** **Automatically** adds/removes members using rule queries (e.g., `(user.department -eq "Finance") and (user.accountEnabled -eq true)`) |
| **License Requirement for Dynamic Groups** | Requires **Microsoft Entra ID P1 or P2** license for every unique user belonging to a dynamic group! |

### Administrative Units (`AUs`) — Scoped Delegation
**Why Administrative Units exist:** Normally, assigning someone the *User Administrator* Entra role grants them rights over the **entire company directory**. An **Administrative Unit** acts like a scoped container (`e.g., AU-Europe` or `AU-Sales`) so you can make an admin a *User Administrator* **ONLY for users/groups/devices inside that Administrative Unit**!
- **Dynamic AUs:** Administrative Units can also use dynamic query rules (e.g., `user.country -eq "India"`).

---

## 3. External Identities (`B2B Collaboration`), Licenses & Device Settings

### External Collaboration Settings (`B2B`)
Open **Entra ID -> External Identities -> External collaboration settings**:
- **Guest user access restrictions** *(Controls what guests can browse in your directory!)*:
  1. *Same access as member users* *(most permissive)*
  2. *Limited access to properties and memberships of directory objects* *(default — can only inspect own profile & specific group peers)*
  3. *Most restricted access* *(can view only their own user object)*
- **Guest invite settings:** Restrict who can invite guests (`Anyone`, `Member users and users assigned to specific admin roles`, `Only users assigned to specific admin roles`, or `No one`).
- **Collaboration restrictions (`Allow/Deny domains`):** Allow invitations only to specific partner domains (`@fabrikam.com`) or block personal email domains (`@gmail.com`).

### Group-Based Licensing & Device Registration
- **Group-Based Licensing:** Assign licenses (`Microsoft 365 E3`, `Entra ID P2`) to a **Security Group** instead of individual users (`Usage location` must be populated first!). Note: **Nested groups do NOT inherit group-based licenses!**
- **Device Join vs. Registration (`Entra ID -> Devices -> Device settings`):**
  - *Microsoft Entra joined:* Corporate devices owned by the organization (`Windows 10/11`, signs in with org account directly).
  - *Microsoft Entra registered:* Personal BYOD mobile/home devices accessing work apps.

---

## 4. Self-Service Password Reset (`SSPR`)

**In simple words:** **SSPR** lets users unlock their account or reset forgotten passwords without calling the IT helpdesk.

| SSPR Setting | Exact Configuration Options (`AZ-104 Exam!`) |
|---|---|
| **Scope Enabled** | `None`, **`Selected`** (pilot Security Group — **cannot contain nested groups** directly for SSPR scope, or select specific group), or **`All`** users |
| **Authentication Methods Required** | Require **`1`** or **`2`** methods to reset (`Mobile app notification`, `Mobile app code`, `Email`, `Mobile phone SMS/call`, `Office phone`, `Security questions`) |
| **Registration Enforcement** | Force users to register methods at next sign-in & re-confirm every `X` days (e.g., `180 days`) |
| **On-Premises Integration** | Enable **Password writeback** in **Microsoft Entra Connect** so cloud resets sync back to on-premises Active Directory immediately |

### Step-by-Step: Enable SSPR in Entra ID
1. Navigate to **Microsoft Entra ID -> Password reset -> Properties**.
2. Set **Self service password reset enabled** to **Selected** -> pick your target Security Group -> **Save**.
3. Open **Authentication methods**: set **Number of methods required to reset = `2`**, select `Mobile app code` and `Email` -> **Save**.
4. Open **Registration**: confirm **Require users to register when signing in = `Yes`**.
