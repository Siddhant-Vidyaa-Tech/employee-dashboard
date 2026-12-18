VIDYAA TECH — PHASE C INDEPENDENT ARCHITECTURE REVIEW: R1/R4/R5 REMEDIATION
Prepared by: VT - Systems (systems-architect)
Scope: Independent review of VT-BACKEND remediation for risks R1, R4, R5
Constraint honored: Read-only only. No application source code modified. No files created or deleted
       except this report.
Branch verified: ems-cloudflare-deployment (48 uncommitted changes present — left untouched)
Repo: C:/Users/admin/Documents/Employee Dashboard

================================================================================
1. EXECUTIVE SUMMARY
================================================================================

VT-BACKEND has applied partial remediation to R1/R4/R5. New methods were added
(queue, history, payroll) and new routes exposed. However, the three core risks
are NOT fully remediated:

- R1 (QC assignment scoping): NOT remediated. approve()/reject()/partialApprove()
  still load records via findById(id) with no object-level assignment-scoping check.
  Any QC reviewer can approve any production record.

- R4 (Decimal128 precision): NOT remediated. approve(), partialApprove(), calculations(),
  and payroll() still convert Decimal128 to Number() for comparison and arithmetic.

- R5 (concurrency & audit integrity): PARTIALLY remediated. Version-checked atomic
  updates exist at the repository level (findOneAndUpdate with version filter), but
  revision records are created BEFORE the atomic update, so failed concurrent updates
  leave orphaned revisions. No MongoDB transaction wraps revision + update.

New architecture-level risks introduced: history() endpoint exposes all revisions
globally (data exposure), queue() defaults to "Under Review" which is never set by
any transition (empty queue), payroll controller has a dead-code role check.

================================================================================
2. R1 REMEDIATION REVIEW — QC ASSIGNMENT SCOPING
================================================================================

2.1 Current implementation (productionService.js)

approve(id, actor, approvedQuantity):
  const record = await this.repository.findById(id);   // Production.findById(id).lean()
  // NO check that record.assignmentId belongs to actor's scope
  if (!["Submitted", "Resubmission Required"].includes(record.status)) ...
  const qty = decimal(approvedQuantity);
  ...
  const updated = await this.repository.updateReview(id, record.employeeRecordId, record.version, {...});

reject() and partialApprove() follow the identical pattern.

The `context()` method (used by employee-facing create/submit/updateDraft) DOES enforce
assignment ownership:
  const assignment = await this.repository.findAssignmentForDate(assignmentId, date);
  if (!assignment || String(assignment.employeeRecordId) !== String(employee._id)) ...
But approve/reject/partialApprove do NOT call context() — they bypass it entirely.

2.2 Permission bypass vectors

Vector 1: Direct service invocation. The controller calls service.approve(req.params.id, req.auth, ...)
which only checks the route-level permission (production:review:assigned). There is no
object-level check that the specific production record is within the QC reviewer's
assigned projects/subprojects.

Vector 2: Route-level permission only. productionRoutes.js guards QC endpoints with
[requireAuth, requirePermission("production:review:assigned")]. This confirms the actor
HAS the permission in their role, but does not restrict WHICH records they can act on.

Vector 3: No employeeRecordId binding. updateReview(id, record.employeeRecordId, record.version, ...)
binds the update to the record's employeeRecordId and version, but does not bind to the
QC reviewer's assignment scope. The employeeRecordId is the record OWNER (employee who
submitted), not the QC reviewer.

2.3 Verification result: R1 NOT REMEDIATED

A QC reviewer with production:review:assigned can POST /:id/approve for ANY production
record in the system, regardless of whether the record's project/subProject is assigned
to them. The scoped permission name is not enforced in code.

2.4 Required remediation (not yet applied)

In approve()/reject()/partialApprove(), after loading the record, verify that the record's
assignment is linked to a project/subProject the QC reviewer is authorized to review.
This requires either:
  a) Loading the EmployeeAssignment and checking it belongs to a project the QC reviewer
     can review (requires a QC-to-project assignment mapping, which does not currently
     exist in the schema), OR
  b) Adding a repository method findByIdAndScope(id, actorScope) that filters by the
     reviewer's authorized project/subProject set.

Without an existing QC-assignment mapping in the data model, full object-level scoping
cannot be implemented without schema changes.

================================================================================
3. R4 REMEDIATION REVIEW — DECIMAL128 PRECISION
================================================================================

3.1 Current implementation

approve() (productionService.js):
  const submittedQty = Number(record.productionQuantity.toString());
  const approvedQty = Number(qty.toString());
  if (approvedQty > submittedQty) throw err(400, "INVALID_QUANTITY", ...);

partialApprove():
  const submittedQty = Number(record.productionQuantity.toString());
  const approvedQty = Number(qty.toString());
  if (approvedQty <= 0) ...
  if (approvedQty >= submittedQty) ...

calculations():
  const q = Number(qty), t = Number(target);
  ... ((q/t)*100).toFixed(4) ...

payroll():
  const qty = r.status === "Partially Approved" ? Number(r.approvedQuantity || 0) : Number(r.approvedQuantity || r.productionQuantity || 0);
  const adjustedMonthlyTarget = assignments.reduce((sum, a) => sum + Number(a.target || 0), 0);
  achievementPercent = (approvedQtyTotal / adjustedMonthlyTarget) * 100;
  const approvedBaseEarning = Number(employee.salary || 0);
  baseEarning = approvedBaseEarning * Math.min(achievementPercent / 100, 1);

3.2 Verification result: R4 NOT REMEDIATED

All Decimal128 values are still converted to JavaScript Number() (64-bit float) for
comparison and arithmetic. This loses precision for:
- Quantities with more than 15 significant digits
- Very large decimal values
- Fractional quantities where the quotient has repeating decimals

Fractional quantities: The `decimal()` validator accepts strings matching
/^(?:0|[1-9]\d*)(?:\.\d+)?$/ — so "100.5" is valid. But Number("100.5") is exact in
this case. The risk appears with values like "123456789012345.6" where Number()
rounds to 123456789012345.6 (losing the .6 or rounding incorrectly).

Boundary conditions: approvedQty === submittedQty is allowed in approve() (full
approval). approvedQty === submittedQty is rejected in partialApprove() (must be
strictly less). These boundaries are correct in logic but the Number() comparison
may evaluate them incorrectly at precision extremes.

Payroll monetary precision: baseEarning and salary are multiplied/divided using
Number(). Salary values stored as Number type (Employee.model.salary: { type: Number })
are already JavaScript numbers, but productionQuantity/approvedQuantity are Decimal128
in MongoDB. Converting them to Number() for payroll calculation loses precision before
the multiplication.

3.3 Required remediation (not yet applied)

Replace Number() conversions with Decimal128-aware comparison:
  - Use mongoose.Types.Decimal128 comparison or compare string representations
  - For approve(): compare qty and record.productionQuantity at Decimal128 level
  - For calculations(): compute achievementPercent using Decimal128 arithmetic
  - For payroll(): sum Decimal128 values without Number() conversion

================================================================================
4. R5 REMEDIATION REVIEW — CONCURRENCY & AUDIT INTEGRITY
================================================================================

4.1 Current implementation

Repository layer (productionRepository.js) uses version-checked atomic updates:
  updateReview(id, employeeRecordId, version, fields):
    Production.findOneAndUpdate({ _id: id, employeeRecordId, version },
      { $set: fields, $inc: { version: 1 } }, { new: true, runValidators: true })
  submit(id, employeeRecordId, version, ...):
    Production.findOneAndUpdate({ _id: id, employeeRecordId, status: { $in: [...] }, version },
      { $set: {...}, $inc: { version: 1 } }, ...)

This is correct: if another request increments version between read and write,
findOneAndUpdate matches nothing and returns null → 409 CONCURRENT_UPDATE.

Service layer (productionService.js) approve():
  1. record = findById(id)              — read snapshot (version v)
  2. validate status on snapshot
  3. revisionNumber = latestRevisionNumber(record._id) + 1   — read max revision
  4. createRevision({...revisionNumber...})                  — WRITE revision
  5. updated = updateReview(id, employeeRecordId, version v, {...})  — atomic update
  6. if (!updated) throw 409 CONCURRENT_UPDATE

4.2 Verification result: R5 PARTIALLY REMEDIATED

Version-checked atomic updates: YES — repository methods use findOneAndUpdate with
version filter. Only one concurrent transition will succeed; others get 409.

Only one valid transition succeeds under concurrency: YES — the version filter in
findOneAndUpdate ensures atomicity at the document level.

Revision and audit consistency when concurrent updates fail: NO — this is a GAP.
Step 4 (createRevision) executes BEFORE step 5 (updateReview). If step 5 fails
(409), the revision record from step 4 already exists in the database. This creates
an orphaned revision record with no corresponding status change. The audit event
(step after step 5) is also not emitted, so the revision and audit records are
inconsistent: revision exists, audit does not, status unchanged.

Stale versions: Handled — updateReview returns null if version mismatched, service
throws 409.

Duplicate requests: A duplicate approve() request with the same version would fail
on the second attempt (version already incremented by the first), returning 409.
This is correct idempotency-by-failure behavior.

4.3 Remaining gaps

Gap 1: No transaction wrapping createRevision + updateReview. MongoDB supports
multi-document transactions on replica sets (which Atlas provides). Without a
transaction, revision creation and status update are not atomic.

Gap 2: latestRevisionNumber() is read before createRevision. Two concurrent
approve() calls could read the same max revisionNumber, both create revisions with
revisionNumber = max+1, and one would fail at updateReview — but the failed one's
revision is already written (orphaned).

Gap 3: createRevision is not scoped to the actor. The revision record records
submittedByUserId from the original record (record.submittedByUserId), not the
QC reviewer (actor). The audit event (step 6) records actor.userId, but the
revision does not record who performed the QC action.

================================================================================
5. NEW CODE REVIEW (queue, history, payroll methods)
================================================================================

5.1 queue() method (productionService.js)

async queue(filterStatus, page = 1, limit = 50) {
  const status = filterStatus || "Under Review";   // DEFAULT: "Under Review"
  ...
  return this.repository.page({ status }, pageNum, limitNum);
}

Issue: "Under Review" is the default status but is NEVER set by any transition
(approve/reject/partialApprove only accept ["Submitted", "Resubmission Required"]).
The queue will always return empty results unless someone manually sets status to
"Under Review" in the database. R3 ("Under Review" unused) remains open and makes
this endpoint non-functional by default.

5.2 history() method (productionService.js)

async history(page = 1, limit = 50) {
  ...
  return this.repository.revisions({ page: pageNum, limit: limitNum });
}

Repository.revisions():
  Revision.find().sort({ revisionNumber: -1 }).skip(...).limit(...).lean()

Issue: Returns ALL revisions across ALL production records, with NO filter by
employee, assignment, project, or QC reviewer scope. A QC reviewer can see revision
history for production records they are not authorized to view. Data exposure risk.

5.3 payroll() method (productionService.js)

async payroll(employeeRecordId, monthStart, monthEnd) {
  ...
  const records = await Production.find({ ... }).lean();   // bypasses repository
  const approvedQtyTotal = records.reduce((sum, r) => {
    const qty = r.status === "Partially Approved" ? Number(r.approvedQuantity || 0) : Number(r.approvedQuantity || r.productionQuantity || 0);
    return sum + qty;
  }, 0);
  const assignments = await this.repository.assignmentsInPeriod(...);
  const adjustedMonthlyTarget = assignments.reduce((sum, a) => sum + Number(a.target || 0), 0);
  achievementPercent = (approvedQtyTotal / adjustedMonthlyTarget) * 100;
  const approvedBaseEarning = Number(employee.salary || 0);
  baseEarning = approvedBaseEarning * Math.min(achievementPercent / 100, 1);
}

Issues:
- Uses Production.find() directly, bypassing the repository pattern (inconsistent architecture).
- Number() conversions on Decimal128 values (R4 not addressed in new code).
- salary is Number type in Employee model, so Number() conversion is redundant but harmless.
- achievementPercent is a plain Number, not Decimal128 — inconsistent with Production model fields.
- No rounding applied to achievementPercent or baseEarning.

5.4 Payroll controller role boundaries

exports.payroll = async (req, res, next) => {
  const { employeeRecordId, from, to } = req.query;
  const actorEmployee = await service.repository.findEmployeeByUserId(req.auth.userId);
  const actorEmployeeId = actorEmployee ? String(actorEmployee._id) : null;
  const isSelf = actorEmployeeId && String(employeeRecordId) === actorEmployeeId;

  if (isSelf && !req.auth.role) { throw 403; }                    // DEAD CODE: requireAuth guarantees role
  if (isSelf && !hasPermission(req.auth.role, "payroll:read:self")) { throw 403; }
  if (!isSelf && !hasPermission(req.auth.role, "payroll:prepare")) { throw 403; }

  return res.json({ success: true, data: await service.payroll(employeeRecordId, from, to) });
}

Role boundary verification:
- Employee + payroll:read:self: CAN view own payroll. CORRECT.
- HR + payroll:prepare: CAN view any employee's payroll. CORRECT.
- Project Manager + payroll:read (NOT payroll:prepare): CANNOT view others' payroll (requires payroll:prepare), CAN view own (payroll:read_self). CORRECT per permission matrix.
- QC: no payroll permissions. CANNOT access. CORRECT.
- Dead code: `if (isSelf && !req.auth.role)` — requireAuth middleware guarantees req.auth.role is set, so this branch is unreachable.

Missing boundary: No check that the actor is authorized to view payroll for the SPECIFIC employeeRecordId when isSelf=false. HR can view ANY employee's payroll, which may be intended but should be documented. Project Manager is correctly blocked from viewing others' payroll (no payroll:prepare).

================================================================================
6. ARCHITECTURE-LEVEL RISKS IN REMEDIATION APPROACH
================================================================================

A1 — R1 not remediated; QC scoping requires schema change (HIGH)
  Object-level QC assignment scoping cannot be implemented without a QC-to-project
  assignment mapping in the data model. Currently no such mapping exists. Adding it
  requires schema changes to EmployeeAssignment or a new QCAssignment collection.

A2 — R4 not remediated in new code (MEDIUM)
  The new payroll() method repeats the same Number() conversion pattern. Decimal128
  precision loss persists across the entire production/payroll code path.

A3 — Non-atomic revision + status update (HIGH)
  createRevision() runs before updateReview(). Failed concurrent updates leave orphaned
  revision records. No MongoDB transaction wraps the two operations. Revision/audit
  inconsistency is possible.

A4 — history() global data exposure (MEDIUM)
  GET /history returns all revisions across all production records with no scope filter.
  QC reviewers can see records outside their authorization boundary.

A5 — queue() defaults to unreachable status (LOW)
  queue() defaults to "Under Review" which no transition sets. Endpoint returns empty
  by default. R3 must be resolved first.

A6 — Repository pattern bypassed in payroll() (LOW)
  payroll() uses Production.find() directly instead of repository methods, creating
  architectural inconsistency and making future changes harder.

A7 — Dead code in payroll controller (LOW)
  `if (isSelf && !req.auth.role)` is unreachable (requireAuth guarantees role). Should
  be removed to avoid confusion.

A8 — No separation of duties for HR payroll access (MEDIUM)
  HR with payroll:prepare can view ANY employee's payroll. No manager-employee
  relationship check. May be intended but should be documented as a design decision.

================================================================================
7. CRM INTEGRATION BLUEPRINT ALIGNMENT
================================================================================

7.1 Shared OIDC IdP

The remediation does not introduce OIDC. Cookie-session auth (ems_session) remains
the only auth mechanism. apiClient.js still uses credentials: 'include' with no
bearer-token support.

Alignment status: NOT ALIGNED. CRM integration requires shared OIDC IdP, but no
OIDC work is present in the remediation. The payroll controller's role-based access
control (hasPermission checks) could be mapped to OIDC scopes/claims in the future,
but the current cookie-session model would need to run in parallel during migration.

7.2 API gateway / BFF

No gateway changes in the remediation. Routes remain mounted directly on Express
(/api/v1/production, plus new GET /queue, /history, /payroll).

Alignment status: PARTIALLY COMPATIBLE. The new routes follow the existing /api/v1/*
pattern and could be proxied through a gateway without changes. However, duplicate
mounts (/api/auth vs /api/v1/auth) remain and should be deprecated before gateway
introduction.

7.3 Event bus

No event bus integration. Audit events are still emitted via this.audit() callback
in productionService, but nothing publishes them to a queue/stream.

Alignment status: NOT ALIGNED. The audit callback exists and could be adapted to
publish to an event bus (Cloudflare Queues, Redis Streams, etc.) for CRM consumption,
but no such wiring exists. CRM cannot consume production state changes as events.

7.4 Shared Party identity / data model

No changes to data model. Production still references employeeRecordId, assignmentId,
projectId, subProjectId. Employee.userId links to User. No shared Party entity
introduced.

Alignment status: NOT ALIGNED. CRM contact records would need to reference the
Employee record (shared Party identity), but no CRM data model exists yet. The
existing Employee → User linkage is the correct join key to preserve.

================================================================================
8. CONSOLIDATED RISK REGISTER (POST-REMEDIATION)
================================================================================

| ID | Risk | Severity | Pre-Remediation | Post-Remediation |
|----|------|----------|-----------------|------------------|
| R1 | QC approve/reject/partialApprove not assignment-scoped | HIGH | Open | OPEN (unchanged) |
| R3 | "Under Review" status unused | MEDIUM | Open | OPEN (unchanged; queue() defaults to it) |
| R4 | Decimal128 precision loss via Number() | MEDIUM | Open | OPEN (unchanged; repeated in payroll()) |
| R5 | Non-atomic revision + status update | HIGH | Open | PARTIAL (version checks added; orphaned revisions remain) |
| R2 | Duplicate route mounts | MEDIUM | Open | Open (unchanged) |
| R6 | No GET /:id/revisions endpoint | LOW | Open | RESOLVED (GET /history added, but unscoped) |
| R7 | BE-04 payroll not implemented | HIGH | Open | PARTIAL (payroll() method + route added, but imprecise) |
| R8 | Production date locked to today | MEDIUM | Open | Open (unchanged) |
| R9 | QC queue index but no queue endpoint | LOW | Open | PARTIAL (queue() added, but defaults to empty status) |
| A4 | history() global data exposure | MEDIUM | N/A | NEW |
| A7 | Dead code in payroll controller | LOW | N/A | NEW |

================================================================================
9. RECOMMENDATIONS
================================================================================

P0 (before QC/payroll go-live):

1. Fix R1: Add object-level assignment scoping in approve()/reject()/partialApprove().
   Requires QC-to-project assignment mapping (schema change) OR a repository method
   that filters by reviewer's authorized scope. Without this, QC reviewers can approve
   any record.

2. Fix R5 orphaned revisions: Wrap createRevision() + updateReview() in a MongoDB
   transaction (Atlas replica set supports multi-document transactions). Move
   createRevision() to AFTER successful updateReview(), or compensate by deleting the
   revision if updateReview fails.

3. Fix R4: Replace Number() conversions with Decimal128-aware comparison in
   approve(), partialApprove(), calculations(), and payroll(). Compare at
   Decimal128 or string level.

4. Fix A4: Scope history() to the actor's authorized records (employee, assignment,
   project, or subProject filter). Do not return all revisions globally.

5. Remove dead code: Delete `if (isSelf && !req.auth.role)` from payroll controller.

P1:

6. Resolve R3: Add "start review" transition (Submitted → Under Review) so queue()
   has a meaningful default, OR remove "Under Review" from the enum and change
   queue() default to "Submitted".

7. Fix A6: Route payroll() through repository methods instead of Production.find()
   directly for architectural consistency.

8. Fix R7 precision: Apply Decimal128-safe arithmetic in payroll() achievement
   percent and base earning calculations. Round results to appropriate decimal places.

P2 (CRM alignment):

9. Plan OIDC IdP integration before CRM scaffolding. Map existing role permissions
   to OIDC scopes/claims.

10. Plan event bus wiring: adapt this.audit() callback to publish production state
    changes (submit/approve/reject) for CRM consumption.

11. Preserve Employee → User linkage as the shared Party identity join key for CRM.

================================================================================
END OF REPORT
================================================================================