# Phase 3 — VT-DevOps Deployment Plan: authController.js TTL fix

**Target:** Render service `employee-dashboard-1` (staging) — live URL `https://employee-dashboard-1-l836.onrender.com`
**Repo:** `C:\Users\admin\Documents\Employee Dashboard` (remote: `origin` = https://github.com/Siddhant-Vidyaa-Tech/employee-dashboard.git)
**Branch:** `ems-cloudflare-deployment`
**Status:** PLANNED — **DO NOT DEPLOY until VT-QA returns PASS.** VT-QA approval is currently PENDING.

---

## 1. The fix (verified in working tree)

`server/controllers/authController.js` — unstaged modification (`M `), not yet committed.

Diff (+13 / −2, 1 file):
- Imports `DEFAULT_SESSION_TTL_SECONDS` from `../services/authService`.
- `login()` now wraps `getSessionTtlSeconds()` (lines 40–51) in try/catch; on a malformed `SESSION_TTL_SENS_SECONDS` it logs the error and falls back to `DEFAULT_SESSION_TTL_SECONDS` instead of propagating a 500 to every login.
- Behavioral intent: a bad TTL config must not take down all sign-ins; the config problem is surfaced in logs, not hidden.

## 2. Pre-deployment verification checklist

### 2.1 Commit will include the authController.js change
- [ ] Change is present in working tree: `git diff server/controllers/authController.js` confirms the try/catch wrapper at lines 40–51.
- [ ] NOT yet staged or committed. Before deploy:
  - `git add server/controllers/authController.js`
  - `git commit -m "fix(authController): guard getSessionTtlSeconds with try/catch, fallback to default TTL"`
  - `git push origin ems-cloudflare-deployment`
- Note: `server/tests/auth/login-ttl-regression.test.js` (new VT-QA regression test, untracked) and `EMS/` (untracked) also exist — decide whether to include the test in the same commit; `authController.js` must be committed at minimum.

### 2.2 Staging-only target — confirmed
- `render.yaml` (repository root; **the only render.yaml** — no `server/render.yaml`) defines exactly ONE service:
  - `name: ems-staging-backend`, `branch: ems-cloudflare-deployment`, `region: oregon`, `rootDir: server`, `buildCommand: npm ci`, `startCommand: node server.js`
  - `NODE_ENV: staging`, `MONGODB_DB_NAME: ems_staging`, `SESSION_COOKIE_NAME: ems_session_staging`
  - `CORS_ORIGINS` / `PUBLIC_APP_URL: https://staging-ems.vidyaa-tech.com`, `EMS_ACCOUNT_PROVISIONING_ENABLED: false`
- Live Render hostname referenced in repo: `employee-dashboard-1-l836.onrender.com` (`_redirects`, `wrangler.staging.toml`) — matches "employee-dashboard-1 (staging)".
- All Render env is staging-scoped; secrets (`MONGODB_URI`, `SESSION_COOKIE_SECRET`, `RATE_LIMIT_SECRET`, email keys) use `sync: false` (set manually in Render dashboard, never synced from git).

### 2.3 Production unchanged — confirmed
- `git diff --stat` shows only `server/controllers/authController.js` modified (1 file).
- `render.yaml` contains no production service and no production env (`NODE_ENV` is `staging` only).
- `wrangler.staging.toml` is staging-only.
- Deploying branch `ems-cloudflare-deployment` to the staging service cannot modify production.

## 3. VT-QA gate (BLOCKER)

- `EMS_STAGING_READINESS_FINAL.md` QA checklist items are UNCHECKED:
  - `[ ] Root render.yaml configuration — verified by VT-QA`
  - `[ ] QA test plan (EMS_STAGING_QA_TEST_PLAN.md)`
- `VT-Chief has NOT self-certified QA acceptance.` (line 267 of readiness doc)
- Local validation of the fix: `node --test server/tests/auth/login-ttl-regression.test.js` → **2/2 pass** (invalid TTL throws plain Error; login falls back to default TTL, status 200, cookie set, error logged, `next()` not called). This supports but does **not** replace VT-QA PASS.

**Deploy step is gated:** proceed to Render deploy only after VT-QA returns PASS. Until then, do not commit/push for the purpose of deployment (commit may be prepared locally but must not be pushed to trigger auto-deploy).

## 4. Deployment steps (execute only after VT-QA PASS)

1. VT-QA PASS received and recorded.
2. Stage + commit `server/controllers/authController.js` on `ems-cloudflare-deployment`; push to `origin`.
3. Confirm Render auto-deploy picks up branch `ems-cloudflare-deployment` on service `employee-dashboard-1` (`ems-staging-backend` in render.yaml).
4. Smoke test staging: `GET /` returns "Employee Dashboard API Running..."; login with valid credentials returns HTTP 200 + session cookie; invalid `SESSION_TTL_SECONDS` no longer 500s login.
5. Verify production untouched: no production deploy triggered, production env/DB unchanged.

## 5. Rollback

- Revert the commit on `ems-cloudflare-deployment` and push; Render redeploys the previous build.
- Or roll back the Render service to the prior deployment via Render dashboard.

## 6. Open items / discrepancies to resolve before deploy

- `render.yaml` service name is `ems-staging-backend`, but the live Render hostname is `employee-dashboard-1-l836.onrender.com`; render.yaml header says "Prepared for Director review (not yet provisioned)". Confirm whether the existing `employee-dashboard-1` service is connected to branch `ems-cloudflare-deployment` or whether render.yaml provisions a new service `ems-staging-backend` — reconcile before pushing.
- Decide whether `server/tests/auth/login-ttl-regression.test.js` and `EMS/` are included in the deployment commit.
- `MONGODB_URI`, `SESSION_COOKIE_SECRET`, `RATE_LIMIT_SECRET`, email endpoint/key: `sync: false` — confirm these are already set in the Render dashboard for the staging service (build will run, but runtime needs them).
