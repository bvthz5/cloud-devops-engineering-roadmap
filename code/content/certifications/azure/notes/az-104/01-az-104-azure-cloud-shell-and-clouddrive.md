# AZ-104 Prerequisites: Azure Cloud Shell & Persistent CloudDrive

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Prerequisites for Azure administrators* (CLI, PowerShell, Cloud Shell & Persistent Script Workflows).

![Azure Cloud Shell & CloudDrive Architecture](../../../../../../assets/certifications/azure/05-az104-cloud-shell-architecture.jpg)

---

## 1. How Azure Cloud Shell Works

**In simple words:** **Azure Cloud Shell** gives you a pre-authenticated, temporary Linux VM container right inside your browser loaded with both **Bash (`Azure CLI`)** and **PowerShell (`Az` module)** — so you can troubleshoot or manage Azure from *any* laptop without installing local tools.

- **Real-World Admin Scenario:** On-call away from your work laptop? Open any browser, sign into Azure, mount your saved diagnostic scripts from **CloudDrive**, and fix a broken VM immediately.
- **20-Minute Inactivity Timeout:** Sessions automatically disconnect after **20 minutes of inactivity**. Temporary container state vanishes, **but files stored inside `CloudDrive` / Azure File Share remain persisted safely!**

---

## 2. Step-by-Step: Accessing, Persisting & Editing Scripts

### Step 1 — Launch Cloud Shell (3 Ways)
1. **Direct URL:** Browse directly to **`https://shell.azure.com`**.
2. **Azure Portal:** Click the **Cloud Shell (`>_`) icon** on the top toolbar.
3. **Microsoft Learn Docs:** Click **Try It** buttons beside interactive Azure CLI / PowerShell code snippets.

### Step 2 — Choose Shell & Connect Persistent Storage
1. Choose **Bash** (`az` CLI syntax) or **PowerShell** (`Az` cmdlets).
2. On first launch, mount **Azure CloudDrive** backed by an **Azure Storage File Share** (tied to a **single Azure Region**). Any script saved in `$HOME/clouddrive` stays available across future logins and different laptops.

### Step 3 — Edit Scripts Directly in Browser
- **UI Toolbar Button:** Click the curly brackets **`{}`** icon on the Cloud Shell toolbar to launch the built-in minimalist VS Code editor.
- **CLI Command (Classic Mode):** Run `code <filename>` (e.g., `code temp.txt`).  
  *(Note: The `code` command works in **Classic mode** — switch via **`...` (More) -> Settings -> Go to Classic version**.)*

---

## 3. Preinstalled Tools & Utilities Reference

| Tool Category | Built-In Tools Inside Every Cloud Shell Session |
|---|---|
| **Linux & Multiplexers** | `bash`, `zsh`, `sh`, `tmux`, `dig` |
| **Azure CLI & Services** | Azure CLI (`az`), `AzCopy`, Azure Functions CLI, Service Fabric CLI, Batch Shipyard, `blobxfer` |
| **Text Editors** | `code` (Cloud Shell editor), `vim`, `nano`, `emacs` |
| **Source Control & Build** | `git`, `make`, `maven`, `npm`, `pip` |
| **Containers & Orchestration** | `kubectl`, `helm`, Docker Machine, DC/OS CLI |
| **Databases** | `mysql` client, `psql` (PostgreSQL), `sqlcmd`, `mssql-scripter` |
| **IaC & Config Automation** | **Terraform**, **Ansible**, **HashiCorp Packer**, Chef InSpec, Puppet Bolt, iPython, Office 365 CLI |

---

## 4. When to Use vs When NOT to Use Cloud Shell (`Exam Traps!`)

| **USE Cloud Shell When...** | **DO NOT Use Cloud Shell When...** |
|---|---|
| You need a quick authenticated CLI from any browser with zero local setup | Running unattended scripts **longer than 20 minutes** *(disconnects without warning!)* |
| You want **Bash or PowerShell** seamlessly switched in one browser | You need **`sudo` / root admin OS permissions** inside the shell host |
| Editing & keeping admin scripts persistently in **CloudDrive** | You need custom software not preinstalled in Cloud Shell *(use a VM/container instead)* |
| Running quick `az`, `kubectl`, or `terraform` tasks remotely | You need **multiple simultaneous sessions** across multiple tenants/subscriptions *(limit: **1 session at a time**)* or storage spread across **multiple regions** *(CloudDrive binds to **1 region**)* |
