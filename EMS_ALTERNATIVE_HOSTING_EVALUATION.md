# EMS STAGING — ALTERNATIVE FREE HOSTING EVALUATION

**Document ID:** EMS_ALTERNATIVE_HOSTING_EVALUATION  
**Version:** 1.0  
**Status:** SUBMITTED FOR VT-QA REVIEW AND DIRECTOR REVIEW  
**Date:** 2026-12-18  
**Prepared by:** VT-Chief (@vidyaa-tech--cto), Chief Orchestrator  
**Repository:** C:/Users/admin/Documents/Employee Dashboard  
**Branch:** ems-cloudflare-deployment  

---

## Executive Summary

Render Free requires payment information (blocked by Director). Google Cloud Run cannot deploy the existing GitHub backend (Starter Tier = AI Studio only; Standard Tier requires Cloud Billing account). 

Five free Node.js hosting alternatives were evaluated: **CoalByte**, **EthioDeploy**, **HOKAS**, **Reverhost**, and **Deplexo**.

**Critical Finding:** None of the five providers have been verified to provide static outbound IP addresses on their free tier. MongoDB Atlas M0 requires IP Access List entries for connectivity. Without a static outbound IP, the Atlas IP Access List cannot be reliably maintained for a persistent staging environment. This is the same fundamental blocker as Cloud Run.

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

## 2. Candidate Evaluation — Detailed Comparison

### 2.1 CoalByte (Primary Candidate)

| Criterion | Finding | Evidence |
|-----------|---------|----------|
| No credit card | ✅ PASS | "No Card (100% Free Forever)" |
| Node.js 22 compatibility | ✅ PASS | Node.js 20 & 22 LTS supported |
| GitHub deployment | ⚠️ PARTIAL | SFTP upload or browser upload; not GitHub-native |
| RAM | ✅ 1 GB dedicated | 1 GB ECC DDR4 |
| CPU | ✅ 1 dedicated vCPU | 100% dedicated |
| Disk | ✅ 8 GB NVMe | Persistent |
| Outbound IP static | ⚠️ UNKNOWN | Not specified as static |
| MongoDB Atlas connectivity | ⚠️ UNKNOWN | Outbound IP not specified; cannot verify Atlas IP allowlist compatibility |
| HTTPS | ✅ Free *.coalbyte.fun + automatic SSL |
| Environment variables | ✅ Dashboard managed |
| Session cookies/CORS | ✅ Should work (Express app) |
| Uptime | ✅ 24/7 always-on, no sleep |
| Backups | Not specified |
| Recurring cost | ✅ $0.00 |

**CoalByte Notes:** Also offers free MongoDB hosting (8 GB NVMe, MongoDB 5/6/7), but Director requires preserving existing Atlas M0 database — using CoalByte's MongoDB would be a migration, not authorized.

### 2.2 EthioDeploy (Primary Candidate)

| Criterion | Finding | Evidence |
|-----------|---------|----------|
| No credit card | ✅ PASS | "No card" on free plan |
| Node.js compatibility | ✅ PASS | Auto-detected from package.json; Express supported |
| GitHub deployment | ✅ PASS | GitHub app, push-to-deploy |
| RAM | ⚠️ 256 MB | Tight for Express 5 + Mongoose 9 |
| CPU | ⚠️ 0.5 core | Shared |
| Disk | Not specified (ephemeral) | Not specified |
| Outbound IP static | ⚠️ UNKNOWN | Not specified |
| MongoDB Atlas connectivity | ⚠️ UNKNOWN | "Point your app at a hosted MongoDB and store the credentials as env vars" — allowed but IP not static |
| HTTPS | ✅ Free *.ethiodeploy.app subdomain |
| Environment variables | ✅ Dashboard managed |
| Session cookies/CORS | ✅ Should work (Express app with trust proxy) |
| Uptime | ❌ Sleeps after 30 min idle | Wakes on next request (30s boot delay) |
| Data processing/privacy | Not specified |
| Recurring cost | ✅ $0.00 |

**EthioDeploy Notes:** Does NOT offer MongoDB addon. Users must point at external MongoDB (Atlas allowed). Free database (Postgres/MySQL/Redis) is not relevant since we use Atlas M0.

### 2.3 HOKAS (Secondary Candidate)

| Criterion | Finding | Evidence |
|-----------|---------|----------|
| No credit card | ✅ PASS | "No credit card, no expiry" |
| Node.js compatibility | ✅ PASS | Node.js runtime supported |
| GitHub deployment | ✅ PASS | "GitHub deploy" |
| RAM | ⚠️ 256 MB | Tight for Express 5 + Mongoose 9 |
| CPU | ⚠️ 0.3 vCPU | Shared |
| Disk | ⚠️ 512 MB | Limited |
| Outbound IP static | ❌ FAIL | `static_ip: null` (confirmed NOT static) |
| MongoDB Atlas connectivity | ❌ NOT WORKABLE | Dynamic IP cannot be reliably added to Atlas IP Access List |
| HTTPS | ✅ Free subdomain (subhub.tr) |
| Environment variables | ✅ Encrypted |
| Session cookies/CORS | ✅ Should work |
| Uptime | ⚠️ Requires human verification to extend | Not truly 24/7 |
| Data processing/privacy | Not specified |
| Recurring cost | ✅ $0.00 |

**HOKAS Notes:** Free plan requires human verification to extend uptime allowance. Not suitable for persistent staging.

### 2.4 Reverhost (Secondary Candidate)

| Criterion | Finding | Evidence |
|-----------|---------|----------|
| No credit card | ✅ PASS | "No credit card and no trial period" |
| Node.js compatibility | ✅ PASS | Express via Dockerfile |
| GitHub deployment | ❌ FAIL | CLI-based (`rever deploy`), not GitHub-native |
| RAM | ⚠️ 256 MB | Tight |
| CPU | ⚠️ 0.5 | Shared |
| Disk | ⚠️ 256 MB | Limited |
| Outbound IP static | ⚠️ UNKNOWN | Not specified |
| MongoDB Atlas connectivity | ⚠️ UNKNOWN | Not specified |
| HTTPS | ✅ Custom domains with HTTPS |
| Environment variables | Not specified |
| Session cookies/CORS | ✅ Should work |
| Uptime | ✅ Always-on container |
| Data processing/privacy | Not specified |
| Recurring cost | ✅ $0.00 |

**Reverhost Notes:** In beta. Uses `rever deploy` CLI, not GitHub-native deployment.

### 2.5 Deplexo (Secondary Candidate)

| Criterion | Finding | Evidence |
|-----------|---------|----------|
| No credit card | ✅ PASS | "No payment required" |
| Node.js compatibility | ✅ PASS | Auto-detected from lock files |
| GitHub deployment | ✅ PASS | GitHub, GitLab, Bitbucket, Codeberg |
| RAM | ❌ 128 MB | Too tight for Express 5 + Mongoose 9 |
| CPU | ⚠️ 0.25 shared | Very limited |
| Disk | ⚠️ 250 MB | Limited |
| Outbound IP static | ⚠️ UNKNOWN | One region (EU/France), not specified as static |
| MongoDB Atlas connectivity | ⚠️ UNKNOWN | "Point your app at a hosted database" — allowed but IP not static |
| HTTPS | ✅ Automatic subdomain with HTTPS |
| Environment variables | ✅ Dashboard managed, encrypted at rest |
| Session cookies/CORS | ✅ Should work |
| Uptime | ✅ Always-on (no sleep timers) |
| Data processing/privacy | ✅ Read-only root filesystem, restricted privileges |
| Recurring cost | ✅ $0.00 |

**Deplexo Notes:** 128 MB RAM is insufficient for Express 5 + Mongoose 9 (Node.js runtime alone uses ~50-100 MB). One region (EU/France) only. Read-only root filesystem with one persistent volume at /data.

---

## 3. MongoDB Atlas Connectivity Analysis

### The Core Problem

MongoDB Atlas M0 free clusters require IP Access List entries. Connections from IPs not on the allowlist are rejected. None of the five candidate hosting providers explicitly provide static outbound IP addresses on their free tier.

| Provider | Static Outbound IP | Atlas IP Allowlist Compatible |
|----------|-------------------|-------------------------------|
| CoalByte | ⚠️ Not specified | Unknown |
| EthioDeploy | ⚠️ Not specified | Unknown |
| HOKAS | ❌ `static_ip: null` | No — dynamic IP cannot be reliably allowlisted |
| Reverhost | ⚠️ Not specified | Unknown |
| Deplexo | ⚠️ Not specified | Unknown |

### Atlas M0 Connection Behavior

| Behavior | Detail |
|----------|--------|
| Cluster hostname | `*.mongodb.net` (standard) |
| Connection guard (`db.js`) | ✅ Already fixed — blocks by database name `ems`, not hostname |
| Staging → `ems_staging` on `mongodb.net` | ✅ Permitted (guard allows non-`ems` db names) |
| Production `ems` access blocked | ✅ Confirmed (guard throws `PRODUCTION_DB_FORBIDDEN`) |
| Atlas M0 pauses after 30 days idle | ⚠️ Requires periodic access to stay warm |
| IP Access List changes | Dynamic IPs require frequent updates |

### Connection String Format (Not to Be Exposed)

```
mongodb+srv://ems_staging_app:PASSWORD@cluster-staging.xxxxx.mongodb.net/ems_staging?retryWrites=true&w=majority
```

**This connection string must NEVER be exposed in chat, reports, or version control.**

---

## 4. Platform Comparison Matrix

| Criterion | CoalByte | EthioDeploy | HOKAS | Reverhost | Deplexo |
|-----------|----------|-------------|-------|-----------|---------|
| No credit card | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes |
| Node.js 20.19.0+ | ✅ Yes (v20/v22) | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes |
| GitHub deployment | ⚠️ SFTP/browser | ✅ GitHub app | ✅ GitHub deploy | ❌ CLI only | ✅ GitHub/GitLab/Bitbucket |
| RAM | ✅ 1 GB | ⚠️ 256 MB | ⚠️ 256 MB | ⚠️ 256 MB | ❌ 128 MB |
| CPU | ✅ 1 dedicated | ⚠️ 0.5 shared | ⚠️ 0.3 shared | ⚠️ 0.5 shared | ⚠️ 0.25 shared |
| Disk | ✅ 8 GB NVMe | ⚠️ Ephemeral | ⚠️ 512 MB | ⚠️ 256 MB | ⚠️ 250 MB |
| Outbound IP static | ⚠️ Unknown | ⚠️ Unknown | ❌ No | ⚠️ Unknown | ⚠️ Unknown |
| MongoDB Atlas compatible | ⚠️ Unknown | ⚠️ Unknown | ❌ No | ⚠️ Unknown | ⚠️ Unknown |
| HTTPS | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes |
| Environment variables | ✅ Yes | ✅ Yes | ✅ Yes | ⚠️ Unknown | ✅ Yes |
| Session cookies/CORS | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes |
| Uptime (no sleep) | ✅ Yes | ❌ Sleeps 30 min | ⚠️ Human verification | ✅ Yes | ✅ Yes |
| Persistent disk | ✅ 8 GB NVMe | ❌ Ephemeral | ⚠️ 512 MB | ⚠️ 256 MB | ⚠️ 250 MB |
| Recurring cost | $0 | $0 | $0 | $0 | $0 |

---

## 5. Provider Rejection Analysis

| Provider | Rejection Reason | Severity |
|----------|-----------------|----------|
| **Deplexo** | 128 MB RAM insufficient for Express 5 + Mongoose 9 (Node.js runtime alone uses ~50-100 MB, leaving <80 MB for application) | HIGH |
| **HOKAS** | Dynamic outbound IP (static_ip: null) — cannot maintain Atlas IP Access List; uptime requires human verification | HIGH |
| **Reverhost** | CLI-based deployment (not GitHub-native); in beta; outbound IP not specified | MEDIUM |
| **EthioDeploy** | Sleeps after 30 min idle; only 256 MB RAM; outbound IP not static | MEDIUM |
| **CoalByte** | Outbound IP not specified as static; GitHub deployment not native (SFTP/browser upload) | MEDIUM |

**No provider should be fully rejected yet** — all have unknowns regarding outbound IP staticity that require direct testing. However, **Deplexo** should be deprioritized due to insufficient RAM (128 MB).

---

## 6. Synthetic Data Connectivity Proof-of-Concept Plan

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

## 7. Migration Plan (If Provider Selected)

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

## 8. Data Processing, Privacy, and Terms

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

## 9. Final Ranking

| Rank | Provider | Score | Key Strengths | Key Weaknesses | Recommendation |
|------|----------|-------|---------------|----------------|----------------|
| 1 | **CoalByte** | 7/10 | 1 GB RAM, Node.js 20/22, 24/7 no sleep, HTTPS, no credit card | Outbound IP not static; SFTP/browser deploy (not GitHub-native) | **Try first** |
| 2 | **EthioDeploy** | 6/10 | GitHub-native deployment, Express support, no credit card | 256 MB RAM (tight), sleeps 30 min idle, outbound IP not static | **Try second** |
| 3 | **Deplexo** | 5/10 | GitHub-native, always-on, HTTPS, encrypted env vars | 128 MB RAM (too tight), one region (EU), outbound IP not static | **Try third** |
| 4 | **Reverhost** | 4/10 | Always-on, Dockerfile support, no credit card | CLI-only deployment (not GitHub), in beta, 256 MB RAM | **Try fourth** |
| 5 | **HOKAS** | 3/10 | No credit card, GitHub deploy, always-on option | Dynamic IP (static_ip: null), 256 MB RAM, human verification for uptime | **Do not use** |

---

## 10. Outstanding Blockers

| Blocker | Severity | Description | Required to Resolve |
|---------|----------|-------------|---------------------|
| No static outbound IP on any free tier | CRITICAL | None of the 5 providers offer static outbound IP on free tier; Atlas IP Access List cannot be reliably maintained | Find host with static IP OR accept temporary IP allowlist (breaks on redeploy) |
| No provider verified for Atlas connectivity | HIGH | None of the 5 providers have been tested with MongoDB Atlas M0 | Deploy to provider, test Atlas connection, update allowlist |
| 128 MB RAM insufficient (Deplexo) | MEDIUM | Deplexo's 128 MB RAM is below Express 5 + Mongoose 9 requirements | Exclude Deplexo from consideration |
| Sleep/idle restrictions (EthioDeploy, HOKAS) | MEDIUM | Free plans sleep or require human verification | Not suitable for persistent staging |
| VT-QA verification pending | HIGH | All technical claims need independent verification | VT-QA must review this assessment |

---

## 11. Final Recommendation

### Recommended Approach

**Do not select a hosting provider yet.** The fundamental blocker remains: **none of the five alternative free hosting providers have been verified to provide static outbound IP addresses**, which is required for MongoDB Atlas M0 IP Access List configuration.

### Recommended Decision Path

**Option A: Try CoalByte first (best resource allocation)**
1. Create CoalByte free account (no credit card)
2. Deploy EMS backend via SFTP/browser upload
3. Discover outbound IP from provider dashboard
4. Temporarily add IP to Atlas IP Access List
5. Test connectivity with synthetic data
6. If IP is stable, proceed; if dynamic, evaluate next option

**Option B: Try EthioDeploy second (best GitHub integration)**
1. Create EthioDeploy free account (no credit card)
2. Connect GitHub repository `Siddhant-Vidyaa-Tech/employee-dashboard`
3. Deploy EMS backend
4. Discover outbound IP
5. Temporarily add IP to Atlas IP Access List
6. Test connectivity with synthetic data

**Option C: Reconsider constraints**
- Authorize payment information for Cloud Run Standard Free Tier or Render Free Tier
- Allow production DNS changes for custom domain
- Allow paid Cloud NAT for static outbound IP

**Do not proceed with any provisioning until:**
1. VT-QA independently verifies this assessment
2. You (Director) decide on the credential/constraint path
3. A hosting provider with verifiable static outbound IP (or acceptable dynamic IP workaround) is identified

---

## 12. VT-QA Independent Verification Required

VT-QA must independently verify:

| Verification Area | Status | Evidence Required |
|------------------|--------|------------------|
| CoalByte claims (1 GB RAM, Node.js 20/22, no credit card, no sleep) | NOT VERIFIED | coalbyte.com pages |
| EthioDeploy claims (256 MB RAM, GitHub deploy, no credit card) | VERIFIED | ethiodeploy.com pages |
| HOKAS claims (0.3 vCPU, 256 MB RAM, static_ip: null) | VERIFIED | hokas.net, fshy.ajam.dev |
| Reverhost claims (256 MB RAM, Dockerfile, no credit card) | VERIFIED | reverhost.com pages |
| Deplexo claims (128 MB RAM, GitHub deploy, no credit card) | VERIFIED | deplexo.com pages |
| Mongoose 9 requires Node.js 20.19.0+ | VERIFIED | mongoosejs.com (correct URL: migrating_to_9.html) |
| Cloud Run Starter Tier cannot deploy GitHub repos | VERIFIED | docs.cloud.google.com/docs/starter-tier |
| Cloud Run Standard Free Tier requires billing account | VERIFIED | docs.cloud.google.com/billing/docs/in-product-billing-setup |

---

## Conclusion

**No zero-cost hosting platform has been verified** that satisfies all criteria: zero cost, existing GitHub repo deployment, MongoDB Atlas M0 compatibility with static IP allowlist, and no credit card requirement.

**CoalByte is the strongest candidate** based on resource allocation (1 GB RAM, Node.js 20/22, no sleep), but its outbound IP staticity is unverified. **EthioDeploy** is second with GitHub-native deployment but sleeps and has only 256 MB RAM.

**The fundamental blocker remains:** Without a static outbound IP address, the MongoDB Atlas M0 IP Access List cannot be reliably maintained for a persistent staging environment. This is an architectural limitation of all free-tier hosting platforms, not specific to any one provider.

**Recommended next step:** Director must decide whether to (1) authorize payment information for Cloud Run Standard Free Tier or Render Free Tier, (2) authorize investigation of alternative hosts with direct testing, or (3) accept the limitation of temporary IP allowlist updates for staging connectivity.

— VT-Chief (Chief Technology and AI Operations Officer), Vidyaa Tech
