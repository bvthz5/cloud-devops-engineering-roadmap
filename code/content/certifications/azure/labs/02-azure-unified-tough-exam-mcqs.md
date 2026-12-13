# Azure Unified Tough Practice Exam (AZ-900 · AZ-104 · AZ-400 · AZ-305)

> **Unified High-Difficulty Exam Simulator:** 45 scenario-based, exam-authentic questions blending Governance & Cost (`AZ-900`), Identity, Networking, Storage & Compute Administration (`AZ-104`), CI/CD, IaC, Git & DevSecOps (`AZ-400`), and Resilient Architecture (`AZ-305`) into a single integrated test bank.

---

### Q1: A subscription has an Azure Policy assigning `Deny` on public IP creation at the Management Group level. A senior engineer holds the `Owner` role directly on the subscription and tries to deploy a Standard Public IP for a bastion host via `az network public-ip create`. What happens, and what is the minimum-privilege fix if only that specific resource group needs an exception?
- **A)** The `Owner` role overrides the inherited `Deny` policy automatically, so the deployment succeeds.
- **B)** The deployment fails with `RequestDisallowedByPolicy`; create a scoped **Policy Exemption** (`--exemption-category Waived`) on the target Resource Group with an expiration date.
- **C)** Assign `Network Contributor` directly at the Resource Group scope to override the Management Group policy evaluation.
- **D)** Apply a `CanNotDelete` lock at the Management Group to suppress policy evaluation inside child Resource Groups.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Azure Policy is evaluated at the Azure Resource Manager (ARM) control plane **independently of and before/alongside RBAC permissions**. Even a Subscription `Owner` or Entra `Global Administrator` cannot bypass an active `Deny` effect. To permit an exception without disabling the policy for the entire organization, create a **Policy Exemption** scoped specifically to that Resource Group (ideally time-bound).  
- **Why others fail:** **A & C** fail because RBAC grants permissions (`Owner`/`Network Contributor`) whereas Azure Policy enforces resource guardrails—RBAC never overrides Policy `Deny`. **D** fails because Resource Locks protect against deletion/modification, not policy rules.
</details>

---

### Q2: You apply a `ReadOnly` resource lock at the Resource Group `rg-payments-prod` that contains an Azure Storage Account `stpay001` used by an Azure Function App configured with `AzureWebJobsStorage`. Within minutes, the Function App stops firing timers and triggers errors referencing storage authorization. Why?
- **A)** `ReadOnly` locks freeze existing blobs only, causing new queue messages to overwrite old blobs.
- **B)** `ReadOnly` locks block ARM `POST` data-access operations such as `listKeys`, which prevents services and Portal/ARM calls from retrieving storage access keys at control-plane level.
- **C)** `ReadOnly` locks automatically switch Storage Account `Replication` from `ZRS` to `LRS`, dropping zone quorum.
- **D)** `ReadOnly` locks disable Entra ID authentication on the Function App's Managed Identity.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** A `ReadOnly` lock blocks **every ARM `POST` action** on the locked resource in addition to `PUT`/`PATCH`/`DELETE`. Retrieving Azure Storage Account keys (`Microsoft.Storage/storageAccounts/listKeys/action`) is a `POST` request to ARM! Any tooling, Function App host, or deployment pipeline invoking `listKeys` fails immediately while `ReadOnly` is present.  
- **Why others fail:** **A** is inaccurate (blob mutations are data-plane unless ARM SAS/`listKeys` is used); **C** is false (locks never alter SKU/replication); **D** is false (`ReadOnly` blocks ARM `POST` calls, not Entra token issuance, though RBAC data-plane identity-based connections avoid `listKeys` altogether). Use `CanNotDelete` on storage/database resource groups in production.
</details>

---

### Q3: An enterprise deploys an internet-facing web app spanning three Azure PaaS services behind an architecture SLA target of `99.90%`: **Azure Application Gateway** (`99.95%`), **Azure App Service** (`99.95%`), and **Azure SQL Database** (`99.99%`). What is the composite SLA, and does the architecture meet `99.90%`?
- **A)** `99.99%` — the highest tier database determines overall availability; meets target.
- **B)** `99.95%` — parallel components dominate serial dependencies; meets target.
- **C)** `~99.89%` (`0.9995 × 0.9995 × 0.9999 = 0.99890`) — does **not** meet `99.90%` unless redundancy/multi-region failover is added.
- **D)** `99.96%` — Azure averages the three service SLAs across Availability Zones.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: C**
**Explanation:** In Azure Architecture (`AZ-900` / `AZ-305`), **serial dependencies** multiply together: $0.9995 \times 0.9995 \times 0.9999 = 0.998900075 \approx 99.89\%$. Because `99.89% < 99.90%`, a single-region serial chain violates the `99.90%` SLA target. To push the composite SLA above `99.99%`, add multi-region active-active failover behind Azure Front Door (`1 - (1 - 0.9989)^2 = 99.9998%` for the dual-region app path).  
- **Why others fail:** SLAs in series never take the maximum (**A**), minimum (**B**), or arithmetic mean (**D**).
</details>

---

### Q4: Your FinOps review shows 14 engineering teams spin up heterogeneous compute: stateless AKS worker nodes scaling up and down hourly across regions, Azure Functions Premium plans, and Container Apps. Management wants maximum discount flexibility over 1 year without locking to a specific VM family or Azure region. What purchasing option should you choose?
- **A)** Azure Reserved Virtual Machine Instances (`RIs`) with Instance Size Flexibility enabled.
- **B)** **Azure Savings Plan for Compute** (1-year commitment).
- **C)** Azure Spot Virtual Machines across all AKS system node pools.
- **D)** Azure Hybrid Benefit applied to Linux OpenShift/AKS nodes.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** **Azure Savings Plan for Compute** provides up to ~65% savings across **VMs, AKS, App Service Premium v3, Azure Functions Premium, and Azure Container Instances/Container Apps** globally across **any region and VM family** in exchange for a fixed hourly spend commitment (`1-year` or `3-year`).  
- **Why others fail:** **A** (`Reserved Instances`) offers slightly deeper discounts (~72%) ONLY within a specific VM family and region (or narrow App Service/SQL scope) and does not automatically cover App Service + Functions + Container Apps flexibly across families/regions. **C** (`Spot`) cannot run mission-critical AKS `System` node pools because Spot VMs can be evicted with 30-second notice. **D** covers Windows Server/SQL/RHEL/SLES licensing, not container compute discounts.
</details>

---

### Q5: A VM sits inside subnet `snet-web` (`10.10.2.0/24`) in Hub-Spoke VNet `vnet-spoke1` (`10.10.0.0/16`). `snet-web` has Subnet NSG `nsg-subnet` allowing TCP `443` inbound from `Internet`. The VM's NIC has NIC NSG `nsg-nic` denying TCP `443` from `Internet` at priority `200`, while priority `100` allows TCP `443` from `10.0.0.0/8`. Both NSGs are attached. What happens when a public internet user connects to `https://<vm-public-ip>`?
- **A)** Traffic succeeds because Subnet NSG is evaluated first and stops processing once allowed.
- **B)** Traffic succeeds because priority `100` on `nsg-nic` overrides priority `200`.
- **C)** Traffic is **blocked** because inbound packets must pass BOTH the Subnet NSG **and** the NIC NSG independently, and `nsg-nic` denies `Internet` on port `443`.
- **D)** Traffic is allowed on odd-numbered TCP ports and dropped on return flow because Azure NSGs are stateless.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: C**
**Explanation:** Azure Network Security Groups (NSGs) are **stateful** and are evaluated **twice** for inbound traffic (`Subnet NSG -> NIC NSG`) and twice for outbound traffic (`NIC NSG -> Subnet NSG`). Each NSG evaluates independently! For inbound TCP `443` from `Internet`, `nsg-subnet` permits it, **then** `nsg-nic` evaluates priority `100` (`10.0.0.0/8` does not match public IP), then hits priority `200` (`Deny Internet 443`) -> **Packet Dropped**.  
- **Why others fail:** **A** is wrong because passing `nsg-subnet` does NOT skip `nsg-nic`. **B** is wrong because priority `100` only matches `10.0.0.0/8`, not `Internet`. **D** is wrong because NSGs ARE stateful.
</details>

---

### Q6: `vnet-hub` (`10.0.0.0/16`) hosts an Azure VPN Gateway connected to on-premises (`192.168.0.0/16`) and an Azure Firewall (`10.0.1.4`). `vnet-spoke` (`10.1.0.0/16`) is peered to `vnet-hub`. You need VMs in `vnet-spoke` to reach on-premises through the Hub's VPN Gateway AND reach `vnet-hub` via Azure Firewall. Which peering flags AND route table settings are required?
- **A)** Enable `Allow Gateway Transit` on `vnet-spoke` peering and `Use Remote Gateways` on `vnet-hub` peering; no UDR needed.
- **B)** Enable `Allow Gateway Transit` on `vnet-hub` -> `vnet-spoke` peering, enable `Use Remote Gateways` (and `Allow Forwarded Traffic`) on `vnet-spoke` -> `vnet-hub` peering, and attach a UDR pointing `192.168.0.0/16` (or `0.0.0.0/0`) next hop `VirtualAppliance` (`10.0.1.4`) if firewall inspection is also needed.
- **C)** Enable `Transitive Peering` on `vnet-hub` and set `NextHopType: VNetPeering` in the Spoke route table.
- **D)** Deploy a second VPN Gateway inside `vnet-spoke` because Azure forbids sharing gateways across VNet peerings.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** To share a Hub VPN/ExpressRoute Gateway with a Spoke: (1) Hub -> Spoke peering enables **`Allow Gateway Transit`**; (2) Spoke -> Hub peering enables **`Use Remote Gateways`** (a spoke cannot already have its own gateway when enabling this). To inspect traffic through the Hub's Azure Firewall (`NVA`), enable **`Allow Forwarded Traffic`** and add a **UDR** (`NextHopType: VirtualAppliance -> 10.0.1.4`) on the Spoke subnet (`0.0.0.0/0` or on-prem CIDR) + GatewaySubnet route back to the Spoke CIDR via Firewall!  
- **Why others fail:** **A** has the gateway flags reversed! **C** invents non-existent `Transitive Peering` (`VNet peering` is strictly non-transitive unless bridged via NVA/UDR or Virtual WAN). **D** wastes cost and violates hub-spoke architecture.
</details>

---

### Q7: A Spoke VM (`10.20.1.10`) tries to connect to an Azure Key Vault `kv-secret-prod` via a **Private Endpoint** (`10.10.5.10` in the Hub). Public network access is **disabled** on the Key Vault. From inside the VM, `curl https://kv-secret-prod.vault.azure.net` fails with `403 Forbidden: Public network access is disabled` even though VNet peering is `Connected`. `nslookup kv-secret-prod.vault.azure.net` returns `20.62.x.x`. What is the root cause?
- **A)** Key Vault Firewall requires adding the VM's private IP `10.20.1.10/32` to the Selected Networks IP allowlist.
- **B)** The Private DNS Zone `privatelink.vaultcore.azure.net` is **not linked** to `vnet-spoke` (or custom DNS does not forward to `168.63.129.16`), so the VM resolves the Key Vault's public IP instead of `10.10.5.10`.
- **C)** The Private Endpoint subnet `snet-pe` has an NSG denying inbound port `443` from `10.20.1.0/24` while PrivateEndpointNetworkPolicies is disabled.
- **D)** You must change the Key Vault SKU from `Standard` to `Premium` to support cross-VNet Private Endpoints.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Notice `nslookup` returned a **public IP** (`20.62.x.x`) instead of `10.10.5.10`! In Azure Private Link, DNS resolution must map `<vault>.vault.azure.net` -> CNAME `<vault>.privatelink.vaultcore.azure.net` -> `A` record `10.10.5.10` inside Private DNS Zone `privatelink.vaultcore.azure.net`. Because the Private DNS Zone was not linked to `vnet-spoke` (or custom hub DNS didn't forward to Azure DNS `168.63.129.16`), the VM routed over the public path and hit Key Vault's public endpoint (`403`).  
- **Why others fail:** **A** Key Vault IP allowlists only accept **public** IPs, not RFC1918 private IPs. **C** with default `PrivateEndpointNetworkPolicies = Disabled`, NSGs on the PE subnet aren't even enforced—and the DNS failure already proves traffic never reached `10.10.5.10`. **D** Standard SKU supports Private Endpoints.
</details>

---

### Q8: An application hosted on an AKS cluster experiences intermittent `TCP connect timeout` errors specifically during burst traffic when calling external Stripe payment APIs over HTTPS. Azure Monitor SNAT port metrics show `Failed SNAT Connections > 0` on the AKS Standard Load Balancer. Which solution eliminates SNAT port exhaustion most reliably?
- **A)** Switch the Standard Load Balancer SKU to `Basic` Load Balancer so ephemeral ports auto-expand.
- **B)** Associate an **Azure NAT Gateway** (`Standard` Public IP(s)) with the AKS node subnet so outbound flows receive ~64,512 SNAT ports per Public IP dynamically.
- **C)** Enable Accelerated Networking on the AKS node VMSS NICs to increase TCP window size.
- **D)** Replace `kube-proxy` iptables mode with IPVS inside the cluster; SNAT ports are controlled by the node OS.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Standard Load Balancers pre-allocate a static pool of **1,024 SNAT ports per node** (by default for small clusters), which bursts quickly exhaust when opening many short-lived outbound HTTPS connections. **Azure NAT Gateway** provides **64,512 dynamic SNAT ports per attached Public IP** (up to 16 IPs = >1 million ports) and automatically overrides Load Balancer default outbound SNAT rules with zero manual port tuning!  
- **Why others fail:** **A** `Basic` Load Balancer is legacy/retired and offers worse SNAT predictability (and can't mix with Standard/AZs). **C** Accelerated Networking reduces latency/CPU overhead via SR-IOV, it does **not** add public SNAT ports. **D** IPVS changes local pod load-balancing, not external public IP SNAT allocation.
</details>

---

### Q9: You configure an Azure App Service `app-orders-prod` (in an empty App Service Plan `P1v3`) to connect to an Azure SQL Server reachable ONLY via a Private Endpoint in `vnet-prod` (`10.40.2.0/24`). What two networking features must be configured in the correct direction?
- **A)** Configure an inbound **Private Endpoint** on `app-orders-prod` AND enable `Service Endpoints` on `snet-sql`.
- **B)** Configure **Regional VNet Integration** on `app-orders-prod` into a delegated subnet in `vnet-prod`, and link `privatelink.database.windows.net` Private DNS Zone to `vnet-prod` (plus `WEBSITE_DNS_SERVER=168.63.129.16` if needed).
- **C)** Enable **Access Restrictions** on `app-orders-prod` allowing `10.40.2.0/24` and assign `Directory Readers`.
- **D)** Switch the App Service Plan from `P1v3` to `B1` (`Basic`) because `P1v3` blocks private outbound DNS routing.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** **Traffic direction matters on App Service!**  
- **Private Endpoint on App Service** controls **INBOUND** traffic *into* the App Service—it does NOT give the App Service an IP inside your VNet for outbound calls.  
- **Regional VNet Integration** (delegated `Microsoft.Web/serverFarms` subnet) controls **OUTBOUND** traffic *from* the App Service *into* your VNet so it can reach SQL's Private Endpoint and resolve `privatelink.database.windows.net`!  
- **Why others fail:** **A** handles inbound to App Service, not outbound to SQL. **C** Access Restrictions filter inbound HTTP requests. **D** `B1` lacks Private Endpoints/advanced scaling, while `P1v3` supports full Regional VNet Integration.
</details>

---

### Q10: After enabling **Route All (`vnetRouteAllEnabled`)** on an App Service using Regional VNet Integration into `vnet-prod`, outbound calls to `https://api.externalvendor.com` suddenly time out, even though calls to internal VNet resources work. `vnet-prod` has a `0.0.0.0/0 -> AzureFirewall` UDR on `snet-appsvc` (`10.40.3.0/24`). What is the most likely cause?
- **A)** Regional VNet Integration disables DNS resolution for all public FQDNs when `vnetRouteAllEnabled` is true.
- **B)** With `vnetRouteAllEnabled = true`, outbound internet traffic (`0.0.0.0/0`) is now subject to the **subnet's UDR and NSGs**, meaning Azure Firewall has no Network/Application rule allowing `api.externalvendor.com` (or NAT/egress is missing).
- **C)** App Service requires a Dedicated ASEv3 before outbound internet traffic can cross a subnet UDR.
- **D)** You must attach a Public IP directly to the App Service's delegated subnet NICs.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Before enabling `Route All`, VNet Integration only routes RFC1918 (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`) traffic into the VNet; public internet traffic still exits App Service multi-tenant frontend IPs directly. Enabling `vnetRouteAllEnabled=true` forces **100% of outbound traffic** (including `0.0.0.0/0` internet calls) through the delegated subnet's **UDR, NSGs, and NAT Gateway / Azure Firewall**! If Azure Firewall denies outbound `443` by default, internet calls time out until permitted by firewall policy.  
- **Why others fail:** **A, C, D** are factually wrong about Azure App Service Regional VNet Integration behavior.
</details>

---

### Q11: An Azure Storage Account `stfinance01` uses `GRS` replication (`South Central US` primary, `North Central US` secondary). A sudden outage strikes `South Central US`, and Microsoft confirms the primary region is completely unreachable, but **Microsoft has not yet initiated a platform-managed failover**. You immediately need **read AND write** access to the secondary data. What is true about triggering a **Customer-Managed Failover** (`az storage account failover`)?
- **A)** Writes resume immediately in `North Central US` with zero possible data loss (RPO = 0) and replication automatically upgrades to `GZRS`.
- **B)** Customer-managed failover promotes `North Central US` to primary (`LRS` only!)—**recent asynchronous writes not yet replicated to secondary (RPO typically <15 min) may be lost**, and you must manually convert `LRS` back to `GRS` afterwards.
- **C)** You cannot trigger customer-managed failover unless `RA-GRS` (Read-Access GRS) was enabled *before* the disaster.
- **D)** Customer-managed failover keeps `South Central US` active simultaneously for split-brain writes.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** GRS replication between Azure regions is **asynchronous** (`RPO > 0`, SLA does not guarantee zero data loss). Triggering a **Customer-Managed (Unplanned) Failover** updates DNS to point primary endpoints to the secondary region **and converts the storage account to LRS**! You accept potential loss of unreplicated tail writes AND must manually re-enable `GRS`/`GZRS` once the original region recovers so redundancy is restored.  
- **Why others fail:** **A** mistakenly claims synchronous RPO = 0 and auto-GZRS; **C** `GRS` also supports customer-managed failover (not just `RA-GRS`); **D** storage failover never runs multi-region active-active writes.
</details>

---

### Q12: A compliance auditor requires that financial transaction audit logs written to Azure Blob Storage **cannot be deleted or modified for 7 years—even by a Subscription Owner or Microsoft support—while still allowing new blobs to be appended**. Which combination meets this requirement at minimal storage cost?
- **A)** Enable Blob **Soft Delete** for 2,555 days and place a `CanNotDelete` Resource Lock on the Storage Account.
- **B)** Enable **Version-level / Container Time-Based Retention Immutability Policy (2,555 days)** and **Lock** the policy (`immutability-policy lock`), combined with `Cool` or `Archive` tier lifecycle rules.
- **C)** Store logs in an Azure File Share with Azure Backup daily snapshots locked with RBAC `Reader`.
- **D)** Encrypt blobs with a Customer-Managed Key (CMK) and delete the key from Key Vault immediately after upload.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** **Azure Immutable Blob Storage (`WORM` — Write-Once, Read-Many)** with a **locked Time-Based Retention Policy** guarantees SEC Rule 17a-4 / FINRA compliance: neither Subscription `Owner`s nor Global Admins can shorten retention or delete blobs before expiration (`append` operations for new Append Blobs are allowed when `allowProtectedAppendWrites` is enabled). Combining with `Cool`/`Archive` lifecycle tiers minimizes cost.  
- **Why others fail:** **A** Soft Delete and Resource Locks can both be disabled or deleted by an `Owner`! **C** Azure Files snapshots aren't WORM-compliant against `Owner` deletion. **D** Deleting the CMK destroys readability permanently (compliance needs **readable** logs for 7 years!).
</details>

---

### Q13: Your team runs an Azure Pipeline that deploys infrastructure with `Terraform` using the `azurerm` backend stored in Azure Blob Storage (`sttfstate01`), where **Shared Key Access (`allowSharedKeyAccess`) is set to `false`** per corporate security policy. The pipeline runs under a Managed Identity with `Contributor` on the Resource Group. `terraform init` fails with `403 AuthorizationPermissionMismatch`. Why?
- **A)** `Contributor` grants control-plane (`ARM`) actions only; `use_azuread_auth = true` requires the data-plane **`Storage Blob Data Contributor`** role on the Storage Account/container.
- **B)** Terraform's `azurerm` backend requires an account SAS token passed via `ARM_SAS_TOKEN` whenever `allowSharedKeyAccess` is `false`.
- **C)** Terraform state locking uses Azure Cosmos DB internally, so `Cosmos DB Operator` is missing.
- **D)** Managed Identities cannot acquire blob lease locks; only a user login via `az login` can lock Terraform state.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: A**
**Explanation:** Disabling `allowSharedKeyAccess` blocks Storage Access Keys AND Account SAS/Service SAS tokens signed with those keys (`use_azuread_auth = true` must be set in the `azurerm` backend). Because **`Contributor` explicitly excludes data-plane blob read/write/lease actions**, the pipeline identity MUST have **`Storage Blob Data Contributor`** at the Storage Account or Container scope!  
- **Why others fail:** **B** Account SAS fails when Shared Key Access is disabled! **C** `azurerm` backend uses **Azure Blob leases** for state locking, not Cosmos DB. **D** Managed Identities / OIDC SPNs work natively with Blob leases.
</details>

---

### Q14: Multiple developers trigger concurrent runs of an Azure Pipeline deploying Terraform to the same `prod.terraform.tfstate`. Run #1 is mid-apply when Run #2 starts. What happens with an `azurerm` backend, and what should you NEVER casually run while Run #1 is genuinely still active?
- **A)** Run #2 automatically queues behind Run #1's Azure SQL row lock; never run `terraform refresh`.
- **B)** Run #2 fails immediately with **`Error acquiring the state lock`** (HTTP `409 Conflict` / Blob Lease ID mismatch); **NEVER** run `terraform force-unlock` while Run #1 is actively modifying cloud resources or you will corrupt state!
- **C)** Azure Blob Storage automatically branches the state file (`v1`, `v2`) using Blob Versioning and merges them after `apply`.
- **D)** Both runs overwrite state safely because ARM deployments are idempotent.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Terraform acquires an **infinite Azure Blob Lease** on `prod.terraform.tfstate` before `plan`/`apply`. Concurrent Run #2 receives a `409 Conflict` (`state blob is already locked`). Running `terraform force-unlock <LOCK_ID>` while Run #1 is still running causes **two concurrent writers** to mutate Azure resources and overwrite each other's state—leading to orphaned or destroyed production resources! Configure `lock: exclusive` or pipeline environment checks to serialize runs cleanly.  
- **Why others fail:** **A, C, D** misunderstand Blob Lease locking—there is no auto-branching merge or SQL lock.
</details>

---

### Q15: In an Azure DevOps multi-stage YAML pipeline (`AZ-400`), you want **Production deployments** to require: (1) manual sign-off from 2 SRE leads, (2) deployment strictly inside an approved maintenance window, and (3) automatic abort if any active Sev-1 Azure Monitor alert exists—without relying on fragile custom scripts. Where should all three be configured?
- **A)** As **Branch Policies** on the `main` branch in Azure Repos.
- **B)** As **Approvals and Checks** on an **Azure Pipelines Environment** (`environment: production`) referenced by a `deployment` job.
- **C)** Inside a **Variable Group** linked to Azure Key Vault.
- **D)** Using `condition: succeeded()` on the `Build` stage before publishing artifacts.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** In Azure Pipelines YAML (`AZ-400`), **`Approvals`**, **`Business Hours`**, **`Invoke Azure Function`**, **`Branch Control`**, and **`Query Azure Monitor alerts`** are first-class governance **Approvals and Checks** attached to a target **Environment** (or protected resource like Service Connections/Agent Pools). Using a `deployment` job targeting `environment: production` automatically enforces all configured checks before the stage runs!  
- **Why others fail:** **A** Branch Policies govern Pull Requests *before* merge, not CD stage gates. **C** Variable Groups store config/secrets. **D** `condition` checks prior job outcome, not SRE approvals or live Azure Monitor alert state.
</details>

---

### Q16: An Azure DevOps pipeline using a Microsoft-hosted Ubuntu agent fails intermittently during `az keyvault secret show` because Key Vault `kv-corp-prod` has **Public Network Access = Disabled** and uses a Private Endpoint inside `vnet-corp`. What is the cleanest architectural solution?
- **A)** Add `0.0.0.0/0` temporarily during pipeline execution and remove it in a `finally` step.
- **B)** Run the deployment stage on **Self-Hosted Agents (or Managed DevOps Pools / VMSS Agent Pool)** deployed inside a subnet of `vnet-corp` with Private DNS linked to `privatelink.vaultcore.azure.net`.
- **C)** Store the Key Vault secret in plaintext inside the YAML repository so the agent doesn't need network access.
- **D)** Turn on Key Vault `Bypass: AzureServices`—Microsoft-hosted DevOps agents are included in `AzureServices`.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Microsoft-hosted Azure Pipelines agents run outside your private VNet on shared Azure public pools—so they **cannot** reach a Key Vault whose Public Network Access is disabled (even `Bypass: AzureServices` only covers select trusted PaaS services like Backup/Storage, **NOT** generic build agents!). Deploying **Managed DevOps Pools** or a **VMSS / container self-hosted agent** inside `vnet-corp` puts the runner directly inside the private network perimeter cleanly!  
- **Why others fail:** **A** exposes the vault to the internet on every build and violates zero-trust; **C** leaks secrets into Git history; **D** is a classic exam trap—Microsoft-hosted DevOps agents are **not** included under Trusted Azure Services for Key Vault private bypass!
</details>

---

### Q17: A team sets up a GitHub / Azure DevOps PR **Branch Policy** on `main` requiring a status check from a CI build pipeline (`ci-build`). However, 40 minutes after a PR passes `ci-build`, another developer merges a breaking change into `main`, and the first PR (now stale) gets merged without re-running `ci-build`, breaking `main`! Which Azure Repos / GitHub branch rule prevents this?
- **A)** Enable `Limit merge types` to `Squash merge` only.
- **B)** Require **strict status checks / Build expiration ("Immediately when `main` is updated" or "Require branches to be up to date before merging")**.
- **C)** Add a `CODEOWNERS` file requiring two reviewers.
- **D)** Enable `git commit --amend` in the PR build script.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Both **Azure Repos** (`Build validation -> Build expiration: Immediately when main is updated`) and **GitHub** (`Require branches to be up to date before merging`) invalidate passing CI status checks whenever target `main` advances—forcing a merge/rebase + fresh CI verification on the *combined* state before merge!  
- **Why others fail:** **A** only changes commit history format (`Squash`), not stale validation. **C** adds human reviewers, who still might approve before seeing semantic conflicts with another PR's recent merge. **D** rewrites commit hashes improperly during CI.
</details>

---

### Q18: A security scan flags that a developer accidentally committed a production SQL connection string inside `appsettings.json` **three commits ago** on branch `main`, and already pushed to remote. Simply deleting the line in a new commit leaves the secret readable in Git history. What is the complete mandatory remediation sequence?
- **A)** Run `git revert HEAD~3` and push a new commit to `main`.
- **B)** **Immediately rotate/revoke the exposed SQL password/credentials FIRST**, then scrub history (`git filter-repo` / BFG Repo-Cleaner) across all refs and force-push (`git push --force-with-lease`), while enabling Secret Scanning / Push Protection.
- **C)** Run `git reset --soft HEAD~3` and push normally.
- **D)** Add `appsettings.json` to `.gitignore` and run `git commit --amend`.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** **Rule #1 of secret leaks (`AZ-400` DevSecOps): Assume any pushed secret is ALREADY compromised!** History rewriting (`git filter-repo`) only cleans future clones—clones, forks, caches, or attackers may already hold the key. Therefore **rotation comes FIRST**, followed by `git filter-repo` (replacing deprecated `git filter-branch`) to purge the blob from all commits/tags, force-pushing, and enabling **GitHub Secret Scanning / Defender for DevOps Push Protection**!  
- **Why others fail:** **A** leaves the secret inside commit `HEAD~3`. **C** will be rejected without force-push and doesn't rotate the key. **D** `.gitignore` only ignores *untracked* files, never removes committed history!
</details>

---

### Q19: An Azure DevOps pipeline publishes NuGet/npm internal SDK packages to **Azure Artifacts**. A build fails because an upstream public `npm` registry temporarily went down, OR a malicious dependency typosquatting an internal package name (`@corp/auth-core` — "Dependency Confusion") tried to resolve from public npm instead of your private feed! How do Azure Artifacts feeds protect against BOTH risks?
- **A)** Disable package caching and pull directly from `npmjs.org` with `--force`.
- **B)** Configure **Azure Artifacts with Upstream Sources enabled (`npmjs`)** AND configure the project `.npmrc` exclusively to the **single private Azure Artifacts feed** (removing public registry URLs), so the feed caches verified upstream packages and prioritizes local private scopes.
- **C)** Store `.tgz` files inside the Git repository alongside source code.
- **D)** Move packages to an unauthenticated Azure Blob Storage container with Anonymous Read enabled.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** **Dependency Confusion (`AZ-400`)** occurs when build clients query multiple registries and public `npm`/`PyPI` resolves a higher-versioned malicious package matching your internal package name! Pointing `.npmrc`/NuGet config to **ONE Azure Artifacts feed** (never dual registries) + enabling **Upstream Sources** ensures local private packages take absolute precedence over public upstreams, while Azure Artifacts **caches copies of upstream packages** so builds remain resilient even if `npmjs.org` goes down!  
- **Why others fail:** **A, C, D** defeat caching, bloat Git history, or expose artifacts insecurely.
</details>

---

### Q20: You deploy an **Azure Kubernetes Service (AKS)** cluster using traditional **Azure CNI** (non-Overlay) into a `/24` subnet (`10.50.1.0/24`, `251` usable IPs), with `maxPods = 30` and 8 nodes. When trying to scale out by 1 node (node #9), provisioning fails with `SubnetIsFull`. Yet `kubectl get pods -A` shows only 45 running pods! Why did the subnet run out of IPs?
- **A)** Standard Azure CNI **pre-allocates `maxPods` secondary IPs on every node NIC up front** (`8 nodes × (1 node IP + 30 pod IPs) = 248 IPs`), leaving `< 31` free IPs in `/24` for node #9!
- **B)** CoreDNS reserves 200 virtual IPs directly inside the VNet subnet.
- **C)** Kubernetes Services (`ClusterIP`) consume IPs directly out of the VNet `/24` subnet.
- **D)** Azure Load Balancer consumes 100 subnet IPs per Ingress object.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: A**
**Explanation:** Standard (flat) **Azure CNI** assigns every potential pod on a node a real VNet IP from the node subnet **up front** based on `maxPods` (default `30`, plus `1` node IP = `31` IPs/node, plus upgrade surge buffers!). With `251` usable IPs in a `/24`: `8 × 31 = 248` IPs allocated (`96`% full!), leaving only `3` IPs—far short of the `31` needed for node #9! Fix: migrate to **Azure CNI Overlay** (pods use a separate large overlay CIDR) or size the VNet subnet properly (`/21` or larger).  
- **Why others fail:** **B, C, D** are false (`ClusterIP` comes from `--service-cidr`, unrelated to the VNet node subnet!).
</details>

---

### Q21: A deployment team connects an AKS cluster (`aks-prod`) to Azure Container Registry (`acrprod01`). After deploying a Kubernetes `Deployment`, pods stay in `ImagePullBackOff` (`unauthorized: authentication required`). You verify `az aks update -n aks-prod -g rg-aks --attach-acr acrprod01` succeeded earlier, EXCEPT `aks-prod` uses a **User-Assigned Managed Identity for kubelet** and someone switched node pools or assigned `AcrPush` to the control-plane identity instead. Which identity ACTUALLY pulls images on AKS nodes, and what RBAC role does it need on `acrprod01`?
- **A)** The cluster control-plane identity needs **`AcrPush`** on the Resource Group.
- **B)** The **`kubelet` managed identity (`identityProfile.kubeletidentity.objectId`)** needs **`AcrPull`** on the Azure Container Registry.
- **C)** Each individual Kubernetes `Pod` `ServiceAccount` requires `Owner` on the ACR.
- **D)** Enable `acr --admin-enabled true` permanently—`AcrPull` RBAC does not work on Private Link ACRs.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** On AKS, **`kubelet`** pulls container images onto worker nodes, so the cluster's **`kubeletidentity`** (not the control-plane cluster identity!) must hold the **`AcrPull`** RBAC role on the ACR! (`az aks update --attach-acr` grants `AcrPull` to `kubeletidentity`; manual `Contributor` roles often accidentally target the control plane identity or wrong pool!).  
- **Why others fail:** **A** targets the wrong identity & wrong role. **C** Pods don't pull images directly via ACR RBAC—containerd/kubelet does. **D** Admin user (`--admin-enabled`) uses shared static passwords and is discouraged in production (`AcrPull` works cleanly with Private Link ACR).
</details>

---

### Q22: You configure **Azure Active Directory (Microsoft Entra) Workload Identity** for a Pod running in namespace `billing` with Kubernetes ServiceAccount `invoice-sa` so it can read secrets from Key Vault. The Pod starts, gets a projected OIDC token, yet fails to obtain an Entra access token with `AADSTS700213: No matching federated identity record found for presented assertion subject 'system:serviceaccount:billing:invoice-sa'`. What is missing or misconfigured?
- **A)** Key Vault Access Policy lacks `List` permission for Kubernetes `kubelet`.
- **B)** The **Federated Identity Credential** on the User-Assigned Managed Identity either has the wrong `subject` (`system:serviceaccount:<ns>:<sa>`), wrong `issuer` (AKS OIDC issuer URL), or missing Pod label `azure.workload.identity/use: "true"` / SA annotation `azure.workload.identity/client-id`.
- **C)** Workload Identity only works on Windows node pools in AKS.
- **D)** You must install the legacy `aad-pod-identity` NMI DaemonSet alongside Workload Identity.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Look closely at the exact Entra ID error `AADSTS700213`! It tells you Entra received an OIDC token whose **`sub`** claim (`system:serviceaccount:billing:invoice-sa`) and **`iss`** claim did NOT match any **Federated Identity Credential** on the target User-Assigned Managed Identity (`client-id` annotated on the ServiceAccount). Check exact spelling of `--issuer`, `--subject` (`system:serviceaccount:billing:invoice-sa`), and `--audience api://AzureADTokenExchange`!  
- **Why others fail:** **A** wouldn't trigger `AADSTS700213` (token exchange happens *before* calling Key Vault!). **C & D** are false (`aad-pod-identity` is deprecated and conflicts with Workload Identity).
</details>

---

### Q23: An Azure VM in `East US` (`Zone 1`) uses a `Standard SSD` Managed Disk encrypted with Platform-Managed Keys (`SSE+PMK`). Your architect mandates **zone-redundant compute/storage failover** AND switching encryption to a **Customer-Managed Key (CMK)** stored in Azure Key Vault. Which constraint catches teams by surprise when configuring Disk Encryption Sets (`DES`) for CMK?
- **A)** The Key Vault holding the CMK MUST have **Soft Delete AND Purge Protection enabled**, live in the **same Azure Region and Subscription** as the Disk Encryption Set, and grant the DES's Managed Identity `Key Vault Crypto Service Encryption User` (or `Get/Wrap/Unwrap Key`).
- **B)** CMK requires migrating disks to Unmanaged Page Blobs inside a General-Purpose v1 Storage Account.
- **C)** Enabling CMK via Disk Encryption Set automatically converts an `LRS` disk to `ZRS`.
- **D)** Azure Key Vault `Standard` SKU cannot wrap RSA 2048 keys for Disk Encryption Sets; `Premium` HSM is strictly required.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: A**
**Explanation:** Azure Disk Encryption Sets (`DES`) enforce strict guardrails: (1) Key Vault must have **Soft Delete + Purge Protection** enabled (to stop accidental permanent data bricking!); (2) Key Vault and DES must be in the **same Region and Subscription**; (3) the DES's System-Assigned Managed Identity needs RBAC **`Key Vault Crypto Service Encryption User`** (or Get/WrapKey/UnwrapKey access policy) on the Key Vault!  
- **Why others fail:** **B** Unmanaged disks are deprecated and incompatible with DES. **C** Disk replication (`LRS` vs `ZRS`) is an independent SKU choice. **D** `Standard` Key Vault supports software-protected RSA keys for DES (`Premium` adds HSM-backed keys).
</details>

---

### Q24: An Azure Site-to-Site IPsec VPN connecting `vnet-hub` to on-premises drops traffic every 8 hours (`28,800 seconds`) and takes 2 minutes to recover, causing database replication timeouts. Meanwhile, a team asks whether Azure **ExpressRoute** traffic is encrypted with IPsec over the Microsoft Enterprise Edge (`MSEE`) by default. Which statement is 100% accurate?
- **A)** ExpressRoute encrypts all traffic end-to-end with IPsec at Layer 3 by default; Site-to-Site VPN drops indicate IKEv1/IKEv2 **SA lifetime mismatch** between Azure VPN Gateway and the on-prem firewall.
- **B)** ExpressRoute is a **private Layer 3 MPLS/dedicated circuit that is NOT encrypted by default** (requires **MACsec** on ExpressRoute Direct or IPsec over ExpressRoute for encryption); Site-to-Site drops at exact `28,800s` indicate a **Phase 2 IPSec SA lifetime / PFS mismatch** causing failed rekeying until traffic triggers fresh negotiation.
- **C)** ExpressRoute travels over the public internet using TLS 1.3; Site-to-Site VPN drops happen when BGP timers expire at 8 hours.
- **D)** You cannot enable Active-Active mode on Azure VPN Gateways using BGP.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Two classic high-yield `AZ-104` / `AZ-305` networking truths:  
1. **Exact periodic VPN drops** (e.g., every 3,600s or 28,800s) point directly to **IKE Phase 1/2 Security Association (SA) lifetime / Perfect Forward Secrecy (PFS) or DPD** mismatches during rekeying—set custom IPsec/IKE policies on the Azure connection matching the on-prem device (`az network vpn-connection ipsec-policy add`).  
2. **ExpressRoute is private, NOT encrypted by default!** To encrypt over ExpressRoute, configure **MACsec** (for ExpressRoute Direct at Layer 2) or run an **IPsec VPN tunnel over ExpressRoute** private peering!  
- **Why others fail:** **A, C, D** invert ExpressRoute encryption or BGP active-active capabilities.
</details>

---

### Q25: Your team wants to expose an internal legacy gRPC/TCP service (port `50051`) AND an HTTPS REST API (`api.contoso.com/v1/*`) hosted in private subnets. They must evaluate **Azure Load Balancer (L4)** vs **Azure Application Gateway (L7)** vs **Azure Front Door (Global L7)**. Which requirement forces you to use **Azure Load Balancer** rather than Application Gateway for the gRPC/raw TCP workload?
- **A)** Application Gateway supports only SSL passthrough and cannot terminate TLS.
- **B)** Application Gateway is strictly an **HTTP/HTTPS/WebSocket Layer-7 proxy** (`80`/`443` style web protocols, though gRPC-over-HTTP/2 works only over HTTP/HTTPS listeners with specific config)—for arbitrary non-HTTP raw **TCP/UDP ports** (`50051` non-HTTP, SMB, LDAP, custom UDP), you **must** use **Azure Load Balancer (Layer 4)**.
- **C)** Application Gateway does not support WAF rules or path-based routing.
- **D)** Azure Front Door operates at Layer 4 and supports raw UDP streaming.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Knowing Layer-4 vs Layer-7 proxy boundaries is heavily tested (`AZ-104`/`AZ-305`):  
- **Azure Load Balancer (L4)**: routes arbitrary **TCP/UDP** packets across ports without inspecting HTTP headers (supports HA Ports, Floating IP / Direct Server Return, ultra-low latency).  
- **Application Gateway (L7)**: regional HTTP/HTTPS reverse proxy with WAF, cookie affinity, URL path/host routing, TLS termination—cannot proxy arbitrary raw TCP/UDP protocols.  
- **Azure Front Door (Global L7)**: global anycast HTTP/HTTPS/CDN + WAF—not raw L4 UDP/TCP.
</details>

---

### Q26: You manage an Azure Virtual Machine `vm-db-01` using an Availability Zone (`Zone 1`). Traffic spikes unexpectedly, and you need to **move `vm-db-01` into an Availability Set** (or switch it to `Zone 2`) to align with a legacy disaster recovery runbook. What is the real Azure platform behavior?
- **A)** Run `az vm update --zone 2` while the VM is running; live migration moves it across Availability Zones with zero downtime.
- **B)** Availability Zones and Availability Sets are **immutable deployment-time properties**—you cannot move an existing VM between Zones or into an Availability Set in-place; you must snapshot/capture the disk and **redeploy a new VM** into the target Zone/Availability Set.
- **C)** Stop-Deallocate the VM, edit the `availabilitySet` property directly in ARM JSON, and start the VM.
- **D)** Availability Sets provide a `99.99%` SLA with 2 VMs, higher than `99.95%` for Availability Zones.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** In Azure (`AZ-104`), both **Availability Set membership** and **Availability Zone placement** are set strictly at VM **creation time**! You cannot update an existing VM's zone or add it to an Availability Set after creation (even while deallocated!). You must delete the VM (keeping the Managed Disks/NIC, taking care with disk zone!) and recreate it in the desired Zone/Availability Set (and notice **D** is also backwards: Availability Sets = `99.95%` SLA; 2+ VMs across Availability Zones = **`99.99%`** SLA!).
</details>

---

### Q27: An Azure Monitor Alert Rule tracks a critical Web App using **Log Analytics (KQL)**. After changing an alert's evaluation logic to suppress noise during deployments, engineers notice the alert stops firing completely during a real outage! Inspecting the **Action Group**, everything looks normal, and the KQL query returns `150` `5xx` rows when run manually. What silent configuration mistake breaks KQL Log Search Alerts?
- **A)** Using `summarize count() by bin(TimeGenerated, 5m)` inside the query while configuring **`Measure: Table rows`** with `Operator: Greater than 10` when only **1–2 aggregated summary rows** are emitted per 5-minute window!
- **B)** Writing KQL in uppercase instead of camelCase.
- **C)** Assigning `Monitoring Reader` to the Managed Identity instead of `Log Analytics Contributor`.
- **D)** Using `workspace()` instead of `AppRequests` inside Log Analytics.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: A**
**Explanation:** This is one of the sharpest real-world Azure Monitor (`AZ-104`/`AZ-400`) traps! When you add `| summarize FailureCount = count() by ...` in KQL, the query returns **1 row** (`FailureCount = 150`), NOT 150 rows! If the alert rule is set to **`Measure: Table rows > 10`**, `1 > 10` evaluates to **FALSE** and the alert NEVER fires! You must either set **`Measure: FailureCount` (`Aggregation type: Total/Maximum`)** OR omit `summarize` when counting table rows!
</details>

---

### Q28: Your team builds a shared **Bicep** Infrastructure-as-Code module to deploy a Resource Group AND a Storage Account inside that new Resource Group in a **single `az deployment` command**. When running `az deployment group create`, Bicep compilation fails with `Cannot deploy a Microsoft.Resources/resourceGroups resource at a resource group scope`. Why, and what fixes it?
- **A)** Bicep cannot create Resource Groups; you must wrap Bicep inside a bash loop using `az group create`.
- **B)** Setting **`targetScope = 'subscription'`** in the root `.bicep` file, creating the `resourceGroup` at subscription scope, deploying the Storage Account via a nested **`module`** with **`scope: rg`**, and executing **`az deployment sub create`**.
- **C)** Changing `apiVersion` of `Microsoft.Resources/resourceGroups` to `2024-01-01`.
- **D)** Adding `dependsOn: [resourceGroup()]` on the Storage Account inside a resourceGroup-scoped template.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Default Bicep `targetScope` is `'resourceGroup'`. A Resource Group resource (`Microsoft.Resources/resourceGroups`) can only be created at **`targetScope = 'subscription'`** (`az deployment sub create`). Once created at subscription scope, child resources inside that RG are deployed cleanly by invoking a **Bicep `module`** with `scope: myRg`!  
- **Why others fail:** **A** forgets subscription-scoped Bicep; **C & D** still fail validation when deployed at resource group scope (`az deployment group create`).
</details>

---

### Q29: In an Azure DevOps pipeline (`AZ-400`), you have a `main.bicep` rollout scheduled to run nightly. Before applying any changes, your security team wants the pipeline to **fail immediately if the deployment would accidentally delete or modify a stateful database resource** during drift detection. Which command accurately previews ARM property changes without mutating Azure resources?
- **A)** `az deployment group validate --template-file main.bicep`
- **B)** `az deployment group what-if --template-file main.bicep --result-format FullResourcePayloads`
- **C)** `az resource lock check --template main.bicep`
- **D)** `bicep build --dry-run main.bicep`

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** **`what-if`** compares the compiled ARM template's desired state against the **live Azure control plane state** and predicts **`Create`**, **`Modify`**, **`Delete`**, **`Ignore`**, or **`NoChange`** per resource property (like `terraform plan`)!  
- **Why others fail:** **A** `validate` ONLY checks template JSON syntax, parameter types, and basic ARM quota/naming—it does **NOT** calculate diff/deletes against existing infrastructure! **C & D** are non-existent flags/commands.
</details>

---

### Q30: A global team enforces **Azure AD (Microsoft Entra) Privileged Identity Management (PIM)** for the `Owner` role on production subscriptions (`Eligible` assignment, 4-hour max activation, MFA + justification required). A junior engineer activates `Owner` at `10:00 AM` and creates a **permanent User-Assigned RBAC assignment (`Owner`)** for a personal backup account without using PIM. Which governance control detects and blocks/remediates this privilege escalation backdoor?
- **A)** Azure Advisor Cost Recommendations.
- **B)** **Microsoft Entra ID Access Reviews** (periodic review/auto-removal of active RBAC assignments) combined with **Azure Activity Log / Defender for Cloud Alerts on `Microsoft.Authorization/roleAssignments/write`** and RBAC condition constraints (`ABAC`) limiting which roles an admin can assign.
- **C)** Setting `AllowPermanentEligibleAssignment = true` in PIM.
- **D)** Placing a `CanNotDelete` lock on the Subscription.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** PIM protects **activation of an eligible assignment**, NOT what an active `Owner` does while `Owner` is active—an active `Owner` can assign permanent `Owner` to another identity (`roleAssignments/write`)! Mitigate by: (1) replacing unconstrained `Owner` with **`User Access Administrator` + ABAC Role Assignment Conditions** (restricting which roles/principals can be assigned), (2) running scheduled **Entra Access Reviews**, and (3) alerting on `Microsoft.Authorization/roleAssignments/write` in Activity Logs / Sentinel!  
- **Why others fail:** **A** handles FinOps; **C** makes permanent assignments easier (opposite of security); **D** Resource Locks don't stop adding new `roleAssignments` unless `ReadOnly` locks break everything else.
</details>

---

### Q31: An enterprise wants to enforce **zero downtime deployments** on Azure App Service (`app-web-prod`, `P1v3`) where database schema migrations run safely before public traffic switches, and users experiencing cached issues can roll back in `<5 seconds`. Which App Service Deployment Slot sequence avoids cold-start HTTP `500` errors during Swap?
- **A)** Deploy code directly to the `production` slot while `Always On` is disabled.
- **B)** Deploy to `staging` slot -> slot executes warm-up (`applicationInitialization` / `WEBSITE_SWAP_WARMUP_PING_PATH`) using **Slot-Sticky** staging settings -> **Swap with Preview** (verifying slot-config swap on staging) -> **Complete Swap** (atomic VIP switch; instant swap-back for rollback!).
- **C)** Delete the `production` slot, rename `staging` to `production`, and update CNAME DNS (`TTL = 3600s`).
- **D)** Restart the App Service Plan immediately before swapping slots.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** App Service **Deployment Slots** (`Standard`+ tiers) perform an **atomic virtual IP (`VIP`) routing swap** after running pre-swap warm-up (`WEBSITE_SWAP_WARMUP_PING_PATH` + `WEBSITE_SWAP_WARMUP_PING_STATUSES`)! Using **Swap with Preview** applies production **Slot Settings** (`Deployment slot setting` sticky env vars/DB connection strings) onto the staging worker instance and warms it *before* any live customer traffic shifts—enabling sub-5-second rollback by swapping back!  
- **Why others fail:** **A** drops active requests/cold-starts in prod. **C** DNS TTL `3600s` causes 1-hour inconsistent routing & downtime. **D** restarting kills active worker processes!
</details>

---

### Q32: During an App Service Deployment Slot swap (`staging` -> `production`), you discover that `staging` unexpectedly started writing test records into the **Production Azure SQL Database** RIGHT BEFORE you clicked "Complete Swap" during **Swap with Preview**! Why did that happen?
- **A)** Database connection strings inside `Application Settings` were **NOT marked as `Deployment slot setting` (sticky)**, OR `Swap with Preview` applied Production's sticky settings onto the `staging` slot workers in Phase 1 (exactly as designed!) while running staging health tests against prod!
- **B)** App Service ignores connection strings in Application Settings and reads only from `/etc/hosts`.
- **C)** VIP swaps mirror TCP packets to both databases simultaneously.
- **D)** Deployment slots share a single storage disk (`/home`) AND single process memory space.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: A**
**Explanation:** Two critical slot-swap subtleties (`AZ-104`/`AZ-400`):  
1. By default, App Settings **follow the code** during swap unless checked as **`Deployment slot setting`** (sticky to the slot)!  
2. When **Swap with Preview** (Phase 1) runs, Azure applies **Production's sticky settings** onto the **`staging` slot** and restarts the staging worker so you can test the new code running *against production config* before completing Phase 2 (`VIP swap`). Never run destructive seed/test scripts after Phase 1 of Swap with Preview!  
- **Why others fail:** **B, C, D** misunderstand slot isolation (`/home` is isolated per slot unless explicitly shared; apps don't mirror TCP packets).
</details>

---

### Q33: A DevOps engineer writes an **Azure Container Registry (`ACR`)** build & push workflow (`AZ-400`) inside GitHub Actions / Azure Pipelines. Security mandates: (1) container images must have **zero OS/library Critical CVEs**, (2) images must be **cryptographically signed** before AKS deployment, and (3) AKS must **block deployment of any unsigned or non-compliant image** even if someone runs `kubectl apply` manually with `:latest`. Which stack fulfills all 3 controls cleanly?
- **A)** Disable Docker layer caching and tag every image `:prod`.
- **B)** Scan images with **Trivy / Microsoft Defender for Containers** in CI -> sign images with **Notation / Cosign** pushing signatures to ACR (OCI artifacts) -> enforce **Azure Policy for AKS / Ratify + Gatekeeper** admission control rejecting unsigned/vulnerable images or `:latest` tags!
- **C)** Enable ACR `Anonymous Pull` and rely on `ImagePullPolicy: Always`.
- **D)** Store image digests inside a Kubernetes `ConfigMap` manually edited by developers.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Full **DevSecOps supply-chain integrity (`AZ-400`)** requires both **pipeline gates** AND **runtime admission control** (because `kubectl apply` can bypass CI!). **CI CVE Scanning** (`Trivy`/`Defender`) prevents known CVEs from entering ACR, **Notation/Cosign** signs immutable image digests (`@sha256:...`), and **Ratify + OPA Gatekeeper / Azure Policy for AKS** verifies cryptographic signatures and blocks mutable `:latest` tags at Kubernetes admission time!  
- **Why others fail:** **A, C, D** provide no cryptographic provenance or cluster admission enforcement.
</details>

---

### Q34: Your enterprise uses **Azure Virtual Desktop / Bastion** to eliminate public IPs on all VMs (`nsg-deny-internet`). You deploy **Azure Bastion (`Basic` SKU)** into `AzureBastionSubnet` (`/26`) in `vnet-hub`. A security auditor asks to connect over **native SSH (`az network bastion ssh`)** directly from a developer's local terminal/VS Code AND connect across VNet peering to spoke VMs. Which SKU requirement blocks BOTH requests on `Basic`?
- **A)** `Basic` SKU supports native CLI SSH, but requires a `/29` subnet.
- **B)** Native client SSH/RDP tunneling (`az network bastion ssh`/`tunnel`) and shareable links require **`Standard` or `Premium` SKU** (`Basic` supports browser-only HTML5 portal sessions; `Developer` SKU doesn't support custom VNet peering topologies).
- **C)** Azure Bastion cannot cross VNet peering on *any* SKU—you must deploy Bastion in every Spoke VNet.
- **D)** Azure Bastion requires attaching a Public IP to every target Linux VM's NIC.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Knowing **Azure Bastion SKU capabilities** is a classic `AZ-104`/`AZ-305` differentiator:  
- **`Basic` SKU**: browser-based HTML5 portal only (`443`), no native CLI client (`az network bastion ssh`/`rdp`), no custom inbound port, no IP-based connect, fixed 2 instances. (Note: `Basic` *can* connect across peered VNets, though **`Standard`+ is required for native CLI `ssh`/tunneling**, custom ports, scaling instances, and IP-based connections!).  
- **`AzureBastionSubnet` minimum size**: `/26` (`64` addresses).  
- **Why others fail:** **A** subnet minimum is `/26`, not `/29`, and `Basic` lacks native CLI client support! **C** Bastion connects across peered VNets cleanly without deploying Bastion in every spoke! **D** Bastion specifically removes the need for VM Public IPs!
</details>

---

### Q35: A VM inside `vnet-app` runs an application storing temporary scratch files on the local **D: / `/dev/sdb` Temporary Storage disk** (`Standard_D4s_v3`). After an unexpected Azure host maintenance reboot (or VM Resize / Stop-Deallocate), the service crashes on boot complaining `/mnt/scratch` is empty and missing files! Why?
- **A)** Managed OS disks automatically wipe `/mnt` on every reboot for security.
- **B)** The temporary disk on `Dv3`/`Ev3` VMs is **ephemeral storage** hosted on the physical hypervisor node—when the VM deallocates, resizes, or moves hosts during maintenance, **all data on the temporary disk is permanently lost**! Store persistent data on Managed Data Disks (and note `Dv4`/`Dv5` non-`d` SKUs like `Standard_D4s_v5` lack a local temp disk altogether!).
- **C)** You forgot to run `az vm disk encrypt` on the temp drive.
- **D)** Azure Backup excludes `/mnt` unless `Storage Blob Data Owner` is granted.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Local temp disks (`/dev/sdb`, mounted at `/mnt` on Linux or `D:` on Windows) are **non-persistent hypervisor-local SSDs**. Only use them for swap/pagefiles or disposable caches! Any critical app data MUST live on a **Managed Data Disk** (backed by persistent Azure Storage). Also note for modern SKU selection (`AZ-104`/`AZ-305`): `Standard_D4s_v5` has **no** local temp disk, whereas `Standard_D4ds_v5` (`d` = disk) includes a local NVMe temp disk!
</details>

---

### Q36: An **Azure Recovery Services Vault** backs up 20 production VMs (`Standard` policy, 30-day retention). An attacker compromises a VM admin's account and executes **Delete Backup Data** inside the Recovery Services Vault, trying to sabotage backups before deploying ransomware. Why do modern Azure Backup vaults still preserve the recovery points for 14+ days?
- **A)** Azure Backup copies VM VHDs automatically onto cold tape in a Microsoft vault outside the subscription.
- **B)** **Soft Delete (Always-On / Enhanced)** retains deleted backup items for **14 days** free of charge (`undelete` restores them), and enabling **Multi-User Authorization (`MUA` via Resource Guard)** forces a second independent approval before destructive vault operations can succeed!
- **C)** `CanNotDelete` Resource Locks block `az backup item delete` calls automatically.
- **D)** Azure Backup stores snapshots exclusively inside `/var/lib/waagent` on the guest OS.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Azure Backup **Soft Delete** (enabled by default and irreversible when set to Always-On) preserves deleted backup data for **14 additional days** even after deletion, blocking ransomware wipe attempts! Pairing it with **Multi-User Authorization (MUA)** via an Azure **Resource Guard** in a separate security-admin subscription prevents a single compromised `Owner` from disabling soft delete or reducing retention!  
- **Why others fail:** **A** tapes aren't how Azure Backup works. **C** Vault-level `CanNotDelete` protects the *vault resource* from ARM deletion, NOT inner backup item deletion APIs without Soft Delete/MUA. **D** Backup snapshots live in Microsoft-managed vault storage, outside the VM.
</details>

---

### Q37: You configure an **Azure Traffic Manager** profile vs **Azure Front Door** vs **Azure Application Gateway** for a global SaaS app. Requirements: (1) Global routing in `<50 ms` across Europe, US, and APAC with SSL termination at the edge, (2) instant HTTP health failover in **seconds** (independent of client DNS resolver caching), and (3) Edge WAF protection. Which service is the ONLY one meeting all 3 requirements?
- **A)** Azure Traffic Manager with `Priority` routing and TTL set to `30s`.
- **B)** **Azure Front Door (Standard/Premium)** — Global Anycast L7 HTTP reverse proxy with edge TLS termination, built-in WAF, and sub-second health-probe failover independent of DNS TTLs.
- **C)** Azure Load Balancer Standard with Cross-Region Gateway Tier.
- **D)** Azure Application Gateway v2 deployed in `East US` only.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** **Traffic Manager is strictly DNS-based**—it sits outside the data path, cannot terminate TLS, cannot inspect HTTP headers/WAF, and **suffers from ISP/client DNS caching** ignoring short TTLs during failover! **Azure Front Door** operates globally on Microsoft's Anycast HTTP edge (split-TCP edge TLS termination + WAF + instant backend draining in seconds without waiting for DNS TTL expiration!).  
- **Why others fail:** **A** fails TLS termination, WAF, and DNS-cache-independent failover. **C** Cross-region LB is L4 TCP/UDP only (no L7 HTTP/WAF/TLS). **D** Application Gateway is single-region, not global edge Anycast.
</details>

---

### Q38: An organization runs CI/CD pipelines across 40 microservices in Azure DevOps. Build minutes are slow because every pipeline re-compiles massive Go/Node dependencies from scratch on Microsoft-hosted agents, AND secrets like signing keys must never leave Key Vault unless explicitly audited per stage. What pipeline optimizations cleanly address performance AND secret security?
- **A)** Switch all repos into a single 15 GB monorepo with `shallowFetch: false` and print `$(KeyVaultSecret)` to verify builds.
- **B)** Use the **`Cache@2`** task (keyed by lockfile hash like `package-lock.json` / `go.sum`) for dependencies, use `fetchDepth: 1` for shallow clones, and link an **Azure Key Vault-backed Variable Group** (or `AzureKeyVault@2` task with least-privilege RBAC) where secrets are masked automatically and restricted by **Pipeline Permissions**!
- **C)** Hardcode secrets in `azure-pipelines.yml` with `isSecret: true`.
- **D)** Disable TLS certificate validation in `npm`/`go` to accelerate downloads.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** In `AZ-400`, pipeline optimization + secret hygiene rely on: (1) **`Cache@2`** keyed on lockfile checksums (`$(Agent.OS) | package-lock.json`) to avoid re-downloading/compiling deps; (2) **`fetchDepth: 1`** (shallow clone) when full git log isn't needed; (3) **Key Vault integration** (with RBAC `Key Vault Secrets User` scoped to the pipeline's Workload Identity + environment-level Pipeline Permissions) ensuring secrets stay out of YAML and auto-mask in logs!  
- **Why others fail:** **A** slows clones (`shallowFetch: false` pulls entire history) and printing secrets violates security (even masked, echoed tricks risk exposure). **C & D** are critical security anti-patterns.
</details>

---

### Q39: A deployment team configures **Continuous Deployment** using **Blue-Green** vs **Canary** vs **Rolling** releases for a stateful API backed by Azure SQL Database (`v1` schema -> `v2` schema drops column `legacy_zip`). During a **Rolling** or **Canary** deployment where `v1` and `v2` pods serve live traffic simultaneously, dropping `legacy_zip` crashes all `v1` pods immediately! What engineering pattern prevents this?
- **A)** Decrease Kubernetes `maxUnavailable` to `0` and force `ImagePullPolicy: Always`.
- **B)** Apply the **Expand-and-Contract (Parallel Change)** database pattern: (1) Deploy DB migration adding the new column & dual-writing (`expand`), (2) Roll out `v2` application reading/writing new column, (3) Only after `v1` is 100% drained and retired, drop `legacy_zip` (`contract`) in a separate pipeline!
- **C)** Run `az sql db restore` after deploying `v2` pods.
- **D)** Switch from Rolling Update to Recreate (`maxUnavailable: 100%`) while keeping live users connected.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Progressive delivery (`Canary`, `Blue-Green`, `Rolling`) ALWAYS means old (`v1`) and new (`v2`) code run concurrently (or must safely support instant rollback to `v1`)! Any breaking database schema drop breaks `v1` and makes rollback impossible! **Expand-and-Contract** keeps backward compatibility across adjacent releases until `v1` is completely retired and safe past the rollback window.  
- **Why others fail:** **A** doesn't stop `v1` and `v2` from running side-by-side. **C** destroys newer writes. **D** causes full downtime!
</details>

---

### Q40: An Azure VM running Red Hat / Ubuntu Linux fails to boot after an engineer ran `apt upgrade` or edited `/etc/fstab` incorrectly, leaving SSH (`port 22`) unreachable. You have NO out-of-band physical KVM access. How do you diagnose and fix `/etc/fstab` in Azure (`AZ-104`)?
- **A)** Wait 24 hours for Azure fabric controller to rewrite `/etc/fstab` automatically.
- **B)** Open **Azure Serial Console** (ensure Boot Diagnostics is enabled -> access emergency/GRUB console, fix `/etc/fstab` using UUIDs + `nofail`), OR attach the OS disk as a data disk to a **Rescue VM** using **`az vm repair create`**, fix `/etc/fstab`, and run **`az vm repair restore`**!
- **C)** Run `az vm redeploy`—redeploy resets `/etc/fstab` to Microsoft's marketplace default.
- **D)** Toggle NSG rule `AllowSSH` off and back on to reset the VM network stack.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** In Azure (`AZ-104`), VM boot recovery uses two official tools:  
1. **Azure Serial Console** (requires **Boot Diagnostics** enabled on a storage account/managed storage) gives direct interactive console access (`COM1`) to drop into single-user/emergency shell or select an earlier GRUB kernel!  
2. **`az vm repair create` / `az vm repair restore`**: automates snapshotting the broken OS disk, creating a temporary **Repair/Rescue VM**, attaching the broken OS disk as a data disk so you can edit `/etc/fstab` safely, and swapping the fixed OS disk back!  
- **Why others fail:** **A** never modifies guest OS config. **C** `redeploy` moves the VM to a new physical host (preserving the exact same broken OS disk!). **D** NSGs have no effect on a VM stuck in kernel/fstab boot failure.
</details>

---

### Q41: You deploy an internal **Azure Container Apps (`ACA`)** microservice environment inside a custom VNet (`10.60.0.0/16`). You need **event-driven autoscaling down to `0` replicas** when idle and bursting rapidly to `50` replicas whenever an **Azure Service Bus Queue** depth exceeds `100` messages—without paying for idle VM nodes. Which scaling mechanism powers this natively inside Container Apps?
- **A)** Horizontal Pod Autoscaler (`HPA`) scaling strictly on Linux `/proc/stat` CPU utilization.
- **B)** **KEDA (Kubernetes Event-Driven Autoscaling)** built natively into Azure Container Apps (`--scale-rule-type azure-servicebus`), supporting true scale-to-zero and queue-depth triggers!
- **C)** Azure VMSS Predictive Autoscale polling every 60 minutes.
- **D)** Manually calling `az containerapp update --min-replicas 50` from an Azure Function.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** **Azure Container Apps** natively embeds **KEDA** (`Kubernetes Event-Driven Autoscaling`), Envoy (Dapr/traffic splitting), and serverless scale-to-zero! Standard Kubernetes `HPA` cannot natively scale a Deployment down to `0` (`minReplicas >= 1` for CPU/Memory metrics), whereas KEDA activates `0 -> 1 -> N` replicas directly from Service Bus queue lengths, Kafka lag, or Event Hubs!
</details>

---

### Q42: A compliance policy flags an **Azure SQL Database** where developers log in using a shared SQL admin username (`sqladmin`) + password stored in pipeline variables. Security mandates **zero SQL passwords**, **Entra ID group-based database authentication**, AND ensuring developers connecting from Azure App Service authenticate without managing ANY password or secret rotation. Which 3 steps achieve this cleanly?
- **A)** Set Entra Admin on the Azure SQL Logical Server -> enable **`--enable-azuread-only-authentication true`** -> grant the App Service's **Managed Identity** `CREATE USER [<app-name>] FROM EXTERNAL PROVIDER` + least-privilege SQL DB roles (`db_datareader`/`db_datawriter`).
- **B)** Rotate the `sqladmin` password hourly via Azure Automation Runbook and store it in public Blob Storage.
- **C)** Disable TLS on Azure SQL and rely solely on VNet Firewall rules.
- **D)** Assign the App Service `Owner` on the Azure SQL Logical Server via Azure RBAC—`Owner` automatically grants `SELECT/INSERT` inside every SQL table.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: A**
**Explanation:** Enabling **Microsoft Entra-only authentication (`--enable-azuread-only-authentication`)** completely disables local SQL username/password logins (`sqladmin`)! Then creating a contained database user (`CREATE USER [app-web-prod] FROM EXTERNAL PROVIDER`) grants the App Service **Managed Identity** passwordless, token-based access to SQL tables!  
- **Why others fail:** **B & C** are insecure workarounds. **D** is a HUGE `AZ-104`/`AZ-305` exam trap: **Azure ARM RBAC (`Owner`/`Contributor`) grants control-plane server management—it does NOT grant SQL data-plane table read/write (`SELECT/INSERT`) permissions inside the database**! (Unless an Entra identity is configured as the SQL Entra Admin or created as a contained DB user!)
</details>

---

### Q43: An organization wants to mirror **production architecture compliance** across 12 Azure Subscriptions reliably (`AZ-305` / `AZ-400`): every new subscription created for a product team must automatically receive standard **Management Group placement**, **RBAC groups**, **Azure Policies**, **Log Analytics Workspace**, and a compliant **Hub-Peered Spoke VNet** without manual portal clicks. What Microsoft-recommended architecture solves this at enterprise scale?
- **A)** Email a PDF runbook to each team asking them to create VNets manually via the Azure Portal.
- **B)** **Azure Landing Zones (ALZ) + Subscription Vending** automated with **Terraform / Bicep (`Deployment Stacks`)** triggered via CI/CD, grouping subscriptions under **Management Groups** (`Platform` vs `Landing Zones` -> `Corp` / `Online`) with inherited Azure Policies.
- **C)** Create 1 single giant Resource Group inside 1 single Subscription for all 12 product teams.
- **D)** Deploy Azure Blueprints v1 Portal wizard manually per team (ignoring deprecation & IaC versioning).

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** **Azure Landing Zones + IaC Subscription Vending** (`Terraform` / `Bicep` / `Deployment Stacks` under **Management Groups**) is Microsoft's enterprise Cloud Adoption Framework (`CAF`) standard (`AZ-305`/`AZ-400`). Placing subscriptions into `Corp` vs `Online` Management Groups inherits consistent Azure Policies, DDoS/Logging diagnostics, and spoke VNet peering automatically upon provisioning!  
- **Why others fail:** **A** is manual & error-prone. **C** hits subscription/RG quotas, mixes blast radius & billing, and fails RBAC isolation. **D** Classic Azure Blueprints are deprecated in favor of **Template Specs + Deployment Stacks + Bicep/Terraform**.
</details>

---

### Q44: You inspect an Azure Pipeline (`AZ-400`) that uses **GitVersion / Semantic Versioning** and **Multi-Stage Containers** deployed via **Argo CD / Flux v2 (GitOps)** onto AKS. An incident requires rolling back production from `v2.4.1` (`broken`) to `v2.4.0` (`healthy`). An engineer runs `kubectl rollout undo deployment/api-prod` directly in the cluster, and 3 minutes later **the cluster breaks AGAIN back to `v2.4.1`**! Why?
- **A)** Kubernetes `rollout undo` only reverts ConfigMaps, not container image tags.
- **B)** **GitOps Continuous Reconciliation** (`Flux`/`Argo CD` with `selfHeal: true` / automated sync) detected live cluster drift vs the Git manifests repository still pinned to `v2.4.1`, and automatically re-applied `v2.4.1`! Always **revert the Git manifest commit (`git revert`)** to perform a durable GitOps rollback.
- **C)** AKS kubelet caches only the newest container digest and deletes `v2.4.0` after 60 seconds.
- **D)** `deployment/api-prod` ignores `kubectl` commands whenever HPA is enabled.

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Under **GitOps** (tested in `AZ-400` & AKS GitOps Extension), **Git is the single source of truth**. When an engineer applies imperative changes via `kubectl rollout undo`, the GitOps controller (`Flux v2` / `Argo CD`) detects drift against the desired state in Git and **reconciles the cluster right back to `v2.4.1`**! The only permanent rollback is reverting/updating the image tag in the Git config repository (`git revert`), which reconciles cleanly and leaves an audit trail!
</details>

---

### Q45: A solutions architect compares **Azure Event Hubs** vs **Azure Service Bus** vs **Azure Event Grid** (`AZ-900` / `AZ-305`) for three distinct enterprise workloads: (1) High-throughput IoT telemetry stream (`2 million events/sec` needing replayable time-window consumer offsets like Kafka), (2) Financial order processing needing strict FIFO sessions, dead-letter queues (`DLQ`), and duplicate detection, and (3) Reactive serverless trigger firing an Azure Function immediately whenever a new blob lands in Storage. Match the services in order `(1, 2, 3)`.
- **A)** `(1) Azure Service Bus, (2) Azure Event Grid, (3) Azure Event Hubs`
- **B)** `(1) Azure Event Hubs, (2) Azure Service Bus, (3) Azure Event Grid`
- **C)** `(1) Azure Event Grid, (2) Azure Queue Storage, (3) Azure Service Bus`
- **D)** `(1) Azure Event Hubs, (2) Azure Event Grid, (3) Azure Relay`

<details>
<summary>View Answer & Explanation</summary>

**Correct Answer: B**
**Explanation:** Knowing the **three Azure messaging/eventing pillars** cleanly separates `AZ-900`/`AZ-305` candidates:  
1. **Azure Event Hubs** = Big-data **event streaming** (partitioned append-only log, Kafka-compatible endpoint, millions of events/sec, consumer-group **offset replay**, Capture to Blob/ADLS).  
2. **Azure Service Bus** = Enterprise **message broker** (financial/transactional commands, **FIFO Sessions**, **Dead-Letter Queues**, scheduled delivery, duplicate detection, transactions).  
3. **Azure Event Grid** = Reactive **pub/sub discrete event routing** (push model reacting to control/data plane state changes like `Microsoft.Storage.BlobCreated` with serverless filtering).  
- **Why others fail:** Reordering them misapplies push vs pull-offset streaming vs transactional FIFO messaging.
</details>
