# 11 - MCQ: Azure Hybrid Cloud & Azure Arc

> **Exam Alignment:** AZ-104 (Azure Administrator), AZ-305 (Solutions Architect), and AZ-800/801 (Windows Server Hybrid).

---

#### Q1. Which Azure service allows managing AWS EC2 instances and on-premises VMware servers inside the Azure Portal with unified tags, RBAC, and Azure Policy?
- [ ] A) Azure Automation
- [x] B) Azure Arc
- [ ] C) Azure Migration Hub
- [ ] D) Microsoft Sentinel

<details><summary>Explanation</summary>**Azure Arc** projects external non-Azure servers and Kubernetes clusters directly into Azure Resource Manager (ARM) for unified single-pane governance across multi-cloud and on-premises estates.</details>

---

#### Q2. Which agent must be installed on an external Linux or Windows server to onboard it to **Azure Arc-Enabled Servers**?
- [ ] A) Azure Monitor Agent (AMA)
- [x] B) **Azure Connected Machine Agent (`azcmagent`)**
- [ ] C) Azure DevOps Self-Hosted Agent
- [ ] D) OpenTelemetry Collector

<details><summary>Explanation</summary>The **Azure Connected Machine Agent (`azcmagent`)** installs `himdsd`, `gcad`, and `extd` to connect external OS instances to ARM, after which extensions like AMA and Defender can be deployed remotely from Azure.</details>

---

#### Q3. What outbound network port MUST be open on an on-premises firewall for `azcmagent` and Arc-enabled Kubernetes agents to communicate with Azure?
- [ ] A) Inbound TCP 22 (SSH)
- [ ] B) Inbound TCP 3389 (RDP)
- [x] C) **Outbound HTTPS (TCP 443)** ONLY
- [ ] D) Inbound UDP 500 / 4500

<details><summary>Explanation</summary>Azure Arc agents operate strictly via **outbound TLS over TCP 443** (or over ExpressRoute/VPN via Azure Arc Private Link Scope), requiring **zero inbound ports** to be opened on corporate firewalls.</details>

---

#### Q4. What is the **least-privilege built-in RBAC role** you should assign to a Service Principal used in Ansible/Terraform scripts to bulk-onboard 500 on-premises servers into Azure Arc?
- [ ] A) Owner
- [ ] B) Contributor
- [x] C) **`Azure Connected Machine Onboarding`**
- [ ] D) `Key Vault Administrator`

<details><summary>Explanation</summary>The **`Azure Connected Machine Onboarding`** role grants strictly the permissions required to register new hybrid servers into ARM without granting permission to delete existing resources or modify other Azure services.</details>

---

#### Q5. How does an application running on an on-premises Azure Arc-enabled server authenticate passwordlessly to **Azure Key Vault**?
- [ ] A) By querying the AWS IMDS endpoint `169.254.169.254`
- [x] B) By requesting an Entra ID token from the local Arc **Hybrid Instance Metadata Service (`himdsd` on `http://localhost:40342`)** using the server's Managed Identity
- [ ] C) By embedding a Storage Account key in `/etc/environment`
- [ ] D) By opening inbound port 443 from Key Vault to the server

<details><summary>Explanation</summary>Azure Arc assigns every onboarded server a **System-Assigned Managed Identity** served locally via `himdsd` (`127.0.0.1:40342`), allowing `DefaultAzureCredential()` to retrieve short-lived OAuth tokens with zero stored credentials.</details>

---

#### Q6. Which GitOps engine is natively integrated as a managed extension (`microsoft.flux`) on **Azure Arc-Enabled Kubernetes** and AKS to continuously reconcile manifests from Git?
- [ ] A) Jenkins
- [x] B) **Flux v2**
- [ ] C) Puppet
- [ ] D) Chef

<details><summary>Explanation</summary>Azure Arc-enabled Kubernetes and AKS natively support **Flux v2** via the `microsoft.flux` cluster extension (`az k8s-configuration flux create`), enabling pull-based Kustomize and Helm GitOps reconciliation.</details>

---

#### Q7. An enterprise corporate proxy performs **TLS/SSL Inspection (HTTPS decryption & re-signing)** on all outbound traffic. After installing `azcmagent` on an on-premises server, `azcmagent connect` fails with certificate validation errors. What is the required fix?
- [ ] A) Disable TLS on `azcmagent`
- [x] B) Configure the corporate proxy to **bypass TLS/SSL inspection** for Azure Arc endpoints (`*.his.arc.azure.com`, `*.guestconfiguration.azure.com`, `login.microsoftonline.com`)
- [ ] C) Switch the server to Indirect Mode
- [ ] D) Enable ExpressRoute Global Reach

<details><summary>Explanation</summary>`azcmagent` explicitly rejects MITM / re-signed TLS certificates for security. Proxy servers must bypass TLS inspection for documented Azure Arc FQDNs (or route privately over Azure Arc Private Link Scope).</details>

---

#### Q8. Which **Azure ExpressRoute** feature allows two geographically distant corporate branch offices (e.g., New York and Singapore) to route private traffic directly to each other across Microsoft's global fiber backbone?
- [ ] A) ExpressRoute Local
- [ ] B) Microsoft Peering
- [x] C) **ExpressRoute Global Reach**
- [ ] D) Site-to-Site VPN Transit

<details><summary>Explanation</summary>**ExpressRoute Global Reach** links two ExpressRoute circuits together across Microsoft's global WAN backbone so on-premises sites communicate directly without needing an expensive third-party global MPLS network.</details>

---

#### Q9. Your compliance officer mandates that all traffic over your private **Azure ExpressRoute** circuit must ALSO be cryptographically encrypted in transit. Which two options satisfy this?
- [ ] A) Enable ARR Affinity or HTTP/2
- [x] B) Enable **MACsec** (on ExpressRoute Direct) OR run an **IPsec Site-to-Site VPN tunnel over ExpressRoute Private Peering**
- [ ] C) Switch from Private Peering to Microsoft Peering
- [ ] D) Enable Soft-Delete on ExpressRoute

<details><summary>Explanation</summary>Standard ExpressRoute circuits are private Layer 2/3 connections but are **not** encrypted by default. Point-to-point Layer 2 encryption uses **MACsec** (on ExpressRoute Direct 10/100 Gbps ports), or end-to-end Layer 3 encryption runs **IPsec VPN over ExpressRoute**.</details>

---

#### Q10. Which member of the Azure Hybrid hardware portfolio is designed to run a completely **air-gapped, disconnected** mini-Azure cloud (with local ARM Portal, Key Vault, and Storage APIs) inside a defense submarine or remote mining site?
- [ ] A) Azure Arc-Enabled Servers
- [ ] B) Azure Stack Edge
- [x] C) **Azure Stack Hub**
- [ ] D) Azure Bastion

<details><summary>Explanation</summary>**Azure Stack Hub** is an autonomous rack appliance capable of running completely disconnected from the public internet while exposing local Azure Resource Manager APIs and Portal.</details>

---

#### Q11. What happens when an **Azure Arc-Enabled Server** remains completely offline for **more than 45 consecutive days**?
- [ ] A) Azure automatically deletes the physical server on-premises
- [x] B) Its status changes to **`Expired`** because its Managed Identity certificate cannot auto-renew; it must be reconnected using `azcmagent disconnect` + `connect`
- [ ] C) Azure automatically upgrades it to an Azure VM
- [ ] D) Its status permanently stays `Connected`

<details><summary>Explanation</summary>Arc Managed Identity certificates rotate automatically while connected. After ~45 days offline, the certificate expires and status shifts to **`Expired`**, requiring re-onboarding/reconnection to mint a fresh identity certificate.</details>

---

#### Q12. Which Azure Arc-enabled Kubernetes capability lets authorized engineers run `kubectl get pods` against a private on-premises cluster using **Microsoft Entra ID RBAC** without exposing the K8s API server or opening a VPN?
- [ ] A) Azure Bastion
- [x] B) **Cluster Connect (`az connectedk8s proxy`)**
- [ ] C) ExpressRoute Local
- [ ] D) Flux Kustomization

<details><summary>Explanation</summary>**Cluster Connect** leverages the outbound reverse-proxy tunnel established by `clusterconnect-agent` inside `azure-arc` so engineers authenticate with Entra ID and run `kubectl` privately with zero inbound ports.</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
