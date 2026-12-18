VIDYAA TECH — EMS PHASE B ARCHITECTURE REVIEW (BE-02 THROUGH BE-05)
Prepared by: VT - Systems (systems-architect)
Scope: Read-only architecture review — API contracts, role boundaries, integration risks,
       CRM integration blueprint alignment
Constraint honored: Read-only only. No application source code modified. No files created or deleted
       except this report.
Branch verified: ems-cloudflare-deployment (48 uncommitted changes present — left untouched)
Repo: C:/Users/admin/Documents/Employee Dashboard

================================================================================
1. EXECUTIVE SUMMARY
================================================================================

This Phase B review focuses on four areas: (1) frontend/backend API contracts for
BE-02 through BE-05, (2) role boundaries across QC, payroll, and production
permissions, (3) integration risks previously flagged (R1, R3, R4, R5), and
(4) consistency with the CRM integration blueprint (shared OIDC IdP, API gateway/
BFF, event bus).

Key findings:
- BE-02 (QC queue) and BE-03 (production history) are implemented in the
  production module. BE-04 (payroll) is NOT implemented — Payroll.js model is empty.
- BE-05 controller/route wiring exists but with duplicate route mounts (/api/auth
  vs /api/v1/auth; /api/production vs /api/v1/production).
- R1 (QC scoping) is confirmed: QC approve/reject/partialApprove do not enforce
  assignment-scoped access despite the "production:review:assigned" permission.
- R4 (Decimal128 precision loss) is confirmed: approve() compares quantities using
  Number() conversion on Decimal128 values.
- R5 (optimistic concurrency window) is confirmed: findById() then updateReview()
  with version check leaves a stale-read gap for business-rule validation.
- R3 ("Under Review" status unused) is confirmed: declared in the enum but never a
  from-state or to-state in any transition.
- Frontend apiClient.js uses credentials: 'include' and dispatches auth:unauthorized
  on 401 — consistent with cookie-session auth but not OIDC-ready without changes.

================================================================================
2. API CONTRACTS: BE-02 THROUGH BE-05
================================================================================

--------------------------------------------------------------------------------
2.1 Frontend API contract (src/lib/apiClient.js)
--------------------------------------------------------------------------------

Transport: fetch-based wrapper, credentials: 'include' on every request
  (HTTP-only ems_session cookie flows cross-origin).
Base URL: VITE_API_BASE_URL env var, trailing slash stripped.
Error handling:
  - ApiError class with status, code, details fields
  - Network errors -> { code: 'NETWORK_ERROR' }
  - Invalid JSON -> { status, code: 'INVALID_RESPONSE' }
  - 401 -> dispatches window CustomEvent('auth:unauthorized'); frontend must listen
    and redirect to login
  - Non-OK responses -> ApiError with payload message/code
Response shape:
  - Success: { success: true, data: <payload> }
  - Error:   { success: false, code: <CODE>, message: <string>, details?: <array> }
Methods: get, post, put, patch, delete, upload (raw), download (blob)
Auth: cookie-based (ems_session), no bearer token support — not OIDC-ready as-is

--------------------------------------------------------------------------------
2.2 Backend API contracts (Express 5)
--------------------------------------------------------------------------------

Route mounting (server/app.js):
  GET /                                    -> health ("Employee Dashboard API Running...")
  /api/auth                                -> authRoutes (LEGACY duplicate)
  /api/v1/auth                             -> authRoutes (CURRENT)
  /api/v1/employees                        -> employeeRoutes
  /api/v1/hr                               -> hrRoutes
  /api/v1                                  -> projectRoutes (projects/subprojects/assignments)
  /api/production  (requireAuth)           -> productionRoutes (DUPLICATE)
  /api/v1/production (requireAuth)         -> productionRoutes (CURRENT)
  404 handler                              -> { success:false, code:"NOT_FOUND" }
  Global error handler                     -> structured JSON error response

QC endpoints (productionRoutes.js, guarded by [requireAuth, production:review:assigned]):
  POST /:id/approve        -> controller.approve        (body: { approvedQuantity })
  POST /:id/reject         -> controller.reject         (body: { reason })
  POST /:id/partial-approve -> controller.partialApprove (body: { approvedQuantity, reason })

Employee production endpoints (guarded by [requireAuth, production:submit:self]):
  GET    /my-assignments   -> controller.myAssignments
  GET    /my-records       -> controller.myRecords
  POST   /                 -> controller.create         (body: production input)
  GET    /:id              -> controller.read
  PATCH  /:id              -> controller.updateDraft    (body: { quantity, remarks })
  POST   /:id/submit       -> controller.submit
  POST   /:id/resubmit     -> controller.resubmit       (body: { reason })

Project routes (guarded by scoped permissions):
  GET/POST/PATCH projects, subprojects, assignments with permissions:
  projects:read:scoped, projects:manage:scoped, assignments:manage:scoped,
  projects:manage:all, projects:read:self

HR routes (guarded by employees:read, reports:hr):
  GET /dashboard, GET /reports/employee-summary

Auth routes (duplicated on /api/auth and /api/v1/auth):
  POST /login, /logout, /logout-all, GET /me, PATCH /password,
  POST /password/reset/request, POST /password/reset/complete,
  POST /invitations, /invitations/accept, /invitations/:id/resend, /invitations/:id/revoke,
  POST /register (-> 403 INVITATION_REQUIRED)

Global error response mapping:
  - ValidationError/CastError -> 400
  - MongoDB code 11000 -> 409
  - Custom {status, code} errors honored
  - >=500 -> INTERNAL_ERROR with generic message (server logs name+code)

--------------------------------------------------------------------------------
2.3 BE-04 Payroll API contract: ABSENT
--------------------------------------------------------------------------------

Payroll.js model is EMPTY. No payroll service, controller, or route exists.
The calculation policy exists only as pure functions in
server/tests/payroll/payroll-calculation.test.js:
  - achievementPercent(approvedQty, adjustedTarget) = min(approvedQty/target*100, 100)
    - Zero/negative/null target -> { status: 409, code: "ZERO_TARGET" }
  - baseEarning(baseEarning, achievementPct) = baseEarning * min(achievementPct/100, 1)
  - approvedQuantityFromRecords(records): Approved/Partially Approved only;
    Pending/Submitted/Rejected/Draft excluded
RBAC entries exist in config/permissions.js but no endpoints enforce them.

--------------------------------------------------------------------------------
2.4 Frontend-backend consistency
--------------------------------------------------------------------------------

The frontend apiClient.js has no production/QC/payroll-specific service layer —
it is a generic fetch wrapper. Frontend components referencing production/qc/payroll
were found (AccountActionPage.jsx, EmployeeHRModule.jsx, ProjectManagementModule.jsx,
productionLogin.jsx) but were not read in full. The apiClient contract is consistent
with the backend's JSON error shape and cookie-based auth. No OIDC bearer-token
support exists on either side.

================================================================================
3. ROLE BOUNDARY REVIEW
================================================================================

Permission matrix (server/config/permissions.js):

  Admin:       ["*"] — wildcard, all permissions
  HR:          employees:read, employees:manage, onboarding:manage, documents:verify,
               attendance:manage, leave:manage, grievances:manage, payroll:prepare,
               payroll:read, payslips:manage, reports:hr, accounts:invite, accounts:suspend
  Project Mgr: projects:read:scoped, projects:manage:scoped, assignments:manage:scoped,
               production:read:scoped, targets:manage:scoped, reports:projects:scoped
  QC:          production:read:assigned, production:review:assigned, reports:qc
  Employee:    profile:read:self, profile:update:self, projects:read:self,
               production:submit:self, production:read:self, attendance:read:self,
               leave:request:self, leave:read:self, grievances:create:self,
               grievances:read:self, payroll:read:self, payslips:read:self,
               notifications:read:self, calendar:read

--------------------------------------------------------------------------------
3.1 QC — production:review:assigned (INTENDED SCOPED, NOT ENFORCED)
--------------------------------------------------------------------------------

Intended: QC reviewers should only approve/reject/partial-approve production records
tied to projects/subprojects they are assigned to.
Actual: server/services/productionService.js approve()/reject()/partialApprove() call
repository.findById(id) with NO assignment-scoping check. Any user with the
production:review:assigned permission can approve ANY production record in the system.
This is an over-privilege risk (R1). The permission name implies scoping but the
implementation does not enforce it.

--------------------------------------------------------------------------------
3.2 Payroll — payroll:read:self vs payroll:read vs payroll:prepare
--------------------------------------------------------------------------------

Employee: payroll:read_self — can read own payslip/payroll data only.
Project Manager: payroll:read (NOT payroll:prepare) — can read payroll but not prepare.
HR: payroll:prepare, payroll:read, payslips:manage — full payroll access.
QC: no payroll permissions.
Risk: Payroll module is not implemented (BE-04 absent), so these permissions are
declared but unenforced. When implemented, payroll:prepare must be restricted to HR,
payroll:read to HR + Project Manager, payroll:read_self to Employee. No cross-role
over-privilege visible in the permission matrix itself.

--------------------------------------------------------------------------------
3.3 Production — production:submit:self
--------------------------------------------------------------------------------

Employee: production:submit_self — can create/submit/update own production records.
Service.context() enforces: employee must be Active with onboardingStatus Active,
assignment must belong to the employee, project/subProject must be Active, production
date must be today's business date. No over-privilege detected — employees cannot
submit other employees' records or modify submitted records.

--------------------------------------------------------------------------------
3.4 Admin wildcard (*)
--------------------------------------------------------------------------------

Admin has ["*"] — full access to all permissions. This is by design but creates a
single over-privileged role. No separation of duties within Admin. Consider splitting
into scoped admin roles if regulatory compliance requires it.

--------------------------------------------------------------------------------
3.5 Role boundary gaps
--------------------------------------------------------------------------------

Gap 1: QC review scope not enforced (R1) — HIGH risk.
Gap 2: "Under Review" status in enum but unused — QC queue cannot route records
  through an intermediate review state.
Gap 3: No "production:review:self" or equivalent for QC to view only assigned records
  before approving — production:read:assigned exists but no queue endpoint lists
  pending reviews for the QC user's scope.
Gap 4: Payroll permissions declared but module absent — BE-04 implementation must
  enforce payroll:prepare (HR only), payroll:read (HR + PM), payroll:read_self.

================================================================================
4. INTEGRATION RISKS (R1, R3, R4, R5)
================================================================================

--------------------------------------------------------------------------------
R1 — QC scoping: any QC reviewer can approve any record (HIGH — CONFIRMED)
--------------------------------------------------------------------------------

Evidence: productionService.approve()/reject()/partialApprove() load the record via
repository.findById(id) and only check status eligibility (["Submitted",
"Resubmission Required"]) and quantity rules. No check that the record's
projectId/subProjectId belongs to an assignment scoped to the reviewing QC user.
Impact: A QC reviewer can approve production records outside their assigned
projects/subprojects, violating the scoped-RBAC model and potentially enabling
fraudulent approvals.
Mitigation: In approve()/reject()/partialApprove(), after loading the record, verify
that the record's assignment is linked to the QC reviewer's scope — e.g., load the
EmployeeAssignment, confirm it belongs to a project/subProject the reviewer is
authorized to review, or add a repository method findByIdAndScope(id, actor).

--------------------------------------------------------------------------------
R3 — "Under Review" status unused (MEDIUM — CONFIRMED)
--------------------------------------------------------------------------------

Evidence: Production.status enum includes "Under Review" but no controller or
service transition sets it. approve()/reject()/partialApprove() accept only
["Submitted", "Resubmission Required"] as from-states. The QC queue index
{ status:1, productionDate:1, submittedAt:1 } (qc_queue_status_date) suggests an
"Under Review" intermediate state was planned.
Impact: QC reviewers cannot mark a record as under review before acting on it.
The queue has no intermediate state for "claimed but not yet decided" records.
Mitigation: Either add a "start review" transition (Submitted -> Under Review) and
update approve/reject to accept "Under Review" as a from-state, or remove "Under
Review" from the enum to avoid confusion.

--------------------------------------------------------------------------------
R4 — Decimal128 precision loss in approve() (MEDIUM — CONFIRMED)
--------------------------------------------------------------------------------

Evidence: productionService.approve() converts Decimal128 values to Number() for
comparison:
  const submittedQty = Number(record.productionQuantity.toString());
  const approvedQty = Number(qty.toString());
  if (approvedQty > submittedQty) throw err(400, ...);
Impact: For very large decimal quantities, Number() loses precision. An approved
quantity slightly above submitted quantity due to floating-point rounding could
pass validation, or a valid approval could be incorrectly rejected.
Mitigation: Compare at the Decimal128 or string level using mongoose
Decimal128 comparison, not Number() conversion.

--------------------------------------------------------------------------------
R5 — Optimistic concurrency window (MEDIUM — CONFIRMED)
--------------------------------------------------------------------------------

Evidence: approve()/reject()/partialApprove() call repository.findById(id) to load
the record, perform business-rule validation on the loaded snapshot, then call
repository.updateReview(id, employeeId, record.version, changes). Between findById
and updateReview, another request could modify the record. The version check in
updateReview mitigates lost updates (returns null -> 409 CONCURRENT_UPDATE), but
the findById result may be stale for business-rule validation (e.g., status check,
quantity comparison).
Impact: Rare race condition where two concurrent QC actions on the same record
could both pass validation on stale data; the second updateReview would reject with
409, but the first may have acted on stale state.
Mitigation: Acceptable for current scale. Document the race. For stronger
consistency, perform validation and update in a single atomic operation (MongoDB
transaction or findOneAndUpdate with version filter).

--------------------------------------------------------------------------------
R2 — Duplicate route mounts (MEDIUM — carried from Phase A)
--------------------------------------------------------------------------------

/api/auth and /api/v1/auth mount the same auth router. /api/production and
/api/v1/production mount the same productionRoutes. Duplicate attack surface.

--------------------------------------------------------------------------------
R6 — No revisions list endpoint (LOW)
--------------------------------------------------------------------------------

ProductionRevision records exist but no GET /:id/revisions route. Frontend cannot
surface production history.

--------------------------------------------------------------------------------
R7 — BE-04 payroll not implemented (HIGH)
--------------------------------------------------------------------------------

Payroll.js model empty. No service, controller, route. Calculation policy only in
test file. Payroll permissions declared but unenforced.

--------------------------------------------------------------------------------
R8 — Production date locked to today (MEDIUM)
--------------------------------------------------------------------------------

create() requires productionDate === current business date. No backfill path except
resubmission (requires record already in "Resubmission Required" state).

--------------------------------------------------------------------------------
R9 — QC queue index exists but no queue endpoint (LOW)
--------------------------------------------------------------------------------

Index { status:1, productionDate:1, submittedAt:1 } supports QC queue listing but
no route lists pending QC reviews.

================================================================================
5. CRM INTEGRATION BLUEPRINT ALIGNMENT
================================================================----------------

The CRM integration blueprint (from Phase A) recommends: shared OIDC IdP, API
gateway/BFF, event bus, shared component library, shared Party identity data model.

--------------------------------------------------------------------------------
5.1 Shared OIDC IdP
--------------------------------------------------------------------------------

Current EMS auth: cookie-session (ems_session cookie, Session collection,
tokenHash stored, bcryptjs passwords). Frontend apiClient.js uses
credentials: 'include' — cookie-based, no bearer token.
Alignment: EMS user identity links are the natural integration points:
  - Production.submittedByUserId (ref User)
  - Employee.userId (ref User, partial unique index)
  - Project.projectManagerUserId, Project.createdByUserId (ref User)
  - User.emailNormalized (login identity) vs Employee.email (work email — distinct)
CRM should consume the same User/identity model via shared OIDC IdP, not build a
separate user store. EMS cookie-session can run in parallel during OIDC migration.
Risk: apiClient.js has no bearer-token support — adding OIDC requires frontend
changes to send Authorization headers instead of (or alongside) cookies.

--------------------------------------------------------------------------------
5.2 API gateway / BFF
--------------------------------------------------------------------------------

Current: Frontends call Express directly (VITE_API_BASE_URL). BE-02/BE-03/BE-05
routes mounted directly on Express.
Alignment: An API gateway/BFF should sit in front of Express. EMS backend remains
unchanged. CRM registers its routes under the same gateway. Gateway handles
auth/token validation, rate limiting, CORS termination, response aggregation.
No changes to existing production/payroll/QC route handlers required.
Risk: Duplicate route mounts (/api/auth vs /api/v1/auth) should be deprecated
before gateway introduction to avoid routing confusion.

--------------------------------------------------------------------------------
5.3 Event bus
--------------------------------------------------------------------------------

Current: Production state changes (submit/approve/reject/partialApprove) emit
audit events via this.audit() in productionService. No event bus exists.
Alignment: Audit events can be published to an event bus (Cloudflare Queues,
Redis Streams, MongoDB change streams) for CRM consumption — e.g., employee
production summary -> CRM performance record. No controller changes required if
event publishing is added as a non-blocking side effect in the service layer.
Risk: No dead-letter queue or idempotent consumer pattern exists yet.

--------------------------------------------------------------------------------
5.4 Shared component library / data model
--------------------------------------------------------------------------------

Not directly applicable to backend BE-02 through BE-05, but relevant: QC queue UI,
production history UI, and payroll UI should consume shared UI primitives so CRM
views of the same data are consistent. Production links Employee ->
Assignment -> Project -> SubProject — the Employee record (shared Party identity)
is the join key for CRM contact records. CRM should not duplicate production data;
it should reference Production by employeeRecordId or subscribe to events.

================================================================================
6. CONSOLIDATED RISK REGISTER
================================================================================

| ID | Risk | Severity | Status |
|----|------|----------|--------|
| R1 | QC approve/reject/partialApprove not assignment-scoped | HIGH | Open |
| R3 | "Under Review" status in enum but unused | MEDIUM | Open |
| R4 | Decimal128 precision loss in approve() quantity comparison | MEDIUM | Open |
| R5 | Optimistic concurrency window between findById() and updateReview() | MEDIUM | Open |
| R2 | Duplicate route mounts (/api/auth, /api/production) | MEDIUM | Open |
| R6 | No GET /:id/revisions endpoint | LOW | Open |
| R7 | BE-04 payroll not implemented (model empty) | HIGH | Open |
| R8 | Production date locked to today, no backfill | MEDIUM | Open |
| R9 | QC queue index exists but no queue endpoint | LOW | Open |

================================================================================
7. RECOMMENDATIONS FOR MILESTONE 4
================================================================================

P0 (before QC/payroll go-live):
  1. Fix R1: Add assignment-scoping check in approve()/reject()/partialApprove() —
     verify the production record's project/subProject belongs to an assignment
     scoped to the QC reviewer. Enforce "production:review:assigned" in code.
  2. Address R3: Add "start review" transition (Submitted -> Under Review) and
     update approve/reject to accept "Under Review" as a from-state, OR remove
     "Under Review" from the enum.
  3. Complete BE-04: Implement Payroll.js model, payroll service (per test policy),
     controller, routes. Enforce payroll:prepare (HR), payroll:read (HR + PM),
     payroll:read_self (Employee).
  4. Deprecate /api/auth legacy mount. Standardize on /api/v1/*.

P1 (Milestone 4):
  5. Add GET /:id/revisions endpoint for production history (R6).
  6. Add GET /qc/queue listing endpoint using qc_queue_status_date index (R9).
  7. Fix R4: Compare Decimal128 at string/Decimal128 level, not Number().
  8. Document R5 race condition; consider atomic validation+update for high-conflict
     records.

P2 (CRM alignment):
  9. Design shared Party identity model before CRM scaffolding — Employee + User
     linkage is the join key for CRM contact records.
  10. Plan event publishing from production state changes for CRM consumption.
  11. Route production/payroll/QC endpoints through API gateway/BFF; CRM registers
      under same gateway.
  12. Add bearer-token support to apiClient.js for OIDC migration.

================================================================================
END OF REPORT
================================================================================