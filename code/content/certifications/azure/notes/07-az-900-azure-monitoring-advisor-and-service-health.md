# AZ-900 Domain 3: Monitoring Tools (Advisor, Service Health & Azure Monitor)

> **Certification Classification:** **Exam AZ-900: Microsoft Azure Fundamentals** — **Domain 3: Describe Azure management and governance (30–35%)**, *Describe monitoring tools in Azure*.

AZ-900 groups Azure's visibility & monitoring into **three distinct tools** — each answers a completely different question:
- *"How can I optimize my resources?"* -> **Azure Advisor**
- *"Is Azure itself having an outage or maintenance?"* -> **Azure Service Health**
- *"How is my application/VM performing right now?"* -> **Azure Monitor**

---

## 1. Azure Advisor *(Free Personalized Best-Practices Guide)*

**In simple words:** **Azure Advisor** scans your live subscriptions and gives actionable recommendations — you can **apply, postpone, or dismiss** each one, or set notifications when new recommendations appear.

### Five Categories of Azure Advisor (`Exam Favorite!`)
1. **Reliability:** Spots availability risks (like missing redundancy).
2. **Security:** Detects threats and misconfigurations that could lead to breaches.
3. **Performance:** Suggests ways to speed up slow apps/databases.
4. **Operational Excellence:** Suggests workflow and deployment improvements.
5. **Cost:** Finds wasted spend (idle VMs, right-sizing, reservations).

> **Exam Trap:** **"Capacity"** is **NOT** one of the 5 Azure Advisor categories!

---

## 2. Azure Service Health *(Three Zoom Levels of Platform Health)*

**In simple words:** Tells you whether a problem is **Microsoft's platform issue** or **your own configuration** across three views zooming from global down to a single VM:

| View | Scope | When to Check It |
|---|---|---|
| **1. Azure Status** | **Global** view across all Azure regions & services | Check if everyone globally is experiencing an Azure outage |
| **2. Service Health** | **Your used services & regions** (signed-in view) | See outages, planned maintenance & health advisories affecting **your** subscriptions, set alerts & open support links |
| **3. Resource Health** | **One individual resource** (e.g., `vm-web-01`) | Confirm if a specific VM/DB is healthy or down, and **whether Azure or your team caused it** |

*(Historical alerts are also saved so teams can spot recurring outage trends.)*

---

## 3. Azure Monitor *(Full Telemetry, Logs, Alerts & App Tracing)*

**In simple words:** **Azure Monitor** collects **metrics** (numbers like CPU %) and **logs** (event text) from Azure, on-premises, and multicloud resources into one central platform.

### Three Key Azure Monitor Tools You Must Know

| Tool | Plain-English Job | Example |
|---|---|---|
| **Azure Log Analytics** | Query workbench in Azure Portal for searching collected logs (using KQL queries) | Find all server errors in the last hour or graph error trends over 30 days |
| **Azure Monitor Alerts** | Fires automatic notifications when a **metric** or **log** condition triggers, using a reusable **Action Group** (who gets emailed/SMS/webhook) | Alert SREs when VM CPU > `80%` *(Note: Action Groups work across Monitor, Service Health, and Advisor!)* |
| **Application Insights** | Deep **Application Performance Management (APM)** for web apps (via SDK or no-code agent) | Tracks request rates, response times, failure rates, slow dependency calls, page load speed, server CPU/RAM, plus **synthetic availability tests** pinging your site 24/7 |
