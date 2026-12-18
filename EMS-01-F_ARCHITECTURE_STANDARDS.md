VIDYAA TECH — PHASE C WORKSTREAM EMS-01-F: ARCHITECTURE STANDARDS
Prepared by: VT - Systems (systems-architect), acting as CTO coordinator
Scope: Architecture standards and integration review for Phase C
Constraint: Read-only investigation only. No file modifications. No commits/pushes.
       No production Cloudflare changes. No production database changes.
       No staging provisioning. No deployment. No secret exposure.
Repo: C:/Users/admin/Documents/Employee Dashboard, branch ems-cloudflare-deployment, HEAD cc71a0c

================================================================================
1. EXECUTIVE SUMMARY
================================================================================

This document defines the architecture standards and integration review for the
EMS programme Phase C. The codebase is a modular monolith: React/Vite frontend
+ Express 5 + Mongoose 9 backend + MongoDB database. All 18 domain modules are
implemented. The architecture is functionally complete across all five roles
(Admin, HR, Project Manager, QC, Employee) but requires standards enforcement
before production release.

Key standards decisions:
- Express/Mongoose/MongoDB: Compatible for local and cloud hosting; MongoDB
  Atlas or self-managed MongoDB both viable; autoIndex=false requires manual
  index provisioning in production.
- Cloudflare Worker vs Express: Incompatible runtimes — Worker bindings not
  accessible to Node.js Express. Worker used for non-production rate limiting
  only; Express uses MongoDB-backed rate limiter.
- API contracts: Standardize on /api/v1/* versioning; requireAuth +
  requirePermission on all state-changing and data-reading routes.
- Security: Cookie-session auth, RBAC permissions, CSP Report-Only (to be
  enforced), MongoDB-backed rate limiter (fail-closed), trusted-origin
  middleware.

================================================================================
2. EXPRESS/MONGODB/MONGODB ARCHITECTURE — HOSTING COMPATIBILITY
================================================================================

2.1 Current stack
------------------
- Express 5.2.1 — Node.js web framework
- Mongoose 9.7.2 — MongoDB ODM
- MongoDB — 127.0.0.1:27017, rs0 PRIMARY, auth enabled (local dev)
- Node.js — runtime

2.2 Hosting compatibility assessment
-------------------------------------

| Component | Local Dev | Cloud Hosting | Notes |
|-----------|-----------|---------------|-------|
| Express 5 | ✅ Node.js | ✅ Any Node.js host | Standard, widely supported |
| Mongoose 9 | ✅ MongoDB local | ✅ MongoDB Atlas / self-managed | Connection string via MONGODB_URI |
| MongoDB | ✅ rs0 PRIMARY | ✅ Atlas replica set | Auth enabled; autoIndex=false |
| Node.js | ✅ | ✅ | LTS version required |

2.3 Compatibility risks
------------------------
- `autoIndex: false, autoCreate: false` on all 18 models — indexes must be
  manually created in production via `createIndex()` or migration script.
  Without indexes: collection scans on attendance (employee+date), leave
  (employee+period), payroll (employee+period), production revisions.
- Mongoose model instantiation pattern: `mongoose.models.X || mongoose.model(...)`
  — safe for hot-reload in dev, but requires consistent model registration.
- `connectDB()` called at app startup in app.js — production fails closed if
  MongoDB unavailable. Good for data consistency, bad for availability.
- `trust proxy: true` in production — Express trusts X-Forwarded-For for client
  IP. Requires known reverse proxy; misconfiguration enables IP spoofing.

2.4 Standard: Database access
-----------------------------
- Single Mongoose connection per Express instance
- Connection string from MONGODB_URI environment variable (never hardcoded)
- Auth enabled on MongoDB; credentials never in source code
- Indexes created explicitly before production deployment (never auto-created)
- TTL indexes for session expiry, rate-limit counters, invitation expiry

2.5 Standard: Express application
---------------------------------
- Single Express app instance per process
- Middleware order: security headers → CORS → trusted origin → body parser → cookie parser → routes → 404 → error handler
- `trust proxy` only in production behind known reverse proxy
- `x-powered-by` disabled
- JSON body limit 100kb, strict mode
- Centralized error handler maps known error types to HTTP status codes

================================================================================
3. CLOUDFLARE WORKER VS EXPRESS RUNTIME COMPATIBILITY
================================================================================

3.1 Current architecture
-------------------------
- Express: Node.js process, standard server.js/app.js entry point
- Cloudflare Worker: `server/worker/index.js`, separate Workers isolate
- wrangler.toml: Non-production only, declares EMS_LOGIN_IP_LIMITER and
  EMS_LOGIN_ACCOUNT_LIMITER bindings under [env.staging]
- `cloudflareLoginRateLimiter.js`: `attachCloudflareLoginRateLimiter()` defined
  but NEVER called in app.js (dead code in Express path)

3.2 Incompatibility analysis
-----------------------------
| Aspect | Cloudflare Worker | Express (Node.js) | Compatible? |
|--------|-------------------|-------------------|-------------|
| Runtime | Workers Isolate | Node.js | ❌ No |
| Memory | Isolate-local | Process-local | ❌ No shared state |
| Bindings | Worker env bindings | process.env | ❌ Bindings not accessible |
| fetch API | Native | Requires node:globalThis or polyfill | ⚠️ Partial |
| Crypto | webcrypto (globalThis.crypto.subtle) | node:crypto | ⚠️ Different APIs |
| Modules | ES modules | CommonJS (require) | ⚠️ Mixed in codebase |
| NPM packages | Limited (workers-compatible) | Full npm registry | ❌ Not all packages work |

3.3 Current integration points
-------------------------------
- `worker/index.js` imports `../app.js` and calls `attachCloudflareLoginRateLimiter(app, env)` — but only within Worker context
- Worker `fetchHandler` returns 501 NOT_IMPLEMENTED_BY_WORKER for non-login requests (no origin forwarding)
- Worker handles login rate limiting only; Express handles all other API traffic
- No shared memory, no shared session store between Worker and Express

3.4 Standard: Cloudflare Worker usage
--------------------------------------
- Worker scope: Non-production login rate limiting only
- Worker bindings: EMS_LOGIN_IP_LIMITER, EMS_LOGIN_ACCOUNT_LIMITER (staging only)
- Express production rate limiter: MongoDB-backed (`rateLimitService.js`, wired via `attachMongoRateLimiter`)
- No assumption of Cloudflare production configuration access (VT-DevOps unavailable)
- Worker does NOT proxy to Express; no origin forwarding configured

3.5 Recommendation
-------------------
Keep Worker and Express as separate, non-integrated runtimes. Use MongoDB-backed
rate limiter for Express production login protection. Use Cloudflare Worker only
for non-production staging rate limiting where bindings are available.

================================================================================
4. API CONTRACT STANDARDS
================================================================================

4.1 API versioning standard
----------------------------
- Base path: `/api/v1/*` for all versioned API endpoints
- Legacy `/api/auth` path retained for backward compatibility (mounted to same routes)
- All new endpoints must use `/api/v1/*`
- Frontend `apiClient.js` uses `VITE_API_BASE_URL` + path; credentials: `include`
- All responses: `{ success: boolean, data?: any, code?: string, message?: string }`
- Error responses: `{ success: false, code: string, message: string, details?: any }`

4.2 Authentication standard
----------------------------
- Auth mechanism: Cookie-session (`ems_session` HTTP-only cookie)
- Cookie: httpOnly=true, sameSite=lax, secure (non-dev), path="/", 8h TTL
- Session validation: SHA-256 hash lookup in Session collection, revokedAt=null,
  expiresAt > now, user accountStatus="Active", role in valid roles
- Session refresh: lastSeenAt updated on each authenticated request
- Logout: revoke session token hash
- Password policy: bcryptjs cost 12, min 15 chars, max 72 UTF-8 bytes
- Timing attack mitigation: dummy bcrypt.compare when user not found/inactive

4.3 Authorization standard (RBAC)
---------------------------------
- Roles: Admin (*), HR, Project Manager, QC, Employee
- Permissions defined in `config/permissions.js` ROLE_PERMISSIONS map
- Middleware: `requireAuth` (authentication) + `requirePermission` (authorization)
- All state-changing routes (POST/PATCH/PUT/DELETE) require requireAuth +
  requirePermission
- All data-reading routes require requireAuth + requirePermission where data
  is role-scoped
- Public routes (no auth): GET /, POST /api/auth/login, POST /api/auth/register
  (403 disabled), POST /api/v1/csp/report

4.4 Module API contracts
-------------------------

4.4.1 Auth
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

4.4.2 Production
| Method | Path | Auth | Permission |
|--------|------|------|------------|
| GET | /api/v1/production/my-assignments | requireAuth | production:submit:self |
| GET | /api/v1/production/my-records | requireAuth | production:submit:self |
| POST | /api/v1/production/ | requireAuth | production:submit:self |
| POST | /api/v1/production/:id/submit | requireAuth | production:submit:self |
| GET | /api/v1/production/queue | requireAuth | production:review:assigned |
| POST | /api/v1/production/:id/approve | requireAuth | production:review:assigned |
| POST | /api/v1/production/:id/reject | requireAuth | production:review:assigned |
| POST | /api/v1/production/:id/partial-approve | requireAuth | production:review:assigned |
| GET | /api/v1/production/payroll | requireAuth | payroll:read |
| POST | /api/v1/production/payroll/prepare | requireAuth | payroll:prepare |
| PATCH | /api/v1/production/payroll/:id/approve | requireAuth | payroll:prepare |

4.4.3 Leave
| Method | Path | Auth | Permission |
|--------|------|------|------------|
| POST | /api/v1/leave/apply | requireAuth | leave:request:self |
| GET | /api/v1/leave/my-requests | requireAuth | leave:read:self |
| GET | /api/v1/leave/pending | requireAuth | leave:manage |
| PATCH | /api/v1/leave/:id/review | requireAuth | leave:manage |

4.4.4 Payslip
| Method | Path | Auth | Permission |
|--------|------|------|------------|
| GET | /api/v1/payslips/ | requireAuth | payslips:read:self |
| POST | /api/v1/payslips/generate | requireAuth | payslips:manage |
| GET | /api/v1/payslips/:id/download | requireAuth | payslips:read:self |

4.4.5 Attendance
| Method | Path | Auth | Permission |
|--------|------|------|------------|
| POST | /api/v1/attendance/check-in | requireAuth | attendance:read:self |
| POST | /api/v1/attendance/check-out | requireAuth | attendance:read:self |
| GET | /api/v1/attendance/monthly | requireAuth | attendance:read:self |
| PATCH | /api/v1/attendance/:id/correct | requireAuth | attendance:manage |

4.4.6 Grievance
| Method | Path | Auth | Permission |
|--------|------|------|------------|
| POST | /api/v1/grievances/ | requireAuth | grievances:create:self |
| GET | /api/v1/grievances/ | requireAuth | grievances:read:self |
| PATCH | /api/v1/grievances/:id | requireAuth | grievances:manage |
| PATCH | /api/v1/grievances/:id/resolve | requireAuth | grievances:manage |

4.4.7 Project
| Method | Path | Auth | Permission |
|--------|------|------|------------|
| GET | /api/v1/projects | requireAuth | projects:read:scoped |
| POST | /api/v1/projects | requireAuth | projects:manage:scoped |
| GET | /api/v1/projects/:id | requireAuth | projects:read:scoped |
| PATCH | /api/v1/projects/:id | requireAuth | projects:manage:scoped |
| GET | /api/v1/projects/:id/subprojects | requireAuth | projects:read:scoped |
| POST | /api/v1/projects/:id/subprojects | requireAuth | projects:manage:scoped |
| GET | /api/v1/projects/:id/assignments | requireAuth | projects:read:scoped |
| POST | /api/v1/projects/:id/assignments | requireAuth | assignments:manage:scoped |

4.4.8 Reports
| Method | Path | Auth | Permission |
|--------|------|------|------------|
| GET | /api/v1/reports/qc | requireAuth | reports:qc |
| GET | /api/v1/reports/projects | requireAuth | reports:projects:scoped |
| GET | /api/v1/reports/attendance | requireAuth | reports:hr |
| GET | /api/v1/reports/leave | requireAuth | reports:hr |
| GET | /api/v1/reports/payroll | requireAuth | reports:hr |
| GET | /api/v1/reports/payroll/export | requireAuth | reports:hr |

4.4.9 CSP
| Method | Path | Auth | Permission |
|--------|------|------|------------|
| POST | /api/v1/csp/report | None | None (rate-limited) |

4.5 Authorization gaps requiring remediation
---------------------------------------------
| Endpoint | Issue | Fix |
|----------|-------|-----|
| GET /api/v1/employees/:employeeRecordId | No requirePermission | Add requirePermission |
| GET /api/v1/payslips/ | Only requireAuth | Add requirePermission(payslips:read:self) |
| GET /api/v1/payslips/:id/download | Only requireAuth | Add requirePermission |
| GET/POST/PATCH /api/v1/production/payroll* | Only requireAuth | Add requirePermission(payroll:read/payroll:prepare) |

================================================================================
5. FRONTEND-BACKEND INTEGRATION REVIEW
================================================================================

5.1 API client (src/lib/apiClient.js)
--------------------------------------
- Fetch-based client with credentials: 'include' (sends cookies cross-origin)
- Accept: application/json header
- Content-Type: application/json for body requests
- ApiError class with status, code, details fields
- 401 response dispatches window 'auth:unauthorized' CustomEvent
- Network errors caught and mapped to ApiError NETWORK_ERROR
- Supports blob responseType for downloads (payslip PDF)
- Supports raw upload for document files

5.2 Frontend entry points
--------------------------
- `src/entry.jsx`: DEV mode → main.jsx; production → productionLogin.jsx
- `src/main.jsx`: Full React app (5,725 lines), all pages inline, localStorage seed data
- `src/productionLogin.jsx`: Production login wrapper, calls /api/auth/* endpoints

5.3 API version inconsistency
------------------------------
- `productionLogin.jsx`: calls `/api/auth/login`, `/api/auth/me`, etc.
- `main.jsx`: calls `/api/v1/auth/login`, `/api/v1/auth/me`, etc.
- Both work because app.js mounts both paths to same routes
- Standard: All frontend code must use `/api/v1/*`

4.5 Frontend business logic duplication
----------------------------------------
- `main.jsx` contains employee seed data (8 employees), project seed data (4
  projects), leave validation, payroll calculation display
- `IS_DEV_MOCK_MODE` flag: DEV mode without `VITE_LOCAL_INTEGRATION_PREVIEW=true`
  uses localStorage instead of backend API
- localStorage keys: vidyaatech-employees, vidyaatech-onboarding-links,
  vidyaatech-projects
- Standard: Frontend must call backend API for all data; localStorage only for
  transient UI state (not business data)

5.4 Integration gaps (backend endpoints with no frontend consumer)
-----------------------------------------------------------------
Backend endpoints implemented but not called by frontend:
- Employees: list, create, getById, update, documents (upload/download/verify),
  account-suspension, onboarding-decision
- Projects: projectList, projectCreate, projectSummary, projectHistory,
  subProjectList, subProjectCreate, assignmentList, assignmentCreate, etc.
- HR: dashboard, employee-summary

5.5 Integration pattern standard
---------------------------------
- Frontend calls backend via apiClient.js with credentials:include
- All API paths use /api/v1/*
- Authentication via ems_session cookie (automatically sent by browser)
- Role-based navigation: frontend checks currentUser.role to render appropriate
  UI modules
- Error handling: ApiError catch → display message; 401 → redirect to login

================================================================================
6. TARGET ARCHITECTURE
================================================================================

6.1 Architecture pattern: Modular Monolith
-------------------------------------------
Rationale:
- Single codebase, single deployment unit
- Clear module boundaries (auth, employee, project, production, payroll, leave,
  attendance, grievance, reports, CSP)
- Shared database with separate collections per module
- No evidence justifying microservices (single team, single deployment, <20
  models, <50 routes)
- Enables parallel team workstreams with clear module ownership

6.2 Layer separation
--------------------

Frontend (React/Vite):
```
src/
  pages/          — Route-level page components
  layouts/        — Layout wrappers (Sidebar, Header, Auth shell)
  components/     — Reusable UI components
  lib/            — API client, auth state, utilities
  hooks/          — Custom React hooks
  services/       — Frontend service layer (API wrappers per module)
  store/          — State management (auth state, role-based navigation)
  config/         — Vite env config, API base URL
```

Backend (Express 5 + Node.js):
```
server/
  config/         — DB connection, permissions, cookie settings, env config
  middleware/     — Authz, security headers, rate limiting, error handling
  routes/         — Route definitions (one file per module)
  controllers/    — Request/response handling (one file per module)
  services/       — Business logic (one file per module)
  repositories/   — Data access abstraction (one file per module)
  models/         — Mongoose schemas (one file per collection)
  scripts/        — Bootstrap, backup, migration scripts
  worker/         — Cloudflare Worker (non-production rate limiter only)
```

Database (MongoDB):
```
Collections per module:
  users, employees, sessions, invitations, passwordresets
  projects, subprojects, employeeassignments
  workingcalendars, calendarholidays
  productions, productionrevisions
  leaves, attendances
  payrolls, payslips
  grievances
  auditlogs
  loginRateLimits
```

Infrastructure:
```
env config — .env.example (no real secrets)
secrets — MongoDB URI, rate-limit secret, email endpoint (external secret mgmt)
CI/CD — Not present (to be added)
monitoring — Not present (to be added)
backup — mongodump-backup.js, verify-backup.js (exist, not automated)
```

6.3 Data flow
--------------
```
Client (React/Vite)
  │ HTTPS/fetch (credentials:include)
  ▼
Express Middleware (security headers, CORS, trusted origin, rate limiting)
  │
  ▼
Routes (authz: requireAuth + requirePermission)
  │
  ▼
Controllers (request validation, response formatting)
  │
  ▼
Services (business logic, transactions, audit events)
  │
  ▼
Repositories (MongoDB queries via Mongoose)
  │
  ▼
MongoDB (collections with indexes, TTL, validation)
```

================================================================================
7. SECURITY ARCHITECTURE REVIEW
================================================================================

7.1 Authentication
-------------------
- Mechanism: Cookie-session (ems_session)
- Token: 32-byte random, base64url encoded, SHA-256 hashed in database
- Session store: MongoDB Session collection
- TTL: 8 hours default (configurable via SESSION_TTL_SECONDS, 300-86400)
- Cookie: httpOnly, sameSite=lax, secure (non-dev), path="/"
- Session revocation: revokeUserSessions on logout, account suspension, or
  security event
- Session validation on every request: token hash lookup, expiry check,
  account status check, role check
- Last seen tracking: lastSeenAt updated per request

7.2 Authorization (RBAC)
------------------------
- 5 roles with permission sets in config/permissions.js
- Admin: "*" (all permissions)
- HR: employees, onboarding, documents, attendance, leave, grievances, payroll,
  payslips, reports, accounts
- Project Manager: projects (scoped), assignments (scoped), production (scoped),
  targets (scoped), reports (scoped)
- QC: production (assigned), production review (assigned), reports:qc
- Employee: profile (self), projects (self), production (submit/read self),
  attendance (self), leave (self), grievances (self), payroll (read self),
  payslips (read self), notifications (self), calendar
- requireAuth + requirePermission middleware on all protected routes
- 4 authorization gaps identified (Section 4.5) requiring remediation

7.3 CSP (Content Security Policy)
----------------------------------
- Current: No CSP header configured
- M3-03 assessment: Option 2 recommended — HTTP response-header CSP via
  securityMiddleware.js securityHeaders() function
- Report-Only mode initially: Content-Security-Policy-Report-Only
- Enforcement mode after monitoring: Content-Security-Policy
- CSP report endpoint: POST /api/v1/csp/report (no auth, rate-limited)
- Policy: default-src 'self', script-src 'self', style-src 'self' +
  fonts.googleapis.com, font-src 'self' + fonts.gstatic.com, img-src 'self' +
  data:, connect-src 'self' + API domain, frame-ancestors 'none'
- No unsafe-inline or unsafe-eval
- Meta CSP NOT equivalent to HTTP header CSP (per Director instruction)

7.4 Rate limiting
------------------
- Login: MongoDB-backed rate limiter (rateLimitService.js)
- 5 attempts per 15-minute window per IP and per account
- Keys: HMAC-SHA256 hashed (prevents account enumeration)
- Collection: loginRateLimits with TTL index on resetAt
- Fail-closed: MongoDB unavailable → 503 LOGIN_RATE_LIMITER_UNAVAILABLE
- Cloudflare Worker: Non-production rate limiting only (staging bindings)
- Rate-limit secret: RATE_LIMIT_SECRET env var required (no hardcoded default
  in production)
- CSP report endpoint: In-memory Map rate limit (10 reports/minute per IP)

7.5 Other security controls
-----------------------------
- X-Content-Type-Options: nosniff
- X-Frame-Options: DENY
- Referrer-Policy: same-origin
- Permissions-Policy: camera/microphone/geolocation disabled
- Strict-Transport-Security: max-age=31536000 (production)
- CORS: credentials=true, restricted allowed origins
- Trusted origin middleware: rejects state-changing requests from untrusted
  origins (403 UNTRUSTED_ORIGIN)
- Trust proxy: true only in production behind known reverse proxy
- Password reset: time-constant response, email delivery configured check,
  token rotation (revoke previous tokens)
- Invitations: 48-hour TTL, one active invitation per email, index guards

7.6 Security gaps requiring remediation
----------------------------------------
| ID | Severity | Issue | Location |
|----|----------|-------|----------|
| SEC-1 | HIGH | Hardcoded rate-limit secret default | rateLimitService.js |
| SEC-2 | HIGH | Authorization gap: employees/:id GET | employeeRoutes.js |
| SEC-3 | HIGH | Authorization gap: payslips list/download | payslipRoutes.js |
| SEC-4 | HIGH | Authorization gap: production payroll routes | productionRoutes.js |
| SEC-5 | MEDIUM | CSP Report-Only, not enforced | securityMiddleware.js |
| SEC-6 | MEDIUM | SameSite=lax session cookie | sessionCookie.js |
| SEC-7 | MEDIUM | Missing production indexes (autoIndex=false) | All 18 models |

================================================================================
8. FILE OWNERSHIP MAP FOR PARALLEL EXECUTION
================================================================================

| Module | Backend Owner | Frontend Owner | Database | Routes | Controller | Service | Model |
|--------|--------------|----------------|----------|--------|------------|---------|-------|
| Auth | VT-Backend | VT-Frontend | users, sessions | authRoutes | authController | authService | User, Session |
| Employee | VT-Backend | VT-Frontend | employees | employeeRoutes | employeeController | employeeService | Employee |
| HR | VT-Backend | VT-Frontend | — | hrRoutes | hrController | — | — |
| Project | VT-Backend | VT-Frontend | projects, subprojects, employeeassignments | projectRoutes | projectController | projectService | Project, SubProject, EmployeeAssignment |
| Production | VT-Backend | VT-Frontend | productions, productionrevisions | productionRoutes | productionController | productionService | Production, ProductionRevision |
| Payroll | VT-Backend | VT-Frontend | payrolls | productionRoutes (payroll) | productionController | productionService | Payroll |
| Payslip | VT-Backend | VT-Frontend | payslips | payslipRoutes | payslipController | payslipService | Payslip |
| Leave | VT-Backend | VT-Frontend | leaves | leaveRoutes | leaveController | leaveService | Leave |
| Attendance | VT-Backend | VT-Frontend | attendances | attendanceRoutes | attendanceController | attendanceService | Attendance, WorkingCalendar, CalendarHoliday |
| Grievance | VT-Backend | VT-Frontend | grievances | grievanceRoutes | grievanceController | grievanceService | Grievance |
| Reports | VT-Backend | VT-Frontend | — | reportRoutes | reportController | reportService | — |
| CSP | VT-Systems | — | — | cspRoutes | cspController | — | — |
| Rate Limit | VT-Systems | — | loginRateLimits | — | — | rateLimitService | — |

Shared ownership:
- server/middleware/authMiddleware.js — VT-Backend + VT-Systems
- server/middleware/securityMiddleware.js — VT-Systems
- server/middleware/loginRateLimit.js — VT-Systems
- server/config/permissions.js — VT-Backend + VT-Systems
- server/config/sessionCookie.js — VT-Systems
- server/config/db.js — VT-Database
- src/lib/apiClient.js — VT-Frontend + VT-Systems

================================================================================
9. RECOMMENDED SHORT-TERM PRIORITIES
================================================================================

P0 (Release blockers — before production):
1. Fix 4 authorization gaps (add requirePermission to employeeRoutes.getById,
   payslipRoutes.list/download, productionRoutes.payroll routes)
2. Remove hardcoded rate-limit secret default; require RATE_LIMIT_SECRET env
   var
3. Create all production indexes manually (18 models, autoIndex=false)
4. Standardize API versioning to /api/v1/* (frontend and backend)
5. Implement employee document storage adapter (currently fails closed)
6. Enforce CSP (switch from Report-Only to enforcement header)

P1 (Architecture cleanup):
7. Remove dead Cloudflare rate limiter code from Express build path
8. Consolidate duplicate Google Fonts @import
9. Remove frontend localStorage mock data in production builds
10. Add frontend consumers for unused backend endpoints
11. Add structured logging and request ID correlation
12. Add health check endpoint beyond GET /
13. Document and automate backup/restore procedure

P2 (Target architecture):
14. Implement modular monolith layer separation
15. Finalize API contracts before parallel frontend/backend integration
16. Set up CI/CD pipeline
17. Implement monitoring and alerting

================================================================================
10. CONSTRAINTS COMPLIANCE
================================================================================

- No file modifications without VT-Chief coordination ✅
- No commits or pushes ✅
- No production Cloudflare changes ✅
- No production database changes ✅
- No staging provisioning ✅
- No deployment ✅
- No secret exposure ✅ (no credentials printed or transmitted)

================================================================================
STATUS: ARCHITECTURE STANDARDS DOCUMENT COMPLETE — READY FOR VT-CTO REVIEW
================================================================================