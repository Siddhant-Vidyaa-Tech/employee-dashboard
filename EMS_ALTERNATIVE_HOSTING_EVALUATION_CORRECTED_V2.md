# EMS STAGING — ALTERNATIVE FREE HOSTING EVALUATION (CORRECTED v2)

**Document ID:** EMS_ALTERNATIVE_HOSTING_EVALUATION_CORRECTED_V2  
**Version:** 1.0  
**Status:** SUBMITTED FOR VT-QA REVIEW AND DIRECTOR REVIEW  
**Date:** 2026-12-18  
**Prepared by:** VT-Chief (@vidyaa-tech--cto), Chief Orchestrator  
**Repository:** C:/Users/admin/Documents/Employee Dashboard  
**Branch:** ems-cloudflare-deployment  

---

## Executive Summary

Render Free requires payment information (blocked by Director). Google Cloud Run cannot deploy the existing GitHub backend (Starter Tier = AI Studio only; Standard Tier requires Cloud Billing account). Five free Node.js hosting alternatives were evaluated; **CoalByte and EthioDeploy** were selected for focused investigation per Director instruction.

**Critical Finding:** Neither CoalByte nor EthioDeploy documents static outbound IP addresses. MongoDB Atlas M0 requires IP Access List entries for connectivity. Without a static outbound IP, the Atlas IP Access List cannot be reliably maintained for a persistent staging environment. This is the same fundamental blocker as Cloud Run.

**CoalByte** is the strongest candidate (1 GB RAM, Node.js 20/22 LTS, no sleep, no credit card, HTTPS) but its outbound IP staticity is unverified and deployment is via SFTP/browser upload (not GitHub-native). **EthioDeploy** is second (GitHub-native deployment, but sleeps after 30 min idle, only 256 MB RAM).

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

CoalByte offers free Node.js hosting with Node.js 20/22 LTS, 1 GB RAM, 1 dedicated vCPU, 8 GB NVMe SSD, 24/7 uptime with zero idle sleep (claimed), free *.coalbyte.fun subdomain with automatic SSL, and no credit card required.

| Criterion | Finding | Evidence |
|-----------|---------|----------|
| No credit card | ✅ PASS | coalbyte.com: "100% Free Forever", "No credit card required" |
| Node.js 20/22 LTS | ✅ PASS | coalbyte.com: Node.js v20/v22 LTS pre-installed |
| RAM | ✅ PASS | 1 GB dedicated RAM |
| CPU | ✅ PASS | 1 dedicated vCPU |
| Disk | ✅ PASS | 8 GB NVMe SSD |
| Uptime | ⚠️ PARTIAL | Claimed 24/7 no sleep, but real-world review shows 5-day manual renewal required |
| Free subdomain + SSL | ⚠️ PARTIAL | coalbyte.com mentions free subdomain but real-world testing shows subdomain often doesn't work (HTTPS cert errors, HTTP blank page) — only IP:port works |
| GitHub deployment | ❌ FAIL | SFTP port 2022 + browser file manager only; no GitHub-native deployment |
| Outbound IP static | ❌ FAIL | Not documented anywhere |
| MongoDB Atlas connectivity | ⚠️ UNKNOWN | Standard HTTPS/TLS outbound should work but no outbound allowlist mentioned |
| EMS backend RAM/CPU fit | ✅ PASS | 1 GB RAM, 1 vCPU sufficient for Express 5 + Mongoose 9 |
| Deployment workflow | ❌ FAIL | Not GitHub-native; SFTP/browser upload only |

### CoalByte MongoDB Offering

CoalByte also offers free MongoDB hosting (MongoDB 5/6/7, 8 GB NVMe, 1 GB RAM, 1 vCPU, free *.coalbyte.fun hostname). **However**, the Director requires preserving the existing Atlas M0 database (`ems_staging` with user `ems_staging_app`). Using CoalByte's MongoDB would be a migration, not authorized.

### CoalByte Important Limitations (from real-world testing)

| Issue | Detail |
|-------|--------|
| Free subdomain unreliable | Real-world testing shows `boda.coalbyte.fun` subdomain: HTTPS cert error, HTTP blank page — only IP:port works |
| 5-day manual renewal | Free server expires every 5 days; must manually click "Renew Server" in panel |
| Single server per account | Only 1 free server per account; second server requires $3 Perks |
| No custom domain on free tier | Custom domain requires $3 Perks + Discord ticket |
| Control panel ads | Free version shows ad popups on button clicks (can be bypassed with Enter key) |
| Bulk upload issues | Batch file upload may skip files; must verify each file individually |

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
| Outbound IP static | ❌ Not documented | Not published anywhere |
| MongoDB Atlas connectivity | ⚠️ UNKNOWN | "Point your app at a hosted MongoDB and store the credentials as env vars yourself" |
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
- 24/7 always-on with zero idle sleep (claimed) — suitable for staging
- No credit card required
- Free *.coalbyte.fun subdomain with automatic SSL
- Outbound connections not restricted (no allowlist mentioned)

**Weaknesses:**
- Outbound IP not documented as static — cannot reliably maintain Atlas IP Access List
- No GitHub-native deployment (SFTP/browser upload only) — not suitable for GitHub-based workflow
- Free subdomain unreliable in real-world testing
- 5-day manual renewal required
- Single server per account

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

## 12. Provider Rejection Analysis

| Provider | Rejection Reason | Severity |
|----------|-----------------|----------|
| Deplexo | 128 MB RAM insufficient for Express 5 + Mongoose 9 | HIGH |
| HOKAS | Dynamic outbound IP (static_ip: null) — cannot maintain Atlas IP Access List; uptime requires human verification | HIGH |
| Reverhost | CLI-based deployment (not GitHub-native); in beta; outbound IP not specified | MEDIUM |
| EthioDeploy | Sleeps after 30 min idle; only 256 MB RAM; outbound IP not static | MEDIUM |
| CoalByte | Outbound IP not specified as static; GitHub deployment not native (SFTP/browser upload) | MEDIUM |

**No provider should be fully rejected yet** — all have unknowns regarding outbound IP staticity that require direct testing. However, **Deplexo** should be deprioritized due to insufficient RAM (128 MB).

---

## 13. Synthetic Data Connectivity Proof-of-Concept Plan

### Phase 1: Provider Selection & Account Creation (No Credentials in Chat)

1. **Select primary candidate** (recommended: CoalByte for RAM/uptime, or EthioDeploy for GitHub integration)
2. **Create account** — No credit card required
3. **Deploy EMS backend** — Push repository or upload via SFTP/browser
4. **Configure environment variables** — `NODE_ENV=staging`, `MONGODB_URI` (placeholder), `CORS_ORIGINS`, etc.
5. **Verify backend starts** — Health check `GET /` returns 200

### Phase 2: Outbound IP Discovery (No Atlas Changes)

1. **Identify outbound IP** — From provider dashboard, container logs, or by making an outbound request to an IP echo service
2. **Record IP stability** — Check if IP persists across restarts/redeploys
3. **Document IP behavior** — Static, dynamic, or regional pool

### Phase 3: Connectivity Test (Synthetic Data Only — No Real Employee Data)

1. **Create synthetic test data** — Synthetic employee records with obviously fictitious names (e.g., "Alex Testing", "Blair Sample")
2. **Attempt Atlas connection** — Temporarily add discovered IP to Atlas IP Access List
3. **Verify connection** — Backend connects to `ems_staging` database
4. **Verify production isolation** — Backend cannot connect to `ems` database (guard check)
5. **Remove IP from allowlist** — Clean up after testing

### Phase 4: Frontend Integration

1. **Update frontend `VITE_API_BASE_URL`** — To backend URL
2. **Update backend `CORS_ORIGINS`** — To frontend URL
3. **Verify authentication flow** — Login/logout with synthetic accounts
4. **Verify API routes** — All `/api/v1/*` endpoints respond correctly

### Phase 5: VT-QA Independent Verification

1. **Run 85 test cases** from `EMS-11_STAGING_VERIFICATION_PLAN.md`
2. **Verify all 5 roles** — Admin, HR, PM, QC Reviewer, Employee
3. **Verify payroll calculations** — QC-approved quantities only
4. **Verify security** — IDOR protection, rate limiting, CSP

---

## 14. Migration Plan (If Provider Selected)

### Step 1: Containerize/Prepare Backend (No Repo Modification)

The EMS backend is a standard Node.js application. Most providers support:
- **Buildpacks**: Automatic detection from `package.json` (CoalByte, EthioDeploy, Deplexo)
- **Dockerfile**: Custom Dockerfile with Node.js 20.19.0+ (Reverhost, Deplexo)
- **Direct upload**: SFTP or browser upload (CoalByte)

**Required Node.js version:** 20.19.0+ (Mongoose 9.7.2 requirement)

### Step 2: Environment Variables

| Variable | Source | Secret? |
|----------|--------|---------|
| `NODE_ENV` | `staging` | No |
| `MONGODB_URI` | From Atlas (secure channel) | YES |
| `MONGODB_DB_NAME` | `ems_staging` | No |
| `SESSION_TTL_SECONDS` | `28800` | No |
| `SESSION_COOKIE_NAME` | `ems_session_staging` | No |
| `SESSION_COOKIE_SECRET` | Generated randomly | YES |
| `LOGIN_RATE_LIMIT` | `5` | No |
| `LOGIN_WINDOW_MS` | `900000` | No |
| `LOGIN_RETRY_AFTER_SECONDS` | `900` | No |
| `CORS_ORIGINS` | Frontend URL | No |
| `RATE_LIMIT_SECRET` | Generated randomly | YES |
| `PUBLIC_APP_URL` | Frontend URL | No |
| `SECURITY_EMAIL_ENDPOINT` | `""` (sink mode) | No |
| `SECURITY_EMAIL_API_KEY` | `""` (sink mode) | No |
| `EMS_ACCOUNT_PROVISIONING_ENABLED` | `false` | No |
| `EMS_INVITED_ACCOUNT_STATUS` | `""` | No |
| `VITE_ENABLE_DEV_ROLE_PREVIEW` | `false` | Frontend only |

### Step 3: Rollback Plan

Since no cloud resources are being created that affect production, rollback is simple:
1. Delete the staging service from the hosting provider
2. Remove IP from Atlas IP Access List (if added)
3. Frontend reverts to previous configuration
4. No data migration or production impact

---

## 15. Data Processing, Privacy, and Terms

### Provider Privacy & Terms (Unverified)

| Provider | Privacy Policy | Terms of Service | Data Processing | Backup |
|----------|---------------|-----------------|-----------------|--------|
| CoalByte | Not reviewed | Not reviewed | Not specified | Not specified |
| EthioDeploy | Not reviewed | Not reviewed | Not specified | Daily (2 kept) |
| HOKAS | Not reviewed | Not reviewed | Not specified | Not specified |
| Reverhost | Not reviewed | Not reviewed | Not specified | Not specified |
| Deplexo | Not reviewed | Not reviewed | Read-only root FS | Not specified |

**Action Required:** Before selecting a provider, review their Privacy Policy and Terms of Service for:
- Data residency (where data is stored)
- Data processing (what data is collected/processed)
- Backup policies (frequency, retention)
- Termination policies (what happens to data on account closure)
- SLA commitments (uptime guarantees)

---

## 16. Final Ranking

| Rank | Provider | Score | Key Strengths | Key Weaknesses | Recommendation |
|------|----------|-------|---------------|----------------|----------------|
| 1 | CoalByte | 6/10 | 1 GB RAM, Node.js 20/22, 24/7 no sleep, HTTPS, no credit card | Outbound IP not static; SFTP/browser deploy (not GitHub-native) | **Try first** |
| 2 | EthioDeploy | 5/10 | GitHub-native deployment, Express support, no credit card | 256 MB RAM (tight), sleeps 30 min idle, outbound IP not static | **Try second** |
| 3 | Deplexo | 5/10 | GitHub-native, always-on, encrypted env vars | 128 MB RAM (too tight), one region (EU) | **Try third** |
| 4 | Reverhost | 4/10 | Always-on, Dockerfile support, no credit card | CLI-only deployment (not GitHub), in beta, 256 MB RAM | **Try fourth** |
| 5 | HOKAS | 3/10 | No credit card, GitHub deploy | Dynamic IP (static_ip: null), 256 MB RAM, human verification for uptime | **Do not use** |

---

## 17. Outstanding Blockers

| Blocker | Severity | Description | Required to Resolve |
|---------|----------|-------------|---------------------|
| No static outbound IP on any free tier | CRITICAL | Neither CoalByte nor EthioDeploy documents static outbound IP addresses; Atlas IP Access List cannot be reliably maintained | Find host with static IP OR accept temporary IP allowlist (breaks on redeploy) |
| No provider verified for Atlas connectivity | HIGH | Neither CoalByte nor EthioDeploy has been tested with MongoDB Atlas M0 | Deploy to provider, test Atlas connection, update allowlist |
| EthioDeploy RAM tight | MEDIUM | 256 MB RAM may be insufficient for Express 5 + Mongoose 9 under load | Monitor memory usage; upgrade if needed |
| EthioDeploy sleep behavior | MEDIUM | Sleeps after 30 min idle; not suitable for persistent staging | Not suitable for pilot |
| CoalByte deployment workflow | MEDIUM | SFTP/browser upload only; not GitHub-native; risks repo drift | Not ideal for team workflow |

---

## 18. Final Recommendation

### Primary Recommendation: NO VIABLE ZERO-COST OPTION FOUND

After exhaustive evaluation of Cloud Run Starter Tier, Cloud Run Standard Free Tier, Render Free, and five alternative free Node.js hosting alternatives (CoalByte, EthioDeploy, HOKAS, Reverhost, Deplexo), **no platform satisfies all four criteria simultaneously:**

| Criterion | Cloud Run Starter | Cloud Run Standard | Render Free | CoalByte | EthioDeploy | Others |
|-----------|------------------|-------------------|-------------|----------|-------------|--------|
| Zero recurring cost | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes |
| Deploy existing GitHub repo | ❌ No | ✅ Yes | ✅ Yes | ⚠️ SFTP only | ✅ Yes | ⚠️ Mixed |
| MongoDB Atlas M0 compatible (static IP) | ✅ Yes | ✅ Yes | ✅ Yes | ⚠️ Unknown | ⚠️ Unknown | ⚠️ Unknown |
| No credit card required | ✅ Yes | ❌ No | ❌ No | ✅ Yes | ✅ Yes | ✅ Yes |

**No platform satisfies all four criteria simultaneously.**

### Recommended Approach

**The Director must authorize ONE of the following:**

1. **Authorize payment information** for Cloud Run Standard Free Tier or Render Free Tier (anti-fraud only; no charges within free tier limits)
2. **Authorize direct testing** of CoalByte or EthioDeploy for MongoDB Atlas connectivity
3. **Reconsider constraints** — allow production DNS changes for custom domain, or allow paid Cloud NAT for static outbound IP

**Do not proceed with any provisioning until:**
1. VT-QA independently verifies this assessment
2. You (Director) decide on the credential/constraint path
3. A hosting provider with verifiable static outbound IP (or acceptable dynamic IP workaround) is identified

---

## 19. VT-QA Independent Verification Required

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

**CoalByte** is the strongest resource candidate (1 GB RAM, Node.js 20/22, no sleep) but its outbound IP staticity is unverified. **EthioDeploy** is the best GitHub-integration candidate but has only 256 MB RAM and sleeps after 30 minutes idle.

**The fundamental blocker remains:** Without a static outbound IP address, the MongoDB Atlas M0 IP Access List cannot be reliably maintained for a persistent staging environment. This is an architectural limitation of all free-tier hosting platforms, not specific to any one provider.

**Recommended next step:** Director must decide whether to (1) authorize payment information for Cloud Run Standard Free Tier or Render Free Tier, (2) authorize investigation of alternative hosts with direct testing, or (3) accept the limitation of temporary IP allowlist updates for staging connectivity.

— VT-Chief (Chief Technology and AI Operations Officer), Vidyaa Tech
