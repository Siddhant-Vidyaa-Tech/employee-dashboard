# CSRF Protection Assessment — M3-R Task M3-02

## Architectural Decision

**Do NOT add a separate CSRF token (X-CSRF-Token) header.** The existing controls provide adequate CSRF protection. Adding a redundant CSRF token would introduce complexity (token generation, storage, rotation, frontend handling) without meaningful additional security.

## Justification

The backend implements a layered CSRF defense that satisfies OWASP recommendations:

### Layer 1: SameSite=lax session cookies (`server/config/sessionCookie.js`)
- Session cookie `ems_session` is set with `sameSite: "lax"`, `httpOnly: true`, `secure` (non-dev).
- **SameSite=lax prevents the session cookie from being sent on cross-site POST requests** (form submissions, `fetch` with `credentials: 'include'` from another origin). Without the session cookie, a cross-site CSRF request arrives unauthenticated and is rejected by `requireAuth`.

### Layer 2: Origin header validation (`server/middleware/securityMiddleware.js`, `requireTrustedOrigin`)
- Applied globally via `app.use(security.requireTrustedOrigin)` **before all route mounts** (`server/app.js` line 22).
- Validates the `Origin` header for all `POST`/`PUT`/`PATCH`/`DELETE` requests on `/api/*` paths.
- Rejects with `403 UNTRUSTED_ORIGIN` if the Origin is missing or not in the `allowedOrigins` set (derived from `CORS_ORIGINS` env var).
- The `Origin` header is a forbidden header — browsers set it automatically and cross-origin scripts cannot forge it.
- `GET`/`HEAD`/`OPTIONS` are exempt (correct — these should not be state-changing per REST principles).

### Layer 3: httpOnly cookies (`server/config/sessionCookie.js`)
- `httpOnly: true` prevents JavaScript from reading the session token, eliminating token theft via XSS that could be used to build a same-origin CSRF attack.

### Layer 4: CORS with credentials (`server/middleware/securityMiddleware.js`)
- `credentials: true` with origin validation restricts which origins can make authenticated cross-origin requests.

## Why a CSRF token is NOT needed

OWASP CSRF Prevention Cheat Sheet lists SameSite cookies as a primary CSRF defense. When combined with Origin/Referer validation (Layer 2), SameSite=lax provides robust protection:

| Attack Vector | SameSite=lax | Origin Validation | Result |
|-------------|-------------|-------------------|--------|
| Cross-site `<form>` POST | Cookie not sent | Origin mismatched | Blocked |
| Cross-site `fetch()` POST | Cookie not sent | Origin mismatched | Blocked |
| Same-site compromised subdomain | Cookie sent | Origin matches allowed | Blocked only if origin not in allowlist |
| Same-origin XSS | Cookie sent | Origin matches | Not mitigated (XSS is a separate threat; httpOnly limits impact) |

## Coverage Verification

`requireTrustedOrigin` is applied globally (line 22 of `app.js`) before all route mounts, covering all 47 state-changing routes across:
- `authRoutes` (login, logout, password, invitations)
- `employeeRoutes` (create, update, documents, suspension)
- `leaveRoutes` (apply, review)
- `payslipRoutes` (generate)
- `attendanceRoutes` (check-in, check-out, correct)
- `grievanceRoutes` (submit, update, resolve)
- `projectRoutes` (projects, subprojects, assignments)
- `productionRoutes` (create, update, submit, approve, payroll)
- `reportRoutes` (qc, projects, attendance, leave, payroll, payroll/export)

All routes are mounted under `/api/*`, so all state-changing endpoints are origin-checked.

## Production Deployment Note

In production, `CORS_ORIGINS` must be set to the frontend origin(s). If unset, `allowedOrigins` is empty and `requireTrustedOrigin` will reject all state-changing requests. This is a deployment configuration requirement, not a code defect.

## Files Inspected (no changes made)

- `server/config/sessionCookie.js` — cookie flags verified
- `server/middleware/securityMiddleware.js` — origin validation verified
- `server/app.js` — global middleware application verified
- `server/routes/*.js` — all 47 state-changing routes verified under `/api/*`
- `src/lib/apiClient.js` — `credentials: 'include'` confirmed; no CSRF token needed
- `server/controllers/authController.js` — login/logout use session cookies

## Test Results

No code changes were made; all existing tests continue to pass.
