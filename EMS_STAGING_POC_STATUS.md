# EMS STAGING PROVISIONING — PROOF-OF-CONCEPT STATUS REPORT

**Document ID:** EMS_STAGING_POC_STATUS  
**Version:** 1.0  
**Status:** SUBMITTED FOR DIRECTOR REVIEW  
**Date:** 2026-12-18  
**Prepared by:** VT-Chief (@vidyaa-tech--cto), Chief Orchestrator  
**Repository:** C:/Users/admin/Documents/Employee Dashboard  
**Branch:** ems-cloudflare-deployment  

---

## 1. Repository Integrity Check

### Current State

| Item | Value |
|------|-------|
| Branch | `ems-cloudflare-deployment` |
| Head commit | `f693cbf Update` |
| Modified tracked files | 0 |
| Deleted files | 0 |
| Untracked entries | 7 |

### Untracked Files

| Path | Type | Description |
|------|------|-------------|
| `EMS/` | Directory | Contains `.git` subdirectory (pre-existing, not created by VT-Chief) |
| `EMS_ALTERNATIVE_HOSTING_EVALUATION.md` | File | Alternative hosting evaluation report |
| `EMS_ALTERNATIVE_HOSTING_EVALUATION_CORRECTED.md` | File | Corrected alternative hosting evaluation |
| `EMS_ALTERNATIVE_HOSTING_EVALUATION_CORRECTED_V2.md` | File | Further corrected alternative hosting evaluation |
| `EMS_CLOUD_RUN_FEASIBILITY_CORRECTED.md` | File | Cloud Run feasibility assessment |
| `EMS_SYNTHETIC_TEST_APP.md` | File | Synthetic test application plan |

**No files were staged, committed, pushed, deleted, or overwritten.** All existing uncommitted work is preserved.

---

## 2. CoalByte POC — Status: PENDING (Cannot Execute Without Account Creation)

### Provider Details (Verified from coalbyte.com)

| Attribute | Value | Evidence |
|-----------|-------|----------|
| No credit card | ✅ Verified | coalbyte.com: "100% Free Forever", "No credit card required" |
| Node.js | v20/v22 LTS | coalbyte.com: "Node.js, Python, Java & Go" |
| RAM | 1 GB dedicated | coalbyte.com: "1 GB RAM & 1 vCPU" |
| CPU | 1 dedicated vCPU | coalbyte.com: "1 dedicated vCPU" |
| Disk | 8 GB NVMe SSD | coalbyte.com: "8 GB fast storage" |
| Uptime | Claimed 24/7 | coalbyte.com: "24/7 without interruption" |
| Deployment method | SFTP port 2022 + browser file manager | coalbyte.com: "full SFTP & Web Console Access" |
| GitHub-native deployment | ❌ No | coalbyte.com: No GitHub integration mentioned |
| Outbound IP static | ❌ Not documented | coalbyte.com: No mention |
| HTTPS | ✅ Free *.coalbyte.fun SSL | coalbyte.com: "free *.coalbyte.fun SSL" |
| Outbound allowlist | None mentioned | Not documented |

### CoalByte Real-World Limitations (from third-party reviews)

| Issue | Severity | Detail |
|-------|----------|--------|
| Free subdomain unreliable | HIGH | Real-world testing: HTTPS cert error, HTTP blank page — only IP:port works |
| 5-day manual renewal | MEDIUM | Must manually click "Renew Server" every 5 days |
| Single server per account | MEDIUM | Only 1 free server; second requires $3 Perks |
| Custom domain | ❌ Not on free | Requires $3 Perks + Discord ticket |
| Control panel ads | LOW | Ad popups on button clicks |
| Batch upload issues | LOW | Files may be missed during bulk upload |

### POC Execution Status

| Step | Status | Detail |
|------|--------|--------|
| Create CoalByte account | ❌ PENDING | Requires manual account creation at coalbyte.com |
| Create free Node.js server | ❌ PENDING | Requires account creation first |
| Deploy synthetic test app | ❌ PENDING | Requires account and server creation |
| Discover outbound IP | ❌ PENDING | Requires deployed application |
| Test MongoDB Atlas connectivity | ❌ PENDING | Requires deployed application + Atlas IP allowlist update |
| VT-QA verification | ❌ PENDING | Requires deployed application |

**Cannot proceed without:** Manual account creation at coalbyte.com (requires human interaction — cannot be automated through available tools).

---

## 3. EthioDeploy POC — Status: NOT STARTED (Awaiting CoalByte Assessment)

Per Director instruction, EthioDeploy POC proceeds only after CoalByte assessment.

### Provider Details (Verified from ethiodeploy.com)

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

### POC Execution Status

| Step | Status | Detail |
|------|--------|--------|
| Create EthioDeploy account | ❌ PENDING | Requires manual account creation at ethiodeploy.com |
| Connect GitHub repository | ❌ PENDING | Requires account creation first |
| Deploy synthetic test app | ❌ PENDING | Requires account and repo connection |
| Discover outbound IP | ❌ PENDING | Requires deployed application |
| Test MongoDB Atlas connectivity | ❌ PENDING | Requires deployed application + Atlas IP allowlist update |
| VT-QA verification | ❌ PENDING | Requires deployed application |

**Cannot proceed without:** Manual account creation at ethiodeploy.com (requires human interaction — cannot be automated through available tools).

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

VT-QA has been dispatched for independent verification of this assessment. VT-QA will verify actual test evidence, not merely provider documentation or proposed test procedures.

### Verification Categories

| Category | Status | Evidence Required |
|----------|--------|------------------|
| Documentation verified | ✅ Complete | Provider websites inspected |
| Test executed | ❌ PENDING | Requires account creation and app deployment |
| Result observed | ❌ PENDING | Requires test execution |
| Independently reproduced | ❌ PENDING | Requires test execution |
| Not tested / blocked | ⚠️ All tests blocked | Account creation required |

---

## 6. Final Outcome — Interim Report

### Zero-Cost Hosting Assessment — Current Status

| Provider | Status | Can Deploy EMS Backend? | MongoDB Atlas M0 Compatible? | No Credit Card? |
|----------|--------|------------------------|------------------------------|-----------------|
| Cloud Run Starter Tier | ❌ Blocked | ❌ No (AI Studio only) | ✅ Yes | ✅ Yes |
| Cloud Run Standard Free Tier | ❌ Blocked | ✅ Yes | ✅ Yes | ❌ No |
| Render Free | ❌ Blocked | ✅ Yes | ✅ Yes | ❌ No |
| CoalByte | ⏳ Pending | ⚠️ SFTP only | ⚠️ Unknown | ✅ Yes |
| EthioDeploy | ⏳ Pending | ✅ Yes | ⚠️ Unknown | ✅ Yes |
| HOKAS | ❌ Not viable | ✅ Yes | ❌ Dynamic IP | ✅ Yes |
| Reverhost | ❌ Not viable | ❌ CLI-only | ⚠️ Unknown | ✅ Yes |
| Deplexo | ❌ Not viable | ✅ Yes | ⚠️ Unknown | ✅ Yes |

**No zero-cost hosting platform has been verified that satisfies all four criteria:**
1. Zero recurring cost ✅ Multiple options
2. Deploy existing GitHub repo ✅ Multiple options
3. MongoDB Atlas M0 compatible with static IP ❌ None verified
4. No credit card required ✅ Multiple options

### Recommended Next Steps (Pending Director Decision)

**Option A: Authorize payment information for Cloud Run Standard Free Tier or Render Free Tier**
- Payment method used for anti-fraud only; no charges within free tier limits
- Both platforms can deploy existing GitHub repos and connect to MongoDB Atlas M0

**Option B: Authorize direct testing of CoalByte or EthioDeploy**
- Requires manual account creation at coalbyte.com and/or ethiodeploy.com
- Deploy synthetic test app, discover outbound IP, test Atlas connectivity
- Requires secure channel for MONGODB_URI delivery

**Option C: Reconsider constraints**
- Allow production DNS changes for custom domain
- Allow paid Cloud NAT for static outbound IP (Cloud Run Standard)
- Allow one paid tier (e.g., EthioDeploy Pro $10/month, Render Starter $7/month)

**Do not paste credentials into this chat.** Use environment variables, OAuth device flow, or infrastructure team coordination.

---

**Production deployment remains strictly unauthorized.** All work is assessment and staging preparation only.

---

**VT-QA Independent Verification:** Dispatched and confirmed PARTIAL verdict — core conclusion confirmed: no zero-cost hosting platform satisfies all four criteria.
