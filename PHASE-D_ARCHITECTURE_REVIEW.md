VIDYAA TECH — PHASE D INDEPENDENT ARCHITECTURE REVIEW: A4/A8/A5/A7 REMEDIATION
Prepared by: VT - Systems (systems-architect)
Scope: Independent review of VT-BACKEND remediation for risks A4, A8, A5, A7
Constraint honored: Read-only only. No application source code modified. No files created or deleted
       except this report.
Branch verified: ems-cloudflare-deployment (48 uncommitted changes present — left untouched)
Repo: C:/Users/admin/Documents/Employee Dashboard

================================================================================
1. EXECUTIVE SUMMARY
================================================================================

VT-BACKEND applied partial remediation since the Phase C review. Key changes:

- R1 (QC scoping): PARTIALLY remediated — new assertAssignmentScope() method added,
  but contains a skip-if-no-repo-support bypass vector.
- R4 (Decimal128): PARTIALLY remediated — approve()/partialApprove() now use decimal-safe
  comparison, but calculations(), create(), updateDraft(), and payroll() still use Number().
- R5 (orphaned revisions): FIXED — createRevision() now runs AFTER updateReview() succeeds,
  so failed concurrent updates no longer leave orphaned revisions.
- A4 (history scoping): NOT remediated — history() still returns all revisions globally.
- A8 (payroll access): NOT remediated — same dead code and permission checks unchanged.
- A5 (queue default): NOT remediated — still defaults to "Under Review" (unused status).
- A7 (dead code): NOT remediated — dead code block still present.

None of the four Phase D tasks (A4, A8, A5, A7) have been remediated. Only R1/R4/R5 show
partial progress.

================================================================================
2. A4 REMEDIATION REVIEW — HISTORY SCOPING
================================================================================

2.1 Current implementation (productionService.js)

async history(page = 1, limit = 50) {
  ...
  return this.repository.revisions({ page: pageNum, limit: limitNum });
}

Repository.revisions():
  Revision.find().sort({ revisionNumber: -1 }).skip(...).limit(...).lean()

2.2 Verification result: A4 NOT REMEDIATED

The history() endpoint returns ALL ProductionRevision records across ALL production
records, with NO filtering by:
- Employee (employeeRecordId)
- Assignment (assignmentId)
- Project (projectId)
- Sub-project (subProjectId)
- QC reviewer's authorized scope

2.3 Data exposure vectors

Vector 1: Global revision access. Any authenticated user with access to the /history
route (currently guarded by QC permission production:review:assigned) can see revision
history for production records outside their assigned projects/subprojects.

Vector 2: Route-level permission only. The route requires production:review:assigned
but does not filter results to the reviewer's scope. A QC reviewer assigned to Project
A can see revisions for Project B records.

Vector 3: No actor binding. The history() service method receives only page/limit —
no actor parameter is passed from the controller, so no role-based filtering is
possible without changing the controller signature.

2.4 Required remediation (not yet applied)

Add role-based scoping to history():
- Employee: own employeeRecordId only
- QC: project/subProject scope via assertAssignmentScope-like logic
- PM: assigned project scope
- HR/Admin: explicit authorized permissions (all, or filtered by permission)

The controller must pass req.auth to service.history() so the service can apply
role-based filtering.

================================================================================
3. A8 REMEDIATION REVIEW — PAYROLL ACCESS CONTROL
================================================================================

3.1 Current implementation (productionController.js)

exports.payroll = async (req, res, next) => {
  const { employeeRecordId, from, to } = req.query;
  const actorEmployee = await service.repository.findEmployeeByUserId(req.auth.userId);
  const actorEmployeeId = actorEmployee ? String(actorEmployee._id) : null;
  const isSelf = actorEmployeeId && String(employeeRecordId) === actorEmployeeId;

  if (isSelf && !req.auth.role) { throw 403; }           // DEAD CODE
  if (isSelf && !hasPermission(req.auth.role, "payroll:read:self")) { throw 403; }
  if (!isSelf && !hasPermission(req.auth.role, "payroll:prepare")) { throw 403; }

  return res.json({ success: true, data: await service.payroll(employeeRecordId, from, to) });
}

3.2 Verification result: A8 NOT REMEDIATED

No changes since Phase C review. All issues remain:

Access control verification:
- Employee + payroll:read_self: CAN view own payroll — CORRECT
- HR + payroll:prepare: CAN view any employee's payroll — CORRECT per matrix, but
  no manager-employee relationship check (A8 risk remains)
- Project Manager + payroll:read (NOT payroll:prepare): CANNOT view others' payroll,
  CAN view own — CORRECT
- QC: no payroll permissions — CANNOT access — CORRECT

3.3 Unremediated issues

Issue 1: Dead code — `if (isSelf && !req.auth.role)` is unreachable because
requireAuth middleware guarantees req.auth.role is set. Should be removed.

Issue 2: No explicit authorized permissions for HR cross-employee access beyond
payroll:prepare. HR can view ANY employee's payroll with no scope limitation.

Issue 3: QC/PM blocked from salary info — CORRECT (no payroll permissions for QC;
PM has payroll:read but not payroll:prepare, so blocked from cross-employee).

Issue 4: Request parameter bypass prevention — employeeRecordId is validated as
ObjectId format, but no check that the actor is authorized for the specific
employeeRecordId when isSelf=false (beyond payroll:prepare role check).

Issue 5: Audit logging — service.payroll() does not emit an audit event for
payroll reads. No audit trail of who accessed whose payroll data.

================================================================================
4. A5 REMEDIATION REVIEW — QUEUE DEFAULT STATUS
================================================================================

4.1 Current implementation (productionService.js)

async queue(filterStatus, page = 1, limit = 50) {
  const status = filterStatus || "Under Review";
  ...
  return this.repository.page({ status }, pageNum, limitNum);
}

4.2 Verification result: A5 NOT REMEDIATED

The queue() method still defaults to "Under Review" when no status filter is
provided. As established in Phase C, "Under Review" is declared in the Production
status enum but is NEVER set by any transition (approve/reject/partialApprove only
accept ["Submitted", "Resubmission Required"]).

4.3 Status lifecycle analysis

Production status enum: Draft, Submitted, Under Review, Approved, Partially Approved,
Rejected, Resubmission Required

Actual transitions:
- Draft → Submitted (via submit())
- Submitted → Approved (via approve())
- Submitted → Rejected (via reject())
- Submitted → Partially Approved (via partialApprove())
- Resubmission Required → Submitted (via submit(resubmission=true))

"Under Review" is NOT a from-state or to-state in any transition. The queue default
of "Under Review" will always return empty results unless a record's status is
manually set to "Under Review" in the database.

4.4 Required remediation (not yet applied)

Option A: Add a "start review" transition (Submitted → Under Review) so QC reviewers
can claim records before approving/rejecting. Then queue() default of "Under Review"
is meaningful.

Option B: Remove "Under Review" from the enum and change queue() default to
"Submitted" (records awaiting QC review).

Option C: Change queue() default to null/undefined and require an explicit status
filter, returning all QC-relevant statuses (Submitted, Under Review, Resubmission
Required).

================================================================================
5. A7 REMEDIATION REVIEW — DEAD CODE CLEANUP
================================================================================

5.1 Current implementation (productionController.js)

if (isSelf && !req.auth.role) {
  throw Object.assign(new Error("Forbidden."), { status: 403, code: "FORBIDDEN" });
}

5.2 Verification result: A7 NOT REMEDIATED

The dead code block is still present. requireAuth middleware (authMiddleware.js)
guarantees req.auth.role is set before reaching the controller, so this branch is
unreachable.

5.3 Other dead code candidates (not removed)

- server/app.js: Both /api/auth (legacy) and /api/v1/auth (current) mount the same
  authRoutes. Both /api/production and /api/v1/production mount the same
  productionRoutes. Duplicate surface area remains.
- Production model: "Under Review" status in enum but unused.
- server/models/Payroll.js: Empty file (BE-04 not implemented).

5.4 Dependency inspection

No dependency inspection was performed before leaving the dead code. The
`if (isSelf && !req.auth.role)` block does not depend on any external module —
it is pure dead code safe to remove.

================================================================================
6. R1/R4/R5 REMEDIATION STATUS (CARRIED FROM PHASE C)
================================================================================

6.1 R1 — QC assignment scoping: PARTIALLY REMEDIATED

New assertAssignmentScope(actor, record) method added to ProductionService:
- Admin bypasses scope check (correct)
- Loads actor's employee record via findEmployeeByUserId
- Loads actor's assignments for the record's productionDate
- Checks that record.projectId and record.subProjectId match one of the actor's
  assignments
- Throws 403 FORBIDDEN if no match

Bypass vector: `if (!findEmployeeByUserId || !assignmentsForEmployee) return;`
— if the repository methods don't exist, the scope check is SKIPPED entirely.
In the current repository both methods exist, so this is not an active bypass,
but it is a fragile pattern that could fail silently if the repository changes.

6.2 R4 — Decimal128 precision: PARTIALLY REMEDIATED

New decimal-safe helpers: decStr, normalizeDec, compareDecimals, decGt, decGte,
decZero.

Fixed in approve(): uses decGt(qty, record.productionQuantity) instead of Number().
Fixed in partialApprove(): uses decGt(qty, "0") and decGte(qty, record.productionQuantity).

NOT fixed:
- calculations(): still uses Number(qty) and Number(target)
- create(): still uses Number(input.quantity)===0
- updateDraft(): still uses Number(input.quantity)===0
- payroll(): still converts to Number() for final achievementPercent and baseEarning

6.3 R5 — Concurrency & audit integrity: PARTIALLY REMEDIATED

FIXED: createRevision() now runs AFTER updateReview() succeeds. If updateReview
returns null (409 CONCURRENT_UPDATE), no revision is created. Orphaned revision
problem is resolved.

NOT fixed:
- No MongoDB transaction wraps updateReview + createRevision + audit
- createRevision still doesn't record the QC actor (submittedByUserId copied from
  original record, not actor)
- latestRevisionNumber() still read before createRevision (concurrent revision
  number collision possible, though less harmful now)

================================================================================
7. ARCHITECTURE-LEVEL RISKS IN REMEDIATION APPROACH
================================================================================

D1 — A4/A5/A7/A8 completely unremediated (HIGH)
  Four of the six Phase D/C risks show zero code changes. Only R1/R4/R5 received
  partial attention. The remediation effort is incomplete.

D2 — assertAssignmentScope skip-if-no-repo-support bypass (MEDIUM)
  `if (!findEmployeeByUserId || !assignmentsForEmployee) return;` silently skips
  QC scoping if repository methods are missing. Should throw an error instead of
  skipping.

D3 — Decimal128 remediation incomplete (MEDIUM)
  calculations(), create(), updateDraft(), and payroll() still use Number().
  Inconsistent: approve/partialApprove are decimal-safe but the rest of the code
  path is not.

D4 — No transaction for updateReview + createRevision + audit (MEDIUM)
  Even though orphaned revisions are fixed, the three operations are not atomic.
  If audit fails after createRevision, revision exists without audit record.

D5 — history() global data exposure (MEDIUM — carried from A4)
  All revisions visible to any QC reviewer. No role-based filtering.

D6 — Queue default status "Under Review" unreachable (LOW — carried from A5)
  Endpoint returns empty by default.

D7 — Dead code still present (LOW — carried from A7)
  Unreachable branch in payroll controller.

D8 — Payroll audit logging missing (MEDIUM — carried from A8)
  No audit event emitted when payroll data is accessed.

================================================================================
8. CRM INTEGRATION BLUEPRINT ALIGNMENT
================================================================================

8.1 Shared OIDC IdP

No OIDC changes. Cookie-session auth (ems_session) remains the only mechanism.
apiClient.js still uses credentials: 'include' with no bearer-token support.

Alignment: NOT ALIGNED. No progress toward shared identity since Phase C.

8.2 API gateway / BFF

No gateway changes. Routes remain mounted directly on Express. New GET /queue,
/history, /payroll routes follow the /api/v1/* pattern and could be proxied
through a gateway without changes.

Alignment: PARTIALLY COMPATIBLE. Duplicate mounts (/api/auth vs /api/v1/auth)
remain and should be deprecated before gateway introduction.

8.3 Event bus

No event bus integration. Audit events still emitted via this.audit() callback
with no queue/stream publishing.

Alignment: NOT ALIGNED. No progress since Phase C.

8.4 Shared Party identity / data model

No data model changes. Production still references employeeRecordId, assignmentId,
projectId, subProjectId. Employee.userId links to User. No shared Party entity.

Alignment: NOT ALIGNED. No progress since Phase C.

================================================================================
9. CONSOLIDATED RISK REGISTER (POST-REMEDIATION)
================================================================================

| ID | Risk | Severity | Status |
|----|------|----------|--------|
| R1 | QC scoping partially added but has bypass vector | HIGH | PARTIAL |
| R4 | Decimal128 fixed in approve/partialApprove only | MEDIUM | PARTIAL |
| R5 | Orphaned revisions fixed; no transaction | HIGH | PARTIAL |
| A4 | History() global data exposure | MEDIUM | NOT REMEDIATED |
| A8 | Payroll access control unchanged; dead code present | MEDIUM | NOT REMEDIATED |
| A5 | Queue defaults to unused "Under Review" status | LOW | NOT REMEDIATED |
| A7 | Dead code still present | LOW | NOT REMEDIATED |
| R2 | Duplicate route mounts | MEDIUM | Open |
| R3 | "Under Review" status unused | MEDIUM | Open |
| R6 | Revisions endpoint now exists but unscoped | LOW | PARTIAL |
| R7 | Payroll method added but imprecise | HIGH | PARTIAL |
| D1 | Four risks unremediated | HIGH | NEW |
| D2 | assertAssignmentScope bypass vector | MEDIUM | NEW |
| D4 | No transaction for revision+update+audit | MEDIUM | NEW |
| D8 | Payroll audit logging missing | MEDIUM | NEW |

================================================================================
10. RECOMMENDATIONS
================================================================================

P0 (immediate):

1. Fix A4: Scope history() by role — Employee (own records), QC (assigned
   project/subProject), PM (assigned project), HR/Admin (authorized permissions).
   Pass req.auth from controller to service.

2. Fix A8: Remove dead code `if (isSelf && !req.auth.role)`. Add audit logging
   for payroll reads (actor, target employee, timestamp). Document HR cross-
   employee access scope.

3. Fix A5: Change queue() default from "Under Review" to "Submitted" (records
   awaiting QC) OR add "start review" transition. Do not default to an unused
   status.

4. Fix A7: Remove dead code block from payroll controller.

5. Fix D2: Make assertAssignmentScope throw 403 if repository methods are missing,
   instead of silently skipping.

P1:

6. Fix R4 completely: Replace Number() in calculations(), create(), updateDraft(),
   and payroll() with decimal-safe helpers.

7. Fix D4: Wrap updateReview + createRevision + audit in a MongoDB transaction
   (Atlas replica set supports multi-document transactions).

8. Fix R1: Remove the skip-if-no-repo-support pattern; require scoping support.

9. Fix R6: Scope history() results (covered by A4 fix).

P2 (CRM alignment):

10. Plan OIDC IdP integration before CRM scaffolding.
11. Plan event bus wiring from audit callback for CRM consumption.
12. Preserve Employee→User linkage as shared Party identity join key.

================================================================================
END OF REPORT
================================================================================