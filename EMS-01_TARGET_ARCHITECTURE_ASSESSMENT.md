VIDYAA TECH — EMS-01: REPOSITORY TARGET ARCHITECTURE ASSESSMENT
Prepared by: VT - Systems (systems-architect), acting as CTO coordinator
Scope: Read-only architecture assessment of EMS repo
Constraint: No file modifications. No commits or pushes. No production DB changes.
       No production Cloudflare changes. No deployment. No secret exposure.
Repo: C:/Users/admin/Documents/Employee Dashboard, branch ems-cloudflare-deployment, HEAD cc71a0c
Test baseline: 523 tests, 517 pass, 0 fail, 6 skipped, exit 0
Frontend build: exit 0, 389ms

================================================================================
1. EXECUTIVE SUMMARY
================================================================================

The EMS codebase is a modular monolith with a React/Vite frontend and Express 5 +
Mongoose 9 backend backed by MongoDB. All 18 domain modules are implemented with
models, services, controllers, routes, and repositories. The codebase has
progressed significantly from earlier phases: S-1 (credentials), S-2 (rate
limiter), and CSP (M3-03) have partial or complete remediation in place.

Overall status: Functionally complete across all five roles (Admin, HR, Project
Manager, QC, Employee). Several architectural concerns remain: duplicate rate
limiter implementations, frontend business logic duplication, localStorage mock
data bypassing backend API, unprotected endpoints, missing production indexes,
and inconsistent API versioning (/api vs /api/v1).

================================================================================
2. CURRENT ARCHITECTURE INVENTORY
================================================================================

2.1 Backend structure (server/)

| Layer | Files | Purpose |
|-------|-------|---------|
| Entry | server.js, app.js | Express app creation, middleware mounting, DB connection |
| Config | config/db.js, config/permissions.js, config/sessionCookie.js | DB connection, RBAC permissions, cookie settings |
| Routes | routes/authRoutes.js, employeeRoutes.js, hrRoutes.js, leaveRoutes.js, payslipRoutes.js, attendanceRoutes.js, reportRoutes.js, grievanceRoutes.js, cspRoutes.js, projectRoutes.js, productionRoutes.js | Route definitions with authz middleware |
| Controllers | controllers/authController.js, accountController.js, employeeController.js, hrController.js, leaveController.js, payslipController.js, attendanceController.js, reportController.js, grievanceController.js, productionController.js, projectController.js, cspController.js | Request/response handling |
| Services | services/authService.js, employeeService.js, projectService.js, leaveService.js, payslipService.js, attendanceService.js, productionService.js, grievanceService.js, reportService.js, auditService.js, accountLifecycleService.js, rateLimitService.js, cloudflareLoginRateLimiter.js, securityEmailService.js, employeeDocumentStorage.js, authIndexGuard.js, userIndexGuard.js | Business logic |
| Repositories | repositories/employeeRepository.js, productionRepository.js, projectRepository.js | Data access abstraction |
| Models | models/User.js, Employee.js, Session.js, Invitation.js, PasswordReset.js, EmployeeAssignment.js, Project.js, SubProject.js, WorkingCalendar.js, CalendarHoliday.js, Leave.js, Attendance.js, Payroll.js, Payslip.js, Grievance.js, ProductionRevision.js, AuditLog.js | Mongoose schemas |
| Middleware | middleware/authMiddleware.js, securityMiddleware.js, loginRateLimit.js | Authz, security headers, rate limiting |

2.2 Frontend structure (src/)

| File | Purpose |
|------|---------|
| entry.jsx | Environment-based entry point (dev main.jsx vs prod productionLogin.jsx) |
| main.jsx | Main React app (5,725 lines), all pages/components inline, localStorage seed data |
| productionLogin.jsx | Production login wrapper |
| lib/apiClient.js | Fetch-based API client with credentials:include, ApiError class |
| styles.css | Global styles, includes Google Fonts @import |
| components/*.jsx | LoginPage, EmployeeHRModule, ProjectManagementModule, AccountActionPage |
| components/styles/*.css | Component-specific styles, includes Google Fonts @import |
| assets/* | logo.png, SVG icons |

2.3 Infrastructure

| Component | Technology | Status |
|-----------|------------|--------|
| Database | MongoDB 127.0.0.1:27017, rs0 PRIMARY, auth enabled | Deployed locally |
| Backend | Express 5 + Node.js | Local development |
| Frontend | React 19 + Vite | Local development |
| Cloudflare Worker | Non-production rate limiter only | Bindings not accessible to Express |
| Test suite | node --test | 523 tests, 517 pass |

================================================================================
3. DUPLICATE IMPLEMENTATIONS
================================================================================

3.1 Duplicate rate limiter implementations
-------------------------------------------
- `server/services/cloudflareLoginRateLimiter.js` — Cloudflare Workers binding-based rate limiter. `attachCloudflareLoginRateLimiter()` is defined but NEVER called in app.js. Dead code in the Express deployment path.
- `server/services/rateLimitService.js` — MongoDB-backed rate limiter. ACTUALLY WIRED in app.js via `attachMongoRateLimiter(app, { env: process.env })`.
- `server/middleware/loginRateLimit.js` — Express middleware that checks `app.locals.authRateLimiter` (shared) or falls back to in-memory Map. Uses whichever limiter is attached.

Impact: Cloudflare rate limiter code is dead weight in the Node.js deployment. It cannot function because Cloudflare bindings are not accessible from Node.js. The MongoDB-backed rate limiter is the active implementation.

Recommendation: Remove `cloudflareLoginRateLimiter.js` from the Express build path or mark it as deprecated. Keep `worker/index.js` and `wrangler.toml` for non-production Cloudflare rate limiting only.

3.2 Duplicate Google Fonts @import
-----------------------------------
- `src/styles.css` line 1: `@import url('https://fonts.googleapis.com/css2?...')`
- `src/components/styles/login.css` line 5: `@import url("https://fonts.googleapis.com/css2?...")`

Impact: Two separate @import rules for Google Fonts. Not a functional bug but a maintenance duplication.

3.3 Duplicate API versioning
-----------------------------
- `app.js` mounts both `/api/auth` and `/api/v1/auth` to the same `authRoutes`
- Frontend `productionLogin.jsx` uses `/api/auth/login`, `/api/auth/me`, etc.
- Frontend `main.jsx` uses `/api/v1/auth/login`, `/api/v1/auth/me`, etc.
- Both work because both paths are mounted

Impact: Confusing dual API versioning. No functional breakage but creates maintenance overhead and potential for inconsistency.

3.4 Employee model dual identity fields
---------------------------------------
- `Employee.employeeId` (work email string, required, unique index)
- `Employee.userId` (ObjectId ref to User, optional partial unique index)
- `User.emailNormalized` (canonical login identity)

Impact: Two parallel identity systems. Employee.email and User.emailNormalized must be kept in sync manually. Invitation acceptance links them via transaction.

================================================================================
4. INCONSISTENT API CONTRACTS (FRONTEND vs BACKEND)
================================================================================

4.1 API version mismatch
------------------------
Frontend `productionLogin.jsx` calls:
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `POST /api/auth/invitations/accept`
- `POST /api/auth/password/reset/complete`
- `PATCH /api/auth/password`
- `POST /api/auth/password/reset/request`

Frontend `main.jsx` calls:
- `GET /api/v1/auth/me`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`

Both `/api/auth` and `/api/v1/auth` are mounted to the same `authRoutes` in app.js, so both work. However, this is an inconsistent contract that should be standardized to `/api/v1/*`.

4.2 CSP report endpoint
------------------------
Backend: `POST /api/v1/csp/report` (cspRoutes, no auth required)
Frontend: No CSP violation reporting found in frontend code. The browser's native CSP reporting will send to the report-uri, but no frontend code explicitly consumes or displays CSP reports.

4.3 Payslip download
--------------------
Backend: `GET /api/v1/payslips/:id/download` (returns blob)
Frontend: `api.download('/api/v1/payslips/${payslip._id}/download')` — correct contract

4.4 Leave review
----------------
Backend: `PATCH /api/v1/leave/:id/review`
Frontend: `api.patch('/api/v1/leave/' + selectedLeave.id + '/review', {...})` — correct contract

4.5 Production payroll
----------------------
Backend: `GET /api/v1/production/payroll`, `POST /api/v1/production/payroll/prepare`, `PATCH /api/v1/production/payroll/:id/approve`
Frontend: Calls `GET /api/v1/production/payroll` — correct

================================================================================
5. UNPROTECTED ENDPOINTS
================================================================================

5.1 Endpoints without requireAuth
----------------------------------
- `GET /` — Health check. Acceptable (public health endpoint).
- `POST /api/v1/csp/report` — CSP violation reports. Acceptable (browsers send these; no auth expected).
- `POST /api/auth/register` — Returns 403 INVITATION_REQUIRED (public registration disabled). Acceptable.

5.2 Endpoints with requireAuth but no requirePermission (authorization gap)
----------------------------------------------------------------------------
- `GET /api/v1/employees/:employeeRecordId` → `controller.getById` — employeeRoutes.js line shows `router.get("/:employeeRecordId", controller.getById);` with NO requirePermission. Any authenticated user can read any employee record by ID.
- `GET /api/v1/payslips/` → `controller.list` — uses `authenticated = [requireAuth]` only, no `requirePermission("payslips:read:self")`. Any authenticated user can list all payslips.
- `GET /api/v1/payslips/:id/download` → `controller.download` — uses `authenticated = [requireAuth]` only. Any authenticated user can download any payslip.
- `POST /api/v1/production/payroll` → `controller.payroll` — uses `requireAuth` only, no `requirePermission("payroll:read")`. Any authenticated user can access payroll data.

Impact: Authorization gaps allow authenticated users to access data beyond their role scope.

5.3 Routes properly protected
------------------------------
- authRoutes: login (rate-limited), logout, /me (requireAuth), password change (requireAuth), invitations (requireAuth + accounts:invite), password reset (rate-limited)
- employeeRoutes: Most routes have requirePermission
- hrRoutes: All routes have requireAuth + requirePermission
- leaveRoutes: All routes have requireAuth + requirePermission
- payslipRoutes: list/download lack permission checks
- attendanceRoutes: All routes have requireAuth + requirePermission
- reportRoutes: All routes have requireAuth + requirePermission
- grievanceRoutes: All routes have requireAuth + requirePermission
- projectRoutes: All routes have requireAuth + requirePermission
- productionRoutes: All routes have requireAuth + requirePermission (payroll routes use requireAuth only — see below)
- productionRoutes payroll: `GET /payroll`, `POST /payroll/prepare`, `PATCH /payroll/:id/approve`, `POST /payroll/:id/finalise` — all use `requireAuth` only, no permission check

================================================================================
6. BUSINESS LOGIC DUPLICATED IN FRONTEND
================================================================================

6.1 main.jsx (5,725 lines) contains substantial business logic and seed data:

| Logic | Location | Should be in |
|-------|----------|--------------|
| Employee seed data (8 employees with full profiles) | main.jsx getEmployees() | Backend Employee service |
| Project seed data (4 projects) | main.jsx | Backend Project service |
| Leave request validation | main.jsx + API | Backend Leave service |
| Payroll calculation display | main.jsx | Backend Payroll service |
| Project dashboard metrics | main.jsx | Backend Report service |
| Onboarding link management | main.jsx localStorage | Backend Invitation service |
| Employee document management | main.jsx | Backend Employee controller |

6.2 localStorage mock data bypass
----------------------------------
- `IS_DEV_MOCK_MODE` flag controls whether frontend uses localStorage seed data vs backend API
- `getEmployees()` reads/writes `vidyaatech-employees` to localStorage
- `getOnboardingLinks()` / `saveOnboardingLinks()` uses `vidyaatech-onboarding-links`
- `getProjects()` reads/writes `vidyaatech-projects` to localStorage
- When `VITE_LOCAL_INTEGRATION_PREVIEW !== 'true'` and DEV mode, mock data is used instead of backend API

Impact: Frontend business logic is duplicated from backend. In mock mode, the frontend never calls the backend API, creating a divergence between frontend state and backend state. This is acceptable for development preview but must not leak into production.

================================================================================
7. INCONSISTENT DATA MODELS
================================================================================

7.1 Employee vs User identity
------------------------------
- `Employee.employeeId` = work email (string, unique)
- `User.emailNormalized` = login email (string, unique)
- `Employee.userId` = ObjectId ref to User (optional)
- Two parallel unique constraints that must be manually kept in sync

7.2 Production model references
-------------------------------
- `Production.employeeRecordId` (ObjectId ref to Employee)
- `Production.assignmentId` (ObjectId ref to EmployeeAssignment)
- `Production.projectId` (ObjectId ref to Project)
- `Production.subProjectId` (ObjectId ref to SubProject)
- Four levels of indirection for a single production record

7.3 Payroll model monetary fields
----------------------------------
- Uses Decimal128 for monetary values (approvedQuantity, achievementPercent, grossBaseEarning, netBaseEarning, etc.)
- Consistent with Decimal128 precision requirements

7.4 Status enum inconsistencies
--------------------------------
- Employee.onboardingStatus: ["Draft", "Pending verification", "Approved", "Onboarding", "Active", "Suspended", "Terminated", "Rejected"]
- Employee.status (legacy): ["Active", "Inactive", "Resigned"] (immutable)
- EmployeeAssignment.status: ["Scheduled", "Active", "Paused", "Completed", "Cancelled", "Inactive"]
- Project.status, SubProject.status: separate enums
- Leave.status: ["Pending", "Approved", "Rejected", "Cancelled"]
- Production.status: separate enum

Impact: Multiple status enums with overlapping values but different semantics. No unified state machine.

================================================================================
8. MISSING INDEXES (S-3)
================================================================================

All 18 Mongoose models declare `autoIndex: false, autoCreate: false`. Indexes are declared in schemas but NOT auto-created. Must be manually created via `createIndex()` or migration script.

Models requiring indexes:
1. Attendance — {employeeRecordId:1, date:1} unique
2. AuditLog — {entityType:1, entityId:1, occurredAt:-1}, {actorUserId:1, occurredAt:-1}
3. CalendarHoliday — {workingCalendarId:1, date:1} unique
4. Employee — {employeeId:1} unique, {email:1} unique, {userId:1} unique partial
5. EmployeeAssignment — indexes declared
6. Grievance — indexes declared
7. Invitation — {tokenHash:1} unique, {emailNormalized:1} unique partial
8. Leave — {employeeRecordId:1, startDate:1, endDate:1}, {status:1}
9. PasswordReset — {tokenHash:1} unique
10. Payroll — indexes declared
11. Payslip — indexes declared
12. Production — indexes declared
13. ProductionRevision — indexes declared
14. Project — indexes declared
15. Session — indexes declared
16. SubProject — indexes declared
17. User — {emailNormalized:1} unique
18. WorkingCalendar — indexes declared

Risk: Without indexes, queries on large datasets will perform collection scans. Specifically at risk: attendance by employee+date, leave by employee+period, payroll by employee+period, production revisions by employee.

================================================================================
9. MISSING VALIDATIONS
================================================================================

9.1 Rate limit secret hardcoded
--------------------------------
`server/services/rateLimitService.js` line: `RATE_LIMIT_SECRET = process.env.RATE_LIMIT_SECRET || "rate-limit-dev-secret-change-in-production"`
- Default secret is hardcoded and would be used in production if env var not set
- HMAC-SHA256 with this secret hashes rate-limit counter keys

9.2 CSP Report-Only mode (not enforced)
---------------------------------------
- `Content-Security-Policy-Report-Only` header reports violations but does not block
- No enforcement header deployed yet

9.3 EmployeeRoutes.getById missing permission check
----------------------------------------------------
- `router.get("/:employeeRecordId", controller.getById)` — no requirePermission
- Any authenticated user can read any employee record

9.4 Payslip routes missing permission checks
---------------------------------------------
- `router.get("/", ...authenticated, controller.list)` — just requireAuth
- `router.get("/:id/download", ...authenticated, controller.download)` — just requireAuth

9.5 Production payroll routes missing permission checks
--------------------------------------------------------
- `GET /api/v1/production/payroll` — requireAuth only
- `POST /api/v1/production/payroll/prepare` — requireAuth only
- `PATCH /api/v1/production/payroll/:id/approve` — requireAuth only
- `POST /api/v1/production/payroll/:id/finalise` — requireAuth only

9.6 CSP report endpoint no auth
--------------------------------
- `POST /api/v1/csp/report` — no requireAuth (acceptable for browser CSP reports, but should be rate-limited — it is, via in-memory Map)

9.7 Password reset email not configured check
----------------------------------------------
- `requestPasswordReset` checks `emailService.isConfigured()` before sending
- If not configured, returns 202 with "If the account is eligible..." — prevents account enumeration but reset never actually sent

================================================================================
10. INCOMPLETE WORKFLOWS
================================================================================

10.1 Employee document storage
-------------------------------
- `server/services/employeeDocumentStorage.js` — `createDocumentStorage()` returns `unavailable()` errors by default
- "Port for a private object-store adapter. No public URLs are ever generated. The default intentionally fails closed until a storage provider is approved."
- Document upload (`POST /api/v1/employees/:employeeRecordId/documents`) accepts files but storage adapter is not configured
- `controller.uploadDocument` exists but storage backend is unavailable

10.2 Public account registration
---------------------------------
- `POST /api/auth/register` → `disablePublicRegistration` → returns 403 INVITATION_REQUIRED
- Invitation acceptance is the only account-creation path
- Requires `EMS_ACCOUNT_PROVISIONING_ENABLED=true` and `EMS_INVITED_ACCOUNT_STATUS=Active`

10.3 Payslip generation
------------------------
- `POST /api/v1/payslips/generate` exists (HR only)
- `PayslipService.generatePayslip()` exists
- Depends on Payroll records being approved first

10.4 Cloudflare Worker origin forwarding
-----------------------------------------
- `server/worker/index.js` `fetchHandler` returns 501 NOT_IMPLEMENTED_BY_WORKER for non-login requests
- Worker does not proxy to Express origin
- Worker only handles login rate limiting

================================================================================
11. SECURITY VULNERABILITIES
================================================================================

| ID | Severity | Issue | Location |
|----|----------|-------|----------|
| SEC-1 | HIGH | Hardcoded rate-limit secret default | rateLimitService.js: `rate-limit-dev-secret-change-in-production` |
| SEC-2 | HIGH | Authorization gap: employees/:id GET no permission | employeeRoutes.js: `getById` route |
| SEC-3 | HIGH | Authorization gap: payslips list/download no permission | payslipRoutes.js: `list`, `download` routes |
| SEC-4 | HIGH | Authorization gap: production payroll routes no permission | productionRoutes.js: payroll routes |
| SEC-5 | MEDIUM | CSP Report-Only, not enforced | securityMiddleware.js / cspRoutes.js |
| SEC-6 | MEDIUM | SameSite=lax session cookie | sessionCookie.js |
| SEC-7 | MEDIUM | Rate limiter dev secret in code | rateLimitService.js |
| SEC-8 | LOW | CSP report endpoint no auth (acceptable for browser reports) | cspRoutes.js |

================================================================================
12. BROKEN INTEGRATION PATHS (localStorage vs backend)
================================================================================

12.1 localStorage mock data
----------------------------
Frontend `main.jsx` uses localStorage for:
- `vidyaatech-employees` — employee seed data (8 employees)
- `vidyaatech-onboarding-links` — onboarding links
- `vidyaatech-projects` — project seed data (4 projects)

When `IS_DEV_MOCK_MODE` is true (DEV mode without `VITE_LOCAL_INTEGRATION_PREVIEW=true`), frontend uses localStorage instead of calling backend API. This means:
- Employee data in frontend may diverge from backend
- Project data in frontend may diverge from backend
- No backend API calls for these domains in mock mode

12.2 Backend API coverage vs frontend usage
--------------------------------------------
Frontend calls these backend endpoints (from main.jsx and productionLogin.jsx):
- Auth: login, logout, me, invitations/accept, password/reset/*, password
- Production: my-assignments, my-records, create, queue, approve, reject, partial-approve, history, payroll
- Attendance: monthly, check-in, check-out
- Leave: apply, pending, review
- Grievances: list, create
- Payslips: list, download
- Reports: payroll, leave, projects, payroll/export

Frontend does NOT call these backend endpoints:
- Employees: list, create, getById, update, documents, account-suspension, onboarding-decision
- Projects: projectList, projectCreate, projectSummary, subProjectList, assignmentList, etc.
- HR: dashboard, employee-summary

These backend endpoints exist but have no frontend consumer, indicating incomplete frontend integration.

================================================================================
13. TARGET ARCHITECTURE
================================================================================

13.1 Architecture pattern: Modular Monolith

Rationale:
- Single codebase, single deployment unit
- Clear module boundaries (auth, employee, project, production, payroll, leave, attendance, grievance, reports)
- Shared database with separate collections per module
- No evidence justifying microservices (single team, single deployment, <20 models)
- Modular monolith enables parallel team workstreams with clear module ownership

13.2 Layer separation

Frontend (React/Vite):
```
src/
  pages/          — Route-level page components (Login, Dashboard, Projects, etc.)
  layouts/        — Layout wrappers (Sidebar, Header, Auth shell)
  components/     — Reusable UI components
  lib/            — API client, auth state, utilities
  hooks/          — Custom React hooks
  services/       — Frontend service layer (API wrappers)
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

13.3 Data flow
---------------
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
14. FILE OWNERSHIP MAP FOR PARALLEL EXECUTION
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
- `server/middleware/authMiddleware.js` — VT-Backend + VT-Systems (security review)
- `server/middleware/securityMiddleware.js` — VT-Systems
- `server/middleware/loginRateLimit.js` — VT-Systems
- `server/config/permissions.js` — VT-Backend + VT-Systems
- `server/config/sessionCookie.js` — VT-Systems
- `server/config/db.js` — VT-Database
- `src/lib/apiClient.js` — VT-Frontend + VT-Systems (contract)

================================================================================
15. API CONTRACT DEFINITIONS (BEFORE PARALLEL INTEGRATION)
================================================================================

15.1 Auth module
----------------
| Method | Path | Auth | Permission | Body | Response |
|--------|------|------|------------|------|----------|
| POST | /api/v1/auth/login | None | None | {email, password} | {user, token} |
| POST | /api/v1/auth/logout | requireAuth | None | — | 204 |
| GET | /api/v1/auth/me | requireAuth | profile:read:self | — | {user} |
| PATCH | /api/v1/auth/password | requireAuth | profile:update:self | {currentPassword, newPassword} | 200 |
| POST | /api/v1/auth/invitations | requireAuth | accounts:invite | {email, role, ...} | 202 |
| POST | /api/v1/auth/invitations/accept | None | None | {token, email, password} | 201 |
| POST | /api/v1/auth/password/reset/request | None | None | {email} | 202 |
| POST | /api/v1/auth/password/reset/complete | None | None | {token, password} | 200 |

15.2 Production module
----------------------
| Method | Path | Auth | Permission | Body | Response |
|--------|------|------|------------|------|----------|
| GET | /api/v1/production/my-assignments | requireAuth | production:submit:self | — | {assignments} |
| GET | /api/v1/production/my-records | requireAuth | production:submit:self | — | {records} |
| POST | /api/v1/production/ | requireAuth | production:submit:self | {assignmentId, quantity, date} | {production} |
| POST | /api/v1/production/:id/submit | requireAuth | production:submit:self | — | {status: "Submitted"} |
| GET | /api/v1/production/queue | requireAuth | production:review:assigned | — | {queue} |
| POST | /api/v1/production/:id/approve | requireAuth | production:review:assigned | {approvedQuantity} | {status: "Approved"} |
| POST | /api/v1/production/:id/reject | requireAuth | production:review:assigned | {reason} | {status: "Rejected"} |
| POST | /api/v1/production/:id/partial-approve | requireAuth | production:review:assigned | {approvedQuantity, reason} | {status: "Partially Approved"} |
| GET | /api/v1/production/payroll | requireAuth | payroll:read | — | {payroll} |
| POST | /api/v1/production/payroll/prepare | requireAuth | payroll:prepare | {employeeRecordId, period} | {payroll} |
| PATCH | /api/v1/production/payroll/:id/approve | requireAuth | payroll:prepare | — | {status: "Approved"} |

15.3 Leave module
-----------------
| Method | Path | Auth | Permission | Body | Response |
|--------|------|------|------------|------|----------|
| POST | /api/v1/leave/apply | requireAuth | leave:request:self | {leaveType, startDate, endDate, ...} | {leave} |
| GET | /api/v1/leave/my-requests | requireAuth | leave:read:self | — | {leaves} |
| GET | /api/v1/leave/pending | requireAuth | leave:manage | — | {leaves} |
| PATCH | /api/v1/leave/:id/review | requireAuth | leave:manage | {status, reviewReason} | {leave} |

15.4 Payroll module
-------------------
| Method | Path | Auth | Permission | Body | Response |
|--------|------|------|------------|------|----------|
| GET | /api/v1/payslips/ | requireAuth | payslips:read:self | — | {payslips} |
| POST | /api/v1/payslips/generate | requireAuth | payslips:manage | {employeeRecordId, period} | {payslip} |
| GET | /api/v1/payslips/:id/download | requireAuth | payslips:read:self | — | blob (PDF) |

15.5 Reports module
-------------------
| Method | Path | Auth | Permission | Query | Response |
|--------|------|------|------------|-------|----------|
| GET | /api/v1/reports/qc | requireAuth | reports:qc | from, to, status | {items, summary} |
| GET | /api/v1/reports/projects | requireAuth | reports:projects:scoped | from, to | {byProject} |
| GET | /api/v1/reports/attendance | requireAuth | reports:hr | from, to | {items, summary} |
| GET | /api/v1/reports/leave | requireAuth | reports:hr | from, to | {items, summary} |
| GET | /api/v1/reports/payroll | requireAuth | reports:hr | from, to | {items, summary} |
| GET | /api/v1/reports/payroll/export | requireAuth | reports:hr | from, to | CSV blob |

================================================================================
16. INTEGRATION DEPENDENCIES
================================================================================

| Dependency | From | To | Type |
|------------|------|----|------|
| Production → Assignment | productionRoutes | projectRoutes | employeeRecordId → EmployeeAssignment |
| Production → Payroll | productionRoutes | productionRoutes (payroll) | production records → payroll calculation |
| Leave → Payroll | leaveRoutes | productionRoutes (payroll) | unpaid leave days → payroll deduction |
| Attendance → Payroll | attendanceRoutes | productionRoutes (payroll) | working days → payroll target adjustment |
| Project → Assignment | projectRoutes | projectRoutes | projectId → EmployeeAssignment |
| Invitation → Employee | authRoutes | employeeRoutes | invitation → employee record link |
| User → Session | authRoutes | — | userId → session token |

Sequencing constraints:
1. Employee must exist before Project assignment
2. Assignment must be Active before Production submission
3. Production must be Approved before Payroll calculation
4. Payroll must be Prepared before Approval
5. Leave must be Approved before Payroll deduction (unpaid days)

================================================================================
17. RECOMMENDED SHORT-TERM PRIORITIES
================================================================================

P0 (Release blockers):
1. Fix authorization gaps: employeeRoutes.getById, payslipRoutes.list/download, productionRoutes.payroll routes — add requirePermission
2. Fix hardcoded rate-limit secret: remove default "rate-limit-dev-secret-change-in-production", require RATE_LIMIT_SECRET env var
3. Create all production indexes manually (autoIndex: false on 18 models)
4. Standardize API versioning to /api/v1/* (deprecate /api/*)
5. Implement employee document storage adapter (currently fails closed)
6. Enforce CSP (switch from Report-Only to enforcement header)

P1 (Architecture cleanup):
7. Remove dead Cloudflare rate limiter code from Express build path
8. Consolidate duplicate Google Fonts @import
9. Remove frontend localStorage mock data in production builds
10. Add frontend consumers for unused backend endpoints (employees, projects, HR dashboard)
11. Add structured logging and request ID correlation
12. Add health check endpoint beyond GET /
13. Document backup/restore procedure and automate

P2 (Target architecture):
14. Implement modular monolith with clear layer separation
15. Define file ownership map for parallel execution
16. Finalize API contracts before parallel frontend/backend integration
17. Set up CI/CD pipeline
18. Implement monitoring and alerting

================================================================================
18. CONSTRAINTS COMPLIANCE
================================================================================

- No file modifications ✅ (read-only assessment)
- No commits or pushes ✅
- No production database changes ✅
- No production Cloudflare changes ✅
- No deployment ✅
- No secret exposure ✅ (no credentials printed or transmitted)

================================================================================
STATUS: ASSESSMENT COMPLETE — READY FOR VT-CTO REVIEW
================================================================================