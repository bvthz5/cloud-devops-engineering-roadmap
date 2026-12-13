# AZ-900 Domain 2: Compute, Containers, Serverless, AI, IoT & App Hosting

> **Certification Classification:** **Exam AZ-900: Microsoft Azure Fundamentals** — **Domain 2: Describe Azure architecture and services (35–40%)**, *Describe Azure compute and networking services*.

---

## 1. Azure Virtual Machines (VMs) & Scale Options (`IaaS`)

**In simple words:** **Azure VMs** are cloud computers where **you control the OS, software, and updates** (great for lift-and-shift migrations, custom hosting, dev/test, and DR failover).

### VM Size Families & Decoding `Standard_D2s_v5`

| Family | Best For | Example Workload |
|---|---|---|
| **B-series** | Burstable, budget-friendly | Dev/test with occasional CPU spikes |
| **D-series** | General purpose balanced CPU/RAM | Web servers, small-medium app servers |
| **E-series** | Memory optimized | In-memory databases, analytics |
| **F-series** | Compute optimized | CPU-heavy processing |
| **M-series** | Massive memory | Large enterprise SAP/databases |
| **L-series** | Storage optimized | High-throughput big data/storage |
| **N-series** | GPU enabled | AI training/inference, graphics |

- **Name Decoder (`Standard_D2s_v5`):** **`D`** = Family (General Purpose) · **`2`** = vCPU count · **`s`** = Supports Premium SSD · **`v5`** = Hardware generation.

### VM Resiliency & Scaling
- **Virtual Machine Scale Sets (VMSS):** Automatically deploy & manage groups of **identical load-balanced VMs** — scaling out during traffic peaks and scaling in when demand drops.
- **Availability Sets:** Group VMs inside a datacenter using:
  - **Update Domains (UDs):** Separate groups so planned maintenance doesn't reboot every VM together.
  - **Fault Domains (FDs):** Separate physical racks/power/network switches so hardware failure affects only part of the fleet.
  *(Free to configure, only pay for VMs; Availability Zones offer even stronger datacenter-level separation where supported.)*

---

## 2. Azure Virtual Desktop (AVD)

**In simple words:** Managed cloud **Windows desktops and apps** accessible securely from almost any device/location (`Entra ID` login), supporting **single-session and multi-session Windows** while keeping sensitive corporate data inside Azure rather than laptops.

---

## 3. Containers vs VMs (`ACI`, `Container Apps`, `AKS`)

**In simple words:** A VM includes an entire guest Operating System. **Containers** share the host OS kernel, making them lightweight, fast-starting packages ideal for **microservices** (independent frontend, backend, and storage containers).

| Service | Simple Role |
|---|---|
| **Azure Container Instances (ACI)** | **Fastest, simplest PaaS way** to run one container with zero VM or orchestration setup |
| **Azure Container Apps (ACA)** | PaaS containers with **built-in load balancing, scaling & zero VM overhead** |
| **Azure Kubernetes Service (AKS)** | Full **container orchestration** managing large fleets, upgrades & microservice lifecycles |

---

## 4. Azure Functions *(Serverless Computing)*

**In simple words:** Upload **only your function code**, pick a trigger (HTTP request, timer, storage upload, queue message), and Azure runs it automatically -> then scales down to zero!
- **Billing:** Pay **only for the CPU time while your code runs** (nothing when idle).
- **Stateless vs Stateful:** Default Functions restart fresh per event (**stateless**). **Durable Functions** keep execution context across steps (**stateful**).

---

## 5. AI, Machine Learning & IoT/Edge Services

| Category | Use This When... |
|---|---|
| **Azure AI Services** | You want **prebuilt AI APIs** (vision, speech, language, documents) without training models from scratch |
| **Azure OpenAI Service** | You need **Generative AI** (chat, content generation) with enterprise Azure security/governance |
| **Agentic AI Pattern** | Not a separate compute category — built by combining **Azure AI / OpenAI + instructions + tools + app code** for multi-step goals |
| **Azure Machine Learning** | Data scientists need to **build, train, experiment & manage custom ML models** end-to-end |
| **Azure IoT Hub** | Secure **two-way telemetry & command pipe** connecting millions of IoT devices to Azure |
| **Azure IoT Central** | Simplified **SaaS IoT platform** to spin up IoT monitoring quickly |
| **Azure IoT Edge** | Pushes cloud analytics & ML models down to run **locally on edge devices** near where data is created |

---

## 6. Application Hosting Spectrum (`VMs` vs `Containers` vs `App Service`)

**Azure App Service** is an HTTP-based PaaS service for hosting **.NET, Java, Node.js, Python, PHP, Ruby** on Windows or Linux with built-in autoscaling, GitHub/Azure DevOps CI/CD, and load balancing:
- **Web Apps:** Full websites & web portals
- **API Apps:** REST APIs with Swagger support
- **WebJobs:** Background scripts/executables triggered or scheduled inside App Service
- **Mobile Apps:** Mobile backends (SQL storage, push notifications, social auth for iOS/Android/React Native)
