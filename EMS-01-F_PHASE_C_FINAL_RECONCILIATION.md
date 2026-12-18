VIDYAA TECH — PHASE C FINAL RECONCILIATION: FRONTEND + DEPLOYMENT ARCHITECTURE REVIEW
Prepared by: VT - Systems (systems-architect), acting as CTO coordinator
Joint review with: VT - Frontend (@front-end-developer)
Scope: Staging frontend changes and deployment architecture validation
Constraint: Read-only review only. No file modifications. No cloud resource creation.
Repo: C:/Users/admin/Documents/Employee Dashboard, branch ems-cloudflare-deployment, HEAD cc71a0c

================================================================================
1. EXECUTIVE SUMMARY
================================================================================

This review validates staging frontend changes and deployment architecture for
EMS staging environment preparation. Files reviewed: design-system.css (new),
styles.css (modified), main.jsx (modified), _redirects (new), render.yaml (root)
and server/render.yaml (duplicate), wrangler.staging.toml.

Overall: Frontend changes are cosmetic/accessibility improvements with no
unintended functional changes to approved EMS functionality. Deployment
configuration has a critical issue: two render.yaml files with divergent
configurations that require consolidation before staging deployment.

No source files were modified. No cloud resources were created.

================================================================================
2. FILE-BY-FILE REVIEW
================================================================================

2.1 src/components/styles/design-system.css (NEW)
---------------------------------------------------
Status: ✅ APPROVED — no concerns

A CSS design system defining semantic design tokens:
- Color palette (brand, neutral, text, semantic success/warning/info/danger)
- Typography (DM Sans, Manrope, system-ui fallbacks)
- Spacing scale (0.25rem to 2rem)
- Border radius, shadows, breakpoints (640px–1100px)
- Component styles: buttons (primary/secondary/outline/danger), inputs,
  selects, textareas, cards, tables, alerts, badges, modals, empty/loading states
- WCAG 2.1 AA: focus-visible outlines with 2px brand-color ring
- Print media query hides buttons/modal close buttons

No PII, no secrets, no hardcoded data, no external resource references beyond
CSS custom properties. Safe for staging.

2.2 src/styles.css (MODIFIED)
------------------------------
Status: ✅ APPROVED — no concerns

Global stylesheet (~59KB) containing:
- Google Fonts @import (fonts.googleapis.com — allowlisted in CSP)
- @import of design-system.css
- Auth shell, employee dashboard, production module, attendance, grievances,
  payslips, QA workflow styles
- Responsive breakpoints (1100px, 800px, 520px, 480px)

No hardcoded PII, no secrets, no inline scripts. The Google Fonts @import is
already allowlisted in the CSP `style-src` directive.

2.3 src/main.jsx (MODIFIED)
----------------------------
Status: ⚠️ CONDITIONAL — findings require attention

2.3.1 ConfirmDialog ARIA compliance — ✅ PASS
- Line 401: `ConfirmDialog` component defined
- Line 404: `<div className="ems-modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>`
- Line 408: Close button `<button className="ems-modal-close" onClick={onCancel} aria-label="Close dialog">`
- Uses `ems-modal-backdrop` / `ems-modal` / `ems-modal-header` / `ems-modal-title` classes from design system
- ARIA roles and labels properly applied. Compliant with WCAG 2.1 dialog pattern.

2.3.2 Base salary field removal — ❌ NOT REMOVED
- Line 4002: `baseSalary: 0` in initial edit form state
- Line 4010: `baseSalary: emp.baseSalary` when populating form
- Line 4025: `baseSalary: Number(editForm.baseSalary)` on form change
- Line 4165-4166: `<span>Base Salary (Monthly)</span>` + `<input type="number" value={editForm.baseSalary} onChange={...} />`
- The Base Salary field is still present in the HR employee edit form. If the
  intent was to remove it, this has not been done.

2.3.3 Hardcoded PII/salary data — ⚠️ PARTIAL
Hardcoded data found in main.jsx seed/fixture data:
- Test fixture emails: `employee@vidyaatech.com`, `kavya@vidyaatech.com`,
  `rohan@vidyaatech.com`, `dev@vidyaatech.com`, `qc@vidyaatech.com` (lines 93-196)
- Leave seed data: `employeeEmail: 'employee@vidyaatech.com'`,
  `employeeName: 'EMP-001'`/`'EMP-002'` (lines 338-339)
- Employee seed records (lines 33-40): contain `id`, `role`, `project`,
  `department`, `joinedDate`, `status`, `documents`, `avatar`, `tint`, `output`,
  `target`, `score`, `lag` — NO names, phones, DOBs, or salaries in these records

NOT found (good — removed from this version):
- No real employee names (Aarav Mehta, etc.) in current main.jsx
- No phone numbers
- No DOBs in employee seed records
- No actual salary amounts (₹28000, etc.) — those were in older versions

Salary-related display (calculated, not hardcoded PII):
- Line 525: `Est. Payroll (Month)` — `₹${payrollCost.toLocaleString('en-IN')}` (calculated)
- Line 5558: `Effective salary` — `₹—` (placeholder dash, not real data)
- Line 4165-4166: Base Salary input field in HR edit form (admin function, not PII exposure)

2.3.4 API versioning — ⚠️ INCONSISTENT
- main.jsx uses `/api/v1/*` paths (e.g., `/api/v1/production/my-assignments`,
  `/api/v1/attendance/check-in`, `/api/v1/leave/apply`) ✅
- productionLogin.jsx uses `/api/auth/*` paths (e.g., `/api/auth/login`,
  `/api/auth/me`, `/api/auth/logout`) ❌ — dual versioning persists

2.3.5 Other observations
- `VITE_AUTH_ENABLED` and `VITE_ENABLE_DEV_ROLE_PREVIEW` env vars used correctly
- `developmentPreview: true` flag set when dev role preview is active — clearly marked as non-authentication
- Birthday calculation `x.dob.split('-')[2] - 19` uses hardcoded year assumption (2026) — minor bug, not security-relevant

2.4 _redirects (NEW)
---------------------
Status: ✅ APPROVED

Cloudflare Pages SPA redirect rules:
- `/assets/*` → `/assets/:splat` (200) — static assets served directly
- `/api/*` → `https://api-staging-ems.onrender.com/:splat` (200) — commented out
- `/*` → `/index.html` (200) — SPA fallback catch-all

Rule precedence is correct: explicit asset paths before catch-all. The API proxy
rule is commented out (not needed at runtime if CORS is configured correctly on
the Render backend). Safe for staging.

2.5 render.yaml (ROOT) — Staging Backend
-----------------------------------------
Status: ⚠️ NEEDS CONSOLIDATION (see Section 3)

Configuration:
- name: ems-staging-backend
- runtime: node
- region: oregon
- branch: ems-cloudflare-deployment
- rootDir: server
- buildCommand: "npm install"
- startCommand: "node server.js"
- envVars: NODE_ENV=staging, MONGODB_URI (sync: false), MONGODB_DB_NAME=ems_staging,
  SESSION_TTL_SECONDS=28800, SESSION_COOKIE_NAME=ems_session_staging,
  SESSION_COOKIE_SECRET (sync: false), LOGIN_RATE_LIMIT=5,
  LOGIN_WINDOW_MS=900000, LOGIN_RETRY_AFTER_SECONDS=900,
  CORS_ORIGINS=https://staging-ems.vidyaa-tech.com,
  RATE_LIMIT_SECRET (sync: false), PUBLIC_APP_URL=https://staging-ems.vidyaa-tech.com,
  SECURITY_EMAIL_ENDPOINT (sync: false), SECURITY_EMAIL_API_KEY (sync: false),
  EMS_ACCOUNT_PROVISIONING_ENABLED=false, EMS_INVITED_ACCOUNT_STATUS="",
  VITE_ENABLE_DEV_ROLE_PREVIEW=false
- Health check note: GET / returns "Employee Dashboard API Running..."
- Free tier cold start note included

2.6 server/render.yaml — Duplicate Staging Backend
---------------------------------------------------
Status: ⚠️ NEEDS CONSOLIDATION (see Section 3)

Configuration:
- name: ems-backend-staging (DIFFERENT from root render.yaml)
- runtime: node
- region: frankfurt (DIFFERENT from root render.yaml's oregon)
- buildCommand: "" (EMPTY — DIFFERENT from root's "npm install")
- startCommand: node server.js
- rootDir: server
- envVars: NODE_ENV=staging, MONGODB_URI (sync: false), MONGODB_DB_NAME=ems_staging,
  SESSION_TTL_SECONDS=28800, SESSION_COOKIE_SECRET (sync: false),
  LOGIN_RATE_LIMIT=5, LOGIN_WINDOW_MS=900000, LOGIN_RETRY_AFTER_SECONDS=900,
  CORS_ORIGINS=https://staging-ems.vidyaa-tech.com,
  PUBLIC_APP_URL=https://staging-ems.vidyaa-tech.com,
  SECURITY_EMAIL_ENDPOINT (sync: false), SECURITY_EMAIL_API_KEY (sync: false),
  RATE_LIMIT_SECRET (sync: false),
  EMS_ACCOUNT_PROVISIONING_ENABLED=false, EMS_INVITED_ACCOUNT_STATUS=""
- Missing: VITE_ENABLE_DEV_ROLE_PREVIEW, SESSION_COOKIE_NAME

2.7 wrangler.staging.toml — Cloudflare Pages Staging Frontend
-------------------------------------------------------------
Status: ✅ APPROVED

Configuration:
- name: ems-staging-frontend
- compatibility_date: 2024-01-01
- [build] command = "npm run build", destination = "dist"
- [env.staging] command = "npm run build", destination = "dist"
- [env.staging.vars]: VITE_API_BASE_URL = "https://api-staging-ems.onrender.com",
  VITE_ENABLE_DEV_ROLE_PREVIEW = "false"

Verification against requirements:
- Build command `npm run build` ✅
- Output `dist` ✅
- Staging API URL `https://api-staging-ems.onrender.com` ✅ (no production API references)
- Branch `ems-cloudflare-deployment` — not in wrangler.toml (Cloudflare Pages
  branch is set in dashboard, not config file) — acceptable
- SPA fallback — handled by _redirects file ✅
- No production API references ✅
- No secrets committed ✅

================================================================================
3. DEPLOYMENT ARCHITECTURE VALIDATION
================================================================================

3.1 Cloudflare Pages (Frontend)
--------------------------------
| Requirement | Status | Evidence |
|-------------|--------|----------|
| Build command: npm run build | ✅ | wrangler.staging.toml [build] command |
| Output directory: dist | ✅ | wrangler.staging.toml [build] destination |
| Branch: ems-cloudflare-deployment | ⚠️ | Not in wrangler.toml (set in Cloudflare dashboard) |
| SPA fallback | ✅ | _redirects: `/* /index.html 200` |
| Staging API URL | ✅ | VITE_API_BASE_URL=https://api-staging-ems.onrender.com |
| No production API references | ✅ | Only staging API URL configured |
| No secrets committed | ✅ | sync: false pattern; values in dashboard only |

3.2 Render Free (Backend)
--------------------------
| Requirement | Status | Evidence |
|-------------|--------|----------|
| rootDir: server | ✅ | Both render.yaml files |
| startCommand: node server.js | ✅ | Both render.yaml files |
| Node runtime | ✅ | runtime: node |
| Port config | ✅ | server.js: `process.env.PORT || 5000` |
| Health check GET / | ✅ | server/app.js returns 200 "Employee Dashboard API Running..." |
| CORS origin | ✅ | CORS_ORIGINS=https://staging-ems.vidyaa-tech.com |
| Cold-start impact | ⚠️ | Free tier sleeps after ~15 min inactivity; first request 10-30s |
| No ephemeral storage dependency | ✅ | express.raw() for uploads; document storage adapter fails closed (503) until external object store configured |

3.3 MongoDB Atlas M0 (Staging Database)
----------------------------------------
| Requirement | Status | Evidence |
|-------------|--------|----------|
| Separate staging database ems_staging | ✅ | MONGODB_DB_NAME=ems_staging in both render.yaml files |
| Connection guard compatibility | ✅ | server/config/db.js: ENV_DB_MAP maps staging→ems_staging; asserts staging/test never connect to production Atlas (mongodb.net) |
| Network access restrictions | ⚠️ | Not configured yet — must add Render outbound IPs to Atlas network access |
| Required indexes | ⚠️ | autoIndex: false on all 18 models — indexes must be manually created in staging MongoDB |
| Synthetic seed compatibility | ✅ | Seed data uses synthetic accounts (EMP-0142, etc.) |
| Migration/rollback safety | ✅ | No schema changes; indexes additive only |
| No production credentials | ✅ | MONGODB_URI sync: false (set in Render dashboard only) |

3.4 Critical Issues
-------------------

ISSUE 1: Duplicate render.yaml files with divergent configurations
- `render.yaml` (root): name=ems-staging-backend, region=oregon,
  buildCommand="npm install"
- `server/render.yaml`: name=ems-backend-staging, region=frankfurt,
  buildCommand=""
- Both claim to configure the same staging backend service
- Render will be confused if both are present; only one should exist
- Region mismatch (oregon vs frankfurt) would deploy to different regions
- Build command mismatch (npm install vs empty) could cause dependency
  installation failures

ISSUE 2: Base salary field not removed
- main.jsx lines 4165-4166 show Base Salary input still present in HR edit form
- If removal was intended, it has not been implemented

ISSUE 3: API versioning inconsistency
- main.jsx uses /api/v1/* ✅
- productionLogin.jsx uses /api/auth/* ❌
- Both work because app.js mounts both paths, but this is technical debt

ISSUE 4: CORS_ORIGINS missing from root .env.example
- Present in server/.env.example but not in root .env.example
- Could cause confusion during staging setup

================================================================================
4. RENDER.YAML CONSOLIDATION RECOMMENDATION
================================================================================

RECOMMENDATION: Consolidate into a single `render.yaml` at the repository root.
Delete `server/render.yaml`.

Consolidated configuration (recommended):

```yaml
# EMS Staging — Render Web Service Configuration
services:
  - type: web
    name: ems-staging-backend
    runtime: node
    region: oregon
    branch: ems-cloudflare-deployment
    rootDir: server
    buildCommand: "npm install"
    startCommand: "node server.js"
    envVars:
      - key: NODE_ENV
        value: staging
      - key: MONGODB_URI
        sync: false
      - key: MONGODB_DB_NAME
        value: ems_staging
      - key: SESSION_TTL_SECONDS
        value: "28800"
      - key: SESSION_COOKIE_NAME
        value: ems_session_staging
      - key: SESSION_COOKIE_SECRET
        sync: false
      - key: LOGIN_RATE_LIMIT
        value: "5"
      - key: LOGIN_WINDOW_MS
        value: "900000"
      - key: LOGIN_RETRY_AFTER_SECONDS
        value: "900"
      - key: CORS_ORIGINS
        value: https://staging-ems.vidyaa-tech.com
      - key: RATE_LIMIT_SECRET
        sync: false
      - key: PUBLIC_APP_URL
        value: https://staging-ems.vidyaa-tech.com
      - key: SECURITY_EMAIL_ENDPOINT
        sync: false
      - key: SECURITY_EMAIL_API_KEY
        sync: false
      - key: EMS_ACCOUNT_PROVISIONING_ENABLED
        value: false
      - key: EMS_INVITED_ACCOUNT_STATUS
        value: ""
      - key: VITE_ENABLE_DEV_ROLE_PREVIEW
        value: false
```

Rationale:
- Root-level render.yaml is the standard location for Render monorepo configs
- `rootDir: server` correctly scopes the build to the backend subdirectory
- Region `oregon` (from root render.yaml) is retained — either region is
  acceptable, but consistency matters; pick one and remove the other
- `buildCommand: "npm install"` is required for Render to install dependencies
- All secret envVars use `sync: false` — must be set in Render dashboard
- `VITE_ENABLE_DEV_ROLE_PREVIEW=false` included (missing from server/render.yaml)
- `SESSION_COOKIE_NAME=ems_session_staging` included (missing from server/render.yaml)

Actions:
1. Keep `render.yaml` at repository root with consolidated config above
2. Delete `server/render.yaml` (do not modify — delete after Director approval)
3. Director approval required before deletion or application to Render

================================================================================
5. COMPLIANCE CHECK
================================================================================

| Requirement | Status |
|-------------|--------|
| No production API references in frontend | ✅ |
| Staging API URL: https://api-staging-ems.onrender.com | ✅ |
| CORS origin: https://staging-ems.vidyaa-tech.com | ✅ |
| Separate staging database: ems_staging | ✅ |
| Connection guard: no staging→production Atlas | ✅ |
| Health check: GET / | ✅ |
| No production credentials committed | ✅ |
| No cloud resources created | ✅ |
| No source files modified | ✅ |

================================================================================
6. SHORT-TERM PRIORITIES (P0 — BEFORE STAGING DEPLOYMENT)
================================================================================

1. Consolidate duplicate render.yaml files (keep root, delete server/render.yaml)
2. Director approval for consolidated render.yaml
3. Manually create all production indexes in staging MongoDB (autoIndex: false)
4. Configure MongoDB Atlas network access for Render outbound IPs
5. Set all sync: false env vars in Render dashboard (MONGODB_URI, secrets)
6. Set CORS_ORIGINS=https://staging-ems.vidyaa-tech.com in Render dashboard
7. Configure external document storage adapter (document upload fails closed at 503 without it)
8. VT-QA independent verification of all deployment config

================================================================================
7. CONCLUSION
================================================================================

Frontend staging changes (design-system.css, styles.css, main.jsx, _redirects)
are safe for staging — no unintended changes to approved EMS functionality,
no PII exposure, ARIA-compliant ConfirmDialog, correct staging API URL.

Deployment configuration has one critical blocker: duplicate render.yaml files
with divergent configurations. Consolidation is required before any staging
deployment can proceed.

All constraints honored: read-only review, no file modifications, no cloud
resource creation, no secret exposure.

================================================================================
STATUS: REVIEW COMPLETE — READY FOR VT-CTO AND VT-FRONTEND REVIEW
================================================================================