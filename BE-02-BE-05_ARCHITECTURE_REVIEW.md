VIDYAA TECH — EMS ARCHITECTURE REVIEW: BE-02 THROUGH BE-05 (PHASE A)
Prepared by: VT - Systems (systems-architect)
Scope: Read-only architecture review — API contracts, cross-module dependencies, technical risks,
       alignment with CRM integration blueprint
Constraint honored: Read-only only. No application source code modified. No files created or deleted
       except this report.
Branch verified: ems-cloudflare-deployment (48 uncommitted changes present — left untouched)
Repo: C:/Users/admin/Documents/Employee Dashboard

================================================================================
1. EXECUTIVE SUMMARY
================================================================================

BE-02 (QC queue), BE-03 (production history), and BE-05 (controller/route wiring) are implemented
in the production module (Production.js, ProductionRevision.js, productionController.js,
productionRoutes.js, productionService.js). BE-04 (payroll) is NOT implemented — the Payroll.js
model is empty and no payroll service, controller, or route exists; only a test file defining pure
calculation functions and RBAC permission entries exist.

Key finding: The QC review endpoints (approve/reject/partialApprove) lack assignment-scoping
checks — a QC reviewer with production:review:approved can approve ANY production record, not only
records tied to their assigned projects/subprojects. This is an RBAC boundary risk.

BE-05 reveals a versioning quirk: both /api/auth and /api/v1/auth mount the same auth router, and
both /api/production and /api/v1/production mount productionRoutes — duplicate attack surface.

================================================================================
2. API CONTRACTS BY BACKLOG ITEM
================================================================================

--------------------------------------------------------------------------------
BE-02 — QC QUEUE
--------------------------------------------------------------------------------

Data model: server/models/Production.js
  Collection: productions (autoIndex: false, autoCreate: false)
  Status enum: Draft, Submitted, Under Review, Approved, Partially Approved, Rejected,
               Resubmission Required
  Key fields: productionId (immutable, PRD-<hex>), employeeRecordId (ref Employee),
              assignmentId (ref EmployeeAssignment), projectId (ref Project),
              subProjectId (ref SubProject), targetRevisionId (ref EmployeeAssignment),
              productionDate (YYYY-MM-DD), targetQuantity (Decimal128, immutable),
              productionQuantity (Decimal128), approvedQuantity (Decimal128, default null),
              unitCode (immutable), employeeRemarks (max 2000), submittedAt, version (default 1),
              achievementPercent (Decimal128), lag (Decimal128), submittedByUserId (ref User)
  Indexes:
    - { employeeRecordId:1, assignmentId:1, productionDate:1 } unique (employee_assignment_workdate_unique)
    - { status:1, productionDate:1, submittedAt:1 } (qc_queue_status_date) — clearly built for QC queue listing
    - { projectId:1, subProjectId:1, productionDate:1 } (project_subproject_workdate)

Service: server/services/productionService.js (ProductionService)
  - approve(id, actor, approvedQuantity): transitions Submitted/Resubmission Required -> Approved.
    Validates approvedQuantity is a valid decimal string, cannot exceed submittedQuantity.
    Creates a ProductionRevision record (revisionReason: "QC approval"), then updateReview.
    Uses record.version for optimistic concurrency.
  - reject(id, actor, reason): transitions Submitted/Resubmission Required -> Rejected.
    Requires non-empty reason string. Creates revision, then updateReview.
  - partialApprove(id, actor, approvedQuantity, reason): transitions -> Partially Approved.
    Requires 0 < approvedQuantity < submittedQuantity. Reason required.
  - submit(id, actor): Draft -> Submitted (or Resubmission Required -> Submitted via resubmission).
    Creates revision with submissionStatus: "Submitted".

Controller: server/controllers/productionController.js
  - POST /:id/approve   -> controller.approve   (reads req.body.approvedQuantity)
  - POST /:id/reject    -> controller.reject    (reads req.body.reason)
  - POST /:id/partial-approve -> controller.partialApprove (reads req.body.approvedQuantity, req.body.reason)

Routes: server/routes/productionRoutes.js
  - QC middleware set: [requireAuth, requirePermission("production:review:assigned")]
  - POST /:id/approve, POST /:id/reject, POST /:id/partial-apply all guarded by QC set.
  - Employee set: [requireAuth, requirePermission("production:submit:self")] for create/update/submit/resubmit/my-records/my-assignments/read.

Gap: "Under Review" appears in the Production status enum but is never used as a from-state in any
controller transition. The service methods only accept ["Submitted", "Resubmission Required"].
This is an unfinished state-machine gap.

--------------------------------------------------------------------------------
BE-03 — PRODUCTION HISTORY
--------------------------------------------------------------------------------

Data model: server/models/ProductionRevision.js
  Collection: productionrevisions (autoIndex: false, autoCreate: false)
  All fields immutable. revisionNumber, submittedQuantity, unitCode, employeeRemarks,
  submissionStatus (enum: ["Submitted"] only), submittedByUserId, submittedAt, revisionReason.
  Index: { productionRecordId:1, revisionNumber:1 } unique (production_revision_unique)

Service usage (productionService.js):
  - submit(): creates revision before status change (revisionReason: "Initial submission" or
    "Correction resubmission")
  - approve(): creates revision (revisionReason: "QC approval") before status change
  - reject(): creates revision (revisionReason: rejection reason) before status change
  - partialApprove(): creates revision before status change

Related history tracking:
  - Project model: history[] array with action enum (PROJECT_CREATED, PROJECT_UPDATED,
    MANAGER_ASSIGNED, STATUS_CHANGED, PROJECT_ARCHIVED, SUBPROJECT_CREATED,
    SUBPROJECT_UPDATED, SUBPROJECT_ARCHIVED, ASSIGNMENT_CREATED, TARGET_CHANGED,
    ASSIGNMENT_ENDED), actorUserId, occurredAt, previousStatus, nextStatus
  - SubProject model: history[] array with action enum (SUBPROJECT_CREATED, SUBPROJECT_UPDATED,
    STATUS_CHANGED, SUBPROJECT_ARCHIVED)
  - Employee model: onboardingHistory[] array with status, actorUserId, occurredAt, reason

Gap: Production itself does NOT have a history[] array — history lives only in the separate
ProductionRevision collection. ProductionRevision is append-only (all fields immutable), which is
correct for an audit trail, but there is no endpoint to list revisions for a production record
(no GET /:id/revisions route exists).

--------------------------------------------------------------------------------
BE-04 — PAYROLL
--------------------------------------------------------------------------------

Data model: server/models/Payroll.js
  FINDING: The file exists but is EMPTY (zero lines of schema definition).
  Confirmation: server/tests/payroll/payroll-calculation.test.js line 1:
    "NOTE: No payroll service/controller/route exists yet. Payroll.js model is empty."

Permissions (server/config/permissions.js):
  - HR role: payroll:prepare, payroll:read, payslips:manage
  - Project Manager: payroll:read (NOT payroll:prepare)
  - QC: no payroll permissions
  - Employee: payroll:read:self (NOT payroll:read)

Test-defined calculation policy (server/tests/payroll/payroll-calculation.test.js):
  - achievementPercent(approvedQty, adjustedTarget) = min(approvedQty / adjustedTarget * 100, 100)
    - Zero/negative/null target throws { status: 409, code: "ZERO_TARGET" }
  - baseEarning(approvedBaseEarning, achievementPct) = baseEarning * min(achievementPct / 100, 1)
  - approvedQuantityFromRecords(records):
    * status "Approved": sum += approvedQuantity || productionQuantity || 0
    * status "Partially Approved": sum += approvedQuantity || 0
    * Pending, Submitted, Rejected, Resubmission Required, Draft: excluded (0)
  - No lag deduction applied to base earning.

Gap: BE-04 has no service, controller, or route. The calculation logic exists only as pure
functions in a test file. Production model has achievementPercent and lag fields (Decimal128)
populated by productionService.calculations() at submission time, but payroll has no mechanism to
read approved production records, compute monthly targets, or generate payslips.

--------------------------------------------------------------------------------
BE-05 — CONTROLLER/ROUTE WIRING
--------------------------------------------------------------------------------

Route mounting (server/app.js):
  - GET /                              -> health-ish ("Employee Dashboard API Running...")
  - /api/auth                          -> authRoutes (LEGACY, duplicate)
  - /api/v1/auth                       -> authRoutes (CURRENT)
  - /api/v1/employees                  -> employeeRoutes
  - /api/v1/hr                         -> hrRoutes
  - /api/v1                            -> projectRoutes (projects, subprojects, assignments)
  - /api/production  (requireAuth)     -> productionRoutes (DUPLICATE)
  - /api/v1/production (requireAuth)   -> productionRoutes (CURRENT)
  - 404 handler -> { success:false, code:"NOT_FOUND" }
  - Global error handler -> structured { success:false, code, message } JSON response

Auth routes (server/routes/authRoutes.js):
  - POST /login            (rate-limited)
  - POST /logout
  - POST /logout-all         (requireAuth)
  - GET /me                  (requireAuth)
  - PATCH /password          (requireAuth)
  - POST /password/reset/request (rate-limited)
  - POST /password/reset/complete (rate-limited)
  - POST /invitations        (requireAuth + accounts:invite)
  - POST /invitations/accept
  - POST /invitations/:id/resend (requireAuth + accounts:invite)
  - POST /invitations/:id/revoke (requireAuth + accounts:invite)
  - POST /register           -> 403 INVITATION_REQUIRED (public registration disabled)

Employee routes (server/routes/employeeRoutes.js):
  - All routes requireAuth.
  - GET /                    employees:read
  - POST /                   employees:manage
  - GET /me                  profile:read:self
  - PATCH /me                profile:update:self
  - POST /:id/documents      employees:manage + rawDocument (PDF/JPEG/PNG, 10MB)
  - GET /:id/documents/:docId/download
  - PATCH /:id/documents/:docId/verification  documents:verify
  - POST /:id/account-suspension  accounts:suspend
  - POST /:id/onboarding-decision  onboarding:manage
  - GET /:id                 (no permission check beyond requireAuth)
  - PATCH /:id               employees:manage

Production routes (server/routes/productionRoutes.js):
  - Employee set: [requireAuth, production:submit:self]
    GET /my-assignments, GET /my-records, POST /, GET /:id, PATCH /:id,
    POST /:id/submit, POST /:id/resubmit
  - QC set: [requireAuth, production:review:assigned]
    POST /:id/approve, POST /:id/reject, POST /:id/partial-approve

Project routes (server/routes/projectRoutes.js):
  - Scoped permissions: projects:read:scoped, projects:manage:scoped,
    assignments:manage:scoped, projects:manage:all, projects:read:self
  - Full CRUD for projects, subprojects, assignments with scoped RBAC.

HR routes (server/routes/hrRoutes.js):
  - GET /dashboard           employees:read
  - GET /reports/employee-summary  reports:hr

Response format (global):
  - Success: { success: true, data: <payload> }
  - Error:   { success: false, code: <CODE>, message: <string>, details?: <array> }
  - 401 on auth failure dispatches window 'auth:unauthorized' custom event (frontend concern)

Error code mapping (global handler):
  - ValidationError/CastError -> 400
  - MongoDB code 11000 (duplicate key) -> 409
  - Other >=500 -> INTERNAL_ERROR with generic message (server logs name+code)
  - Custom errors with {status, code} properties are honored

================================================================================
3. CROSS-MODULE DEPENDENCIES
================================================================================

QC workflow (BE-02) dependencies:
  - Auth module: requireAuth + production:review:assigned permission (RBAC)
  - Employee module: service.context() calls findEmployeeByUserId(actor.userId) to resolve the
    reviewer's employee record; checks employmentStatus == "Active" and onboardingStatus == "Active"
  - Project module: context() loads Project and SubProject via assignment.projectId /
    assignment.subProjectId; validates both are status "Active"
  - EmployeeAssignment module: context() loads the assignment, validates it belongs to the
    employee, is Active/Scheduled, has a valid target > 0, and unitCode matches subProject
  - WorkingCalendar module: context() loads the assignment's workingCalendarId; validates
    productionDate === current business date in calendar.timeZone
  - ProductionRevision module: submit/approve/reject/partialApprove all create revision records
  - AuditLog module: all state changes emit audit events (actorUserId, action, entityType, entityId)
  - User model: submittedByUserId recorded on revision records

Payroll (BE-04) dependencies (planned):
  - Production module: read approved/partially-approved Production records for achievement calculation
  - Employee module: employee salary/base earning, employmentStatus, department, designation
  - EmployeeAssignment module: adjusted monthly target per assignment
  - User model: linked user identity for payslip delivery
  - Auth module: payroll:prepare, payroll:read, payslips:manage, payslips:read:self permissions

Production history (BE-03) dependencies:
  - Production module: ProductionRevision records reference Production by productionRecordId
  - Auth module: submittedByUserId (ref User) on each revision
  - Employee module: employeeRecordId on each revision

Shared dependency surface across QC, Payroll, Production:
  - Employee record (employmentStatus, onboardingStatus) gates production submission eligibility
  - EmployeeAssignment (target, unitCode, status) gates production validity and payroll targets
  - Project/SubProject (status Active) gates production submission
  - User model is the canonical identity for auth, audit, and submission tracking

================================================================================
4. TECHNICAL RISKS IN API DESIGN
================================================================================

R1 — RBAC boundary: QC scope not enforced on review targets (HIGH)
  The approve/reject/partialApprove service methods call repository.findById(id) without verifying
  that the record belongs to a project/subproject assigned to the reviewing QC user. The permission
  is "production:review:assigned" (scoped), but the implementation is unscoped — any QC reviewer
  can approve/reject any production record in the system. This breaks the scoped-RBAC model used
  elsewhere (Project Manager is scoped, QC is scoped in permissions but not enforced in code).

R2 — Version conflict / duplicate route mounts (MEDIUM)
  /api/auth and /api/v1/auth both mount the identical auth router. /api/production and
  /api/v1/production both mount productionRoutes. Duplicate surface area increases attack
  surface and confuses API consumers. The legacy /api/auth mount should be deprecated.

R3 — Production status state machine incomplete (MEDIUM)
  "Under Review" is in the Production status enum but is never a from-state or to-state in any
  controller transition. Service methods accept only ["Submitted", "Resubmission Required"].
  The QC queue likely expects an "Under Review" intermediate state, but no endpoint sets it.

R4 — Decimal128 precision loss in approval validation (MEDIUM)
  approve() compares approvedQty > submittedQty using Number() conversion on Decimal128 values.
  For very large quantities, Number() loses precision, potentially allowing invalid approvals or
  rejecting valid ones. Comparison should be done at the Decimal128/string level.

R5 — Optimistic concurrency window in approve/reject/partialApprove (MEDIUM)
  These methods load the record via findById(), then call updateReview(id, employeeId,
  record.version, ...). Between findById and updateReview, another request could modify the
  record. The version check in updateReview mitigates this (returns null on conflict -> 409
  CONCURRENT_UPDATE), but the findById result may be stale for business-rule validation
  (e.g., status check). Acceptable but should be documented.

R6 — No revisions list endpoint (LOW)
  ProductionRevision records are created but there is no GET /:id/revisions route. Frontend
  cannot surface production history without adding an endpoint.

R7 — BE-04 not implemented (HIGH)
  Payroll.js model is empty. No payroll service, controller, or route exists. The calculation
  policy lives only in a test file. Any payroll feature work starts from zero implementation.

R8 — Production date locked to "today" (MEDIUM)
  create() requires productionDate === today (business date in assignment calendar timezone).
  No backfill or correction submission for prior dates (except via resubmission flow, which
  requires the record to already be in "Resubmission Required" state).

R9 — QC queue index exists but no queue endpoint (LOW)
  The index { status:1, productionDate:1, submittedAt:1 } (qc_queue_status_date) supports a QC
  queue listing, but no route exists to list pending QC reviews (e.g., GET /qc/queue or
  GET /production/pending-review).

R10 — Error response inconsistency on approve/reject/partialApprove (LOW)
  These three controller methods wrap try/catch but call res.json({success:true,data:...}) inside
  the try — if the service throws, next(e) is called correctly. However, unlike create/update
  which use the `wrap` helper, these three are hand-written. Minor inconsistency, not a defect.

================================================================================
5. ALIGNMENT WITH CRM INTEGRATION BLUEPRINT
================================================================================

Shared identity:
  - Production records reference User via submittedByUserId. Employee records reference User via
    userId (partial unique index). Project records reference User via projectManagerUserId and
    createdByUserId. These identity links are the natural integration points for a shared OIDC
    IdP. CRM should consume the same User/identity model rather than building a separate user store.
  - Employee.email (work email) is distinct from User.emailNormalized (login identity). CRM
    contact records should map to the shared Party identity (Employee + User linkage), not
    duplicate email/identity data.

API gateway / BFF:
  - Current architecture: frontends call Express directly (VITE_API_BASE_URL). BE-02/BE-03/BE-05
    routes are mounted directly on Express. Under the CRM blueprint, an API gateway/BFF should sit
    in front of Express. EMS backend remains unchanged; CRM registers its routes under the same
    gateway. The gateway handles auth/token validation, rate limiting, CORS termination, and
    response aggregation. No changes to existing production/payroll/QC route handlers required.

Event bus:
  - Production state changes (submit/approve/reject/partialApprove) already emit audit events via
    this.audit(). These could be published to an event bus (Cloudflare Queues / Redis Streams /
    MongoDB change streams) for CRM consumption (e.g., employee production summary -> CRM
    performance record). No changes to controllers required if event publishing is added as a
    non-blocking side effect in the service layer.

Shared component library:
  - Not directly applicable to backend BE-02 through BE-05, but relevant: QC queue UI, production
    history UI, and payroll UI should consume shared UI primitives so CRM views of the same data
    are consistent.

Data model alignment:
  - Production links Employee -> Assignment -> Project -> SubProject. CRM would likely need
    read-only access to production summaries per employee. The shared Party identity (Employee
    record) is the join key. CRM should not duplicate production data; it should reference
    Production by employeeRecordId or subscribe to events.

================================================================================
6. RECOMMENDATIONS FOR MILESTONE 4 IMPLEMENTATION
================================================================================

P0 (before QC/payroll go-live):
  1. Fix R1: Add assignment-scoping check in approve/reject/partialApprove service methods — verify
     the production record's project/subProject belongs to an assignment scoped to the QC reviewer.
     The "production:review:assigned" permission must be enforced in code, not just declared.
  2. Address R3: Decide whether "Under Review" is part of the state machine. If yes, add a
     "start review" transition (Draft/Submitted -> Under Review) and update the service to accept
     it as a from-state for approve/reject. If no, remove it from the enum to avoid confusion.
  3. Complete BE-04: Implement Payroll.js model, payroll service (achievement calculation per test
     policy), controller, and routes. Wire payroll:prepare/payroll:read permissions.
  4. Deprecate /api/auth legacy mount (R2). Standardize on /api/v1/*.

P1 (Milestone 4):
  5. Add GET /:id/revisions endpoint for production history (R6).
  6. Add GET /qc/queue or GET /production/pending-review endpoint using the qc_queue_status_date
     index (R9).
  7. Fix Decimal128 comparison in approve() (R4) — compare at string/Decimal128 level, not Number().
  8. Add TTL indexes on sessions/invitations/password resets (from Phase A) — payroll data may
     reference these for audit retention.

P2 (CRM alignment):
  9. Design shared Party identity model before CRM scaffolding — Employee + User linkage is the
     join key for CRM contact records.
  10. Plan event publishing from production state changes for CRM consumption.
  11. Route production/payroll/QC endpoints through API gateway/BFF; CRM registers under same
      gateway.

================================================================================
END OF REPORT
================================================================================