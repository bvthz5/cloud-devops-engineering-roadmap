# AZ-104 App Service Plans: Pricing Tiers, Compute Isolation & Scaling

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Configure Azure App Service plans* (Shared vs. Dedicated vs. Isolated compute tiers, feature comparison matrix, scale up vs. scale out, rule-based vs. automatic elastic autoscale).

![Azure App Service Plans: Compute Tiers and Scaling](../../../../../../assets/certifications/azure/09-az104-app-service-plans-and-scaling.jpg)

---

## 1. What Is an Azure App Service Plan?

**In simple words:** An **App Service plan** is the **compute server farm** (`VM instances`, `CPU`, `RAM`, `OS`, `region`, and `pricing tier`) where one or more Azure web apps, APIs, or mobile backends run.

When you create a plan in an Azure region, every app placed inside that plan **shares the same underlying VM instances and scales together**.

| Plan Setting | What It Controls | Key AZ-104 Operational Rule |
|---|---|---|
| **Operating System** | `Linux` or `Windows` | Tier & feature availability depends on OS choice; Linux supports *Web App for Containers* cleanly |
| **Region** | Physical deployment region (e.g., `East US`, `Central India`) | Choose a region close to users; isolate apps needing separate regions into separate plans |
| **Pricing Tier** | Hardware resources, SLA, slots, backups & max scale-out count | You pay per **plan instance**, NOT per app inside the plan (for Basic+ tiers) |
| **Multiple Apps per Plan** | Hosting `WebApp-1` and `WebApp-2` on the same plan | Saves cost, **but overloading one plan causes downtime for all apps on it** |
| **When to Isolate into a New Plan** | Resource-heavy workload, independent scaling, or different region | Move heavy/high-traffic apps to a dedicated plan so they don't starve sibling apps |

---

## 2. Pricing Tiers Grouped by Compute Architecture

App Service plans fall into **three architectural categories**:

| Category | Tiers Included | Underlying Isolation & Purpose |
|---|---|---|
| **Shared Compute** | `Free (F1)`, `Shared (D1)` | Apps run on the **same shared VMs as other Azure customers**. Enforces strict **CPU quotas**, **cannot scale out**, **no SLA**, and metered per app. Use **Dev/Test only**. |
| **Dedicated Compute** | `Basic (B1–B3)`, `Standard (S1–S3)`, `Premium (Pv2, P1v3–P3v3)` | Runs on **dedicated Azure VMs** exclusive to your plan. Apps inside your plan share these dedicated VMs. Built-in network load balancing included. |
| **Isolated Compute** | `Isolated`, `IsolatedV2 (I1v2–I6v2)` *(App Service Environment v3)* | Runs **dedicated Azure VMs inside a dedicated Azure Virtual Network**. Delivers both **compute isolation + full network isolation** and maximum scale. |

### Feature Comparison Matrix (`Critical for AZ-104 Exam!`)

| Feature | Free (`F1`) | Basic (`B1`) | Standard (`S1`) | PremiumV3 (`P1v3`) | IsolatedV2 (`I1v2`) |
|---|---|---|---|---|---|
| **Intended Usage** | Dev / Test | Low-traffic Dev / Test | **Production** | **Enhanced Scale / Perf Production** | **Mission-Critical / Network-Isolated** |
| **Compute Type** | Shared VM | Dedicated VM | Dedicated VM | Dedicated (`Dav4`/`Ddv4` + SSD) | Dedicated VM + Dedicated VNet |
| **Deployment (Staging) Slots** | `N/A` | `N/A` | **`5`** | **`20`** | **`20`** |
| **Scaling Mode** | `N/A` | Manual only | **Rule-based Autoscale** | **Rule-based + Elastic Automatic** | **Rule-based** |
| **Max Scale Instances** | `N/A` | Up to **`3`** | Up to **`10`** | Up to **`30`** | Up to **`200`** *(customizable)* |
| **Daily Backups** | `N/A` | **`1`** manual / configured *(Basic supports backup)* | **`10`** | **`50`** | **`50`** |

> **Exam Tip (`PremiumV3` & `IsolatedV2`):** Microsoft recommends **`PremiumV3`** for new high-scale production workloads (supports both standard compute and memory-optimized SKUs) and **`IsolatedV2`** for new network-isolated workloads (up to 200 instances, ASE v3, simpler pricing).

---

## 3. Step-by-Step: Creating & Selecting an App Service Plan

### Step 1 — Select Hardware & Features in the Azure Portal
1. Open the **Azure Portal** -> search for and select **App Service plans**.
2. Click **+ Create**.
3. Select **Subscription**, **Resource Group**, **Name**, **Operating System** (`Linux` or `Windows`), and **Region**.
4. Under **Pricing Plan**, click **Explore pricing plans** to compare hardware specs (`vCPU`, `Memory`, `Storage`) and features (`Staging slots`, `Auto scale`, `Backups`, `Zone redundancy`).
5. Review and click **Create**.

### Step 2 — Azure CLI Equivalent
```bash
# Create a Dedicated Production App Service Plan (Linux P1v3)
az appservice plan create \
  --name my-prod-asp \
  --resource-group rg-web-prod \
  --location eastus \
  --is-linux \
  --sku P1v3
```

---

## 4. Scaling Strategy: Scale Up (`Vertical`) vs. Scale Out (`Horizontal`)

When your hotel or web application sees predictable seasonal spikes or sudden bursts, you can scale the App Service plan in two directions:

| Scaling Type | What Changes | Common Triggers & Portal Blade |
|---|---|---|
| **Scale Up (`Vertical`)** | Increases **CPU, RAM, disk space, and unlocked features** (e.g., `B1 -> S1 -> P1v3`) | Need **more memory/CPU per instance**, **staging slots** (`S1+`), **autoscale** (`S1+`), or **more daily backups** |
| **Scale Out (`Horizontal`)** | Increases **number of VM instances** running your app (`1 -> 10` or `30` or `200`) | Need to distribute incoming HTTP traffic across multiple VMs during high demand |

### Two Ways to Scale Out Automatically (`S1+`)

1. **Rule-Based Autoscale (`Standard` and above):**
   - **Metric-based rule:** Add/remove instances when CPU %, Memory %, Disk Queue Length, HTTP Queue Length, or Data In/Out crosses a threshold over a cooling duration.
   - **Schedule-based rule:** Automatically scale up/out during known peak hours (e.g., weekends, 9 AM–5 PM) and scale back in overnight.
   - *Best Practice:* Always configure both a **scale-out rule AND a matching scale-in rule** so you don't get stuck paying for peak instances!
2. **Automatic (`Elastic`) Scaling (`PremiumV2` & `PremiumV3`):**
   - Azure dynamically buffers pre-warmed instances and scales based on **HTTP request demand** without managing complex metric rules.
   - Supports **Minimum instances**, **Maximum burst limit**, and **Pre-warmed instance count**.

### Step-by-Step: Configure Autoscale in Azure Portal
1. Open your **App Service plan** -> under **Settings**, select **Scale out (App Service plan)**.
2. Switch **Configure** from *Manual scale* to **Custom autoscale** *(or Automatic on Pv2/Pv3)*.
3. Set **Scale mode** to **Scale based on a metric** -> click **+ Add a rule** (e.g., `CPU Percentage > 70%` -> `Increase count by 1`, Cool down `5` min).
4. Set **Scale-in rule** (`CPU Percentage < 30%` -> `Decrease count by 1`) to control costs.
5. Verify **Minimum**, **Maximum**, and **Default** instance limits -> click **Save**.

---

## 5. AZ-104 Quick Exam Knowledge Checks

| Question / Scenario | Correct Decision | Why |
|---|---|---|
| Web app needs to scale automatically based on CPU threshold, but costs must stay low | Upgrade plan to **`Standard (S1)`** | `Basic` only supports manual scaling up to 3 instances; `Standard` is the lowest tier supporting **rule-based autoscale** |
| Running 3 small apps on 1 `S1` plan; App A has a sudden traffic spike | All 3 apps scale out together (or isolate App A to its own plan) | An App Service plan is the **scale unit**; scaling out adds VM instances shared by all apps in that plan |
| Legacy app needs `6` staging slots and `25` daily backups | Choose **`PremiumV3` (`P1v3`)** | `Standard` maxes out at `5` staging slots and `10` daily backups; `PremiumV3` provides `20` slots and `50` backups |
| Organization requires full **network isolation** with apps hosted directly inside a dedicated VNet | Choose **`IsolatedV2`** | Runs dedicated VMs inside a dedicated virtual network (`ASE v3`, up to 200 instances) |
