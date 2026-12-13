# AZ-104 Azure App Service: Configuration, Slots, Auth, Domains & Backups

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Configure Azure App Service* (Continuous/manual deployment, Deployment Slots & Swapped vs. Sticky settings, Authentication/EasyAuth, Custom Domains & Managed TLS, Backup/Restore limits & storage firewall rules, Application Insights).

![Azure App Service: Deployment Slots, Security, Domains and Backups](../../../../../../assets/certifications/azure/10-az104-app-service-slots-security-backup.jpg)

---

## 1. Azure App Service Benefits & Creation Steps

**In simple words:** **Azure App Service** is Microsoft's fully managed **PaaS HTTP hosting platform** for web apps, REST APIs, and mobile backends across `.NET`, `Java`, `Node.js`, `Python`, `PHP`, and Docker containers — without patching servers or OS runtimes.

### Step 1 — Create an App Service Web App (`Portal / CLI`)
1. Search **App Services** -> **+ Create** -> **Web App**.
2. Configure **Publish** (`Code`, `Container`, or `Static Web App`), **Runtime stack**, **OS** (`Linux` / `Windows`), and **Region**.
3. Attach to a **Pricing plan** (`App Service plan`) and optionally enable **Application Insights** under **Monitoring**.

```bash
az webapp create \
  --name my-hotel-portal-app \
  --resource-group rg-web-prod \
  --plan my-prod-asp \
  --runtime "NODE:20-lts"
```

### Step 2 — Critical Post-Creation Configuration Settings (`Settings -> Configuration`)

| Setting | Function & When to Enable |
|---|---|
| **Always On** | Keeps app loaded even with zero HTTP traffic (required for WebJobs and cron triggers; available on `Basic+`) |
| **ARR Affinity (`Session affinity`)** | Routes repeat requests from the same client to the **same VM instance** via a cookie; turn **OFF** for stateless apps for better load distribution |
| **HTTPS Only** | Redirects all `http://` traffic to `https://` automatically |
| **Application Settings / Connection Strings** | Stored encrypted at rest and injected as **environment variables** (`app_setting` / `connection_string`) at runtime — keeping secrets out of source code |

---

## 2. Deployment Methods: Automated CI/CD vs. Manual

| Approach | Supported Sources | Best Used For |
|---|---|---|
| **Automated (`CI/CD` - Deployment Center)** | **GitHub Actions**, **Azure DevOps Pipelines**, **Bitbucket** | Production workflows: every push to `main` builds, tests, and deploys automatically |
| **Manual Deployment** | **Local Git** (`git push azure`), **Visual Studio / VS Code**, **ZIP Deploy / FTP** | Rapid dev/test iteration or controlled one-off releases |

---

## 3. Deployment Slots & Zero-Downtime Swaps (`Standard+`)

**Deployment slots** are live web apps inside the **same App Service plan** with their own hostname (`myapp-staging.azurewebsites.net`). Because warm-up happens in the staging slot before traffic shifts, swapping to `production` delivers **zero-downtime deployment** and **instant rollback** (just swap back!).

| Plan Tier | Max Deployment Slots |
|---|---|
| `Free` / `Shared` / `Basic` | **Not supported (`0`)** |
| `Standard` | **`5` slots** |
| `Premium` / `PremiumV2` / `PremiumV3` / `Isolated` / `IsolatedV2` | **`20` slots** |

### Step-by-Step: Configure & Swap Deployment Slots
1. Open your Web App -> **Deployment** -> **Deployment slots** -> **+ Add Slot**.
2. Name the slot (e.g., `staging`) and choose **Clone settings from** (`production` or *Do not clone*).
3. Deploy your new code build to the `staging` slot and verify health.
4. Click **Swap**, review **Source** (`staging`) and **Target** (`production`), preview config changes, and confirm.
   - *Optional:* Enable **Auto swap** (`Configuration -> General settings`) to automatically swap into production right after deployment completes (Windows apps / non-production -> staging pipelines).

### Swapped vs. Non-Swapped (`Sticky`) Settings — `High-Yield AZ-104 Exam Table!`

| Swapped During Swap *(Moves with Code Slot)* | **NOT Swapped** *(Stays Pinned to Target Slot / Instance)* |
|---|---|
| - General settings (`framework version`, `Always On`, `WebSockets`)<br>- **App settings** *(unless marked as **Deployment slot setting**!)*<br>- **Connection strings** *(unless marked as **Deployment slot setting**!)*<br>- Handler mappings & Path mappings<br>- Public certificates & Hybrid connections | - **Publishing endpoints** (`FTP` / `Git` URLs)<br>- **Custom domain names** & **SSL bindings/certificates**<br>- **Scale settings** & Always-On capacity bindings<br>- **WebJobs schedulers**<br>- **IP restrictions** & **Diagnostic logs settings**<br>- **Settings explicitly checked as "Deployment slot setting"** *(e.g., prod DB string!)* |

> **Exam Rule:** When you mark a connection string or app setting as a **"Deployment slot setting"**, it becomes **slot-sticky**: `production` keeps the production database string even after `staging` swaps in!

---

## 4. App Service Authentication & Authorization (`EasyAuth`)

App Service includes built-in authentication middleware (**no SDK code needed in your app!**).

| Platform Architecture | How Built-In Auth Works |
|---|---|
| **Windows** | Runs as a native **IIS module** (`EasyAuthModule_32/64`) in the worker process |
| **Linux / Containers** | Runs as a **sidecar ambassador container** in front of your app container |

- **Supported Identity Providers:** **Microsoft Entra ID**, Microsoft Account, Facebook, Google, Twitter/X, Apple, or any **OpenID Connect** provider.
- **Unauthenticated Request Actions:**
  1. **Require authentication (`Redirect`):** Redirects browsers to `/.auth/login/<provider>` (or returns `401 Unauthorized` for API clients).
  2. **Allow unauthenticated requests (`Anonymous`):** Passes all traffic to your app code while injecting validated identity headers if present.
- **Token Store:** Caches OAuth access/refresh tokens securely so your app can fetch tokens via `/.auth/me` or `X-MS-TOKEN-*` headers.

---

## 5. Custom Domains & SSL/TLS Certificates

### Step-by-Step: Bind a Custom Domain (`contoso.com` or `www.contoso.com`)
1. Choose the DNS record type at your domain registrar:
   - **`A` record:** Maps a **root/apex domain** (`contoso.com`) directly to the App Service **IPv4 address** *(requires an accompanying `TXT` `asuid` verification record)*.
   - **`CNAME` record:** Maps a **subdomain** (`www.contoso.com`) to `<appname>.azurewebsites.net` *(plus `asuid.<subdomain>` TXT verification when recommended)*.
2. In Azure Portal -> Web App -> **Settings -> Custom domains -> + Add custom domain**.
3. Validate ownership and select **TLS/SSL certificate type**:
   - **App Service Managed Certificate (`Free`):** Standard TLS for SNI custom domains on `Basic+`, automatically renewed by Azure **~30 days before expiration** *(not valid for wildcard `*.contoso.com` or root without SNI)*.
   - **App Service Certificate / Bring Your Own Certificate (`PFX`)** stored in **Azure Key Vault** or uploaded directly.

---

## 6. Backup & Restore + Application Insights

### Backup & Restore (`Basic+` Tiers Only)

| Requirement / Limit | Exact AZ-104 Rule |
|---|---|
| **Minimum Tier** | `Basic`, `Standard`, `Premium`, `Isolated` *(Not available on Free/Shared)* |
| **Max Backup Size** | **`10 GB` max total** (App files + configuration + linked databases). Fails if `> 10 GB`! |
| **Backup Output** | Two files in your Azure Storage Blob container: a **`.zip`** (app/DB content) + **`.xml`** (manifest) |
| **Partial Backups** | Create a `_backup.filter` file in `D:\home\site\wwwroot` listing folders/files to **exclude** (like large media folders) to stay under `10 GB` |
| **Critical Storage Limitation!** | Backups **CANNOT target firewall-enabled or VNet-restricted Storage Accounts** *(Custom backup legacy engine fails if Storage Firewall is on)* |
| **Database Support** | Can include linked Azure SQL, Azure Database for MySQL/PostgreSQL, or in-app MySQL (connection strings included) |

### Application Insights Integration (`APM`)
- **Zero-code or SDK instrumentation** capturing **Live Metrics**, **Request Rates & Response Times**, **Failed Requests & Exceptions**, **Dependency calls** (SQL/REST), and **Smart Detection alerts**.
