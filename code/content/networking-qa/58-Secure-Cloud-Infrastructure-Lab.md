# Chapter 58 — Secure Cloud Infrastructure Lab

---

## ⚡ Chapter 58: Core Questions & Answers

### Q1. How do you design and create an Azure Virtual Network (VNet)?

**Difficulty:** Intermediate | **Answer:** An **Azure Virtual Network (VNet)** provides the private L3 isolation boundary for cloud resources. Designing one cleanly requires allocating a **non-overlapping RFC 1918 CIDR block** (e.g., `10.10.0.0/16`) so future VNet Peering, Site-to-Site VPNs, or ExpressRoute links never collide with on-premises or other cloud networks.

- **CIDR Planning Blueprint (`10.10.0.0/16` — 65,536 IPs):**
  ```text
  VNet: vnet-prod-eastus (10.10.0.0/16)
  ├── 10.10.0.0/26   -> AzureBastionSubnet   (64 IPs, required name & >= /26)
  ├── 10.10.1.0/24   -> snet-public-web      (256 IPs: Load Balancers / App Gateway)
  ├── 10.10.2.0/24   -> snet-private-app     (256 IPs: Application VMs / Containers)
  └── 10.10.3.0/24   -> snet-private-data    (256 IPs: Databases / Private Endpoints)
  ```
  > Note: Azure reserves **5 IP addresses** in every subnet (`.0` network, `.1` default gateway, `.2` & `.3` Azure DNS, and broadcast `.255`).

- **Create Resource Group & VNet via Azure CLI:**
  ```bash
  az group create --name rg-prod-net --location eastus

  az network vnet create \
    --resource-group rg-prod-net \
    --name vnet-prod-eastus \
    --address-prefixes 10.10.0.0/16 \
    --location eastus
  ```

- **Verification:**
  ```bash
  az network vnet show \
    --resource-group rg-prod-net \
    --name vnet-prod-eastus \
    --query "{Name:name, AddressSpace:addressSpace.addressPrefixes, Location:location}" -o table
  ```

---

### Q2. How do you segment and configure Azure subnets (public, private, bastion)?

**Difficulty:** Intermediate | **Answer:** **Subnet segmentation** separates workloads by trust level and routing requirements. Public-facing edge components live in a public subnet, application/database tiers live in **private subnets** with outbound internet routed through a **NAT Gateway** (or disabled entirely), and management ingress uses a dedicated `AzureBastionSubnet`.

- **Step 1 — Create Segmented Subnets:**
  ```bash
  # 1. Bastion Subnet (exact name required by Azure)
  az network vnet subnet create \
    --resource-group rg-prod-net --vnet-name vnet-prod-eastus \
    --name AzureBastionSubnet --address-prefixes 10.10.0.0/26

  # 2. Public DMZ Subnet
  az network vnet subnet create \
    --resource-group rg-prod-net --vnet-name vnet-prod-eastus \
    --name snet-public-web --address-prefixes 10.10.1.0/24

  # 3. Private App Subnet (disable default outbound access for strict egress control)
  az network vnet subnet create \
    --resource-group rg-prod-net --vnet-name vnet-prod-eastus \
    --name snet-private-app --address-prefixes 10.10.2.0/24 \
    --default-outbound false

  # 4. Private Data Subnet (Private Endpoints & DBs)
  az network vnet subnet create \
    --resource-group rg-prod-net --vnet-name vnet-prod-eastus \
    --name snet-private-data --address-prefixes 10.10.3.0/24 \
    --default-outbound false
  ```

- **Step 2 — Attach a NAT Gateway to Private Subnets for Controlled Egress:**
  ```bash
  az network public-ip create -g rg-prod-net -n pip-nat-prod --sku Standard --allocation-method Static
  az network nat gateway create -g rg-prod-net -n natgw-prod --public-ip-addresses pip-nat-prod --idle-timeout 10
  az network vnet subnet update -g rg-prod-net --vnet-name vnet-prod-eastus -n snet-private-app --nat-gateway natgw-prod
  ```

- **Verification:**
  ```bash
  az network vnet subnet list -g rg-prod-net --vnet-name vnet-prod-eastus \
    --query "[].{Name:name, Prefix:addressPrefix, DefaultOutbound:defaultOutboundAccess, NatGateway:natGateway.id}" -o table
  ```

---

### Q3. How do you provision hardened Linux VMs inside private subnets?

**Difficulty:** Intermediate | **Answer:** Workload VMs should **never receive a Public IP address**. They are provisioned inside `snet-private-app`, boot with SSH key authentication only, pass `cloud-init` bootstrapping scripts, use **Managed Identities** instead of stored credentials, and store OS disks encrypted with platform- or customer-managed keys.

- **Create Hardened Private Linux VM (`--public-ip-address ""`):**
  ```bash
  az vm create \
    --resource-group rg-prod-net \
    --name vm-app-01 \
    --image Ubuntu2204 \
    --size Standard_B2s \
    --vnet-name vnet-prod-eastus \
    --subnet snet-private-app \
    --public-ip-address "" \
    --nsg "" \
    --admin-username azureops \
    --ssh-key-values ~/.ssh/id_ed25519.pub \
    --assign-identity \
    --security-type TrustedLaunch \
    --enable-secure-boot true \
    --enable-vtpm true \
    --custom-data cloud-init-hardening.yaml
  ```
  Example `cloud-init-hardening.yaml`:
  ```yaml
  #cloud-config
  package_update: true
  package_upgrade: true
  packages:
    - unattended-upgrades
    - fail2ban
    - nginx
  write_files:
    - path: /etc/ssh/sshd_config.d/99-hardening.conf
      permissions: "0644"
      content: |
        PermitRootLogin no
        PasswordAuthentication no
        MaxAuthTries 3
  runcmd:
    - systemctl reload ssh
    - systemctl enable --now fail2ban nginx
  ```

- **Verification:**
  ```bash
  # Confirm private IP only and no public IP attached
  az vm list-ip-addresses -g rg-prod-net -n vm-app-01 -o table
  az vm show -g rg-prod-net -n vm-app-01 --query "securityProfile" -o json
  ```

---

### Q4. How do you configure Network Security Groups (NSGs) with least privilege?

**Difficulty:** Intermediate | **Answer:** An **Azure Network Security Group (NSG)** acts as a stateful Layer 3/4 firewall attached to subnets (recommended for architectural consistency) or NICs. Least-privilege NSG design explicitly permits only known source CIDRs/service tags and target ports, and adds an explicit **deny-all** rule at high priority (`4096`) to override Azure's permissive `AllowVnetInBound` default rule.

- **Tier-to-Tier NSG Architecture:**
  | NSG Name | Attached Subnet | Allowed Inbound | Denied Inbound |
  | :--- | :--- | :--- | :--- |
  | `nsg-public-web` | `snet-public-web` | `443/tcp` from `Internet` (or WAF) | All other internet & lateral VNet traffic |
  | `nsg-private-app` | `snet-private-app` | `8080/tcp` from `10.10.1.0/24`; `22/tcp` from `10.10.0.0/26` (Bastion) | Direct `Internet` & `snet-private-data` |
  | `nsg-private-data` | `snet-private-data` | `5432/tcp` from `10.10.2.0/24` | All other VNet subnets & Internet |

- **Create & Associate `nsg-private-app` via Azure CLI:**
  ```bash
  az network nsg create -g rg-prod-net -n nsg-private-app

  # Allow app traffic only from Public/LB tier
  az network nsg rule create -g rg-prod-net --nsg-name nsg-private-app \
    -n Allow-LB-To-App --priority 100 --direction Inbound --access Allow \
    --protocol Tcp --source-address-prefixes 10.10.1.0/24 --destination-port-ranges 8080

  # Allow SSH strictly from AzureBastionSubnet
  az network nsg rule create -g rg-prod-net --nsg-name nsg-private-app \
    -n Allow-Bastion-SSH --priority 110 --direction Inbound --access Allow \
    --protocol Tcp --source-address-prefixes 10.10.0.0/26 --destination-port-ranges 22

  # Override Azure's default AllowVnetInBound (65000) with explicit Deny All
  az network nsg rule create -g rg-prod-net --nsg-name nsg-private-app \
    -n Deny-All-Other-Inbound --priority 4096 --direction Inbound --access Deny \
    --protocol "*" --source-address-prefixes "*" --destination-port-ranges "*"

  # Attach NSG to subnet
  az network vnet subnet update -g rg-prod-net --vnet-name vnet-prod-eastus \
    -n snet-private-app --network-security-group nsg-private-app
  ```

- **Verification:**
  ```bash
  # Check effective rules applied to the VM's NIC
  NIC_ID=$(az vm show -g rg-prod-net -n vm-app-01 --query "networkProfile.networkInterfaces[0].id" -o tsv)
  az network nic list-effective-nsg --ids "$NIC_ID" -o table
  ```

---

### Q5. How do you deploy a secure Bastion architecture (`AzureBastionSubnet` or hardened jump host)?

**Difficulty:** Intermediate | **Answer:** Never expose port `22` directly to the internet. **Azure Bastion** provides browser/native-CLI SSH tunneling over HTTPS (`443/tcp`) directly to private VMs without assigning them public IPs. If budget requires a **hardened jump host** instead, lock its NSG to your corporate VPN IP and enforce `ProxyJump` + key-only auth.

- **Option A — Managed Azure Bastion Deployment (Recommended):**
  ```bash
  az network public-ip create -g rg-prod-net -n pip-bastion \
    --sku Standard --allocation-method Static

  az network bastion create \
    --resource-group rg-prod-net \
    --name bastion-prod \
    --public-ip-address pip-bastion \
    --vnet-name vnet-prod-eastus \
    --sku Standard \
    --enable-tunneling true
  ```
  Connect from workstation using Azure AD + native SSH without opening port `22` publicly:
  ```bash
  az network bastion ssh \
    --name bastion-prod --resource-group rg-prod-net \
    --target-resource-id $(az vm show -g rg-prod-net -n vm-app-01 --query id -o tsv) \
    --auth-type ssh-key --username azureops --ssh-key ~/.ssh/id_ed25519
  ```

- **Option B — Hardened Jump Host (`ProxyJump`) Pattern:**
  - Place `vm-bastion` in a dedicated management subnet with NSG inbound `22/tcp` restricted to `<corporate-vpn-ip>/32`.
  - Disable agent forwarding on the jump host; use local `~/.ssh/config` `ProxyJump` so private keys **never leave your laptop**:
  ```text
  Host bastion-prod
    HostName 20.x.x.x
    User azureops
    IdentityFile ~/.ssh/id_ed25519

  Host app-01
    HostName 10.10.2.4
    User azureops
    ProxyJump bastion-prod
    IdentityFile ~/.ssh/id_ed25519
  ```

- **Verification:**
  ```bash
  az network bastion show -g rg-prod-net -n bastion-prod --query "{Name:name, Sku:sku.name, Tunneling:enableTunneling}" -o table
  ssh app-01 "hostname && ip -br addr"
  ```

---

### Q6. How do you configure private connectivity (Private Endpoints, VNet Peering, Service Endpoints)?

**Difficulty:** Intermediate | **Answer:** Private connectivity keeps East-West and PaaS data traffic on the **Azure private backbone** rather than crossing the public internet. Use **Private Endpoints** (private NIC inside your VNet + Private DNS) for zero-public-exposure PaaS access, **VNet Peering** for hub-and-spoke routing, and **Service Endpoints** only when a private IP is not required.

| Mechanism | Traffic Path | Target Address | Best Use Case |
| :--- | :--- | :--- | :--- |
| **Private Endpoint (Private Link)** | Stays on Azure backbone | Private IP in `snet-private-data` | Zero-trust PaaS (Key Vault, Storage, Postgres) with public access disabled |
| **VNet Peering** | Low-latency Azure backbone | Private RFC 1918 VNet CIDRs | Connecting Hub (Shared Services/Bastion) to Spoke VNets |
| **Service Endpoint** | Azure backbone from subnet | Still resolves to PaaS public IP | Simple subnet-level ACLs without Private DNS overhead |

- **Step 1 — Create Private Endpoint + Private DNS Zone (e.g., Azure Key Vault):**
  ```bash
  # 1. Create Private DNS Zone & link to VNet
  az network private-dns zone create -g rg-prod-net -n privatelink.vaultcore.azure.net
  az network private-dns link vnet create -g rg-prod-net \
    --zone-name privatelink.vaultcore.azure.net --name link-prod-vnet \
    --virtual-network vnet-prod-eastus --registration-enabled false

  # 2. Deploy Private Endpoint into snet-private-data
  KV_ID=$(az keyvault show -g rg-prod-net -n kv-prod-example --query id -o tsv)
  az network private-endpoint create -g rg-prod-net -n pe-keyvault \
    --vnet-name vnet-prod-eastus --subnet snet-private-data \
    --private-connection-resource-id "$KV_ID" --group-id vault \
    --connection-name kv-priv-conn

  # 3. Auto-register Private IP into Private DNS Zone
  az network private-endpoint dns-zone-group create -g rg-prod-net \
    --endpoint-name pe-keyvault --name default \
    --private-dns-zone privatelink.vaultcore.azure.net --zone-name vault
  ```

- **Step 2 — Configure Bidirectional VNet Peering (Hub ↔ Spoke):**
  ```bash
  az network vnet peering create -g rg-hub -n hub-to-prod \
    --vnet-name vnet-hub --remote-vnet vnet-prod-eastus --allow-vnet-access --allow-forwarded-traffic
  az network vnet peering create -g rg-prod-net -n prod-to-hub \
    --vnet-name vnet-prod-eastus --remote-vnet vnet-hub --allow-vnet-access --allow-forwarded-traffic
  ```

- **Verification:**
  ```bash
  # From inside vm-app-01, confirm DNS resolves to private 10.10.3.x IP (not public IP)
  dig +short kv-prod-example.vault.azure.net
  az network vnet peering list -g rg-prod-net --vnet-name vnet-prod-eastus -o table
  ```

---

### Q7. How do you provision the entire Azure infrastructure cleanly using Terraform?

**Difficulty:** Advanced | **Answer:** Provisioning via **Terraform** ensures repeatable, version-controlled, drift-free infrastructure. Structure your codebase with pinned provider versions, a remote backend (`azurerm`), modular network/security/compute definitions, and run `fmt` → `validate` → `plan` → `apply`.

- **Core Terraform Configuration (`main.tf`):**
  ```hcl
  terraform {
    required_version = ">= 1.6.0"
    required_providers {
      azurerm = {
        source  = "hashicorp/azurerm"
        version = "~> 3.100"
      }
    }
    backend "azurerm" {
      resource_group_name  = "rg-tfstate"
      storage_account_name = "sttfstateprod001"
      container_name       = "tfstate"
      key                  = "chapter58-net.tfstate"
    }
  }

  provider "azurerm" {
    features {}
  }

  resource "azurerm_resource_group" "net" {
    name     = "rg-prod-net"
    location = "eastus"
  }

  resource "azurerm_virtual_network" "vnet" {
    name                = "vnet-prod-eastus"
    location            = azurerm_resource_group.net.location
    resource_group_name = azurerm_resource_group.net.name
    address_space       = ["10.10.0.0/16"]
  }

  resource "azurerm_subnet" "private_app" {
    name                            = "snet-private-app"
    resource_group_name             = azurerm_resource_group.net.name
    virtual_network_name            = azurerm_virtual_network.vnet.name
    address_prefixes                = ["10.10.2.0/24"]
    default_outbound_access_enabled = false
  }

  resource "azurerm_network_security_group" "app" {
    name                = "nsg-private-app"
    location            = azurerm_resource_group.net.location
    resource_group_name = azurerm_resource_group.net.name

    security_rule {
      name                       = "Allow-Bastion-SSH"
      priority                   = 110
      direction                  = "Inbound"
      access                     = "Allow"
      protocol                   = "Tcp"
      source_port_range          = "*"
      destination_port_range     = "22"
      source_address_prefix      = "10.10.0.0/26"
      destination_address_prefix = "*"
    }

    security_rule {
      name                       = "Deny-All-Other-Inbound"
      priority                   = 4096
      direction                  = "Inbound"
      access                     = "Deny"
      protocol                   = "*"
      source_port_range          = "*"
      destination_port_range     = "*"
      source_address_prefix      = "*"
      destination_address_prefix = "*"
    }
  }

  resource "azurerm_subnet_network_security_group_association" "app" {
    subnet_id                 = azurerm_subnet.private_app.id
    network_security_group_id = azurerm_network_security_group.app.id
  }
  ```

- **Execution & Verification Workflow:**
  ```bash
  terraform init
  terraform fmt -check -recursive
  terraform validate
  terraform plan -out=tfplan
  terraform apply tfplan
  terraform state list
  ```
