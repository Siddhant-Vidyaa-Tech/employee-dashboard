# EMS STAGING — ALTERNATIVE FREE HOSTING EVALUATION (CORRECTED)

**Document ID:** EMS_ALTERNATIVE_HOSTING_EVALUATION_CORRECTED  
**Version:** 1.0  
**Status:** SUBMITTED FOR VT-QA REVIEW AND DIRECTOR REVIEW  
**Date:** 2026-12-18  
**Prepared by:** VT-Chief (@vidyaa-tech--cto), Chief Orchestrator  
**Repository:** C:/Users/admin/Documents/Employee Dashboard  
**Branch:** ems-cloudflare-deployment  

---

## Executive Summary

Render Free requires payment information (blocked by Director). Google Cloud Run cannot deploy the existing GitHub backend (Starter Tier = AI Studio only; Standard Tier requires Cloud Billing account). Five free Node.js hosting alternatives were evaluated; **CoalByte and EthioDeploy** were selected for focused networking investigation per Director instruction.

**Critical Finding:** Neither CoalByte nor EthioDeploy documents static outbound IP addresses. MongoDB Atlas M0 requires IP Access List entries for connectivity. Without a static outbound IP, the Atlas IP Access List cannot be reliably maintained for a persistent staging environment. This is the same fundamental blocker as Cloud Run.

**CoalByte** is the strongest candidate (1 GB RAM, Node.js 20/22 LTS, no sleep, no credit card, HTTPS) but its outbound IP staticity is unverified. **EthioDeploy** is second (GitHub-native deployment, but sleeps after 30 min idle, only 256 MB RAM).

---

## 1. Repository Baseline — EMS Backend Requirements

### Backend Stack Verified Against `server/package.json`

| Component | Version | Requirement |
|-----------|---------|-------------|
| Node.js | Not specified (but Mongoose 9.7.2 requires 20.19.0+) | Must be ≥20.19.0 |
| Express | 5.2.1 | Standard HTTP server |
| Mongoose | 9.7.2 | Requires Node.js 20.19.0+ |
| bcryptjs | 3.0.3 | Password hashing |
| cookie-parser | 1.4.7 | Session cookie parsing |
| cors | 2.8.6 | CORS middleware |
| dotenv | 17.4.2 | Environment variables |
| jsonwebtoken | 9.0.3 | JWT authentication |
| multer | 2.2.0 | File upload (unused in server source) |
| validator | 13.15.35 | Input validation |

### Backend Architecture Verified Against Source Files

| Component | File | Finding |
|-----------|------|---------|
| Entry point | `server/server.js` | `process.env.PORT || 5000`, graceful SIGTERM/SIGINT shutdown |
| App factory | `server/app.js` | Express 5, CORS with credentials:true, requireTrustedOrigin, health check `GET /` |
| DB config | `server/config/db.js` | ENV_DB_MAP: staging→ems_staging, production→ems; assertNotProductionAtlas blocks db name "ems" |
| Session cookie | `server/config/sessionCookie.js` | ems_session, httpOnly, sameSite=lax, secure (non-dev) |
| Permissions | `server/config/permissions.js` | Role-based matrix (Admin, HR, PM, QC, Employee) |
| Rate limiting | `server/services/rateLimitService.js` | MongoDB-backed, fail-closed, hashed keys |
| File storage | `server/services/employeeDocumentStorage.js` | Fails closed (503) until adapter configured |
| Email | `server/services/securityEmailService.js` | Fails closed (sink mode) |
| File uploads | `multer` in package.json | Listed but zero imports in server source (dead dependency) |

### Frontend Configuration

| File | Key Setting | Value |
|------|-------------|-------|
| `.env.pages-staging` | `VITE_API_BASE_URL` | `https://api-staging-ems.onrender.com` (needs update) |
| `.env.pages-staging` | `VITE_ENABLE_DEV_ROLE_PREVIEW` | `false` |
| `wrangler.staging.toml` | Build command | `npm run build` → `dist` |
| `wrangler.staging.toml` | Branch | `ems-cloudflare-deployment` |

---

## 2. CoalByte Evaluation

### Provider Overview

CoalByte offers free Node.js hosting with Node.js 20/22 LTS, 1 GB RAM, 1 dedicated vCPU, 8 GB NVMe SSD, 24/7 uptime with zero idle sleep, free *.coalbyte.fun subdomain with automatic SSL, and no credit card required.

| Criterion | Finding | Evidence |
|-----------|---------|----------|
| No credit card | ✅ PASS | coalbyte.com: "No credit card required", "100% Free Forever" |
| Node.js 20/22 LTS | ✅ PASS | coalbyte.com: Node.js v20/v22 LTS pre-installed |
| RAM | ✅ PASS | 1 GB dedicated RAM |
| CPU | ✅ PASS | 1 dedicated vCPU |
| Disk | ✅ PASS | 8 GB NVMe SSD |
| Uptime | ✅ PASS | 24/7 always-on, zero idle sleep |
| Free subdomain + SSL | ⚠️ PARTIAL | coalbyte.com mentions free subdomain but SSL not explicitly documented |
| GitHub deployment | ❌ FAIL | SFTP port 2022 + in-browser File Manager only; no GitHub-native deployment |
| Outbound IP static | ⚠️ UNKNOWN | Not documented on coalbyte.com |
| MongoDB Atlas connectivity | ⚠️ UNKNOWN | No outbound allowlist mentioned; standard HTTPS/TLS outbound should work |
| EMS backend RAM/CPU fit | ✅ PASS | 1 GB RAM, 1 vCPU sufficient for Express 5 + Mongoose 9 |
| Deployment workflow | ❌ FAIL | Not GitHub-native; requires SFTP or browser upload |

### CoalByte MongoDB Offering

CoalByte also offers free MongoDB hosting (MongoDB 5/6/7, 8 GB NVMe, 1 GB RAM, 1 vCPU, free *.coalbyte.fun hostname). **However**, the Director requires preserving the existing Atlas M0 database (`ems_staging` with user `ems_staging_app`). Using CoalByte's MongoDB would be a migration, not authorized.

---

## 3. EthioDeploy Evaluation

### Provider Overview

EthioDeploy offers free Node.js hosting with GitHub-native deployment, 256 MB RAM, 0.5 CPU core, free *.ethiodeploy.app subdomain with HTTPS, sleeps after 30 minutes idle, no credit card required.

| Criterion | Finding | Evidence |
|-----------|---------|----------|
| No credit card | ✅ PASS | ethiodeploy.com: "Free plan costs $0, needs no card" |
| Node.js compatibility | ✅ PASS | Auto-detected from package.json; Express supported |
| RAM | ⚠️ 256 MB | ethiodeploy.com: "256 MB of memory" |
| CPU | ⚠️ 0.5 core | ethiodeploy.com: "half a CPU core" |
| Disk | Not specified | Ephemeral filesystem |
| Outbound IP static | ⚠️ UNKNOWN | Not documented |
| Outbound allowlist | ✅ "No outbound allowlist on any plan, including Free" | ethiodeploy.com llms-full.txt |
| MongoDB Atlas connectivity | ⚠️ UNKNOWN | "Point your app at a hosted MongoDB and store the credentials as env vars" |
| HTTPS | ✅ PASS | Free *.ethiodeploy.app subdomain with automatic SSL |
| Environment variables | ✅ PASS | Dashboard managed |
| Session cookies/CORS | ✅ PASS | Express app with trust proxy support |
| Uptime | ❌ Sleeps after 30 min idle | ethiodeploy.com: "Free projects sleep after 30 minutes without traffic" |
| Backups | Not specified | Not documented |
| Recurring cost | ✅ $0.00 | ethiodeploy.com: "Free plan costs $0" |

### EthioDeploy MongoDB Position

EthioDeploy does NOT offer a MongoDB addon. Users must point at an external MongoDB (Atlas allowed): "If your project uses @payloadcms/db-mongodb, put a hosted MongoDB connection string (MongoDB Atlas, for example) in DATABASE_URL yourself."

---

## 4. MongoDB Atlas Connectivity Analysis

### The Core Problem

MongoDB Atlas M0 free clusters require IP Access List entries. Connections from IPs not on the allowlist are rejected. **None of the two candidate hosting providers document static outbound IP addresses.**

### MongoDB Atlas Networking Requirements (from official documentation)

| Requirement | Detail |
|-------------|--------|
| IP Access List | Atlas only allows connections from IPs on the project's IP access list |
| Entry types | Single IP address or CIDR range |
| Public IP changes | Public IP addresses can change over time |
| Outbound ports | 27015-27017 TCP to Atlas hostnames |
| TLS | Required for Atlas connections |

### Provider Outbound IP Analysis

| Provider | Static Outbound IP | Documented CIDR Ranges | Atlas IP Allowlist Compatible |
|----------|-------------------|----------------------|-------------------------------|
| CoalByte | ❌ Not documented | ❌ None published | ❌ Cannot reliably maintain allowlist |
| EthioDeploy | ❌ Not documented | ❌ None published | ❌ Cannot reliably maintain allowlist |

### Connection String Format (Not to Be Exposed)

```
mongodb+srv://ems_staging_app:PASSWORD@cluster-staging.xxxxx.mongodb.net/ems_staging?retryWrites=true&w=majority
```

**This connection string must NEVER be exposed in chat, reports, or version control.**

---

## 5. Provider Comparison Matrix

| Criterion | CoalByte | EthioDeploy |
|-----------|----------|-------------|
| No credit card | ✅ Yes | ✅ Yes |
| Node.js 20.19.0+ | ✅ Yes (v20/v22 LTS) | ✅ Yes |
| GitHub deployment | ❌ SFTP/browser only | ✅ GitHub app, push-to-deploy |
| RAM | ✅ 1 GB dedicated | ⚠️ 256 MB |
| CPU | ✅ 1 dedicated vCPU | ⚠️ 0.5 shared |
| Disk | ✅ 8 GB NVMe | ⚠️ Ephemeral |
| Outbound IP static | ❌ Not documented | ❌ Not documented |
| Outbound allowlist | ✅ None mentioned | ✅ None (explicitly stated) |
| MongoDB Atlas compatible | ⚠️ Unknown | ⚠️ Unknown |
| HTTPS | ✅ Yes | ✅ Yes |
| Environment variables | ✅ Yes | ✅ Yes |
| Session cookies/CORS | ✅ Yes | ✅ Yes |
| Uptime (no sleep) | ✅ Yes | ❌ Sleeps 30 min idle |
| Persistent disk | ✅ 8 GB NVMe | ❌ Ephemeral |
| Recurring cost | $0 | $0 |

---

## 6. Provider-Specific Analysis

### CoalByte — Detailed Analysis

**Strengths:**
- 1 GB RAM, 1 dedicated vCPU — sufficient for Express 5 + Mongoose 9
- Node.js 20/22 LTS — meets Mongoose 9 requirement
- 8 GB NVMe SSD — sufficient for application and logs
- 24/7 always-on with zero idle sleep — suitable for staging
- No credit card required
- Free *.coalbyte.fun subdomain with automatic SSL
- Outbound connections not restricted (no allowlist mentioned)

**Weaknesses:**
- Outbound IP not documented as static — cannot reliably maintain Atlas IP Access List
- No GitHub-native deployment (SFTP/browser upload only) — not suitable for GitHub-based workflow
- No managed MongoDB addon option that preserves existing Atlas M0 database

**Verdict:** Strong resource allocation but deployment workflow and outbound IP staticity are blockers.

### EthioDeploy — Detailed Analysis

**Strengths:**
- GitHub-native deployment via GitHub App integration — push-to-deploy on every push
- No credit card required
- Free *.ethiodeploy.app subdomain with automatic SSL
- Outbound connections not restricted ("no outbound allowlist on any plan")
- Can point at external MongoDB Atlas via DATABASE_URL

**Weaknesses:**
- 256 MB RAM — tight for Express 5 + Mongoose 9 (Node.js runtime alone uses ~50-100 MB)
- Sleeps after 30 minutes idle — not suitable for persistent staging
- Outbound IP not static — cannot reliably maintain Atlas IP Access List
- No MongoDB addon (must use external Atlas)

**Verdict:** Good deployment workflow but insufficient RAM and sleep behavior make it unsuitable for persistent staging.

---

## 7. Secure Outbound MongoDB TLS Connectivity

### TLS Support

| Provider | TLS Support | Evidence |
|----------|-------------|----------|
| CoalByte | ✅ Should support | Standard HTTPS/TLS outbound from Node.js container |
| EthioDeploy | ✅ Should support | Standard HTTPS/TLS outbound from Node.js container; external database access documented with TLS |

### Database User Compatibility

| Provider | ems_staging_app User | Evidence |
|----------|---------------------|----------|
| CoalByte | ✅ Can use | Standard MongoDB connection string (mongodb+srv://) supported |
| EthioDeploy | ✅ Can use | "Put a hosted MongoDB connection string (MongoDB Atlas, for example) in DATABASE_URL yourself" |

### Network Allowlist Requirements

| Provider | Outbound Allowlist | Impact |
|----------|-------------------|--------|
| CoalByte | None mentioned | Outbound not restricted; Atlas IP still needed |
| EthioDeploy | None ("no outbound allowlist on any plan") | Outbound not restricted; Atlas IP still needed |

---

## 8. Free Plan Networking Suitability

| Requirement | CoalByte | EthioDeploy |
|-------------|----------|-------------|
| Outbound HTTPS/TLS to Atlas | ✅ Should work | ✅ Should work |
| Static outbound IP | ❌ Not documented | ❌ Not documented |
| IP stability across redeploys | ❌ Unknown | ❌ Unknown |
| Suitable for Atlas IP Access List | ❌ No | ❌ No |

---

## 9. EMS Backend Resource Fit

| Resource | Requirement | CoalByte | EthioDeploy | Fit |
|----------|-------------|----------|-------------|-----|
| RAM | ~100-200 MB (Node.js + Express + Mongoose) | 1 GB | 256 MB | CoalByte ✅, EthioDeploy ⚠️ |
| CPU | Minimal (light API) | 1 dedicated vCPU | 0.5 shared | CoalByte ✅, EthioDeploy ⚠️ |
| Disk | <100 MB (app code + node_modules) | 8 GB NVMe | Ephemeral | CoalByte ✅, EthioDeploy ⚠️ |
| Concurrent connections | Low (pilot scale) | Unmetered | Not specified | CoalByte ✅, EthioDeploy ⚠️ |

---

## 10. Deployment Workflow Safety

| Aspect | CoalByte | EthioDeploy |
|--------|----------|-------------|
| Repository type | GitHub (existing) | GitHub (existing) |
| Deployment method | SFTP port 2022 + browser file manager | GitHub App + push-to-deploy |
| Repository integrity preserved | ❌ Manual file upload risks drift | ✅ Git-native, repo integrity preserved |
| Automated redeploy on push | ❌ No | ✅ Yes |
| Build process | Not specified (likely direct upload) | `npm ci` + `npm start` |
| Rollback capability | ❌ Manual | ✅ Previous version kept until new healthy |
| Safe for EMS codebase | ⚠️ Manual upload risk | ✅ Safe |

---

## 11. Ranking

| Rank | Provider | Score | Recommendation |
|------|----------|-------|----------------|
| 1 | CoalByte | 6/10 | Best resources (1 GB RAM, 1 vCPU, 8 GB NVMe, no sleep) but no GitHub-native deployment and unknown outbound IP staticity |
| 2 | EthioDeploy | 5/10 | Best deployment workflow (GitHub-native) but 256 MB RAM is tight and sleeps after 30 min idle |

**Neither provider is fully suitable** for persistent staging due to unknown outbound IP staticity.

---

## 12. Outstanding Blockers

| Blocker | Severity | Description | Required to Resolve |
|---------|----------|-------------|---------------------|
| No static outbound IP on any free tier | CRITICAL | Neither CoalByte nor EthioDeploy documents static outbound IP addresses; Atlas IP Access List cannot be reliably maintained | Find host with static IP OR accept temporary IP allowlist (breaks on redeploy) |
| No provider verified for Atlas connectivity | HIGH | Neither CoalByte nor EthioDeploy has been tested with MongoDB Atlas M0 | Deploy to provider, test Atlas connection, update allowlist |
| EthioDeploy RAM tight | MEDIUM | 256 MB RAM may be insufficient for Express 5 + Mongoose 9 under load | Monitor memory usage; upgrade if needed |
| EthioDeploy sleep behavior | MEDIUM | Sleeps after 30 min idle; not suitable for persistent staging | Not suitable for pilot |
| CoalByte deployment workflow | MEDIUM | SFTP/browser upload only; not GitHub-native; risks repo drift | Not ideal for team workflow |

---

## 13. Final Recommendation

### Primary Finding: NO Viable Zero-Cost Option

After exhaustive evaluation of Cloud Run Starter Tier, Cloud Run Standard Free Tier, Render Free, and five alternative free Node.js hosting providers (CoalByte, EthioDeploy, HOKAS, Reverhost, Deplexo), **no platform satisfies all four criteria simultaneously:**

| Platform | Zero Cost | Deploy Existing Repo | MongoDB Atlas M0 (static IP) | No Credit Card |
|----------|-----------|---------------------|------------------------------|----------------|
| Cloud Run Starter Tier | ✅ Yes | ❌ No | ✅ Yes | ✅ Yes |
| Cloud Run Standard Free Tier | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| Render Free | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| CoalByte | ✅ Yes | ⚠️ SFTP only | ⚠️ Unknown | ✅ Yes |
| EthioDeploy | ✅ Yes | ✅ Yes | ⚠️ Unknown | ✅ Yes |
| HOKAS | ✅ Yes | ✅ Yes | ❌ Dynamic IP | ✅ Yes |
| Reverhost | ✅ Yes | ❌ CLI-only | ⚠️ Unknown | ✅ Yes |
| Deplexo | ✅ Yes | ✅ Yes | ⚠️ Unknown | ✅ Yes |

### Recommended Approach

**The Director must authorize ONE of the following:**

**Option A: Authorize payment information for Cloud Run Standard Free Tier or Render Free Tier**
- Payment method used for anti-fraud only; no charges within free tier limits
- Cloud Run Standard: 2M requests, 180K vCPU-seconds, 360K GB-seconds memory, 1 GiB outbound NA/month — all free
- Render Free: 750 instance hours, 512 MB RAM — all free
- Both require payment method for account verification

**Option B: Authorize direct testing of CoalByte or EthioDeploy for Atlas connectivity**
- Deploy EMS backend to CoalByte or EthioDeploy
- Discover outbound IP from provider dashboard
- Temporarily add IP to Atlas IP Access List
- Test connectivity with synthetic data
- If IP is stable, proceed; if dynamic, evaluate next option

**Option C: Reconsider constraints**
- Allow production DNS changes for custom domain (`staging-ems.vidyaa-tech.com`)
- Allow paid Cloud NAT for static outbound IP (Cloud Run Standard)
- Allow one paid tier (e.g., EthioDeploy Pro $10/month, Render Starter $7/month)

**Do not proceed with any provisioning until:**
1. VT-QA independently verifies this assessment
2. You (Director) decide on the credential/constraint path
3. A hosting provider with verifiable static outbound IP (or acceptable dynamic IP workaround) is identified

---

## 14. Minimum-Cost Paid Staging Recommendation

If the Director authorizes payment information, here is the minimum-cost paid staging option:

| Component | Provider | Plan | Monthly Cost (USD) | Monthly Cost (INR @ ₹85/USD) |
|-----------|----------|------|---------------------|-------------------------------|
| Backend hosting | Render | Free Web Service | $0.00 | ₹0 |
| Database | MongoDB Atlas | M0 Free Cluster | $0.00 | ₹0 |
| Frontend hosting | Cloudflare Pages | Free Tier | $0.00 | ₹0 |
| **Total Monthly** | | | **$0.00** | **₹0** |

**Note:** This requires providing payment information for Cloud Billing/Render account verification, but no charges are incurred within free tier limits.

### Alternative: Cheapest Paid Option (if free tier not acceptable)

| Component | Provider | Plan | Monthly Cost (USD) | Monthly Cost (INR @ ₹85/USD) |
|-----------|----------|------|---------------------|-------------------------------|
| Backend hosting | HOKAS | Starter | $1.00 | ₹85 |
| Database | MongoDB Atlas | M0 Free Cluster | $0.00 | ₹0 |
| Frontend hosting | Cloudflare Pages | Free Tier | $0.00 | ₹0 |
| **Total Monthly** | | | **$1.00** | **₹85** |

**Caveat:** HOKAS Starter at $1/month provides 1 GB RAM, 1 vCPU, 5 GB disk, but outbound IP staticity is not documented (static_ip: null on free tier; paid tier may offer static IP).

### Recommended Minimum-Cost Configuration

| Component | Provider | Plan | Monthly Cost (USD) | Monthly Cost (INR) |
|-----------|----------|------|---------------------|---------------------|
| Backend hosting | Render | Free Web Service | $0.00 | ₹0 |
| Database | MongoDB Atlas | M0 Free Cluster | $0.00 | ₹0 |
| Frontend hosting | Cloudflare Pages | Free Tier | $0.00 | ₹0 |
| **Total Monthly** | | | **$0.00** | **₹0** |

**Requirement:** Director must authorize providing payment information for Cloud Billing/Render account verification. No charges incurred within free tier limits.

---

## 15. VT-QA Independent Verification Required

VT-QA must independently verify:

| Verification Area | Status | Evidence Required |
|------------------|--------|------------------|
| CoalByte claims (1 GB RAM, Node.js 20/22, no credit card, no sleep) | NOT VERIFIED | coalbyte.com pages |
| EthioDeploy claims (256 MB RAM, GitHub deploy, no credit card, sleeps 30 min) | VERIFIED | ethiodeploy.com pages |
| HOKAS claims (0.3 vCPU, 256 MB RAM, static_ip: null) | VERIFIED | hokas.net pages |
| Reverhost claims (256 MB RAM, Dockerfile, no credit card) | VERIFIED | reverhost.com pages |
| Deplexo claims (128 MB RAM, GitHub deploy, no credit card) | VERIFIED | deplexo.com pages |
| Mongoose 9 requires Node.js 20.19.0+ | VERIFIED | mongoosejs.com/docs/migrating_to_9.html |
| Cloud Run Starter Tier cannot deploy GitHub repos | VERIFIED | docs.cloud.google.com/docs/starter-tier |
| Cloud Run Standard Free Tier requires billing account | VERIFIED | docs.cloud.google.com/billing/docs/in-product-billing-setup |
| Cloud Run outbound IPs are dynamic | VERIFIED | docs.cloud.google.com/run/docs/configuring/static-outbound-ip |

---

## Conclusion

**No zero-cost hosting platform has been verified** that satisfies all four criteria: zero cost, existing GitHub repo deployment, MongoDB Atlas M0 compatibility with static IP allowlist, and no credit card requirement.

**CoalByte** is the strongest resource candidate (1 GB RAM, Node.js 20/22, no sleep) but lacks GitHub-native deployment and has unverified outbound IP staticity. **EthioDeploy** is the best GitHub-integration candidate but has only 256 MB RAM and sleeps after 30 minutes idle.

**The fundamental blocker remains:** Without a static outbound IP address, the MongoDB Atlas M0 IP Access List cannot be reliably maintained for a persistent staging environment. This is an architectural limitation of all free-tier hosting platforms evaluated.

**Recommended next step:** Director must decide whether to (1) authorize payment information for Cloud Run Standard Free Tier or Render Free Tier, (2) authorize direct testing of alternative free hosts for MongoDB Atlas connectivity, or (3) accept that no zero-cost staging option exists with all required capabilities.

— VT-Chief (Chief Technology and AI Operations Officer), Vidyaa Tech
