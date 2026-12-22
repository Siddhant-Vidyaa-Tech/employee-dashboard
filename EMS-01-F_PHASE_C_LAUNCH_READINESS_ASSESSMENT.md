VIDYAA TECH — EMS Launch Readiness: Architecture & Recovery Assessment
Prepared by: VT - Systems (systems-architect), acting as CTO coordinator
Scope: Read-only architecture and recovery assessment for EMS launch readiness
Constraint: No edits, commits, pushes, deploys, production/MongoDB access, or credential exposure.
Repo: C:/Users/admin/Documents/Employee Dashboard, baseline SHA 55fed6115753b448f17bebf7b4c5b292c0e291d2
Distinguishes: FACTS (verified from source) vs UNKNOWN (cannot be determined without deployment access)

================================================================================
1. EXECUTIVE SUMMARY
================================================================================

The EMS codebase is a modular monolith (Express 5 + Mongoose 9 + MongoDB + React/Vite
frontend) with all 18 domain modules implemented. The application architecture is
structurally sound with fail-closed security controls, but launch readiness is blocked
by critical startup dependencies, authorization gaps, and missing operational
infrastructure. Environment separation is well-designed and verified. Document storage
is intentionally fail-closed. No production or MongoDB access was performed.

VERDICT: NOT READY FOR PRODUCTION LAUNCH. Staging launch is conditionally possible
once critical blockers are resolved.

================================================================================
2. APPLICATION ARCHITECTURE
================================================================================

2.1 Architecture Pattern: Modular Monolith

| Layer | Location | Status |
|-------|----------|--------|
| Entry point | server/server.js:44-54 | startServer() — connectDB() then app.listen() |
| App factory | server/app.js:19-103 | Express 5 app, middleware + routes + error handler |
| Config | server/config/db.js, permissions.js, sessionCookie.js | DB mapping, RBAC, cookie settings |
| Routes | server/routes/*.js | 10 route modules mounted under /api/v1/* |
| Controllers | server/controllers/*.js | Request/response handling |
| Services | server/services/*.js | Business logic layer |
| Repositories | server/repositories/*.js | Data access abstraction (limited use) |
| Models | server/models/*.js | 18 Mongoose schemas |
| Middleware | server/middleware/*.js | Auth, security, rate limiting, diagnostic |

2.2 Frontend
| File | Purpose |
|------|---------|
| src/entry.jsx | Dev/prod entry point switch |
| src/main.jsx | Main React app (5,725 lines), all pages inline |
| src/productionLogin.jsx | Production login wrapper |
| src/lib/apiClient.js | Fetch client with credentials:include |
| src/styles.css | Global styles + Google Fonts @import |

2.3 Startup Sequence (FACT)
1. server.js:56-58 — loadEnvironmentAndReportConfiguration() reads .env via dotenv
2. server.js:59 — startServer() called
3. server.js:50 — connectDB() awaited BEFORE app.listen()
4. server.js:51 — app.listen() only called if connectDB() succeeds
5. server/app.js:55-64 — attachMongoRateLimiter() async IIFE (non-blocking, catches errors)

CRITICAL OBSERVATION: connectDB() at server.js:50 is a hard startup dependency. If
MongoDB is unreachable, misconfigured, or authentication fails, app.listen() at line 51
never executes and the HTTP server never starts. Render infrastructure then returns
404 "Not Found" (plain text) because nothing is listening on the port.

2.4 Verified route count: 10 route modules mounted (lines 66-77 of app.js)
+ 2 health routes (GET /, GET /health at lines 39-48)
+ 404 catch-all (line 79-81)
+ Error handler (lines 83-101)

================================================================================
3. AUTH / RBAC / SECURITY
================================================================================

3.1 Authentication — cookie-session (FACT)
- Cookie: ems_session (or SESSION_COOKIE_NAME env override), httpOnly, secure (non-dev),
  sameSite: "none", path: "/" (sessionCookie.js:8-14)
- Session validation: SHA-256 token hash lookup, revokedAt=null, expiresAt > now,
  accountStatus="Active", role in VALID_ROLES (authMiddleware.js:19-43)
- Session refresh: lastSeenAt updated on each authenticated request (authMiddleware.js:39)
- Logout: revoke session token hash (authService.js:79-85)
- Password policy: bcryptjs cost 12, min 15 chars, max 72 UTF-8 bytes (authService.js:21-24)
- Timing-attack mitigation: performDummyPasswordCheck() runs bcrypt.compare against
  dummy hash when user not found/inactive (authService.js:27-36)

3.2 Authorization — RBAC (FACT)
| Role | Permissions |
|------|-------------|
| Admin | "*" (all) |
| HR | employees, onboarding, documents, attendance, leave, grievances, payroll, payslips, reports, accounts, projects:manage:all |
| Project Manager | projects (scoped), assignments (scoped), production (scoped), targets (scoped), reports (scoped) |
| QC | production (assigned), production review (assigned), reports:qc |
| Employee | profile (self), projects (self), production (submit/read self), attendance (self), leave (self), grievances (self), payroll (read self), payslips (read self), notifications (self), calendar |

3.3 Authorization GAPS REMAINING (FACT — verified in source)

| Endpoint | File:Line | Issue | Required Fix |
|----------|-----------|-------|--------------|
| GET /api/v1/production/payroll | productionRoutes.js:19 | requireAuth only, no payroll:read | Add requirePermission("payroll:read") |
| POST /api/v1/production/payroll/prepare | productionRoutes.js:20 | requireAuth only, no payroll:prepare | Add requirePermission("payroll:prepare") |
| PATCH /api/v1/production/payroll/:id/approve | productionRoutes.js:21 | requireAuth only, no payroll:prepare | Add requirePermission("payroll:prepare") |
| POST /api/v1/production/payroll/:id/finalise | productionRoutes.js:22 | requireAuth only, no payroll:prepare | Add requirePermission("payroll:prepare") |
| GET /api/v1/payslips/ | payslipRoutes.js:10 | requireAuth only (authenticated), no payslips:read:self | Add requirePermission("payslips:read:self") |
| GET /api/v1/payslips/:id/download | payslipRoutes.js:12 | requireAuth + payslips:manage (HR only) — employees cannot download own payslip | Add employeeRead permission |

3.4 CORS + Trusted Origin (FACT)
- CORS: credentials=true, dynamic origin from CORS_ORIGINS env var, dev defaults to localhost:5173/5174
- Requests without Origin header allowed (same-origin, direct navigation, server-to-server)
- requireTrustedOrigin(): blocks POST/PUT/PATCH/DELETE on /api/* without valid Origin
- CORS allows GET without Origin — appropriate for same-origin navigation
- FACT: CORS_ORIGINS must be set to staging frontend URL for staging deployment
  (server/.env.staging.example:45)

3.5 CSP — Report-Only, Not Enforced (FACT)
- Content-Security-Policy-Report-Only header set (securityMiddleware.js:36-48)
- NOT enforced: Content-Security-Policy header absent
- report-uri: /api/v1/csp/report
- Policy: default-src 'self', script-src 'self', style-src 'self' + fonts.googleapis.com,
  font-src 'self' + fonts.gstatic.com, img-src 'self' + data:,
  connect-src 'self' + https://ems-staging-backend.onrender.com,
  frame-ancestors 'none', base-uri 'self', form-action 'self', object-src 'none'

3.6 Rate Limiting (FACT)
- MongoDB-backed rate limiter (rateLimitService.js)
- 5 attempts per 15-minute window per IP and per account
- Keys: HMAC-SHA256 hashed with RATE_LIMIT_SECRET
- Fail-closed: MongoDB unavailable → login protection errors
- CRITICAL ISSUE: RATE_LIMIT_SECRET has hardcoded default "rate-limit-dev-secret-change-in-production"
  (rateLimitService.js:16-17) — must be set via env var in production
- attachMongoRateLimiter() called in app.js:55-64 (non-blocking, catches errors,
  falls back to in-memory in loginRateLimit middleware)

3.7 Security Headers (FACT)
- X-Content-Type-Options: nosniff
- X-Frame-Options: DENY
- Referrer-Policy: same-origin
- Permissions-Policy: camera/microphone/geolocation disabled
- Strict-Transport-Security: max-age=31536000 (non-dev/test)
- SameSite=None cookie (sessionCookie.js:12) — requires HTTPS in production

3.8 SameSite=None + Cross-Origin (FACT)
- Cookie sameSite: "none" (sessionCookie.js:12)
- CSRF protection via requireTrustedOrigin() Origin header validation
- Comment in sessionCookie.js:3-7 documents this design
- FACT: Cross-site frontend/backend requires SameSite=None for credentials:include

================================================================================
4. ENVIRONMENT SEPARATION
================================================================================

4.1 Environment-to-Database Mapping (FACT — verified in db.js)
| NODE_ENV | Database | Fail-closed? |
|----------|----------|--------------|
| development | ems_local_preview | Yes |
| test | ems_stage3a_test | Yes |
| staging | ems_staging | Yes |
| production | ems | Yes |

- db.js:6-11 — ENV_DB_MAP explicit mapping, no silent fallback
- db.js:29-38 — getDatabaseName() throws MISSING_NODENV or UNKNOWN_ENVIRONMENT
- db.js:49-60 — MONGODB_DB_NAME override blocked for "ems" in non-production
- db.js:76-89 — assertNotProductionAtlas() blocks non-production connecting to DB "ems"
- db.js:92 — Validation runs at module load (fail-fast)
- db.js:121-129 — Duplicate guard in connectDB() itself
- db.js:132-141 — Connection options: autoIndex: false, autoCreate: false,
  serverSelectionTimeoutMS: 10000, connectTimeoutMS: 10000, socketTimeoutMS: 45000,
  retryWrites: true, w: "majority"
- db.js:147-150 — MONGODB_AUTH_SOURCE optional override for admin database auth

4.2 Staging Isolation (FACT)
- Staging may connect to Atlas (mongodb.net) as long as DB name is not "ems"
- Production database "ems" is isolated from all non-production environments
- server/.env.staging.example:17-21 documents staging MONGODB_URI and DB_NAME

4.3 Environment Variable Inventory (FACT)

| Variable | Used In | Required | Secret? | In .env.example? | Status |
|----------|---------|----------|---------|------------------|--------|
| NODE_ENV | app.js, sessionCookie.js, db.js, rateLimitService.js | Yes | No | root, server, staging | OK |
| PORT | server.js:47 | No (default 5000) | No | root, server | OK |
| MONGODB_URI | server.js, db.js, scripts | Yes | Yes | root, server, staging | OK |
| MONGODB_DB_NAME | db.js | No | No | root, server, staging | OK |
| MONGODB_AUTH_SOURCE | db.js:147-149 | No | No | staging (commented) | OK |
| CORS_ORIGINS | securityMiddleware.js | No | No | root, server, staging | OK |
| SESSION_TTL_SECONDS | authService.js:38-46 | No | No | root, server, staging | OK |
| SESSION_COOKIE_NAME | sessionCookie.js:8 | No | No | root, server, staging | OK |
| SESSION_COOKIE_SECRET | sessionCookie.js (not directly) | No | Yes | root, staging | OK |
| LOGIN_RATE_LIMIT | rateLimitService.js | No | No | root, server, staging | OK |
| LOGIN_WINDOW_MS | rateLimitService.js | No | No | root, server, staging | OK |
| LOGIN_RETRY_AFTER_SECONDS | rateLimitService.js | No | No | root, server, staging | OK |
| RATE_LIMIT_SECRET | rateLimitService.js:16-17 | No | Yes | root (not in example), staging | MISSING from root .env.example |
| EMS_LOGIN_IP_LIMITER | rateLimitService.js (not directly) | No | No | root, staging | OK |
| EMS_LOGIN_ACCOUNT_LIMITER | rateLimitService.js (not directly) | No | No | root, staging | OK |
| EMS_ACCOUNT_PROVISIONING_ENABLED | accountController.js | Yes | No | root, server, staging | OK |
| EMS_INVITED_ACCOUNT_STATUS | accountController.js | Yes | No | root, server, staging | OK |
| PUBLIC_APP_URL | accountController.js | Yes | No | root, server, staging | OK |
| SECURITY_EMAIL_ENDPOINT | account controller | Yes | No | root, server, staging | OK |
| SECURITY_EMAIL_API_KEY | .env.example only | No | Yes | root, staging | NOT referenced in code |
| VITE_ENABLE_DEV_ROLE_PREVIEW | frontend main.jsx | No | No | root | OK |
| VITE_API_BASE_URL | frontend apiClient.js | Yes | No | Not in any .env.example | MISSING |
| EMS_BOOTSTRAP_MONGODB_URI | bootstrap script | No | Yes | Not in any .env.example | MISSING |
| BACKUP_ROOT | mongodump-backup.js | No | No | Not in any .env.example | MISSING |
| MONGOD_PATH | mongodump-backup.js | No | No | Not in any .env.example | MISSING |

4.4 Missing .env.example Entries (FACT)
- Root .env.example: missing RATE_LIMIT_SECRET, VITE_API_BASE_URL, EMS_BOOTSTRAP_MONGODB_URI, BACKUP_ROOT, MONGOD_PATH
- SECURITY_EMAIL_API_KEY listed in root .env.example but NOT referenced in server code (dead entry)

4.5 Committed Credentials Check (FACT)
- .env is in .gitignore (root .gitignore line 8)
- .env.example contains [REDACTED] placeholders — no real credentials
- .env.development tracked (contains only VITE_ENABLE_DEV_ROLE_PREVIEW=false)
- No .env file tracked in git (verified: git ls-files .env returns empty)

================================================================================
5. DOCUMENT STORAGE DURABILITY
================================================================================

5.1 Current State (FACT — verified in employeeDocumentStorage.js)
- createDocumentStorage() with default adapter=null returns putPrivate/getPrivate
  that throw unavailable() (503 DOCUMENT_STORAGE_UNAVAILABLE)
- "Port for a private object-store adapter. No public URLs are ever generated."
- "The default intentionally fails closed until a storage provider is approved."
- No public URL generation — documents are private by design

5.2 Routes Using Document Storage (FACT)
| Route | File:Line | Permission | Storage Dependency |
|-------|-----------|------------|-------------------|
| POST /:employeeRecordId/documents | employeeRoutes.js:13 | employees:manage | putPrivate (503 if unconfigured) |
| GET /:employeeRecordId/documents/:documentId/download | employeeRoutes.js:14 | requireAuth only | getPrivate (503 if unconfigured) |
| PATCH /:employeeRecordId/documents/:documentId/verification | employeeRoutes.js:15 | documents:verify | N/A (metadata only) |

5.3 Gap: employeeRoutes.js:14 download route uses only requireAuth — any authenticated
user can attempt to download any document (but getPrivate will 503 if adapter absent).

5.4 Durability Risk: Without an approved storage adapter (S3-compatible, Azure Blob,
etc.), ALL document upload/download operations return 503. This is fail-closed (safe)
but functionally blocks document workflows.

================================================================================
6. APIS
================================================================================

6.1 Complete API Inventory (FACT — verified in route files)

Auth module:
| Method | Path | Auth | Permission |
|--------|------|------|------------|
| POST | /api/v1/auth/login | None | None (rate-limited) |
| POST | /api/v1/auth/logout | requireAuth | None |
| GET | /api/v1/auth/me | requireAuth | profile:read:self |
| PATCH | /api/v1/auth/password | requireAuth | profile:update:self |
| POST | /api/v1/auth/invitations | requireAuth | accounts:invite |
| POST | /api/v1/auth/invitations/accept | None | None |
| POST | /api/v1/auth/password/reset/request | None | None (rate-limited) |
| POST | /api/v1/auth/password/reset/complete | None | None (rate-limited) |

Production module:
| Method | Path | Auth | Permission | GAP? |
|--------|------|------|------------|------|
| GET | /api/v1/production/my-assignments | requireAuth | production:submit:self | No |
| GET | /api/v1/production/my-records | requireAuth | production:submit:self | No |
| POST | /api/v1/production/ | requireAuth | production:submit:self | No |
| POST | /api/v1/production/:id/submit | requireAuth | production:submit:self | No |
| GET | /api/v1/production/queue | requireAuth | production:review:assigned | No |
| POST | /api/v1/production/:id/approve | requireAuth | production:review:assigned | No |
| POST | /api/v1/production/:id/reject | requireAuth | production:review:assigned | No |
| POST | /api/v1/production/:id/partial-approve | requireAuth | production:review:assigned | No |
| GET | /api/v1/production/payroll | requireAuth | None | YES — payroll:read |
| POST | /api/v1/production/payroll/prepare | requireAuth | None | YES — payroll:prepare |
| PATCH | /api/v1/production/payroll/:id/approve | requireAuth | None | YES — payroll:prepare |
| POST | /api/v1/production/payroll/:id/finalise | requireAuth | None | YES — payroll:prepare |

Leave module: all routes properly permissioned
Payslip module: list uses requireAuth only (gap); download uses HR-only (gap for employees)
Attendance module: all properly permissioned
Grievance module: all properly permissioned
Project module: all properly permissioned
Reports module: all properly permissioned
CSP module: POST /api/v1/csp/report — no auth (acceptable for browser reports)

6.2 Frontend-Backend Contract (FACT)
- Frontend uses VITE_API_BASE_URL + /api/v1/* paths (main.jsx)
- productionLogin.jsx uses /api/auth/* (legacy dual versioning — both mounted in app.js)
- apiClient.js: credentials:include, Accept: application/json, credentials: 'include'
- 401 dispatches window 'auth:unauthorized' CustomEvent
- Network errors mapped to ApiError NETWORK_ERROR

6.3 API Version Inconsistency (FACT)
- /api/auth AND /api/v1/auth both mounted to same authRoutes (app.js:60-61)
- productionLogin.jsx uses /api/auth/* ; main.jsx uses /api/v1/*
- Both work but create maintenance overhead and potential inconsistency

================================================================================
7. SERVICE STARTUP & OPERATIONAL RECOVERY
================================================================================

7.1 Startup Failure Modes (FACT — verified in server.js and db.js)

| Failure | Error Code | Effect |
|---------|-----------|--------|
| NODE_ENV missing | MISSING_NODENV | connectDB throws, server never starts |
| NODE_ENV unknown | UNKNOWN_ENVIRONMENT | connectDB throws, server never starts |
| MONGODB_URI missing | MONGODB_URI_MISSING | connectDB throws, server never starts |
| Non-production → production DB | PRODUCTION_DB_FORBIDDEN | connectDB throws, server never starts |
| MongoDB network error | NETWORK category | connectDB throws, server never starts |
| MongoDB auth failure | AUTHENTICATION category | connectDB throws, server never starts |
| MongoDB namespace error | DATABASE category | connectDB throws, server never starts |

7.2 Graceful Shutdown (FACT)
- SIGTERM/SIGINT handlers (server.js:73-94)
- Closes HTTP server, then MongoDB connection
- process.exit(0) in finally block

7.3 Error Handler (FACT)
- Maps ValidationError/CastError → 400
- Maps MongoDB code 11000 → 409
- Maps custom ApiError with status/code → appropriate status
- All others → 500
- 500 errors do not leak internal details (generic message)

7.4 Health Check (FACT)
- GET / returns "Employee Dashboard API Running..." (text)
- GET /health returns {status:"ok", service:"ems-staging-backend"} (JSON)
- Neither verifies MongoDB connectivity
- Render will use GET / for health checks

7.5 Rate Limiter Startup (FACT)
- attachMongoRateLimiter() called in async IIFE (app.js:55-64)
- Non-blocking — catches errors, continues
- Production: throws if mongoose.connection.readyState !== 1
- Development/test: loginRateLimit middleware falls back to in-memory Map

================================================================================
8. ONBOARDING DEPENDENCIES
================================================================================

8.1 Account Creation Path (FACT)
- Public registration: POST /api/auth/register → disablePublicRegistration → 403 INVITATION_REQUIRED
- Invitation acceptance: POST /api/auth/invitations/accept — only account-creation path
- Requires EMS_ACCOUNT_PROVISIONING_ENABLED=true AND EMS_INVITED_ACCOUNT_STATUS=Active
  (accountController.js:40-41)
- Default: both disabled — no new accounts can be created

8.2 Invitation Flow Dependencies
- Invitation creation: HR with accounts:invite permission
- Invitation email: requires SECURITY_EMAIL_ENDPOINT configured
- Password reset email: requires SECURITY_EMAIL_ENDPOINT configured
- If email service not configured: requestPasswordReset returns 202 but never sends
  (accountController — time-constant response to prevent account enumeration)

8.3 Onboarding Decision
- POST /:employeeRecordId/onboarding-decision — HR with onboarding:manage permission
- Depends on employee record existing and invitation accepted

================================================================================
9. TEST BASELINE (FACT)
- Full server suite: 592 tests, 586 pass, 0 fail, 6 skipped
- Diagnostic middleware suite: 7 tests, 7 pass, 0 fail
- Frontend build: exit 0, 389ms (from prior assessment)

================================================================================
10. PRIORITIZED BLOCKERS
================================================================================

CRITICAL (must fix before production launch)

C-1: connectDB() is a hard startup dependency (server.js:50-51)
  Evidence: server.js:50 awaits connectDB() before line 51 app.listen()
  Risk: Any MongoDB misconfiguration, network issue, or auth failure prevents
  the HTTP server from starting. Render returns 404 "Not Found".
  Mitigation: None possible without code change. Ensure MONGODB_URI, NODE_ENV,
  and MongoDB Atlas network access are correctly configured before deploy.
  Acceptance: startServer() succeeds with staging/production env vars;
  GET /health returns 200.

C-2: Hardcoded rate-limit secret default (rateLimitService.js:16-17)
  Evidence: RATE_LIMIT_SECRET = process.env.RATE_LIMIT_SECRET ||
  "rate-limit-dev-secret-change-in-production"
  Risk: If RATE_LIMIT_SECRET env var not set in production, all rate-limit
  counter keys use a predictable HMAC key, enabling account enumeration
  through counter-key inspection and potential rate-limit bypass.
  Mitigation: Set RATE_LIMIT_SECRET in Render dashboard / secrets manager.
  Acceptance: RATE_LIMIT_SECRET is set (non-default) in staging/production.

C-3: Document storage adapter not configured (employeeDocumentStorage.js:10-21)
  Evidence: createDocumentStorage() with adapter=null throws 503 for all
  putPrivate/getPrivate operations
  Risk: Document upload/download always returns 503 in staging/production
  until an object-store adapter is approved and wired in.
  Mitigation: Configure external object-store adapter (S3-compatible, etc.)
  Acceptance: Document upload/download returns 200/201 in staging.

HIGH (should fix before production launch)

H-1: Authorization gaps — payroll routes (productionRoutes.js:19-22)
  Evidence: payroll routes use requireAuth only, no payroll:read/payroll:prepare
  Risk: Any authenticated user can access payroll data and trigger payroll
  preparation/approval/finalisation.
  Mitigation: Add requirePermission("payroll:read") and
  requirePermission("payroll:prepare") to payroll routes.
  Acceptance: Non-HR roles receive 403 on payroll endpoints.

H-2: Authorization gaps — payslip list route (payslipRoutes.js:10)
  Evidence: router.get("/", ...authenticated, controller.list) — requireAuth only
  Risk: Any authenticated user can list all payslips (not just their own).
  Mitigation: Change to requirePermission("payslips:read:self").
  Acceptance: Non-HR users see only their own payslips.

H-3: Authorization gap — payslip download (payslipRoutes.js:12)
  Evidence: download route uses hr = [requireAuth, requirePermission("payslips:manage")]
  Risk: Employees cannot download their own payslips (HR-only).
  Mitigation: Add employeeRead permission option for download.
  Acceptance: Employees can download their own payslips.

H-4: Rate limiter fails closed when MongoDB unavailable (rateLimitService.js:124-136)
  Evidence: attachMongoRateLimiter throws if mongoose.connection.readyState !== 1 in production
  Risk: Login returns 503 LOGIN_RATE_LIMITER_UNAVAILABLE if MongoDB rate-limit
  collection is unavailable — denial of service for legitimate users.
  Mitigation: Ensure MongoDB is available; consider in-memory fallback for
  short outages.
  Acceptance: Login works when MongoDB is available; 503 only when truly down.

H-5: CSP Report-Only, not enforced (securityMiddleware.js:36-48)
  Evidence: Content-Security-Policy-Report-Only header set, not Content-Security-Policy
  Risk: CSP violations are reported but not blocked; XSS/injection attacks
  not prevented at the browser level.
  Mitigation: Switch to Content-Security-Policy header after monitoring period.
  Acceptance: Content-Security-Policy header enforced in staging/production.

MEDIUM (should fix before production launch)

M-1: Missing production indexes (all 18 models, autoIndex: false)
  Evidence: All Mongoose models declare autoIndex: false, autoCreate: false
  Risk: Collection scans on large datasets — attendance by employee+date,
  leave by employee+period, payroll by employee+period, production revisions.
  Mitigation: Manually create all declared indexes in MongoDB Atlas before
  production deployment.
  Acceptance: All schema-declared indexes exist in MongoDB Atlas.

M-2: Health check doesn't verify DB connectivity (server/app.js:39-48)
  Evidence: GET /health returns 200 without checking MongoDB
  Risk: Render marks service healthy even when database is unreachable.
  Mitigation: Add DB connectivity check to /health endpoint.
  Acceptance: /health returns 503 when MongoDB is unavailable.

M-3: Missing env vars in root .env.example (verified vs code references)
  Evidence: RATE_LIMIT_SECRET, VITE_API_BASE_URL, EMS_BOOTSTRAP_MONGODB_URI,
  BACKUP_ROOT, MONGOD_PATH missing from root .env.example
  Risk: Developers cannot safely configure local environments without
  template guidance.
  Mitigation: Add missing entries to root .env.example with placeholder values.
  Acceptance: .env.example contains all referenced env var names.

M-4: SECURITY_EMAIL_API_KEY in .env.example but unused in code
  Evidence: Listed in root .env.example line 11, not referenced in server code
  Risk: Confusion about whether email API key is needed.
  Mitigation: Remove dead entry or wire into code.
  Acceptance: .env.example matches actual code usage.

LOW (nice to have)

L-1: API versioning inconsistency (/api/auth vs /api/v1/auth) — dual mounting
L-2: Frontend localStorage mock data bypasses backend in dev mode (IS_DEV_MOCK_MODE)
L-3: No structured logging / request ID correlation (diagnostic middleware helps in staging only)
L-4: No CI/CD pipeline configured
L-5: No automated backup verification

================================================================================
11. ACCEPTANCE TESTS (FOR VERIFICATION)
================================================================================

AT-1: Startup — `NODE_ENV=staging MONGODB_URI=<staging> node server.js`
  → HTTP server starts, GET /health returns 200 JSON

AT-2: Startup failure — `NODE_ENV=staging` without MONGODB_URI
  → process exits with code 1, "MONGODB_URI_MISSING" logged

AT-3: Rate limiter secret — `RATE_LIMIT_SECRET` set to non-default value
  → HMAC keys use production secret, not hardcoded default

AT-4: Authorization — Non-HR role calls POST /api/v1/production/payroll/prepare
  → 403 FORBIDDEN

AT-5: Authorization — Non-HR role calls GET /api/v1/payslips/
  → 403 FORBIDDEN (after fix)

AT-6: Document storage — POST /api/v1/employees/:id/documents without adapter
  → 503 DOCUMENT_STORAGE_UNAVAILABLE

AT-7: Environment separation — NODE_ENV=staging MONGODB_URI=<production-atlas>
  → connectDB throws PRODUCTION_DB_FORBIDDEN

AT-8: CSP — GET / returns Content-Security-Policy-Report-Only header
  → Header present, report-uri /api/v1/csp/report

AT-9: Session cookie — Set-Cookie contains HttpOnly, Secure (non-dev), SameSite=None

AT-10: Diagnostic — NODE_ENV=staging GET /health returns
  X-Staging-Health-Diagnostic header with UUID format

================================================================================
12. DEPENDENCIES & OWNER ACTIONS
================================================================================

12.1 Manual Owner Actions (Director / VT-CTO)

| # | Action | Owner | Blocker |
|---|--------|-------|---------|
| 1 | Set MONGODB_URI, NODE_ENV=staging in Render dashboard | VT-DevOps / Director | C-1 |
| 2 | Configure MongoDB Atlas network access for Render outbound IPs | VT-DevOps / Director | C-1 |
| 3 | Set RATE_LIMIT_SECRET (non-default) in secrets manager | VT-DevOps / Director | C-2 |
| 4 | Configure external document storage adapter | VT-Backend / Director | C-3 |
| 5 | Add requirePermission to payroll routes (4 endpoints) | VT-Backend | H-1 |
| 6 | Add requirePermission to payslip list route | VT-Backend | H-2 |
| 7 | Add employeeRead to payslip download route | VT-Backend | H-3 |
| 8 | Create all production indexes in MongoDB Atlas | VT-Database | M-1 |
| 9 | Add DB connectivity check to /health endpoint | VT-Backend | M-2 |
| 10 | Add missing entries to root .env.example | VT-Systems | M-3 |
| 11 | Switch CSP from Report-Only to enforcement | VT-Systems | H-5 |
| 12 | VT-QA independent verification of all acceptance tests | VT-QA | All |

12.2 Dependencies on External Teams
- VT-DevOps: Render dashboard config, MongoDB Atlas network access, secrets management
- VT-Database: Index creation, Atlas cluster provisioning
- VT-Backend: Code changes for authorization gaps, health check, document storage
- VT-QA: Independent verification of acceptance criteria

12.3 Unknowns (cannot be determined without deployment access)
- Whether MongoDB Atlas staging cluster exists and is accessible
- Whether Render outbound IPs are whitelisted in Atlas
- Whether MONGODB_AUTH_SOURCE is needed for the staging Atlas user
- Whether SECURITY_EMAIL_ENDPOINT is reachable from staging
- Actual Render service URL and outbound IP addresses

================================================================================
13. PRESERVATION STATEMENT
================================================================================

No files were modified, no commits or pushes made, no deployment performed,
no production or MongoDB access attempted, no credentials exposed. All findings
are based on read-only inspection of source code at baseline SHA
55fed6115753b448f17bebf7b4c5b292c0e291d2. The `EMS/` directory (pre-existing
untracked) was not modified.

================================================================================
STATUS: ASSESSMENT COMPLETE — NOT READY FOR PRODUCTION LAUNCH
================================================================================