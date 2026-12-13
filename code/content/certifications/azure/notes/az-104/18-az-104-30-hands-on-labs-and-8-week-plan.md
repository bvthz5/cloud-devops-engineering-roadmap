# AZ-104 Hands-On Lab Workbook (30 Tasks) & 8-Week Study Plan

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Complete Practical Preparation Checklist* (30 Hands-On Labs across Domains 1–5 + 8-Week Study Roadmap).

---

## 1. The 30-Task AZ-104 Practical Lab Checklist

Reading theory alone is not enough for AZ-104 — Microsoft tests how settings behave in the Portal, CLI, and ARM/Bicep. Complete all **30 labs** across the five domains:

### Domain 1 — Identity and Governance (`Labs 1–5`)
1. **Create users and groups in Microsoft Entra ID:** Create standard Member users, a Security group, a Dynamic User group (`department -eq "IT"`), and invite a B2B Guest user.
2. **Assign `Reader` and `Contributor` roles at different scopes:** Assign `Reader` at Subscription level and `Contributor` at Resource Group level; verify inheritance and test what `Contributor` **cannot** do (assign RBAC).
3. **Create an Azure Policy assignment:** Assign *"Allowed locations"* (`Deny`) on a Resource Group, try deploying to a blocked region, then create a scoped **Policy Exemption**.
4. **Apply a Resource Lock:** Attach `CanNotDelete` and then `ReadOnly` to a Resource Group with a Storage Account; observe how `ReadOnly` blocks `listKeys` (`POST`).
5. **Configure Tags and Cost Budgets:** Apply `Environment=Production` and `CostCenter=IT` tags, test non-inheritance on child resources, and create a Cost Budget with `80% Actual` and `100% Forecasted` alerts.

### Domain 2 — Storage (`Labs 6–11`)
6. **Create a Storage Account:** Provision a `Standard_LRS` `StorageV2` (`GPv2`) account with unique lowercase 3–24 char naming and HTTPS-only transfer.
7. **Create a Blob container and upload files:** Upload block blobs, switch tiers (`Hot` -> `Cool` -> `Archive`), and test Archive rehydration behavior.
8. **Configure SAS access:** Generate a `User Delegation SAS` (Entra ID) and a `Service SAS` backed by a **Stored Access Policy**; verify instant revocation by deleting the policy.
9. **Configure storage redundancy:** Inspect `LRS`, `ZRS`, `GRS`, `RA-GRS`, `GZRS`, and `RA-GZRS` secondary endpoints.
10. **Enable Soft Delete & Lifecycle Management:** Enable 7-day soft delete for blobs & containers, enable Blob Versioning, and add a Lifecycle JSON rule moving logs to `Cool` after 30 days.
11. **Create and mount an Azure File Share:** Create an SMB share, mount it on a Windows/Linux VM (`port 445`), take a **Share Snapshot**, delete a file, and restore from snapshot.

### Domain 3 — Compute (`Labs 12–18`)
12. **Deploy an Ubuntu VM:** Provision a Linux VM with SSH key authentication and confirm serial console / boot diagnostics are enabled.
13. **Resize a VM and attach a Data Disk:** Attach a `Standard SSD` managed disk, partition/format/mount inside Linux (`lsblk`, `mkfs.ext4`, `/etc/fstab` with `nofail`), and resize the VM SKU.
14. **Configure Availability Zones:** Deploy VMs across Zones `1`, `2`, and `3` with Zone-Redundant Standard Public IPs.
15. **Create a VM Scale Set (`VMSS`):** Use **Flexible orchestration**, `Max spreading`, and configure a CPU autoscale rule (`> 75%` scale out `+1`, `< 30%` scale in `-1`).
16. **Create an Azure Container Registry (`ACR`):** Build an image in the cloud via `az acr build` without local Docker, and deploy it to **ACI** or **ACA** using `AcrPull` Managed Identity.
17. **Deploy an Azure App Service:** Create a `Standard S1` or `Premium P1v3` App Service Plan and deploy a sample web app with `Always On` and `HTTPS Only`.
18. **Create and test Deployment Slots:** Add a `staging` slot, mark a connection string as **Deployment slot setting (`sticky`)**, and execute a **Swap**.

### Domain 4 — Networking (`Labs 19–24`)
19. **Create a VNet with multiple subnets:** Create `10.0.0.0/16` with `snet-web` (`10.0.1.0/24`) and `snet-db` (`10.0.2.0/24`) and verify the `5` reserved IPs per subnet.
20. **Associate an NSG and test traffic rules:** Apply priority `100` Allow `:80/:443` and observe Subnet NSG + NIC NSG double evaluation.
21. **Configure VNet Peering:** Peer `vnet-hub` and `vnet-spoke`, verify `AllowGatewayTransit` / `UseRemoteGateways`, and confirm non-transitivity without a hub NVA/UDR.
22. **Deploy Azure Bastion:** Create `AzureBastionSubnet` (`/26` minimum) and connect via browser TLS `:443` to a VM that has **NO Public IP**.
23. **Configure a Private Endpoint & Private DNS:** Disable public access on a Storage Account, deploy a Private Endpoint, link `privatelink.blob.core.windows.net`, and verify `nslookup` resolves to `10.x.x.x`.
24. **Deploy a Load Balancer & test Health Probes:** Provision a `Standard` Load Balancer (`Static` PIP), attach 2 backend VMs with NSG allows, configure an HTTP `/health` probe, and verify failover when 1 VM stops.

### Domain 5 — Monitoring & Backup (`Labs 25–30`)
25. **Create a Log Analytics Workspace:** Connect a VM via **Azure Monitor Agent (`AMA`)** and a **Data Collection Rule (`DCR`)**.
26. **Query logs using `KQL`:** Run `Heartbeat` and `Perf` `summarize` queries inside Log Analytics.
27. **Create a CPU Alert & Action Group:** Trigger a Metric Alert (`CPU > 80%`) linked to an Email/Webhook Action Group, plus an Alert Processing Rule for maintenance suppression.
28. **Use Network Watcher:** Run **IP Flow Verify**, **Next Hop**, and **Effective Security Rules** on a VM NIC to diagnose a blocked port.
29. **Create a Recovery Services Vault & Backup Policy:** Set vault redundancy (`GRS`/`LRS`) *before* first backup, enable `Instant Restore (2 days)`, and back up an Azure VM.
30. **Test a Backup Restore:** Perform **File Recovery** (mount recovery point) and test **Replace existing disk** / **Create new VM** restore.

---

## 2. Recommended 8-Week AZ-104 Preparation Plan

| Week | Core Study Focus | Practical Hands-On Target (`2–3 hrs/day`) |
|---|---|---|
| **Week 1** | Azure fundamentals & Microsoft Entra ID | Create Users, Groups (Assigned/Dynamic), Guests, AUs, SSPR, RBAC |
| **Week 2** | Governance, Subscriptions & Cost | Policy (`Deny`/`Modify`/`DINE`), Exemptions, Locks, Tags, Cost Budgets |
| **Week 3** | Azure Storage & Files | GPv2 accounts, LRS/ZRS/GZRS, SAS, Stored Access Policies, Lifecycle, Files/Sync |
| **Week 4** | Compute: VMs, Disks, ARM & Bicep | Linux/Windows VMs, Data Disks, ADE/Host Encryption, Availability Sets/Zones, VMSS, Bicep `what-if` |
| **Week 5** | Containers & App Service | ACR (`AcrPull`), ACI Container Groups, ACA (`KEDA`), App Service Plans, Slots & Domains |
| **Week 6** | Virtual Networking | VNets, Subnets, NSG/ASG, UDRs (`0.0.0.0/0`), Peering, Bastion, NAT Gateway, Private DNS, LB & App GW |
| **Week 7** | Monitoring, Backup & Site Recovery | Azure Monitor (`AMA`+`DCR`), KQL, Alerts/Action Groups, Network Watcher, RSV/Backup Vault, ASR Failover |
| **Week 8** | Full Revision & Practice Exams | Complete AZ-104 Easy (100 Qs) -> Hard Mode Case Studies (100 Qs) -> Review weak domains |
