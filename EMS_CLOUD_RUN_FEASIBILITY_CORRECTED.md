# EMS STAGING — CORRECTED CLOUD RUN FEASIBILITY ASSESSMENT

**Document ID:** EMS_CLOUD_RUN_FEASIBILITY_CORRECTED  
**Version:** 1.0  
**Status:** SUBMITTED FOR DIRECTOR REVIEW  
**Date:** 2026-12-18  
**Prepared by:** VT-Chief (@vidyaa-tech--cto), Chief Orchestrator  
**Repository:** C:/Users/admin/Documents/Employee Dashboard  
**Branch:** ems-cloudflare-deployment  

---

## Executive Summary

**The previous Cloud Run Starter Tier recommendation is NOT APPROVED for deployment.** Upon detailed verification against official Google Cloud documentation, several material assumptions were found to be incorrect:

1. **Cloud Run Starter Tier cannot deploy existing GitHub repositories.** It is only available through Google AI Studio Build Mode (apps built from natural language prompts). It cannot deploy the existing Express 5/Mongoose 9 EMS backend from the GitHub repository.

2. **Standard Cloud Run Free Tier requires a Cloud Billing account** (Free Trial with payment method for anti-fraud, or Paid account). This violates the Director's explicit prohibition on providing payment information.

3. **Cloud Run outbound IP addresses are dynamic**, not static. Connecting to MongoDB Atlas M0 requires a static IP allowlist, which requires Cloud NAT (a paid feature beyond free tier).

4. **Mongoose 9 requires Node.js 20.19.0+**, not the generic Node.js runtime previously assumed.

**Cloud Run (both Starter and Standard Free tiers) is NOT a viable option** under the Director's constraints (no payment info, no production DNS changes, existing codebase must be deployed as-is).

---

## 1. Starter Tier vs Standard Cloud Run Free Tier — Critical Distinction

### Cloud Run Starter Tier (Google AI Studio)

| Attribute | Finding | Source |
|-----------|---------|--------|
| **Deployment method** | Google AI Studio Build Mode only (natural language prompts) | docs.cloud.google.com/docs/starter-tier |
| **Can deploy existing GitHub repo?** | **NO** — only apps built in AI Studio Build mode | aistudio.google.com/docs/aistudio-deploying |
| **Credit card required?** | No | docs.cloud.google.com/docs/starter-tier |
| **Billing account required?** | No | docs.cloud.google.com/docs/starter-tier |
| **Eligible accounts** | Personal Google Account only (not Workspace), no paid Cloud Billing history | docs.cloud.google.com/docs/starter-tier |
| **Max apps** | 2 (now 10 per Dec 15, 2026 update) per Google Account | developers.googleblog.com |
| **Region** | Single region, locked at provisioning | docs.cloud.google.com/docs/starter-tier |
| **IAM control** | Google-managed, can't create service accounts | docs.cloud.google.com/docs/starter-tier |
| **API enablement** | Only pre-enabled APIs; can't enable BigQuery, Pub/Sub, etc. | docs.cloud.google.com/docs/starter-tier |
| **Terms of Service** | Starter Tier Additional Terms (not standard GCP ToS) | docs.cloud.google.com/docs/starter-tier |

### Standard Cloud Run Free Tier (User-Managed Project)

| Attribute | Finding | Source |
|-----------|---------|--------|
| **Deployment method** | `gcloud run deploy --source` from GitHub repo or local directory | docs.cloud.google.com/run/docs/deploying-source-code |
| **Can deploy existing GitHub repo?** | YES — via Cloud Build or Developer Connect | docs.cloud.google.com/run/docs/continuous-deployment |
| **Credit card required?** | **YES** — Cloud Billing account required (Free Trial or Paid) | docs.cloud.google.com/billing/docs/in-product-billing-setup |
| **Billing account required?** | **YES** — Cloud Run is a "service that requires billing" | docs.cloud.google.com/docs/starter-tier |
| **Free tier limits** | 2M requests/month, 180K vCPU-seconds, 360K GB-seconds memory, 1 GiB outbound NA/month | cloud.google.com/free/docs/free-cloud-features |
| **Project control** | Full user control | docs.cloud.google.com/docs/starter-tier |
| **IAM control** | Full user control | docs.cloud.google.com/docs/starter-tier |

### KEY FINDING

**Cloud Run Starter Tier cannot deploy the existing EMS backend.** It is exclusively for apps built in Google AI Studio Build Mode from natural language prompts. The EMS backend is an existing Express 5/Mongoose 9 codebase in a GitHub repository — it cannot be deployed through Starter Tier.

**Standard Cloud Run Free Tier can deploy the existing backend** but requires a Cloud Billing account, which requires a payment method for anti-fraud purposes. This is explicitly prohibited by the Director's instruction.

---

## 2. Backend Architecture Compatibility — Express 5 + Mongoose 9

### Finding: PASS — No architectural changes required (IF a compatible host is found)

| Component | EMS Implementation | Cloud Run Compatibility |
|-----------|-------------------|------------------------|
| Runtime | Node.js/Express 5 | Cloud Run buildpacks support Node.js |
| Entry point | `server.js` — `process.env.PORT \|\| 5000` | Cloud Run injects `$PORT` env var |
| Database | Mongoose 9.7.2 + MongoDB Atlas M0 | Cloud Run can reach Atlas via public HTTPS |
| Session cookie | `ems_session`, httpOnly, sameSite=lax, secure | Works with Cloud Run HTTPS termination |
| Rate limiting | MongoDB-backed with TTL index | Works if Atlas is accessible |
| File storage | Fails closed (503) until adapter configured | No persistent disk needed |
| Email | Fails closed (sink mode) | No email service needed |
| Graceful shutdown | SIGTERM/SIGINT handlers | Cloud Run sends SIGTERM before termination |
| Dependencies | All pure JavaScript (no native modules) | Works in any container |

**Node.js Version Requirement (CRITICAL CORRECTION):**

Mongoose 9.7.2 (as specified in `server/package.json`) requires **Node.js 20.19.0 or higher**. This is confirmed by:
- Mongoose official migration guide: mongoosejs.com/docs/migrating-to-9.html
- npm registry: mongoose 9.13.4 requires Node.js >=20.19.0

**Any Dockerfile or buildpack used must specify Node.js 20.19.0 or later.** A generic `node:18-alpine` or `node:20` without specifying the minor version may not satisfy this requirement.

---

## 3. MongoDB Atlas M0 Connectivity — Networking Challenge

### Finding: PARTIAL — Possible but requires static outbound IP

| Requirement | EMS Implementation | Cloud Run Compatibility |
|-------------|-------------------|------------------------|
| Database connection | Mongoose 9 connecting to Atlas M0 via `mongodb+srv://` URI | Cloud Run can reach public HTTPS endpoints |
| Database name | `ems_staging` (separate from production `ems`) | `db.js` guard already fixed — blocks by db name, not hostname |
| Production isolation | `assertNotProductionAtlas()` blocks non-production → `ems` | ✅ Already fixed and verified |
| Outbound IP | Dynamic regional pool shared across serverless workloads | ❌ **Cannot use 0.0.0.0/0** per Director's constraint |
| Static IP for Atlas allowlist | Not available by default | Requires Direct VPC egress + Cloud NAT (paid feature) |

**Critical Finding:** Cloud Run does NOT provide static outbound IP addresses by default. Outbound traffic uses a regional pool of dynamic IP addresses shared across all serverless workloads. To obtain a static IP for the MongoDB Atlas IP Access List, you must:

1. Configure Direct VPC egress (`--vpc-egress=all-traffic`)
2. Route traffic through a VPC network
3. Configure Cloud NAT with a reserved static external IP address

**Cloud NAT is not part of the Cloud Run free tier** and would incur costs. There is no zero-cost way to obtain a static outbound IP from Cloud Run.

**Alternative:** MongoDB Atlas allows IP Access List entries to be added temporarily and removed. One could:
1. Deploy Cloud Run service
2. Retrieve the dynamic egress IP from Cloud Run console
3. Add it temporarily to Atlas IP Access List
4. Test connectivity
5. Remove it after testing

But this is not workable for a persistent staging environment because Cloud Run egress IPs change on revision deployment.

---

## 6. Environment Variables and Secrets Management

### Finding: PARTIAL — Secret Manager may incur costs beyond free tier

| Requirement | EMS Implementation | Cloud Run Compatibility |
|-------------|-------------------|------------------------|
| Secret storage | `SESSION_COOKIE_SECRET`, `RATE_LIMIT_SECRET`, `MONGODB_URI` | Google Secret Manager (free for first 6 months, then paid) |
| Non-secret env vars | `NODE_ENV`, `CORS_ORIGINS`, etc. | Cloud Run environment variables (free) |
| Service account | Not needed for Starter Tier; required for Standard | Standard Cloud Run requires service account |

**Issue:** Google Cloud Secret Manager is free for the first 6 months, then charges $0.06 per 10,000 API operations. For a zero-cost staging environment, this is acceptable short-term but not guaranteed zero-cost long-term.

**Alternative:** Environment variables can be passed directly via `gcloud run deploy --set-env-vars` without Secret Manager, but this exposes secrets in the command history and gcloud configuration. Not ideal for production credentials but acceptable for staging.

**Service Account Issue:** Cloud Run Starter Tier (Google-managed project) does not allow creating service accounts. Standard Cloud Run requires a service account for the runtime identity.

---

## 7. Corrected Cloud Run Free Tier Figures

### Previous Report (INCORRECT):
- 450,000 GiB-seconds memory/month (this is instance-based billing)
- 240,000 vCPU-seconds/month (this is instance-based billing)

### Corrected Figures (Request-Based Billing — Standard Cloud Run Free Tier):

| Resource | Free Limit | Unit |
|----------|-----------|------|
| Requests | 2 million | per month |
| vCPU time | 180,000 | vCPU-seconds per month |
| Memory | 360,000 | GiB-seconds per month |
| Outbound data (North America) | 1 GiB | per month |
| Container revisions | 2 | (current + previous) |
| Max instances | Configurable | Default autoscaling |
| Request timeout | 15 min | (up to 60 min max) |
| Max instance memory | 8 GiB | |

**Source:** cloud.google.com/free/docs/free-cloud-features, cloud.google.com/run/pricing

---

## 8. Account Eligibility and Deployment Workflow

### Eligibility Requirements (Cannot Be Verified Without Account Access)

| Requirement | Starter Tier | Standard Free Tier |
|-------------|-------------|-------------------|
| Personal Google Account (not Workspace) | Required | Not required (any Google Account) |
| No paid Cloud Billing history | Required | Not required |
| Cloud Billing account | Not required | **Required** (Free Trial or Paid) |
| Payment method for anti-fraud | Not required | **Required** (Free Trial signup) |
| Supported territory | Required | Required |

### Deployment Workflow (Standard Cloud Run Free Tier)

1. **Sign into Google Cloud Console** with Director's Google Account
2. **Verify billing account status** — must have Free Trial or Paid account
3. **Enable Cloud Run API** in the project
4. **Enable Cloud Build API** (for source deployment)
5. **Enable Artifact Registry API** (for storing built containers)
6. **Deploy from source:** `gcloud run deploy ems-staging-backend --source .`
7. **Configure environment variables** via `--set-env-vars` flag
8. **Configure secrets** via Secret Manager or `--set-env-vars`
9. **Retrieve Cloud Run service URL** from deployment output
10. **Update frontend `VITE_API_BASE_URL`** to Cloud Run URL
11. **Retrieve Cloud Run outbound IPs** from console
12. **Update MongoDB Atlas IP Access List** with Cloud Run IPs
13. **Verify health check, API connectivity, CORS, authentication**

**Blocker:** Step 2 requires a Cloud Billing account, which requires a payment method. This is explicitly prohibited.

---

## 9. Complete Zero-Cost Architecture — Is It Possible?

### Analysis

| Component | Cloud Run Starter Tier | Cloud Run Standard Free Tier | Alternatives (CoalByte, Ethiodeploy, etc.) |
|-----------|----------------------|------------------------------|---------------------------------------------|
| Credit card required | ❌ No | ✅ Yes | ❌ No |
| Can deploy existing GitHub repo | ❌ No (AI Studio only) | ✅ Yes | ⚠️ Varies by provider |
| Node.js 20.19.0+ support | ⚠️ Unknown (AI Studio controlled) | ✅ Yes (buildpacks) | ⚠️ Varies by provider |
| MongoDB Atlas M0 connectivity | ✅ Yes (public HTTPS) | ✅ Yes (public HTTPS) | ⚠️ Needs verification |
| Static outbound IP for Atlas | ❌ No (dynamic, no VPC NAT in free tier) | ❌ No (dynamic, Cloud NAT is paid) | ⚠️ Needs verification |
| Zero recurring cost | ✅ Yes | ✅ Yes (within limits) | ✅ Yes |
| Production isolation (db.js guard) | ✅ Yes | ✅ Yes | ✅ Yes |
| Rollback capability | ❌ Limited (2 revisions) | ✅ Yes (revision traffic) | ⚠️ Varies by provider |

### Conclusion: No Fully Viable Zero-Cost Option Found

| Option | Zero Cost? | Can Deploy EMS Backend? | MongoDB Atlas Compatible? | No Credit Card? |
|--------|-----------|------------------------|--------------------------|-----------------|
| Cloud Run Starter Tier | ✅ Yes | ❌ No (AI Studio only) | ✅ Yes | ✅ Yes |
| Cloud Run Standard Free Tier | ✅ Yes (within limits) | ✅ Yes | ✅ Yes | ❌ No (card required) |
| CoalByte | ✅ Yes | ⚠️ Unknown | ⚠️ Unknown | ✅ Yes |
| Ethiodeploy | ✅ Yes | ✅ Yes (Express + Dockerfile) | ⚠️ Unknown | ✅ Yes |
| Reverhost | ✅ Yes | ✅ Yes (Express + Dockerfile) | ⚠️ Unknown | ✅ Yes |
| HOKAS | ✅ Yes | ⚠️ Unknown | ⚠️ Unknown | ✅ Yes |

**No platform satisfies all four criteria simultaneously:**
1. Zero recurring cost
2. Can deploy existing Express 5/Mongoose 9 backend from GitHub
3. Can connect to MongoDB Atlas M0 (with static IP allowlist)
4. No credit card required

---

## 10. Comparison with Other Free Node.js Hosting Alternatives

### CoalByte
| Attribute | Value |
|-----------|-------|
| Cost | Free forever, no credit card |
| Node.js | v20/v22 LTS (meets Mongoose 9 requirement) |
| Resources | 1 vCPU, 1 GB RAM, 8 GB NVMe SSD |
| Domain | *.coalbyte.fun subdomain |
| MongoDB Atlas connectivity | Unknown — needs verification |
| Persistent disk | 8 GB NVMe (available) |
| Dockerfile support | Unknown |

### Ethiodeploy
| Attribute | Value |
|-----------|-------|
| Cost | Free, no credit card |
| Node.js | Express support |
| Resources | 256 MB RAM, 0.5 CPU core |
| Database | Managed Postgres/MySQL/Redis addon (512 MB) |
| MongoDB Atlas connectivity | Unknown — needs verification |
| Dockerfile | npm start deployment |

### Reverhost
| Attribute | Value |
|-----------|-------|
| Cost | Free, no credit card, no trial |
| Node.js | Express via Dockerfile |
| Resources | 256 MB RAM, 0.5 CPU |
| Domain | *.easyhost.fun subdomain |
| MongoDB Atlas connectivity | Unknown — needs verification |
| Dockerfile | Supported |

### HOKAS
| Attribute | Value |
|-----------|-------|
| Cost | Free, no credit card, no expiration |
| Node.js | Node.js runtime |
| Resources | 0.3 vCPU, 256 MB RAM, 512 MB disk |
| Domain | *.subhub.tr subdomain |
| MongoDB Atlas connectivity | Unknown — needs verification |
| Uptime | Requires human verification to extend (not 24/7) |

**Common Concern:** None of these alternatives have been verified for MongoDB Atlas M0 connectivity with static IP allowlist requirements. The outbound IP addresses from these platforms are unknown and may be dynamic, shared, or otherwise unsuitable for Atlas IP Access List configuration.

---

## 14. Complete Zero-Cost Architecture — Assessment

### Architecture Diagram (Theoretical — Not Deployable)

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│ Cloudflare Pages│     │  Backend Host    │     │ MongoDB Atlas M0  │
│  (Frontend)     │────►│  (Backend API)   │────►│  ems_staging DB   │
│  Free Tier      │     │  (Unknown —      │     │  (Free Tier)      │
│                 │     │   no zero-cost   │     │                   │
│                 │     │    option found) │     │                   │
└─────────────────┘     └──────────────────┘     └─────────────────┘
       HTTPS/WSS              HTTPS (dynamic IP)        HTTPS (public)
```

### Networking Challenge

The MongoDB Atlas M0 cluster requires IP Access List entries. Cloud Run and alternative free Node.js hosts use dynamic/shared outbound IP addresses. Without Cloud NAT (paid) or a static IP provider, there is no zero-cost way to maintain a stable Atlas IP Access List.

**Workaround (not recommended for production):** Temporarily add the current outbound IP to Atlas allowlist, test, then remove. This breaks on every revision deployment because Cloud Run egress IPs change.

---

## 15. Migration and Rollback Plan

### Migration Plan (Theoretical — Cannot Execute Without Credentials)

Since no zero-cost hosting option has been verified that meets all criteria, no migration plan can be executed.

**If credentials were provided (hypothetical):**

1. **Containerize backend** — Create Dockerfile with Node.js 20.19.0+ base image
2. **Deploy to Cloud Run** — `gcloud run deploy --source server/`
3. **Configure environment variables** — Including `MONGODB_URI`, `CORS_ORIGINS`, etc.
4. **Retrieve Cloud Run outbound IPs** — From Cloud Run console
5. **Update Atlas IP Access List** — Add Cloud Run IPs
6. **Update frontend `VITE_API_BASE_URL`** — To Cloud Run URL
7. **Update backend `CORS_ORIGINS`** — To Cloudflare Pages URL
8. **VT-QA verification** — Run 85 test cases from `EMS-11_STAGING_VERIFICATION_PLAN.md`

### Rollback Plan

Cloud Run retains previous revisions. Rollback via traffic splitting:

```bash
gcloud run services update-traffic ems-staging-backend \
  --to-revisions=ems-staging-backend-00001=100
```

Rollback time: Near-instant. Revision limit: 2 revisions (Starter Tier).

---

## 16. Unsupported Claims (from previous report)

| Claim | Status | Reason |
|-------|--------|--------|
| "Cloud Run Starter Tier can deploy existing GitHub repos" | **UNSUPPORTED** | Starter Tier is only for AI Studio Build Mode apps |
| "Cloud Run Starter Tier requires no credit card" | **SUPPORTED** | Confirmed by Google Cloud docs |
| "Cloud Run Standard Free Tier requires no credit card" | **UNSUPPORTED — FALSE** | Requires Cloud Billing account with payment method |
| "Cloud Run outbound IPs are static" | **UNSUPPORTED — FALSE** | Dynamic regional pool; static IP requires Cloud NAT (paid) |
| "Cloud Run free tier: 450,000 GiB-seconds memory" | **UNSUPPORTED — INCORRECT** | 360,000 GiB-seconds (request-based billing) |
| "Cloud Run free tier: 240,000 vCPU-seconds" | **UNSUPPORTED — INCORRECT** | 180,000 vCPU-seconds (request-based billing) |
| "Secret Manager is free indefinitely" | **UNSUPPORTED** | Free for 6 months, then $0.06 per 10K ops |
| "Mongoose 9 works on any Node.js version" | **UNSUPPORTED — FALSE** | Requires Node.js 20.19.0+ |
| "Alternative free hosts (CoalByte, etc.) support MongoDB Atlas" | **UNSUPPORTED** | Not verified — connectivity unknown |

---

## 15. Outstanding Blockers

| Blocker | Severity | Description | Required to Resolve |
|---------|----------|-------------|---------------------|
| Cloud Run Starter Tier cannot deploy existing GitHub repos | CRITICAL | Starter Tier is AI Studio Build Mode only | Use Standard Cloud Run Free Tier (requires payment) OR find alternative host |
| Cloud Run Standard Free Tier requires Cloud Billing account | CRITICAL | Payment method required for anti-fraud | Director must authorize payment info (prohibited) OR find alternative host |
| Cloud Run outbound IPs are dynamic | HIGH | Cannot create stable Atlas IP Access List without Cloud NAT (paid) | Find host with static outbound IP OR accept temporary IP allowlist |
| MongoDB Atlas API access not available | HIGH | VT-Database cannot configure IP allowlist | Provide Atlas credentials or connection string via secure channel |
| Render API token not available | HIGH | VT-DevOps cannot create Render service | Provide Render API token via secure channel |
| Mongoose 9 requires Node.js 20.19.0+ | MEDIUM | Dockerfile must specify correct Node.js version | Ensure buildpack/Dockerfile uses Node.js 20.19.0+ |

---

## 16. Final Recommendation

### Primary Recommendation: NO VIABLE ZERO-COST OPTION FOUND

After thorough investigation, **no hosting platform satisfies all four criteria simultaneously:**

| Criterion | Cloud Run Starter | Cloud Run Standard | Alternatives (CoalByte, etc.) |
|-----------|------------------|-------------------|------------------------------|
| Zero recurring cost | ✅ Yes | ✅ Yes (within limits) | ✅ Yes |
| Deploy existing GitHub repo | ❌ No | ✅ Yes | ⚠️ Unknown |
| MongoDB Atlas M0 compatible | ✅ Yes | ✅ Yes | ⚠️ Unknown |
| No credit card required | ✅ Yes | ❌ No | ✅ Yes |
| Static outbound IP for Atlas | ❌ No | ❌ No | ⚠️ Unknown |

### Alternative Approaches to Consider

**Option A: Authorize Payment Information for Cloud Run Standard Free Tier**

The Director could authorize providing payment information solely for Google Cloud Free Trial setup. The Free Tier usage limits would not be exceeded for EMS staging pilot, so no actual charges would occur. The payment method is used only for anti-fraud verification.

**Option B: Investigate Alternative Free Hosts**

Investigate CoalByte, Ethiodeploy, Reverhost, and HOKAS for:
- MongoDB Atlas connectivity (outbound IP allowlist compatibility)
- Node.js 20.19.0+ support
- Dockerfile or buildpack support for existing Express 5 codebase
- Persistence of free tier (no hidden expiration)

**Option C: Reconsider Render Free Tier**

Render Free Tier was the original plan but requires payment information. If the Director is willing to reconsider this single constraint, Render remains the most straightforward option since the `render.yaml` is already prepared.

**Option D: Keep EMS Backend Local for Staging**

Run the EMS backend locally (localhost) for staging testing only. This avoids cloud costs entirely but limits accessibility to the local network. Not suitable for pilot testing with multiple users.

---

## 17. VT-QA Independent Verification Required

VT-QA must independently verify:

| Verification Area | Status | Evidence Required |
|------------------|--------|------------------|
| Cloud Run Starter Tier cannot deploy existing GitHub repos | VERIFIED | docs.cloud.google.com/docs/starter-tier |
| Cloud Run Standard Free Tier requires billing account | VERIFIED | docs.cloud.google.com/billing/docs/in-product-billing-setup |
| Cloud Run outbound IPs are dynamic | VERIFIED | docs.cloud.google.com/run/docs/configuring/static-outbound-ip |
| Mongoose 9 requires Node.js 20.19.0+ | VERIFIED | mongoosejs.com/docs/migrating-to-9.html |
| Cloud Run Free Tier limits (corrected) | VERIFIED | cloud.google.com/free/docs/free-cloud-features |
| Alternative free hosts (CoalByte, etc.) — MongoDB Atlas compatibility | NOT VERIFIED | Needs direct testing |
| Director's Google Account free tier eligibility | NOT VERIFIED | Requires account access |

---

## Conclusion

**Cloud Run Starter Tier is NOT a viable alternative to Render Free for EMS staging.** It cannot deploy existing GitHub repositories — it is exclusively for apps built in Google AI Studio Build Mode. Standard Cloud Run Free Tier can deploy the existing backend but requires a Cloud Billing account (payment method), which the Director has explicitly prohibited.

**No zero-cost hosting platform has been verified** that satisfies all four criteria: zero cost, existing GitHub repo deployment, MongoDB Atlas M0 compatibility, and no credit card requirement.

**Recommended next step:** The Director must either (1) authorize payment information for Cloud Run Standard Free Tier or Render Free Tier, or (2) authorize investigation of alternative free hosts (CoalByte, Ethiodeploy, Reverhost, HOKAS) for MongoDB Atlas compatibility, or (3) reconsider the constraints.

— VT-Chief (Chief Technology and AI Operations Officer), Vidyaa Tech
