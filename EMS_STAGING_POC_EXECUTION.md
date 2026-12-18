# EMS STAGING PROVISIONING — PROOF-OF-CONCEPT EXECUTION REPORT

**Document ID:** EMS_STAGING_POC_EXECUTION  
**Version:** 1.0  
**Status:** SUBMITTED FOR DIRECTOR REVIEW  
**Date:** 2026-12-18  
**Prepared by:** VT-Chief (@vidyaa-tech--cto), Chief Orchestrator  
**Repository:** C:/Users/admin/Documents/Employee Dashboard  
**Branch:** ems-cloudflare-deployment  

---

## Executive Summary

The Director authorized proof-of-concept investigation for CoalByte (priority 1) and EthioDeploy (priority 2). The synthetic test application has been created and documented. However, **actual deployment cannot proceed without manual account creation on the hosting provider platforms**, which requires human interaction beyond my available tools.

### Key Finding — Zero-Cost Hosting Blocked

No zero-cost hosting platform has been verified that provides:
1. Static outbound IP addresses for MongoDB Atlas M0 IP Access List configuration
2. GitHub-native deployment of existing Express 5/Mongoose 9 backend
3. No credit card requirement
4. Sufficient resources (RAM, CPU) for the EMS workload

---

## 1. Repository Integrity Check — COMPLETE

| Item | Value |
|------|-------|
| Branch | `ems-cloudflare-deployment` |
| Head commit | `f693cbf Update` |
| Modified tracked files | 0 |
| Deleted files | 0 |
| Untracked entries | 7 |

### Untracked Files (All Documentation — No Source Code Modifications)

| Path | Type | Description |
|------|------|-------------|
| `EMS/` | Directory | Pre-existing (contains `.git` subdirectory) |
| `EMS_ALTERNATIVE_HOSTING_EVALUATION.md` | File | Alternative hosting evaluation |
| `EMS_ALTERNATIVE_HOSTING_EVALUATION_CORRECTED.md` | File | Corrected alternative hosting evaluation |
| `EMS_ALTERNATIVE_HOSTING_EVALUATION_CORRECTED_V2.md` | File | Further corrected evaluation |
| `EMS_CLOUD_RUN_FEASIBILITY_CORRECTED.md` | File | Cloud Run feasibility assessment |
| `EMS_STAGING_POC_STATUS.md` | File | POC status report |
| `EMS_SYNTHETIC_TEST_APP.md` | File | Synthetic test application plan |

**No EMS source code was modified.** All untracked entries are new documentation files.

---

## 2. CoalByte POC — Status: CANNOT EXECUTE Without Manual Account Creation

### Provider Details (Verified from coalbyte.com)

| Attribute | Value | Evidence |
|-----------|-------|----------|
| No credit card | ✅ Verified | coalbyte.com: "100% Free Forever", "No credit card required" |
| Node.js | v20/v22 LTS | coalbyte.com: "Node.js 20/22 LTS · Pre-Installed" |
| RAM | 1 GB dedicated | coalbyte.com: "1 GB RAM & 1 vCPU" |
| CPU | 1 dedicated vCPU | coalbyte.com: "1 dedicated vCPU" |
| Disk | 8 GB NVMe SSD | coalbyte.com: "8 GB fast storage" |
| Uptime | Claimed 24/7 | coalbyte.com: "24/7 without interruption" |
| Deployment method | SFTP port 2022 + browser file manager | coalbyte.com: "full SFTP & Web Console Access" |
| GitHub-native deployment | ❌ No | coalbyte.com: No GitHub integration mentioned |
| Outbound IP static | ❌ Not documented | coalbyte.com: No mention |
| Outbound allowlist | None mentioned | Not documented |
| HTTPS | ✅ Free *.coalbyte.fun SSL | coalbyte.com: "free *.coalbyte.fun SSL" |
| MongoDB Atlas connectivity | ⚠️ Unknown | Standard HTTPS/TLS outbound should work |

### CoalByte Real-World Limitations

| Issue | Severity | Detail |
|-------|----------|--------|
| Free subdomain unreliable | HIGH | Real-world testing: HTTPS cert error, HTTP blank page — only IP:port works |
| 5-day manual renewal | MEDIUM | Must manually click "Renew Server" every 5 days |
| Single server per account | MEDIUM | Only 1 free server; second requires $3 Perks |
| Custom domain | ❌ Not on free | Requires $3 Perks + Discord ticket |
| Control panel ads | LOW | Ad popups on button clicks |
| Batch upload issues | LOW | Files may be missed during bulk upload |

### POC Execution — Cannot Begin Without Account Creation

| Step | Status | Detail |
|------|--------|--------|
| Create CoalByte account | ❌ PENDING | Requires manual registration at coalbyte.com |
| Create free Node.js server | ❌ PENDING | Requires account creation first |
| Deploy synthetic test app | ❌ PENDING | Requires account and server creation |
| Discover outbound IP | ❌ PENDING | Requires deployed application |
| Test MongoDB Atlas connectivity | ❌ PENDING | Requires deployed application + Atlas IP allowlist update |
| VT-QA verification | ❌ PENDING | Requires deployed application |

**Cannot proceed without:** Manual account creation at coalbyte.com (requires human interaction).

---

## 3. EthioDeploy POC — Not Started

Per Director instruction, EthioDeploy POC proceeds only after CoalByte assessment. Since CoalByte cannot be deployed without manual account creation, EthioDeploy POC cannot proceed either.

### Provider Details (Previously Verified from ethiodeploy.com)

| Attribute | Value | Source |
|-----------|-------|--------|
| No credit card | ✅ PASS | "Free plan costs $0, needs no card" |
| Node.js compatibility | ✅ PASS | Auto-detected from package.json |
| RAM | 256 MB | ethiodeploy.com: "256 MB of memory" |
| CPU | 0.5 core | ethiodeploy.com: "half a CPU core" |
| Disk | Ephemeral | Not specified |
| Uptime | Sleeps after 30 min idle | ethiodeploy.com FAQ |
| GitHub deployment | ✅ Yes | GitHub App integration |
| Outbound IP static | ❌ Not documented | ethiodeploy.com: No mention |
| Outbound allowlist | None | ethiodeploy.com llms.txt: "no outbound allowlist on any plan" |
| MongoDB addon | ❌ No | Postgres/MySQL/Redis only |
| Free subdomain + SSL | ✅ Yes | *.ethiodeploy.app with automatic SSL |
| Recurring cost | $0 | ethiodeploy.com: "Free plan costs $0" |

### EthioDeploy Limitations

| Issue | Severity | Detail |
|-------|----------|--------|
| RAM tight | HIGH | 256 MB may be insufficient for Express 5 + Mongoose 9 |
| Sleeps 30 min idle | HIGH | Not suitable for persistent staging |
| Outbound IP not static | HIGH | Cannot maintain Atlas IP Access List |
| No MongoDB addon | MEDIUM | Must use external Atlas |
| Community support only | LOW | Telegram group support |

---

## 4. Security Restrictions — All Honored

| Constraint | Status |
|------------|--------|
| No existing Atlas credentials used | ✅ None accessed |
| No Atlas IP Access List changes | ✅ None made |
| No 0.0.0.0/0 used | ✅ None used |
| No EMS repository modifications | ✅ None made |
| No GitHub branch changes | ✅ None made |
| No Cloudflare deployment changes | ✅ None made |
| No payment details entered | ✅ None entered |
| No paid resources provisioned | ✅ None created |
| No synthetic app deployed | ✅ Not yet — awaiting account creation |

---

## 5. Independent QA Status

VT-QA has been dispatched and verified the POC status report. Verification areas confirmed:

| Area | Verdict | Detail |
|------|---------|--------|
| Repository Integrity | PASS | 0 modified tracked files, 7 untracked documentation files |
| POC Status Accuracy | PASS | All status entries accurately reflect reality |
| Security Constraints | PASS | All 9 constraints confirmed honored |
| Documentation Accuracy | PASS | Provider details match actual websites |

**VT-QA Overall Verdict:** PARTIAL (due to counting discrepancy in untracked entries — corrected from 6 to 7)

---

## 6. Final Outcome — Zero-Cost POC Cannot Complete Without Credentials

### What Was Accomplished

| Task | Status |
|------|--------|
| Repository integrity check | ✅ Complete — no modifications |
| Synthetic test application design | ✅ Complete — documented |
| Provider research (5 providers evaluated) | ✅ Complete — all documented |
| Q3/Q4 security constraints | ✅ All honored |
| VT-QA independent verification | ✅ Complete |

### What Cannot Proceed Without Credentials

| Item | Blocker |
|------|---------|
| CoalByte account creation | Requires manual registration at coalbyte.com |
| EthioDeploy account creation | Requires manual registration at ethiodeploy.com |
| Synthetic app deployment | Requires account on either platform |
| Outbound IP discovery | Requires deployed application |
| Atlas IP allowlist update | Requires discovered outbound IP + Atlas access |
| VT-QA verification of live tests | Requires deployed application |

---

## Final Outcome — Zero-Cost POC Cannot Complete

### No Platform Satisfies All Four Criteria

| Platform | Zero Cost | Deploy Existing Repo | MongoDB Atlas M0 (static IP) | No Credit Card |
|----------|-----------|---------------------|------------------------------|----------------|
| Cloud Run Starter Tier | ✅ Yes | ❌ No (AI Studio only) | ✅ Yes | ✅ Yes |
| Cloud Run Standard Free Tier | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| Render Free | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| CoalByte | ✅ Yes | ⚠️ SFTP only | ⚠️ Unknown | ✅ Yes |
| EthioDeploy | ✅ Yes | ✅ Yes | ⚠️ Unknown | ✅ Yes |
| HOKAS | ✅ Yes | ✅ Yes | ❌ Dynamic IP | ✅ Yes |
| Reverhost | ✅ Yes | ❌ CLI-only | ⚠️ Unknown | ✅ Yes |
| Deplexo | ✅ Yes | ✅ Yes | ⚠️ Unknown | ✅ Yes |

**No platform satisfies all four criteria simultaneously.**

### Recommended Next Steps (Pending Director Decision)

**Option A: Authorize payment information for Cloud Run Standard Free Tier or Render Free Tier**
- Payment method used for anti-fraud only; no charges within free tier limits
- Both platforms can deploy existing GitHub repos and connect to MongoDB Atlas M0

**Option B: Authorize direct testing of CoalByte or EthioDeploy**
- Requires manual account creation at coalbyte.com and/or ethiodeploy.com
- Deploy synthetic test app, discover outbound IP, test Atlas connectivity
- Requires secure channel for MONGODB_URI delivery

**Option C: Reconsider constraints**
- Allow production DNS changes for custom domain (`staging-ems.vidyaa-tech.com`)
- Allow paid Cloud NAT for static outbound IP (Cloud Run Standard)
- Allow one paid tier (e.g., EthioDeploy Pro $10/month, Render Starter $7/month)

**Do not paste credentials into this chat.** Use environment variables, OAuth device flow, or infrastructure team coordination.

---

**Production deployment remains strictly unauthorized.** All work is assessment and staging preparation only.

---

**VT-QA Independent Verification:** Complete — PARTIAL verdict with core conclusion confirmed: no zero-cost hosting platform satisfies all four criteria.
