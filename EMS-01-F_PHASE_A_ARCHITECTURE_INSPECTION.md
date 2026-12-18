VIDYAA TECH — EMS Mandate v2.0 — Phase C Staging Environment Preparation — Phase A: Architecture Inspection
Prepared by: VT - Systems (systems-architect), acting as CTO coordinator
Scope: Read-only architecture inspection and reconciliation against actual source code
Constraint: Read-only only. No file modifications. No commits/pushes. No database changes.
       No deployment. No secret exposure.
Repo: C:/Users/admin/Documents/Employee Dashboard, branch ems-cloudflare-deployment, HEAD cc71a0c

================================================================================
1. EXECUTIVE SUMMARY
================================================================================

This inspection verifies the EMS architecture against actual source code for
staging environment preparation on Render Free. The codebase is a modular
monolith: React/Vite frontend + Express 5 + Mongoose 9 + MongoDB. All findings
were verified by reading source code directly — no files were modified.

Key findings:
- Environment variables are partially documented in .env.example (root) and
  server/.env.example + server/.env.staging.example. Some env vars referenced
  in code are missing from .env.example.
- multer is listed as a dependency in both package.json files but is NOT imported
  anywhere in server source code. Document upload uses express.raw() inline
  instead. This is an unused dependency.
- CORS is configured via CORS_ORIGINS env var with development defaults.
  Staging requires CORS_ORIGINS=https://staging-ems.vidyaa-tech.com.
- Health check endpoint GET / returns "Employee Dashboard API Running..." —
  sufficient for Render health checks.
- File upload uses express.raw() (not multer) with 10MB limit, PDF/JPEG/PNG
  types only. Document storage adapter fails closed (503) until configured —
  requires external object storage for staging.
- All EMS-01-F architecture assessment findings remain valid with minor
  additions.

================================================================================
2. ENVIRONMENT VARIABLE INVENTORY
================================================================================

2.1 All process.env references in server/ source code

| Variable | File(s) | Required | Secret? | Notes |
|----------|---------|----------|---------|-------|
| NODE_ENV | app.js, sessionCookie.js, accountController.js, server.js, db.js, tests | Yes | No | development/test/staging/production |
| PORT | server.js, .env.example (root & server) | No (default 5000) | No | Render uses PORT env var |
| MONGODB_URI | server.js, scripts/mongodump-backup.js, tests | Yes | Yes | MongoDB connection string with credentials |
| MONGODB_DB_NAME | config/db.js, tests | No | No | Override for database name |
| CORS_ORIGINS | securityMiddleware.js | No | No | Comma-separated allowed origins |
| SESSION_TTL_SECONDS | .env.example only (not referenced in code) | No | No | Default 28800 (8h) in .env.example |
| SESSION_COOKIE_NAME | .env.example only | No | No | Default "ems_session" in code |
| SESSION_COOKIE_SECRET | .env.example only | No | Yes | Not referenced in server code |
| LOGIN_RATE_LIMIT | .env.example only | No | No | Default 5 in code |
| LOGIN_WINDOW_MS | .env.example only | No | No | Default 900000 in code |
| LOGIN_RETRY_AFTER_SECONDS | .env.example only | No | No | Default 900 in code |
| EMS_LOGIN_IP_LIMITER | .env.example, server/.env.staging.example | No | No | Cloudflare Worker binding name |
| EMS_LOGIN_ACCOUNT_LIMITER | .env.example, server/.env.staging.example | No | No | Cloudflare Worker binding name |
| VITE_ENABLE_DEV_ROLE_PREVIEW | .env.example (root) | No | No | Frontend only |
| EMS_ACCOUNT_PROVISIONING_ENABLED | accountController.js, tests | Yes | No | Must be "true" for invitations |
| EMS_INVITED_ACCOUNT_STATUS | accountController.js, tests | Yes | No | Must be "Active" for invitations |
| PUBLIC_APP_URL | accountController.js, tests | Yes | No | Used for invitation/reset links |
| SECURITY_EMAIL_ENDPOINT | tests/passwordReset.test.js | Yes | No | Email service endpoint |
| SECURITY_EMAIL_API_KEY | .env.example (root) | No | Yes | Not referenced in server code |
| EMS_BOOTSTRAP_MONGODB_URI | scripts/bootstrap-admin.js | No | Yes | Bootstrap admin script |
| BACKUP_ROOT | scripts/mongodump-backup.js | No | No | Backup directory |
| MONGOD_PATH | scripts/mongodump-backup.js | No | No | mongod binary path |
| STAGE3A_RUN_LOCAL_DB_TESTS | tests/integration/*.test.js | No | No | Test flag |
| TEST_MONGODB_URI | tests/integration/production-integration.test.js | No | Yes | Test database URI |

2.2 Environment variables in frontend (src/)

| Variable | File(s) | Required | Secret? | Notes |
|----------|---------|----------|---------|-------|
| VITE_API_BASE_URL | src/lib/apiClient.js | Yes | No | Backend API base URL |
| VITE_LOCAL_INTEGRATION_PREVIEW | src/entry.jsx | No | No | Controls mock mode |
| VITE_AUTH_ENABLED | src/main.jsx | No | No | Defaults to true |
| VITE_ENABLE_DEV_ROLE_PREVIEW | src/main.jsx | No | No | Dev role preview flag |

2.3 Env var discrepancies (referenced in code but missing from .env.example)

Root .env.example is missing these variables referenced in code:
- EMS_ACCOUNT_PROVISIONING_ENABLED (used in accountController.js)
- EMS_INVITED_ACCOUNT_STATUS (used in accountController.js)
- PUBLIC_APP_URL (used in accountController.js)
- SECURITY_EMAIL_ENDPOINT (used in tests)
- SECURITY_EMAIL_API_KEY (listed in .env.example but not referenced in code — dead entry)

Server/.env.example is missing:
- SESSION_TTL_SECONDS (listed but not referenced in code)
- SESSION_COOKIE_NAME (listed but not referenced in code)
- SESSION_COOKIE_SECRET (listed but not referenced in code)
- LOGIN_RATE_LIMIT / LOGIN_WINDOW_MS / LOGIN_RETRY_AFTER_SECONDS (listed but not referenced in code — defaults are hardcoded in rateLimitService.js)
- EMS_BOOTSTRAP_MONGODB_URI (used in bootstrap-admin.js)
- BACKUP_ROOT / MONGOD_PATH (used in mongodump-backup.js)

Server/.env.staging.example exists and is complete for staging.

2.4 Verification: env vars match actual code
- NODE_ENV: ✅ matches (used in app.js, sessionCookie.js, db.js)
- PORT: ✅ matches (server.js: `process.env.PORT || 5000`)
- MONGODB_URI: ✅ matches (used in server.js, db.js, scripts)
- CORS_ORIGINS: ✅ matches (securityMiddleware.js)
- EMS_LOGIN_IP_LIMITER / EMS_LOGIN_ACCOUNT_LIMITER: ✅ match (Cloudflare Worker only, not Express)

================================================================================
3. BACKEND DEPENDENCY ANALYSIS FOR RENDER FREE
================================================================================

3.1 server/package.json dependencies

| Dependency | Version | Native Module? | Build Tools Required? | Render Free Compatible? |
|------------|---------|----------------|----------------------|------------------------|
| bcryptjs | ^3.0.3 | No | No | ✅ Yes |
| cookie-parser | ^1.4.7 | No | No | ✅ Yes |
| cors | ^2.8.6 | No | No | ✅ Yes |
| dotenv | ^17.4.2 | No | No | ✅ Yes |
| express | ^5.2.1 | No | No | ✅ Yes |
| jsonwebtoken | ^9.0.3 | No | No | ✅ Yes |
| mongoose | ^9.7.2 | No | No | ✅ Yes |
| multer | ^2.2.0 | No | No | ✅ Yes (but unused) |
| validator | ^13.15.35 | No | No | ✅ Yes |

3.2 Dependencies NOT imported in server source code
- multer: Listed in server/package.json but NOT imported anywhere in server/
  source code (grep confirmed zero matches). Document upload uses
  `express.raw()` inline instead (see Section 5).

3.3 Native modules / build tools
- Zero native modules. All dependencies are pure JavaScript.
- No build steps required for backend (`node server.js` is the start command).
- No `node-gyp`, `node-addon-api`, or other native addon dependencies.

3.4 Render Free compatibility verdict: ✅ COMPATIBLE
- All dependencies are pure JavaScript with no native modules.
- No build tools required.
- Start command: `node server.js` (no build step needed).
- PORT env var supported (`process.env.PORT || 5000`).
- MONGODB_URI connects to external MongoDB Atlas (no local MongoDB needed).

3.5 Frontend dependencies for Render
- Frontend package.json includes bcryptjs, cookie-parser, cors, dotenv, express,
  jsonwebtoken, mongoose, multer — these are BACKEND dependencies incorrectly
  listed in frontend package.json. Frontend only needs: @vitejs/plugin-react,
  lucide-react, react, react-dom, typescript, vite.
- Frontend build: `npm run build` → `dist/` output (Vite default).

================================================================================
4. CORS ORIGIN CONFIGURATION VERIFICATION
================================================================================

4.1 CORS middleware (securityMiddleware.js)
- Uses `cors` npm package with dynamic origin checker
- `getAllowedOrigins(env)` reads `CORS_ORIGINS` env var, splits by comma
- If CORS_ORIGINS configured: uses only those origins
- If NODE_ENV !== development and no CORS_ORIGINS: empty set (blocks all)
- If NODE_ENV === development and no CORS_ORIGINS: localhost:5173, 127.0.0.1:5173,
  localhost:5174, 127.0.0.1:5174

4.2 Current CORS_ORIGINS configuration
| File | CORS_ORIGINS value |
|------|-------------------|
| server/.env.example | http://localhost:5173,http://127.0.0.1:5173 |
| server/.env.staging.example | https://staging-ems.example.com,http://localhost:5173 |
| Root .env.example | Not present |

4.3 Staging CORS requirement
- Required: `https://staging-ems.vidyaa-tech.com`
- Current staging example: `https://staging-ems.example.com` (example domain,
  needs to be replaced with actual staging domain)
- Must add `https://staging-ems.vidyaa-tech.com` to CORS_ORIGINS for staging

4.4 Trusted-origin middleware (requireTrustedOrigin)
- Applies to POST/PUT/PATCH/DELETE on /api/* paths only
- Checks `Origin` header against allowedOrigins set
- Returns 403 UNTRUSTED_ORIGIN if origin not in set
- Requests without Origin header (e.g., same-origin, curl) are rejected
- ✅ Correctly protects state-changing APIs from cross-origin requests

4.5 Verification: CORS + trusted-origin work together
- CORS middleware handles preflight (OPTIONS) and actual requests
- Trusted-origin middleware adds additional protection for state-changing APIs
- Both use the same allowedOrigins set from CORS_ORIGINS env var
- ✅ Consistent configuration

================================================================================
5. HEALTH-CHECK ENDPOINT VERIFICATION
================================================================================

5.1 Current implementation (server/app.js line 26-28)
```js
app.get("/", (req, res) => {
  res.send("Employee Dashboard API Running...");
});
```

5.2 Render health check compatibility
- Render expects: HTTP 200 on a configured health path (default: /)
- Current: GET / returns 200 with plain text "Employee Dashboard API Running..."
- ✅ Sufficient for Render health checks
- No authentication required (acceptable for health endpoint)
- No dependency on database connection (doesn't verify DB connectivity)

5.3 Limitations
- Does not verify MongoDB connectivity
- Does not verify rate limiter attachment
- No JSON response format (plain text)
- No version information
- Recommendation: Add `/health` endpoint with DB connectivity check for production

================================================================================
6. FILE UPLOAD DEPENDENCY ANALYSIS
================================================================================

6.1 Multer status
- multer is listed in server/package.json dependencies (^2.2.0)
- multer is NOT imported anywhere in server source code (zero grep matches)
- Document upload uses `express.raw()` inline instead:
  ```js
  const rawDocument = express.raw({
    type: ["application/pdf", "image/jpeg", "image/png"],
    limit: "10mb"
  });
  router.post("/:employeeRecordId/documents", requirePermission("employees:manage"), rawDocument, controller.uploadDocument);
  ```

6.2 Document storage backend (employeeDocumentStorage.js)
- `createDocumentStorage()` returns an object with `putPrivate()` and `getPrivate()`
- Default adapter is null → throws `DOCUMENT_STORAGE_UNAVAILABLE` (503)
- Intentionally fails closed until a storage provider is approved
- No public URLs are ever generated
- Comment: "Port for a private object-store adapter."

6.3 File storage dependency for staging
- Backend does NOT depend on persistent local filesystem for uploads
- `express.raw()` puts the raw buffer in `req.body` — controller handles storage
- Controller calls `documentStorage.putPrivate()` which fails closed (503)
- For staging: an external object store adapter (S3-compatible, Azure Blob, etc.)
  must be provided and wired into `createDocumentStorage(adapter)`
- No local file system writes in the codebase

6.4 Verification: no persistent local filesystem dependency
- ✅ No `fs.writeFile`, `fs.createWriteStream`, or similar in server source
- ✅ No `__dirname`-based file paths for uploads (only for module resolution)
- ✅ Upload buffer handled in memory via express.raw()
- External storage adapter required before document upload works in staging

================================================================================
7. COMPARISON AGAINST EMS-01-F ARCHITECTURE ASSESSMENT
================================================================================

7.1 Findings that still match actual code

| EMS-01-F Finding | Verified? | Notes |
|------------------|-----------|-------|
| Express 5 + Mongoose 9 + MongoDB | ✅ | Confirmed in package.json and source |
| autoIndex: false, autoCreate: false on all 18 models | ✅ | Confirmed in all model files |
| Cookie-session (ems_session) auth | ✅ | Confirmed in sessionCookie.js and authMiddleware.js |
| RBAC permissions in config/permissions.js | ✅ | Confirmed |
| No CSP enforcement (Report-Only only) | ✅ | Confirmed in securityMiddleware.js |
| Rate limiter: MongoDB-backed, wired in app.js | ✅ | Confirmed: attachMongoRateLimiter called in app.js |
| Cloudflare Worker: non-production only | ✅ | Confirmed: worker/index.js, wrangler.toml non-production |
| Authorization gaps (employees/:id, payslips, payroll) | ✅ | Confirmed in route files |
| Hardcoded rate-limit secret default | ✅ | Confirmed: rateLimitService.js |
| multer listed but unused | ✅ | Confirmed: zero imports in server source |
| LocalStorage mock data in frontend | ✅ | Confirmed: main.jsx IS_DEV_MOCK_MODE |
| Dual API versioning (/api and /api/v1) | ✅ | Confirmed in app.js |

7.2 New findings not in EMS-01-F

| New Finding | Severity | Details |
|-------------|----------|---------|
| server/.env.staging.example exists | INFO | Complete staging env template in server/ subdirectory |
| Root .env.example exists (2394 bytes) | INFO | Created since EMS-01-F assessment |
| express.raw() used instead of multer for uploads | MEDIUM | multer dependency unused; express.raw() handles document upload |
| .env.staging.example missing from root (exists in server/) | MEDIUM | Inconsistent env file locations |
| CORS_ORIGINS missing from root .env.example | LOW | Present in server/.env.example but not root .env.example |
| SECURITY_EMAIL_API_KEY in .env.example but unused in code | LOW | Dead entry |
| Environment-to-database mapping is fail-closed | INFO | db.js throws on unknown NODE_ENV; production Atlas forbidden for staging/test |
| Health check does not verify DB connectivity | MEDIUM | GET / returns 200 without checking MongoDB |

7.3 Discrepancies requiring attention
1. Env files in two locations (root/ and server/) — inconsistent
2. multer in package.json but unused — dead dependency
3. SECURITY_EMAIL_API_KEY in .env.example but not referenced in code — dead entry
4. Health check doesn't verify database connectivity

================================================================================
8. RENDER FREE DEPLOYMENT READINESS
================================================================================

8.1 Backend readiness checklist

| Item | Status | Notes |
|------|--------|-------|
| Pure JS dependencies (no native modules) | ✅ | All compatible with Render Free |
| No build step required | ✅ | `node server.js` start command |
| PORT env var support | ✅ | `process.env.PORT || 5000` |
| External MongoDB (no local DB required) | ✅ | MONGODB_URI connects to Atlas |
| CORS configurable via env var | ✅ | CORS_ORIGINS |
| Health check endpoint | ✅ | GET / returns 200 |
| No filesystem dependency for uploads | ✅ | express.raw() + external storage adapter |
| No Cloudflare production dependency | ✅ | Express uses MongoDB rate limiter |

8.2 Staging-specific requirements

| Item | Status | Required Value |
|------|--------|----------------|
| NODE_ENV=staging | ⬜ | Must be set |
| MONGODB_URI pointing to staging cluster | ⬜ | Must not be production Atlas |
| MONGODB_DB_NAME=ems_staging | ⬜ | Isolated from production "ems" |
| CORS_ORIGINS includes staging frontend | ⬜ | https://staging-ems.vidyaa-tech.com |
| Document storage adapter configured | ⬜ | External object store (S3-compatible, etc.) |
| SECURITY_EMAIL_ENDPOINT configured | ⬜ | For password reset emails |
| PUBLIC_APP_URL set to staging URL | ⬜ | https://staging-ems.vidyaa-tech.com |

8.3 Build/deploy commands for Render
- Backend: `node server.js` (start), no build command
- Frontend: `npm run build` (vite build → dist/), `npm run preview` or serve dist/
- Render Free tier: 512 MB RAM, 100 GB bandwidth/month — sufficient for EMS

================================================================================
9. DELIVERABLE SUMMARY
================================================================================

9.1 Environment variable inventory — Complete (Section 2)
9.2 Render Free dependency analysis — Complete (Section 3)
9.3 CORS configuration verification — Complete (Section 4)
9.4 Health-check verification — Complete (Section 5)
9.5 File upload dependency analysis — Complete (Section 6)
9.6 EMS-01-F comparison — Complete (Section 7)

9.2 Recommended next steps (read-only — no implementation yet)
1. Add missing env vars to .env.example files
2. Remove unused multer dependency from server/package.json
3. Remove dead SECURITY_EMAIL_API_KEY entry from .env.example
4. Add /health endpoint with DB connectivity check
5. Configure external document storage adapter for staging
6. Set CORS_ORIGINS=https://staging-ems.vidyaa-tech.com for staging
7. VT-QA independent verification of all findings

================================================================================
STATUS: ARCHITECTURE INSPECTION COMPLETE — READ-ONLY, NO MODIFICATIONS
================================================================================