VIDYAA TECH — CONSOLIDATED SYSTEM ARCHITECTURE & DEPENDENCIES
Prepared by: VT - Systems (systems-architect)
Scope: Consolidated read-only architecture review — system boundaries, integration points,
       identity management, event bus, shared Party identity, CRM alignment, technical risks,
       module dependencies
Constraint honored: Read-only only. No application source code modified. No commits or pushes.
Branch verified: ems-cloudflare-deployment (48 uncommitted changes present — left untouched)
Repo: C:/Users/admin/Documents/Employee Dashboard

This document consolidates findings from Phase A through Phase E architecture reviews.

================================================================================
1. SYSTEM BOUNDARIES
================================================================================

1.1 Boundary inventory

| Component | Location | Technology | Status |
|-----------|----------|------------|--------|
| Corporate website (vidyaa-tech.com) | C:/Users/admin/Documents/GitHub/Website/Website/ | Next.js 16.4.4, React 19.2.8, TypeScript, Tailwind v4, OpenNext on Cloudflare Workers | Deployed — Cloudflare via Wrangler |
| EMS Frontend (VT-EMS) | C:/Users/admin/Documents/Employee Dashboard/src/ | React 19 + Vite | Local development only |
| EMS Backend | C:/Users/admin/Documents/Employee Dashboard/server/ | Express 5 + Mongoose 9 + Node.js | Local development only |
| EMS Database | MongoDB Atlas (cluster0.qqpe50g.mongodb.net) | MongoDB Atlas replica set | Connected via committed credentials |
| Internal CRM | Not present | Planned — no codebase | Not started |

1.2 System boundary diagram (text)

   [Users/Browsers]
        |
   +----v----+                                  +------------------+
   | Website | (Next.js on Cloudflare Workers)   |   [No integration with EMS]   |
   +----+----+                                  +------------------+
        |
   (no shared session, no SSO, no shared identity)
        |
   +----v----+        HTTPS/fetch (credentials:include)        +------------------+
   | EMS Frontend (React/Vite) <------------------------------> | EMS Backend      |
   | src/lib/apiClient.js   VITE_API_BASE_URL                  | Express 5        |
   +----+----+      Cookie: ems_session (httpOnly)             +-------+--------+
        |                                                        |
        |                                                        | Mongoose 9
        |                                                        v
        |                                                  +-----v-----+
        |                                                  | MongoDB   |
        |                                                  | Atlas     |
        |                                                  | (ems DB)  |
        |                                                  +-----+-----+
        |                                                        ^
        |                                                        |
   +----v--------------------------------------------------------v----+
   | Cross-cutting: authService, auditService, securityMiddleware,   |
   | permissions config, sessionCookie config                        |
   +-----------------------------------------------------------------+

1.3 Boundary notes

- Website and EMS are entirely separate deployments with no integration points.
- No API gateway exists — frontend calls Express backend directly.
- No OIDC provider — cookie-session (ems_session) is the only auth mechanism.
- No event bus — audit events emitted via callback only, not published to any queue.
- CRM boundary does not exist yet — planned system with no codebase.

================================================================================
2. INTEGRATION POINTS
================================================================================

2.1 Existing integration points

| Integration | Direction | Mechanism | Status |
|-------------|-----------|-----------|--------|
| Website → EMS | None | — | No integration |
| EMS Frontend → EMS Backend | Frontend→Backend | fetch with credentials:include, JSON | Implemented |
| EMS Backend → MongoDB Atlas | Backend→Database | Mongoose 9, autoIndex:false, autoCreate:false | Implemented |
| EMS Backend → AuditLog | Backend→Database | AuditLog.create() via auditService.recordAuthEvent() | Implemented (callback only) |

2.2 Planned integration points (not implemented)

| Integration | Direction | Mechanism | Status |
|-------------|-----------|-----------|--------|
| Attendance → Payroll | Module→Module | Shared employee record + payroll calculation | NOT implemented (Attendance.js empty, Leave.js empty, Payroll.js empty) |
| Leave → Payroll | Module→Module | Shared employee record + payroll calculation | NOT implemented |
| Production → Payroll | Module→Module | Approved production quantity → achievement % → base earning | NOT implemented (Payroll.js empty) |
| Production → CRM | Module→Module | Event bus publishing production state changes | NOT implemented |
| Employee → CRM | Module→Module | Shared Party identity join key | NOT implemented |

2.3 Integration point details by module

Production module (BE-02/BE-03):
  - Collections: productions, productionrevisions
  - Status enum: Draft, Submitted, Under Review, Approved, Partially Approved, Rejected, Resubmission Required
  - Under Review declared but never used as a transition state
  - Revision records created on submit/approve/reject/partialApprove
  - Audit events via this.audit() callback

Payroll module (BE-04):
  - Payroll.js model is EMPTY (0 lines)
  - No payroll service, controller, or route
  - Calculation policy defined only in test file (payroll-calculation.test.js):
    * achievementPercent = min(approvedQty / adjustedTarget * 100, 100)
    * baseEarning = baseEarning * min(achievementPercent / 100, 1)
    * Zero/negative/null target → { status: 409, code: "ZERO_TARGET" }
    * Only Approved and Partially Approved records count
    * No lag deduction

Attendance module:
  - Attendance.js model is EMPTY (0 lines)
  - Permission "attendance:manage" exists in config/permissions.js (HR role)
  - No attendance service, controller, or route

Leave module:
  - Leave.js model is EMPTY (0 lines)
  - Permissions "leave:manage", "leave:request:self", "leave:read:self" exist
  - No leave service, controller, or route

Grievances module:
  - No Grievances.js model file exists
  - Permissions "grievances:manage", "grievances:create:self", "grievances:read:self" exist
  - No grievances service, controller, or route

Reporting module:
  - HR reports: /api/v1/hr/dashboard (employees:read), /api/v1/hr/reports/employee-summary (reports:hr)
  - QC reports: reports:qc permission exists, no dedicated report endpoint
  - Project reports: reports:projects:scoped permission, dashboardSummary endpoint

================================================================================
3. IDENTITY MANAGEMENT
================================================================================

3.1 Current state

Mechanism: Cookie-session authentication
- Cookie name: ems_session (httpOnly, SameSite=lax, secure in non-dev, path=/)
- Session TTL: 8 hours fixed (SESSION_TTL_SECONDS=28800, default)
- Session storage: MongoDB sessions collection (tokenHash SHA-256, not plaintext)
- Password hashing: bcryptjs, work factor 12, min 15 chars / max 72 UTF-8 bytes
- User identity: User.emailNormalized (unique index), User.passwordHash, User.role
- Employee identity: Employee.email (work email, distinct from User.emailNormalized)
- Link: Employee.userId (partial unique index, nullable)

Auth flow:
  1. POST /api/v1/auth/login → verify credentials → create session → set ems_session cookie
  2. Subsequent requests → requireAuth middleware → hash token → lookup Session → lookup User → check accountStatus=="Active" → attach req.auth/req.user
  3. GET /api/v1/auth/me → return serialized user profile
  4. POST /api/v1/auth/logout → revoke session → clear cookie

Role-Based Access Control (config/permissions.js):
  - Admin: * (wildcard, all permissions)
  - HR: employees:read/manage, onboarding:manage, documents:verify, attendance:manage,
        leave:manage, grievances:manage, payroll:prepare, payroll:read, payslips:manage,
        reports:hr, accounts:invite, accounts:suspend
  - Project Manager: projects:read:scoped/manage:scoped, assignments:manage:scoped,
        production:read:scoped, targets:manage:scoped, reports:projects:scoped
  - QC: production:read:assigned, production:review:assigned, reports:qc
  - Employee: profile:read/update:self, projects:read:self, production:submit/read:self,
        attendance:read:self, leave:request/read:self, grievances:create/read:self,
        payroll:read:self, payslips:read:self, notifications:read:self, calendar:read

3.2 OIDC alignment status

Status: NOT ALIGNED (per Phase E review)

- No OIDC provider configured
- No bearer token support in apiClient.js (cookie-only)
- No IdP audiences/clients defined for Website, EMS, or CRM
- Cookie-session auth must run in parallel during any OIDC migration

Risk: If CRM is built with separate auth, Vidyaa Tech will have three siloed identity systems
(website: none, EMS: cookie-session, CRM: TBD). Shared OIDC IdP should be selected before
CRM scaffolding.

3.3 Identity risks

- Committed credentials in .env (X1): MONGODB_URI and DATABASE_URL contain real MongoDB
  Atlas credentials with embedded password. Must be removed from git, password rotated.
- Employee.email vs User.emailNormalized: Two distinct email fields with no enforced
  relationship. Risk of identity mismatch between employee record and login account.
- No SSO between Website and EMS: Website has no auth; EMS has cookie-session. A user
  logged into neither system is recognized by the other.
- Multiple concurrent sessions allowed: No session limit per user.
- Fixed 8-hour TTL: Activity updates lastSeenAt but does not extend expiresAt.

================================================================================
4. EVENT BUS
================================================================================

4.1 Current state

Mechanism: Audit callback only (no event bus)

- productionService accepts an `audit` callback in constructor (default: async () => {})
- Audit events emitted on: PRODUCTION_DRAFT_CREATED, PRODUCTION_SUBMITTED,
  PRODUCTION_RESUBMITTED, PRODUCTION_APPROVED, PRODUCTION_REJECTED,
  PRODUCTION_PARTIALLY_APPROVED, EMPLOYEE_DOCUMENT_UPLOADED, EMPLOYEE_ACCOUNT_SUSPENDED
- auditService.recordAuthEvent() creates AuditLog documents in MongoDB
- No queue, no stream, no topic, no consumer, no dead-letter handling
- Audit callback is async but not awaited in some code paths (fire-and-forget)

4.2 Event bus alignment status

Status: NOT ALIGNED (per Phase E review)

- No Cloudflare Queues, Redis Streams, or MongoDB change streams configured
- No event publishing from production state changes for CRM consumption
- No event schema defined (no CloudEvents or similar)
- No consumer group, no retry policy, no idempotency guarantee

4.3 Event bus risks

- Audit failures may be silent (callback not awaited in all paths)
- No guaranteed delivery of audit events to downstream systems
- CRM cannot consume production state changes as events today
- No replay mechanism for missed events

================================================================================
5. SHARED PARTY IDENTITY
================================================================================

5.1 Current state

No shared Party entity exists. Identity is split across:

- User model: Login identity (emailNormalized, passwordHash, role, accountStatus)
- Employee model: HR identity (employeeId, email, firstName, lastName, salary, department,
  designation, userId link)
- Project model: projectManagerUserId, createdByUserId (ref User); projectManager
  (legacy ref Employee, immutable)
- EmployeeAssignment: employeeRecordId (ref Employee), projectId, subProjectId

Links:
- Employee.userId → User._id (partial unique index, nullable — only non-null values unique)
- Production.submittedByUserId → User._id
- Production.employeeRecordId → Employee._id
- Production.assignmentId → EmployeeAssignment._id
- EmployeeAssignment.employeeRecordId → Employee._id

5.2 Shared Party alignment status

Status: NOT ALIGNED (per Phase E review)

- No Party/Person/Organization entity abstraction
- Employee.email (work email) is distinct from User.emailNormalized (login identity)
- CRM would need its own identity store unless it consumes the Employee/User linkage
- LocalStorage in main.jsx seeds employee data client-side (duplicate of Employee model)

5.3 Shared Party risks

- main.jsx getEmployees() writes seed employee data to localStorage — client-side
  duplicate of Employee model, conflicts with single source of truth principle
- No canonical "Person" entity that spans Employee (HR) and CRM Contact (future)
- Employee.email and User.emailNormalized may diverge (no reconciliation)
- CRM contact records would likely duplicate employee data if built independently

================================================================================
6. CRM INTEGRATION ALIGNMENT
================================================================================

6.1 Current state

CRM has no codebase, no repository, no schema. Planned only.

6.2 Alignment matrix

| Blueprint Element | Current Status | Alignment | Notes |
|-------------------|---------------|-----------|-------|
| Shared OIDC IdP | Not configured | NOT ALIGNED | Cookie-session only; no bearer token |
| API Gateway / BFF | Not present | PARTIALLY COMPATIBLE | Direct Express calls; VITE_API_BASE_URL configurable |
| Event bus | Audit callback only | NOT ALIGNED | No queue publishing |
| Shared component library | Not present | N/A | Frontend concern; not yet started |
| Shared Party identity | Not abstracted | NOT ALIGNED | Employee/User split, localStorage duplication |
| CRM codebase | Absent | N/A | Not started |

6.3 CRM integration recommendations (from Phase A-E)

- Select OIDC IdP before CRM scaffolding (Cloudflare Access is natural fit given
  website already on Cloudflare)
- Introduce API gateway/BFF in front of EMS backend; CRM registers under same gateway
- Plan event bus publishing from production state changes for CRM consumption
- Preserve Employee→User linkage as shared Party identity join key for CRM contacts
- Do NOT let CRM build separate auth, separate API, separate user store

6.4 CRM data model alignment

If CRM is built, it should:
- Reference Employee record (shared Party identity) for contact ↔ employee joins
- Not duplicate employee personal data (name, email, salary, phone)
- Subscribe to production events (employee performance → CRM record)
- Use same permission model (payroll:read, payroll:read_self, etc.) via shared IdP

================================================================================
7. TECHNICAL RISKS
================================================================================

Consolidated risk register (from Phases A-E):

| ID | Risk | Severity | Status | Source |
|----|------|----------|--------|--------|
| X1 | Committed .env credentials (MongoDB Atlas password embedded) | CRITICAL | Open | Phase A |
| W1-1 | assertAssignmentScope bypass vector (silent skip instead of fail-closed) | HIGH | Open | Phase E |
| W3-1 | localStorage employee seed data (real API bypass, sensitive data client-side) | HIGH | Open | Phase E |
| W3-2 | VITE_ENABLE_DEV_ROLE_PREVIEW=true by default (weakens dev security) | HIGH | Open | Phase E |
| W2-1 | Atlas SRV vs local rs0 connection string mismatch | HIGH | Open | Phase E |
| R1 | QC approve/reject/partialApprove not fully assignment-scoped | HIGH | PARTIAL | Phase C/D |
| R5 | No MongoDB transaction for updateReview+createRevision+audit | HIGH | PARTIAL | Phase C |
| R7 | Payroll module not implemented (Payroll.js empty) | HIGH | Open | Phase A |
| R3 | "Under Review" status in enum but never used | MEDIUM | Open | Phase C |
| R4 | Decimal128 precision loss via Number() in some call sites | MEDIUM | PARTIAL | Phase C |
| A4 | history() endpoint returns all revisions globally (no scope) | MEDIUM | Open | Phase C |
| A8 | Payroll access control: dead code, no audit logging, HR cross-employee no scope | MEDIUM | Open | Phase C |
| X2 | localStorage bypass conflicts with real API preview | HIGH | Open (W3-1) | Phase E |
| X3 | Dev role preview weakens dev security | HIGH | Open (W3-2) | Phase E |
| X4 | Decimal128 inconsistency across code path | MEDIUM | Open (W1-2) | Phase E |
| X5 | No transaction support in repository layer | MEDIUM | Open (W1-3) | Phase E |
| X6 | History endpoint unscoped (data exposure) | MEDIUM | Open | Phase E |
| X7 | Queue default "Under Review" unused | LOW | Open (A5) | Phase C |
| R2 | Duplicate route mounts (/api/auth, /api/production) | MEDIUM | Open | Phase A |
| R6 | No GET /:id/revisions endpoint (now exists as /history but unscoped) | LOW | PARTIAL | Phase C |
| R8 | Production date locked to today, no backfill | MEDIUM | Open | Phase A |
| R9 | QC queue index exists but no queue endpoint | LOW | PARTIAL | Phase A |
| W2-2 | 127.0.0.1 binding limits container access | MEDIUM | Open | Phase E |
| W2-3 | Two databases need manual index creation | MEDIUM | Open | Phase E |
| W2-5 | Replica set initiation not automated | MEDIUM | Open | Phase E |
| W3-3 | No bearer token support in apiClient.js | MEDIUM | Open | Phase E |
| W3-4 | No global auth:unauthorized redirect listener | LOW | Open | Phase E |
| W3-5 | Vitest not installed | MEDIUM | Open | Phase E |
| W4-1 | No CI/CD artifacts exist | MEDIUM | Open | Phase E |
| W4-2 | Committed .env exposed if CI runs | CRITICAL | Open (X1) | Phase E |
| W4-3 | Tests may write to databases | MEDIUM | Open | Phase E |
| W4-4 | No secrets management for CI | MEDIUM | Open | Phase E |

Note: X1 committed credentials was flagged in Phase A as CRITICAL. The .env file still
contains the credentials at the time of this review (verified: .env contains
MONGODB_URI and DATABASE_URL with embedded password). This remains open.

================================================================================
8. MODULE DEPENDENCIES
================================================================================

8.1 Dependency direction key
  → = depends on (caller → callee)

8.2 Module dependency graph

User model
  → (none — foundational identity)
Employee model
  → User (userId link, partial unique index)
EmployeeAssignment model
  → Employee (employeeRecordId), Project (projectId), SubProject (subProjectId),
    WorkingCalendar (workingCalendarId)
Project model
  → User (projectManagerUserId, createdByUserId); Employee (legacy projectManager)
SubProject model
  → Project (projectId)
Production model
  → Employee (employeeRecordId), EmployeeAssignment (assignmentId, targetRevisionId),
    Project (projectId), SubProject (subProjectId), User (submittedByUserId)
ProductionRevision model
  → Production (productionRecordId), Employee (employeeRecordId), EmployeeAssignment
    (assignmentId), Project (projectId), SubProject (subProjectId), User
    (submittedByUserId)
Session model
  → User (userId)
AuditLog model
  → (none — standalone audit trail)
Attendance model
  → EMPTY (0 lines) — no implementation
Leave model
  → EMPTY (0 lines) — no implementation
Payroll model
  → EMPTY (0 lines) — no implementation
Grievances model
  → ABSENT (no file) — no implementation

8.3 Payroll dependency chain (planned, not implemented)

Payroll ← Production (approved/partially-approved quantity)
Payroll ← Employee (salary/base earning, employmentStatus)
Payroll ← EmployeeAssignment (adjusted monthly target per period)
Payroll ← User (payslip delivery identity)
Payroll ← Auth (payroll:prepare, payroll:read, payslips:manage permissions)

8.4 Attendance → Payroll dependency (planned, not implemented)

Attendance ← Employee (employeeRecordId)
Payroll ← Attendance (attendance records for pay period adjustments)
  - Not implemented: Attendance.js empty, no attendance service/controller/route

8.5 Leave → Payroll dependency (planned, not implemented)

Leave ← Employee (employeeRecordId)
Payroll ← Leave (leave records for pay period deductions)
  - Not implemented: Leave.js empty, no leave service/controller/route

8.6 Production → QC dependency (implemented)

QC approve/reject/partialApprove ← Production (status transition)
QC queue ← Production (status = "Submitted" or "Resubmission Required")
  - Note: queue defaults to "Under Review" which is never set (risk X7)

8.7 Production → Payroll dependency (planned, not implemented)

Payroll ← Production (approved quantity for achievement calculation)
  - Not implemented: Payroll.js empty

================================================================================
9. ARCHITECTURAL DECISIONS (CONSOLIDATED)
================================================================================

Decision 1 — Identity model (from Phase A)
  Current: EMS-owned cookie-session auth. Decision: Adopt shared OIDC IdP before CRM.
  Status: Not yet implemented. Cookie-session runs in parallel during migration.

Decision 2 — API exposure model (from Phase A)
  Current: Frontends call Express directly. Decision: API gateway/BFF in front of EMS.
  Status: Not implemented. VITE_API_BASE_URL is configurable (supports future gateway).

Decision 3 — Deployment target (from Phase A)
  Current: Docs mention Vercel + Render; branch indicates Cloudflare Workers.
  Decision: Align on Cloudflare Workers as production target.
  Status: Not implemented for EMS backend (no Worker entry point, no bindings).

Decision 4 — Session/storage model (from Phase A)
  Current: HTTP-only cookie sessions in MongoDB; local multer uploads.
  Decision: Keep cookie-session for EMS; move uploads to R2/S3; add TTL indexes.
  Status: TTL indexes not added; local multer storage still in use.

Decision 5 — Eventing (from Phase A)
  Current: None. Decision: Event bus for CRM-EMS synchronization.
  Status: Not implemented. Audit callback exists but not published to any queue.

Decision 6 — API versioning (from Phase A)
  Current: Duplicate /api/auth and /api/v1/auth mounts.
  Decision: Deprecate /api/auth; standardise on /api/v1/*.
  Status: Not implemented. Both mounts still active.

================================================================================
10. CONSOLIDATED RECOMMENDATIONS
================================================================================

P0 (immediate, all workstreams):
  1. Remove .env from git (git rm --cached), add to .gitignore, rotate Atlas password.
  2. Remove localStorage employee seeding from main.jsx; fetch from real Express API.
  3. Set VITE_ENABLE_DEV_ROLE_PREVIEW=false in .env.development (or remove).

P1 (Workstream 1 — Backend P1 remediation):
  4. Fix assertAssignmentScope to throw 503/403 instead of silently skipping.
  5. Apply Decimal128-safe comparison to all call sites (calculations, create,
     updateDraft, payroll).
  6. Add MongoDB transaction support; wrap updateReview + createRevision + audit.
  7. Make audit best-effort with separate retry.

P1 (Workstream 2 — DevOps):
  8. Support both SRV (Atlas) and localhost URI formats via MONGODB_URI.
  9. Add local dev setup script (mongod --replSet rs0 + rs.initiate()).
  10. Add index seed script for ems and ems_stage3a_test databases.

P1 (Workstream 3 — Frontend):
  11. Remove localStorage seeding; use real Express API for employee data.
  12. Add vitest devDependency and configure vite.config.js for tests.
  13. Add global auth:unauthorized listener redirecting to /login.

P1 (Workstream 4 — CI/CD):
  14. Create minimal CI workflow: lint + unit tests on PR only, no deploy,
      no secrets in file, MONGODB_URI from repo secrets.
  15. Do NOT set STAGE3A_RUN_LOCAL_DB_TESTS=true in CI.

P2 (CRM foundation):
  16. Select OIDC IdP before CRM scaffolding.
  17. Provision API gateway/BFF; route EMS backend through it.
  18. Define shared component library and event bus contracts.
  19. Plan event bus publishing from production state changes for CRM.
  20. Preserve Employee→User as shared Party identity join key.

P2 (Module implementation):
  21. Implement Payroll module (model, service, controller, routes).
  22. Implement Attendance module (model, service, controller, routes).
  23. Implement Leave module (model, service, controller, routes).
  24. Implement Grievances module (model, service, controller, routes).

P2 (API hygiene):
  25. Deprecate /api/auth legacy mount; standardise on /api/v1/*.
  26. Scope history() endpoint by role (Employee/QC/PM/HR/Admin).
  27. Resolve queue() default status ("Under Review" unused).
  28. Add TTL indexes on sessions, invitations, password resets.

================================================================================
END OF CONSOLIDATED ARCHITECTURE DOCUMENT
================================================================================