VIDYAA TECH — PHASE F: CALENDAR, ASSIGNMENT, ATTENDANCE & PAYROLL INTEGRATION REVIEW
Prepared by: VT - Systems (systems-architect)
Scope: Read-only integration review — attendance, assignment targets, approved leave, payroll processing
Constraint honored: Read-only only. No application source code modified. No commits or pushes.
Branch verified: ems-cloudflare-deployment (48 uncommitted changes present — left untouched)
Repo: C:/Users/admin/Documents/Employee Dashboard

================================================================================
1. EXECUTIVE SUMMARY
================================================================================

The WorkingCalendar and CalendarHoliday models are fully implemented and drive
assignment target validation. However, Attendance.js, Leave.js, and Payroll.js
are all EMPTY (0 lines), and there are no attendance, leave, payroll, or
grievances services, controllers, or routes. The entire integration chain from
WorkingCalendar through to payroll deduction is NOT implemented.

The production service already contains Decimal128-safe arithmetic helpers
(decStr, decMulStr, decDivStr, decToFixed, decZero) and uses them in
calculations() and payroll(). The payroll() method exists but reads Production
directly (bypassing repository) and does not account for leave deductions or
adjusted targets reduced by unpaid leave.

Key finding: The integration dependency chain is specified in permissions
(attendance:manage, leave:manage, leave:request:self, grievances:manage) but
zero implementation exists for Attendance, Leave, Payroll, or Grievances modules.

================================================================================
2. CURRENT STATE OF INTEGRATION MODULES
================================================================================

2.1 WorkingCalendar (IMPLEMENTED)
---------------------------------
File: server/models/WorkingCalendar.js
Fields: calendarCode, calendarName, timeZone (IANA validated), workweekRules
(Mixed array, no defaults), dateRules (Mixed array, no defaults),
effectiveStartDate (YYYY-MM-DD), effectiveEndDate (YYYY-MM-DD), status.
Indexes: calendarCode unique.
Notes: No weekday or holiday defaults imposed. workweekRules/dateRules are
opaque Mixed arrays with no schema validation of their contents.

2.2 CalendarHoliday (IMPLEMENTED)
---------------------------------
File: server/models/CalendarHoliday.js
Fields: workingCalendarId (ref WorkingCalendar), date (YYYY-MM-DD local date),
label, type, treatment { isWorkingDay, paid, excludesProductionTarget }.
Indexes: { workingCalendarId:1, date:1 } unique.
Notes: treatment fields are optional with no defaults — imply no holiday
treatment unless explicitly set. No default workweek (Mon-Fri) is assumed.

2.3 EmployeeAssignment (IMPLEMENTED)
------------------------------------
File: server/models/EmployeeAssignment.js
Fields: assignmentId, employeeRecordId (ref Employee), projectId (ref Project),
subProjectId (ref SubProject), workingCalendarId (ref WorkingCalendar),
effectiveStartDate, effectiveEndDate, target (Decimal128, immutable,
nonnegative), unitCode, status (Scheduled/Active/Paused/Completed/Cancelled/
Inactive).
Indexes: employeeRecordId + effective dates; assignmentId unique; project/subProject
+ status + start date.
Notes: The `target` field is the assignment target (interpreted as daily target
per projectService validation "Daily target must be a positive decimal string").
projectService.createAssignment validates workingCalendar is Active and covers
the full assignment period.

2.4 Attendance (NOT IMPLEMENTED)
--------------------------------
File: server/models/Attendance.js — EMPTY (0 lines)
No attendance service, controller, or route exists.
Permission "attendance:manage" declared in config/permissions.js (HR role).
Permission "attendance:read:self" declared (Employee role).

2.5 Leave (NOT IMPLEMENTED)
---------------------------
File: server/models/Leave.js — EMPTY (0 lines)
No leave service, controller, or route exists.
Permissions "leave:manage", "leave:request:self", "leave:read:self" declared
(config/permissions.js).

2.6 Payroll (NOT IMPLEMENTED)
-----------------------------
File: server/models/Payroll.js — EMPTY (0 lines)
No payroll service, controller, or route exists (beyond the placeholder
productionService.payroll() method which reads Production directly).
Permissions "payroll:prepare", "payroll:read", "payslips:manage" (HR),
"payroll:read:self", "payslips:read:self" (Employee) declared.

2.7 Grievances (ABSENT)
-----------------------
No Grievances.js model file exists.
Permissions "grievances:manage", "grievances:create:self", "grievances:read:self"
declared but no model/service/controller/route.

2.8 Production (IMPLEMENTED, with Decimal128-safe helpers)
----------------------------------------------------------
File: server/services/productionService.js
Helpers: decStr, decMulStr, decDivStr, decToFixed, decZero, normalizeDec,
compareDecimals (string-level Decimal128 comparison — no Number() loss).
calculations(): achievementPercent = decMulStr(decDivStr(qty, target, 10), "100")
capped at 100; lag = 1 - ratio.
payroll(): reads Production.find() directly (bypasses repository), sums approved
quantity for Approved/Partially Approved records, computes adjustedMonthlyTarget
from assignmentsInPeriod, achievementPercent = decDivStr(approvedQtyTotal,
adjustedMonthlyTargetStr, 10) * 100, baseEarning = salary * min(achievement/100, 1).
Does NOT subtract unpaid leave days from target or salary.

================================================================================
3. INTEGRATION DEPENDENCY MATRIX
================================================================================

The following matrix documents the intended integration chain. "Status" reflects
current implementation state.

+------------------+--------------------+--------------------+-----------+-------------------------------------------|
| Integration      | Source Module      | Target Module      | Mechanism | Status                                    |
+------------------+--------------------+--------------------+-----------+-------------------------------------------|
| WorkingCalendar  | WorkingCalendar    | EmployeeAssignment | assignment.workingCalendarId → calendar._id | IMPLEMENTED |
| → Assignment     |                    |                    |           |                                           |
| Target           |                    |                    |           |                                           |
+------------------+--------------------+--------------------+-----------+-------------------------------------------|
| CalendarHoliday  | CalendarHoliday    | WorkingCalendar    | holiday.workingCalendarId → calendar._id | IMPLEMENTED |
| → WorkingCalendar|                    |                    |           |                                           |
+------------------+--------------------+--------------------+-----------+-------------------------------------------|
| WorkingCalendar  | WorkingCalendar    | Attendance         | calendar defines workdays/holidays for    | NOT IMPLEMENTED |
| → Attendance     |                    |                    | attendance presence/absence               | (Attendance.js empty) |
+------------------+--------------------+--------------------+-----------+-------------------------------------------|
| Attendance       | Attendance         | Assignment Target  | working days count → adjusted monthly     | NOT IMPLEMENTED |
| → Assignment     |                    |                    | target = daily target × working days      | (Attendance.js empty) |
| Target           |                    |                    |                                           |                                           |
+------------------+--------------------+--------------------+-----------+-------------------------------------------|
| Leave            | Leave              | Payroll Deduction  | approved unpaid leave days → salary       | NOT IMPLEMENTED |
| → Payroll        |                    |                    | deduction                                 | (Leave.js empty, Payroll.js empty) |
+------------------+--------------------+--------------------+-----------+-------------------------------------------|
| Leave            | Leave              | Assignment Target  | unpaid leave days reduce working days     | NOT IMPLEMENTED |
| → Assignment     |                    |                    | count before target calculation           |                                           |
| Target           |                    |                    |                                           |                                           |
+------------------+--------------------+--------------------+-----------+-------------------------------------------|
| Production       | Production         | Payroll Achievement| QC-approved qty → achievement %           | PARTIAL (payroll() method exists, no |
| → Achievement %  |                    |                    | = approvedQty / adjustedTarget × 100      | leave adjustment)                      |
+------------------+--------------------+--------------------+-----------+-------------------------------------------|
| Cross-Module     | Attendance + Leave | Production         | Same-day check: paid leave OR production  | NOT IMPLEMENTED |
| Consistency      |                    |                    | credit, not both                          |                                           |
+------------------+--------------------+--------------------+-----------+-------------------------------------------|

================================================================================
4. INTEGRATION FLOW: WORKINGCALENDAR → PAYROLL
================================================================================

The intended end-to-end flow (none of steps 3-8 are implemented):

Step 1 — WorkingCalendar defines work pattern
  WorkingCalendar.calendarCode, timeZone, workweekRules, dateRules,
  effectiveStartDate/EndDate, status="Active"
  → Referenced by EmployeeAssignment.workingCalendarId

Step 2 — CalendarHoliday marks holidays
  CalendarHoliday.workingCalendarId → WorkingCalendar._id
  CalendarHoliday.date (YYYY-MM-DD), treatment { isWorkingDay, paid,
  excludesProductionTarget }
  → Holiday treatment flags override workweekRules for that date

Step 3 — EmployeeAssignment sets daily target
  EmployeeAssignment.target (Decimal128, daily target per projectService
  validation "Daily target must be a positive decimal string")
  EmployeeAssignment.workingCalendarId links to the calendar
  EmployeeAssignment.effectiveStartDate/EndDate define the assignment period

Step 4 — Attendance records presence/absence (NOT IMPLEMENTED)
  Attendance would record: employeeRecordId, date (YYYY-MM-DD), status
  (Present/Absent/OnLeave/Holiday), workingCalendarId reference
  → Driven by WorkingCalendar workweekRules + CalendarHoliday treatment

Step 5 — Leave records approved time off (NOT IMPLEMENTED)
  Leave would record: employeeRecordId, startDate, endDate, leaveType
  (Paid/Unpaid), status (Pending/Approved/Rejected), approvedByUserId
  → Approved unpaid leave days reduce working days count
  → Approved paid leave days count as working days but no production expected

Step 6 — Adjusted monthly target calculation (NOT IMPLEMENTED)
  adjustedMonthlyTarget = SUM over assignment period of:
    dailyTarget × (working days in month − unpaid leave days)
  Where "working days" = days in WorkingCalendar workweekRules that are not
  CalendarHoliday (unless treatment.isWorkingDay=true)

Step 7 — Production submission (IMPLEMENTED, partial)
  Production.create() validates productionDate === today's business date
  (from WorkingCalendar.timeZone), validates assignment ownership and status,
  calculates achievementPercent and lag against assignment.target (daily, not
  monthly adjusted)

Step 8 — QC approval (IMPLEMENTED, partial)
  approve()/reject()/partialApprove() transition status, set approvedQuantity
  → Approved/Partially Approved records count toward payroll achievement

Step 9 — Payroll calculation (PARTIAL — productionService.payroll() exists)
  Reads Production.find() for Approved/Partially Approved records in period
  Sums approvedQuantityTotal
  Computes adjustedMonthlyTarget from assignmentsInPeriod (SUM of assignment
  targets — but does NOT subtract unpaid leave days)
  achievementPercent = approvedQtyTotal / adjustedMonthlyTarget × 100 (capped
  at 100, Decimal128-safe via decDivStr/decMulStr)
  baseEarning = salary × min(achievementPercent / 100, 1)
  → Does NOT deduct unpaid leave from salary
  → Does NOT read Attendance or Leave records

================================================================================
5. CROSS-MODULE CONSISTENCY RULES (REQUIRED, NOT ENFORCED)
================================================================================

Rule 1 — No double-claiming (paid leave + production credit same day)
  An employee with approved Paid Leave on date D must not have a Production
  record with status Approved/Partially Approved for date D.
  Enforcement: NOT IMPLEMENTED — no cross-check between Leave and Production.

Rule 2 — Unpaid leave reduces target before payroll deduction
  Unpaid leave days reduce the working days count, which reduces
  adjustedMonthlyTarget. The salary deduction for unpaid leave is separate
  from the target reduction.
  Enforcement: NOT IMPLEMENTED — payroll() does not read Leave records.

Rule 3 — Same-day attendance/leave exclusivity
  An employee cannot have both an Attendance record (Present) and a Leave
  record (Approved) for the same date.
  Enforcement: NOT IMPLEMENTED — neither module exists.

Rule 4 — Production only on working days
  Production.submit() already validates productionDate === today's business
  date from WorkingCalendar.timeZone. But it does not check if the date is a
  CalendarHoliday with treatment.excludesProductionTarget=true.
  Enforcement: PARTIAL — date-is-today check exists; holiday exclusion does not.

Rule 5 — Leave date bounds within assignment period
  Leave startDate/endDate must fall within an active EmployeeAssignment
  effectiveStartDate/EndDate for the employee.
  Enforcement: NOT IMPLEMENTED — Leave module does not exist.

================================================================================
6. ARCHITECTURE RISKS
================================================================================

6.1 Circular dependencies (HIGH)
  Risk: Attendance → Payroll → Production → Attendance?
  - Payroll needs Production (approved qty) and Leave (unpaid days) and
    Attendance (working days).
  - Production needs WorkingCalendar (working day validation).
  - Leave needs WorkingCalendar (working day definition for leave day
    equivalents).
  - No circular dependency exists in the current (unimplemented) state, but
    the intended design creates a cycle: Payroll ← Production ← WorkingCalendar
    ← CalendarHoliday, and Payroll ← Leave ← WorkingCalendar.
  - Mitigation: Keep WorkingCalendar/CalendarHoliday as read-only reference
    data (no dependency on Attendance/Leave/Payroll). Attendance/Leave/Payroll
    depend on WorkingCalendar, not vice versa.

6.2 Race conditions: concurrent leave approval + payroll preparation (HIGH)
  Risk: HR approves unpaid leave for date D while payroll is being prepared
  for the same period. If payroll reads Leave records before the approval is
  committed, the unpaid leave deduction is missed. If payroll reads after,
  the deduction is applied. Inconsistent results depending on timing.
  Mitigation: Payroll preparation should take a consistent snapshot
  (MongoDB transaction or read concern "snapshot") of Leave, Attendance, and
  Production records for the period. Or use a payroll "lock" period where
  leave approvals are blocked during payroll calculation.

6.3 Race conditions: concurrent leave approvals for overlapping dates (MEDIUM)
  Risk: Two leave requests for the same employee overlapping on date D are
  both approved. Double-counting of leave days.
  Mitigation: Unique index on { employeeRecordId, startDate, endDate } with
  overlap check, or application-level lock on employee + date range during
  leave approval.

6.4 Timezone handling for date-bound leave and attendance (HIGH)
  Risk: WorkingCalendar.timeZone (IANA, e.g. "Asia/Kolkata") defines business
  dates. Leave.startDate/endDate and Attendance.date are YYYY-MM-DD local
  dates. If the server runs in UTC and converts dates without timezone
  context, a leave starting "2025-01-15" in Kolkata could be stored as
  "2025-01-14" UTC, causing off-by-one errors in attendance/payroll matching.
  Mitigation: All date fields stored as YYYY-MM-DD strings (as in
  CalendarHoliday.date). Convert to local date using calendar.timeZone before
  comparison. Never store date-bound fields as BSON Date without timezone
  context.

6.5 Audit trail integrity across leave → payroll deduction chain (MEDIUM)
  Risk: If leave approval, payroll calculation, and salary deduction are not
  in a single atomic transaction, a failure between steps leaves inconsistent
  state (leave approved but not deducted, or deducted without leave record).
  Mitigation: Wrap leave approval + payroll calculation + deduction in a
  MongoDB transaction (Atlas replica set supports multi-document transactions).
  Audit events (recordAuthEvent) must be emitted within or immediately after
  the transaction with correlationId linking all steps.

6.6 Payroll reads Production directly, bypassing repository (MEDIUM)
  Risk: productionService.payroll() uses Production.find() directly instead of
  repository methods, creating architectural inconsistency and missing
  repository-level guards (index guards, session support).
  Mitigation: Route payroll reads through ProductionRepository methods.

6.7 Empty modules create undefined behavior (HIGH)
  Risk: Attendance.js, Leave.js, Payroll.js are empty. Permissions reference
  modules that don't exist. Any code importing these models will fail at
  runtime.
  Mitigation: Implement all four modules before payroll go-live.

6.8 No payroll lock period (MEDIUM)
  Risk: Production records can be submitted/approved during payroll
  preparation, changing the approved quantity mid-calculation.
  Mitigation: Payroll preparation should freeze the period (mark records as
  "inPayroll" or use a period lock flag) before calculating.

================================================================================
7. INTEGRATION SEQUENCING RECOMMENDATIONS
================================================================================

Phase 1 — Foundation (before any integration)
  1. Implement Attendance.js model with fields: employeeRecordId, date
     (YYYY-MM-DD), status (Present/Absent/OnLeave/Holiday),
     workingCalendarId, source (manual/import), audit fields.
  2. Implement Leave.js model with fields: employeeRecordId, leaveType
     (Paid/Unpaid), startDate, endDate, dayEquivalent (Decimal128),
     status (Pending/Approved/Rejected), approvedByUserId, reason,
     audit fields.
  3. Implement Payroll.js model with fields: employeeRecordId, periodStart,
     periodEnd, adjustedMonthlyTarget, approvedQuantityTotal,
     achievementPercent, baseEarning, unpaidLeaveDeduction, netEarning,
     status (Draft/Calculated/Paid), paidAt, audit fields.
  4. Implement Grievances.js model (permissions already declared).
  5. Add unique indexes: Attendance {employeeRecordId, date},
     Leave {employeeRecordId, startDate, endDate} (overlap-aware),
     Payroll {employeeRecordId, periodStart, periodEnd}.

Phase 2 — WorkingCalendar → Attendance integration
  6. Create attendance service that derives working days from
     WorkingCalendar.workweekRules minus CalendarHoliday dates
     (unless treatment.isWorkingDay=true).
  7. Create attendance controller/routes (attendance:manage for HR,
     attendance:read:self for Employee).
  8. Attendance records presence/absence per working day.

Phase 3 — Leave → Assignment Target integration
  9. Create leave service/routes (leave:manage for HR,
     leave:request/read:self for Employee).
  10. Leave approval adjusts working days count: unpaid leave days reduce
      working days; paid leave days count as working days but exclude
      production expectation.
  11. Cross-check Rule 1: no production credit on paid leave dates.
  12. Cross-check Rule 3: no overlapping attendance+leave same date.

Phase 4 — Attendance/Leave → Payroll integration
  13. Reimplement payroll() to read through repository (not Production.find()
      directly).
  14. Payroll calculation: adjustedMonthlyTarget = SUM(dailyTarget ×
      workingDaysInMonth) − (unpaidLeaveDays × dailyTarget).
  15. Payroll deduction: netEarning = baseEarning −
      (unpaidLeaveDays × dailySalaryRate).
  16. Payroll reads Leave and Attendance records for the period with
      consistent snapshot (transaction or read concern).

Phase 5 — Production → Payroll achievement (implemented, needs leave
  adjustment)
  17. Production.submit() already validates working day. Add holiday
      exclusion check (CalendarHoliday.treatment.excludesProductionTarget).
  18. Payroll achievement % uses QC-approved quantity / adjustedMonthlyTarget
      (leave-adjusted).

Phase 6 — Concurrency & audit
  19. Wrap leave approval + payroll calculation + deduction in MongoDB
      transaction.
  20. Emit audit events with correlationId across the chain.
  21. Add payroll period lock to prevent concurrent production submission
      during calculation.

================================================================================
8. CONSOLIDATED RISK REGISTER (PHASE F)
================================================================================

| ID | Risk | Severity | Status |
|----|------|----------|--------|
| F1 | Attendance.js empty — module not implemented | HIGH | Open |
| F2 | Leave.js empty — module not implemented | HIGH | Open |
| F3 | Payroll.js empty — module not implemented | HIGH | Open |
| F4 | Grievances.js absent — module not implemented | HIGH | Open |
| F5 | Circular dependency risk in Attendance←Payroll←Production←WorkingCalendar | HIGH | Open (design only) |
| F6 | Race condition: concurrent leave approval + payroll preparation | HIGH | Open |
| F7 | Race condition: overlapping leave approvals | MEDIUM | Open |
| F8 | Timezone handling for YYYY-MM-DD dates vs calendar.timeZone | HIGH | Open |
| F9 | Audit trail integrity across leave→payroll chain | MEDIUM | Open |
| F10 | payroll() bypasses repository (Production.find() directly) | MEDIUM | Open |
| F11 | No payroll period lock during calculation | MEDIUM | Open |
| F12 | No cross-module consistency enforcement (double-claiming rule) | HIGH | Open |

================================================================================
9. RECOMMENDATIONS
================================================================================

P0 (before payroll go-live):
  1. Implement Attendance.js, Leave.js, Payroll.js, Grievances.js models.
  2. Add unique indexes for Attendance {employeeRecordId, date} and Leave
     overlap prevention.
  3. Fix payroll() to read through repository, not Production.find() directly.
  4. Implement leave→payroll deduction: unpaid leave days reduce adjusted
     monthly target and salary.
  5. Implement cross-module consistency: no paid leave + production credit
     same day.

P1:
  6. Implement attendance/leave services, controllers, routes.
  7. Add MongoDB transaction for leave approval + payroll calculation chain.
  8. Add payroll period lock to prevent concurrent production changes.
  9. Handle timezone conversion using calendar.timeZone for all date-bound
     operations.
  10. Add holiday exclusion check in Production.submit().

P2:
  11. Implement Grievances module.
  12. Add audit correlationId across leave→payroll chain.
  13. Align with CRM integration blueprint: shared Party identity, event bus
      publishing for payroll/attendance events.

================================================================================
END OF PHASE F REPORT
================================================================================