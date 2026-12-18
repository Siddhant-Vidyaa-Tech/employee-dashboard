# EMS Staging Deployment Runbook

**Document ID:** EMS_STAGING_DEPLOYMENT_RUNBOOK.md  
**Version:** 1.0  
**Status:** Prepared for Director review (not yet provisioned)  
**Classification:** Internal — contains no secrets

## 1. Pre-Deployment Checklist

| Item | Description | Verified |
|------|-------------|----------|
| Frontend build passes locally | `npm run build` exits 0 | ✅ Verified |
| Backend tests pass | `node --test tests/**/*.test.js` exits 0 | ✅ Verified |
| Frontend ESLint passes | `eslint src/` exits 0 | ✅ Verified |
| Backend ESLint reviewed | 19 errors in test files only (intentional test patterns) | ✅ Reviewed |
| `.env.example` created | Placeholder values only, no secrets | ✅ Created |
| `.env.staging.example` created | Placeholder values only, no secrets | ✅ Created |
| Render config prepared | `render.yaml` at repository root | ✅ Verified |
| Cloudflare Pages config prepared | `wrangler.staging.toml` | ✅ Verified |
| Synthetic data plan | `EMS_STAGING_SYNTHETIC_DATA_PLAN.md` | ✅ Prepared |
| QA test plan | `EMS_STAGING_QA_TEST_PLAN.md` | ✅ Prepared |

## 2. Deployment Steps (For Future Execution)

**Step 1: Provision MongoDB Atlas M0**
- Create MongoDB Atlas M0 Free Cluster
- Create database user `staging_user` with least-privilege (read/write on `ems_staging` only)
- Configure IP allowlist for Render outbound IPs
- Record connection string (never commit to Git)

**Step 2: Provision Cloudflare Pages**
- Connect GitHub repo `Siddhant-Vidyaa-Tech/employee-dashboard`
- Select branch `ems-cloudflare-deployment`
- Set build command: `npm run build`
- Set build output directory: `dist`
- Set environment variables from `.env.staging.example` (replace placeholders)
- Deploy

**Step 3: Provision Render Web Service**
- Connect GitHub repo `Siddhant-Vidyaa-Tech/employee-dashboard`
- Select branch `ems-cloudflare-deployment`
- Set root directory: `server/`
- Set build command: `npm install`
- Set start command: `node server.js`
- Set environment variables from staging template (replace placeholders)
- Deploy

**Step 4: Configure CORS**
- Add `https://staging-ems.vidyaa-tech.com` to backend `CORS_ORIGINS` env var
- Redeploy backend

**Step 5: Seed Synthetic Data**
- Run seeding script against staging database
- Verify data loaded correctly

**Step 6: Run Smoke Tests**
- Verify frontend loads
- Verify backend health check (GET /)
- Verify login works
- Verify key workflows

## 3. Rollback Procedures

| Scenario | Rollback Action |
|----------|-----------------|
| Frontend deployment fails | Redeploy previous Cloudflare Pages deployment |
| Backend deployment fails | Redeploy previous Render deployment |
| Database migration fails | Run rollback script `003_index_migration_rollback.js` |
| Data corruption | Restore from staging export (independent backup) |

## 4. Health Check Endpoint

| Endpoint | Method | Expected Response |
|----------|--------|-------------------|
| GET / | GET | `Employee Dashboard API Running...` (HTTP 200) |
| GET /api/v1/auth/me | GET | 401 Unauthorized (no session) — confirms auth middleware active |

## 5. Cold-Start Behaviour (Render Free)

| Aspect | Behaviour | Mitigation |
|--------|-----------|------------|
| First request after inactivity | ~10-30 second delay while service wakes | Document in UAT; acceptable for pilot |
| Subsequent requests | Normal latency (< 1 second) | None needed |
| API timeout | Default Render timeout | Set frontend timeouts appropriately |
| Non-idempotent retries | NOT implemented | By design — prevents duplicate submissions |

## 6. Monitoring Checklist (Staging)

| Metric | Tool | Threshold | Action |
|--------|------|-----------|--------|
| Backend uptime | Render dashboard | > 95% (pilot) | Investigate if < 95% |
| Cold-start duration | Manual measurement | < 60 seconds | Acceptable for pilot |
| API errors | Render logs | < 5% | Investigate if > 5% |
| MongoDB connection failures | Render logs | 0 | Investigate immediately |
| Database storage usage | MongoDB Atlas dashboard | < 80% of 512 MB | Archive or purge test data |
| Application logs | Render logs | No errors | Investigate any errors |
| Authentication failures | Render logs | Investigate pattern | Check for brute force |
| File storage usage | Storage dashboard | < 80% of free tier | Purge old files |

## 7. Rollback Triggers

Trigger rollback if:
- Backend fails to start after deployment
- Frontend fails to load
- Authentication fails for all users
- Database connection fails
- Critical security vulnerability discovered

## 8. Deployment Approval Gates

| Gate | Approver | Status |
|------|----------|--------|
| Architecture review | VT-Systems | ✅ Complete |
| Security review | VT-Systems / VT-Backend | Pending VT-QA |
| CI/CD pipeline | VT-DevOps | ✅ Prepared (not committed) |
| Staging deployment | Director | Pending approval |
| Production deployment | Director | Not authorized |

---

*Do not provision any cloud resources until separate Director approval is obtained.*
