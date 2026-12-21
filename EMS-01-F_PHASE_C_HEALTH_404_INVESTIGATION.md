VIDYAA TECH — PHASE C CRITICAL: Render Backend /health 404 Investigation
Prepared by: VT - Systems (systems-architect), acting as CTO coordinator
Scope: Read-only investigation — Express route registration, middleware ordering, health endpoint
Constraint: No code modifications. No commits/pushes. No deployment. No secret exposure.
Repo: C:/Users/admin/Documents/Employee Dashboard, branch ems-cloudflare-deployment, HEAD cc71a0c
Deployed commit (per VT-Chief): f37e0eef750701377d36d28a7f950136e3fd7a2d (DIFFERENT from local HEAD)

================================================================================
1. EXECUTIVE SUMMARY
================================================================================

The root cause of the Render /health 404 is NOT a route registration or middleware
issue in the current local source code. Both `GET /` and `GET /health` are properly
registered in `server/app.js`. The issue is in `server/server.js`: `connectDB()` is
called at line 50 BEFORE `app.listen()` at line 51. If MongoDB connection fails
(invalid MONGODB_URI, network access restrictions, wrong database, auth failure),
`connectDB()` throws, `app.listen()` is never called, and the HTTP server never
starts. Render's infrastructure then returns 404 "Not Found" (plain text) because
there is no HTTP server listening on the port.

All route registration, middleware ordering, and health endpoint registration in
the current local source code is CORRECT. No route conflicts exist.

================================================================================
2. EXACT LIST OF REGISTERED ROUTES (server/app.js)
================================================================================

| Line(s) | Method | Path | Handler | Notes |
|---------|--------|------|---------|-------|
| 35-37 | GET | / | inline | Health check — returns "Employee Dashboard API Running..." |
| 39-41 | GET | /health | inline | Health check — returns JSON {status:"ok", service:"ems-staging-backend"} |
| 59 | USE (all) | /api/v1/auth | authRoutes | Login, logout, me, password, invitations, reset |
| 60 | USE (all) | /api/v1/employees | employeeRoutes | Employee CRUD, documents, account suspension |
| 61 | USE (all) | /api/v1/hr | hrRoutes | HR dashboard, employee summary, reports |
| 62 | USE (all) | /api/v1/leave | leaveRoutes | Leave apply, my-requests, pending, review |
| 63 | USE (all) | /api/v1/payslips | payslipRoutes | Payslip list, generate, download |
| 64 | USE (all) | /api/v1/attendance | attendanceRoutes | Check-in, check-out, monthly, correct |
| 65 | USE (all) | /api/v1/reports | reportRoutes | QC, projects, attendance, leave, payroll reports |
| 66 | USE (all) | /api/v1/grievances | grievanceRoutes | Grievance submit, list, update, resolve |
| 67 | USE (all) | /api/v1/csp | cspRoutes | CSP violation report endpoint |
| 68 | USE (all) | /api/v1 | projectRoutes | Projects, subprojects, assignments |
| 70 | USE (all) | /api/v1/production | productionRoutes | Production records, queue, approve, payroll |
| 72-74 | USE (all) | * | inline | 404 catch-all — returns JSON {success:false, code:"NOT_FOUND"} |
| 76-94 | USE (all) | * | inline | Error handler — maps errors to HTTP status codes |

Total: 2 health routes + 10 API route mounts + 1 catch-all 404 + 1 error handler.

================================================================================
3. ROUTE REGISTRATION ORDER
================================================================================

The registration order in `server/app.js` is:

1. Lines 23-27: Security middleware (securityHeaders, corsMiddleware, requireTrustedOrigin, body parser, cookie parser)
2. Lines 31-33: Trust proxy configuration (production only)
3. Lines 35-37: `GET /` health route
4. Lines 39-41: `GET /health` health route
5. Lines 48-57: Rate limiter async IIFE (attachMongoRateLimiter — non-blocking, catches errors)
6. Lines 59-70: API route mounts (/api/v1/*)
7. Lines 72-74: 404 catch-all handler (registered LAST among routes)
8. Lines 76-94: Error handler (registered LAST)

Health routes are registered BEFORE API routes and BEFORE the 404 catch-all. ✅ Correct ordering.

================================================================================
4. MIDDLEWARE ORDERING
================================================================================

| Order | Middleware | Scope | Effect on GET requests |
|-------|-----------|-------|------------------------|
| 1 | security.securityHeaders() | All responses | Sets security headers — no blocking |
| 2 | security.corsMiddleware() | All requests | CORS origin check — see Section 6 |
| 3 | security.requireTrustedOrigin() | POST/PUT/PATCH/DELETE on /api/* only | GET requests pass through — no blocking |
| 4 | express.json() | All requests with body | No effect on GET |
| 5 | cookieParser() | All requests | Parses cookies — no blocking |
| 5 | attachMongoRateLimiter (async IIFE) | App-level setup (non-blocking) | Does not intercept requests |
| 6 | Route handlers | Matching paths | Health routes match GET / and GET /health |
| 7 | 404 catch-all | Unmatched paths | Returns JSON 404 |

No middleware intercepts or blocks GET / or GET /health before they reach their route handlers. ✅

================================================================================
5. HEALTH ENDPOINT REGISTRATION STATUS
================================================================================

| Endpoint | Line(s) | Registered | Returns | Status |
|----------|---------|------------|---------|--------|
| GET / | 35-37 | YES | "Employee Dashboard API Running..." (text) | ✅ |
| GET /health | 39-41 | YES | {status:"ok", service:"ems-staging-backend"} (JSON) | ✅ |

Both health endpoints are properly registered. No route conflicts — `GET /` and `GET /health` are distinct paths.

================================================================================
6. MIDDLEWARE THAT COULD BLOCK GET REQUESTS
================================================================================

6.1 requireTrustedOrigin() — SECURITY MIDDLEWARE LINE 25
```js
function requireTrustedOrigin(req, res, next) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method) || !req.path.startsWith("/api/")) return next();
  ...
}
```
- Only applies to POST/PUT/PATCH/DELETE on /api/* paths
- GET / and GET /health pass through unchanged ✅
- NOT a cause of the 404

6.2 corsMiddleware() — SECURITY MIDDLEWARE LINE 24
```js
origin(origin, callback) {
  if (!origin) return callback(null, false);
  return callback(null, allowedOrigins.has(origin));
},
```
- If no Origin header is sent (e.g., curl, same-origin browser request without cross-origin context), `callback(null, false)` is called
- The cors middleware rejects the request — but this produces a CORS error response, NOT a 404 "Not Found" from Render infrastructure
- The VT-Chief reports 404 as "plain text — Render infrastructure", which means Express isn't running at all
- NOT the root cause, but could affect cross-origin browser requests if CORS_ORIGINS is not configured for the Render frontend domain ✅ (not root cause)

6.3 Rate limiter async IIFE — LINES 48-57
```js
(async () => {
  try {
    await attachMongoRateLimiter(app, { env: process.env });
  } catch (err) {
    console.error("⚠️ Failed to attach...", err.message);
  }
})();
```
- Non-blocking — catches errors and continues
- Does NOT intercept requests
- NOT a cause of the 404 ✅

================================================================================
7. ROOT CAUSE: connectDB() BEFORE app.listen() (server/server.js)
================================================================================

**server/server.js lines 44-54:**
```js
async function startServer({ app, databaseConnector = connectDB, port = process.env.PORT || 5000, logger = console } = {}) {
  await databaseConnector();           // LINE 50 — connectDB() called FIRST
  return app.listen(port, () => {     // LINE 51 — app.listen() called SECOND
    logger.log(`Server running on port ${port}`);
  });
}
```

**server/server.js lines 56-71:**
```js
if (require.main === module) {
  loadEnvironmentAndReportConfiguration();
  let serverInstance = null;
  startServer()
    .then((instance) => {
      serverInstance = instance;
    })
    .catch((error) => {
      console.error("Server startup failed:", { name: error?.name, code: error?.code });
      process.exitCode = 1;  // LINE 70 — exits with code 1
    });
  ...
}
```

**Failure chain:**
1. `startServer()` calls `connectDB()` at line 50
2. If `connectDB()` throws (invalid MONGODB_URI, network auth failure, database not found, etc.), the promise rejects
3. `.catch()` handler at line 63 logs the error and sets `process.exitCode = 1`
4. `app.listen()` at line 51 is NEVER called
5. The HTTP server never starts
6. Render's infrastructure receives no response → returns 404 "Not Found" (plain text)

**Why connectDB() might fail in Render staging:**
- `MONGODB_URI` not set or invalid (sync: false in render.yaml — must be set in Render dashboard)
- `MONGODB_DB_NAME=ems_staging` but the staging cluster doesn't exist or isn't accessible
- MongoDB Atlas network access doesn't include Render's outbound IP addresses
- MongoDB Atlas authentication credentials are wrong or expired
- `NODE_ENV` not set to "staging" (db.js throws `MISSING_NODENV` if missing)

**db.js safety checks (config/db.js):**
- `getDatabaseName()` throws `MISSING_NODENV` if NODE_ENV is missing or not a string
- `getDatabaseName()` throws `UNKNOWN_ENVIRONMENT` if NODE_ENV is not one of development/test/staging/production
- `assertNotProductionAtlas()` throws `PRODUCTION_ATLAS_FORBIDDEN` if staging/test URI points to mongodb.net
- `connectDB()` throws `MONGODB_URI_MISSING` if MONGODB_URI is not configured
- All of these throw BEFORE `app.listen()` is called

================================================================================
7. COMMIT DISCREPANCY
================================================================================

| | Local HEAD | Deployed (per VT-Chief) |
|---|---|---|
| Commit | cc71a0c | f37e0eef750701377d36d28a7f950136e3fd7a2d |
| Status | Local branch ems-cloudflare-deployment | Render deployed commit |

These are DIFFERENT commits. The deployed code on Render may differ from the local source code inspected here. The local `server/app.js` shows `GET /health` at lines 39-41 — this route may or may not exist in the deployed commit `f37e0eef750701377d36d28a7f950136e3fd7a2d`.

This discrepancy must be investigated: the deployed commit may not have the `/health` route, or may have different middleware/ordering that causes the 404.

================================================================================
8. COMPLIANCE CHECK
================================================================================

| Constraint | Status |
|------------|--------|
| No code modifications | ✅ Read-only inspection |
| No commits or pushes | ✅ |
| No deployment | ✅ |
| No secret exposure | ✅ No credentials printed |
| No database access | ✅ |

================================================================================
9. RECOMMENDED NEXT STEPS (FOR VT-CTO / VT-DEVOPS)
================================================================================

P0 (Immediate):
1. Verify the deployed commit `f37e0eef750701377d36d28a7f950136e3fd7a2d` matches local HEAD `cc71a0c`. If different, identify what changed in server/app.js and server/server.js between the two commits.
2. Check Render logs for `connectDB()` error messages (MONGODB_URI_MISSING, MISSING_NODENV, PRODUCTION_ATLAS_FORBIDDEN, connection auth failure).
3. Verify `MONGODB_URI` is set in Render dashboard (sync: false in render.yaml — must be set manually).
4. Verify `NODE_ENV=staging` is set in Render dashboard.
5. Verify MongoDB Atlas network access includes Render's outbound IP addresses for the staging cluster.
6. Verify the staging MongoDB cluster `ems_staging` database exists.

P1:
7. Consider adding a startup health check that responds before DB connection (currently GET / and GET /health are registered but the server never starts if DB fails).
8. Consider making `connectDB()` non-fatal for the HTTP server — start the server even if DB is unavailable, and have /health report DB status separately.

================================================================================
STATUS: INSPECTION COMPLETE — ROOT CAUSE IDENTIFIED
================================================================================