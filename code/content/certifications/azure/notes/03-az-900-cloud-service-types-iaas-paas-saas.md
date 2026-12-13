# AZ-900 Domain 1: Cloud Service Types (IaaS vs PaaS vs SaaS)

> **Certification Classification:** **Exam AZ-900: Microsoft Azure Fundamentals** — **Domain 1: Describe cloud concepts (25–30%)**, *Describe cloud service types*.

Think of **IaaS, PaaS, and SaaS** as a slider between **Maximum Control (and more work for you)** and **Zero Maintenance (less customization)**:

```
More Control & More Maintenance  <------------------------------->  Less Control & Least Effort
  [ On-Premises ]  --->  [ IaaS ]  --->  [ PaaS ]  --->  [ SaaS ]
```

---

## 1. Infrastructure as a Service (IaaS)

**In simple words:** You rent virtual hardware (servers, storage, virtual networks) from Microsoft, **and you manage everything inside them** — OS installation, OS security patches, firewall ports, runtime, and applications.

- **Provider manages:** Physical datacenter, hardware, network cabling, virtualization hosts.
- **You manage:** Operating system, OS patches, middleware, databases installed on VMs, app code, data, identity & network config.
- **Best Use Cases:**
  - **Lift-and-shift migration:** Moving existing on-prem VMs quickly into Azure VMs without rewriting software.
  - **Testing & development:** Quickly cloning exact OS/network environments and turning them off when testing ends.
- **Azure Examples:** Azure Virtual Machines (VMs), Azure Virtual Network, Azure Managed Disks.

---

## 2. Platform as a Service (PaaS)

**In simple words:** You rent a **ready-to-run hosting platform**. Microsoft handles the hardware, OS, OS updates, and runtime/database patching—you just push **your code and data**.

- **Provider manages:** Physical infra + Operating Systems + Middleware + Managed runtimes/database engines.
- **You manage:** Application code, application data, access settings (with some shared network/app security rules).
- **Related Concept — Serverless:** Built on PaaS principles (e.g., **Azure Functions**), where you deploy individual functions/logic and only pay during the milliseconds your code executes—zero server management!
- **Best Use Cases:**
  - **Development framework:** Rapidly building scalable web apps/APIs without managing OS updates.
  - **Analytics & BI:** Analyzing data pipelines and predicting business insights without installing database clusters manually.
- **Azure Examples:** Azure App Service, Azure SQL Database, Azure Functions, Azure Container Apps.

---

## 3. Software as a Service (SaaS)

**In simple words:** You use a **complete, finished software product** directly in a web browser or app via subscription. Zero servers, zero OS patching, zero app code deployment.

- **Provider manages:** Physical infra, OS, middleware, and the application itself (feature updates, uptime, backups).
- **You manage:** Users/identities, device access policies, and the data you create inside the app.
- **Best Use Cases:**
  - **Email & messaging** (Microsoft Exchange Online / Teams)
  - **Productivity apps** (Microsoft 365)
  - **Finance, CRM & expense tracking** (Dynamics 365, HR/expense suites)

---

## 4. Quick Comparison Matrix (Exam Decision Guide)

| Feature | **IaaS** | **PaaS** | **SaaS** |
|---|---|---|---|
| **Simple Analogy** | Rent an empty kitchen (you cook & clean) | Order dough & oven ready (you just bake) | Order pizza delivered to your door |
| **Control Level** | **Highest** (OS + networking + software) | **Medium** (app code & config only) | **Lowest** (configuration & users only) |
| **OS & Security Patching** | **Customer** patches OS | **Microsoft** patches OS & runtime | **Microsoft** handles everything |
| **Best Scenario** | Lift-and-shift VMs, legacy OS software | Custom web apps, APIs, managed DBs, analytics | Email, collaboration, accounting/expense apps |
| **Azure Examples** | Azure VMs, Virtual Networks | Azure App Service, Azure SQL, Functions | Microsoft 365, Dynamics 365 |
