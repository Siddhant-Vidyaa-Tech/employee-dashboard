# PHASE F — VT-QA ACCEPTANCE CRITERIA PREPARATION

**Prepared by:** VT-QA (@qa-and-security-engineer)
**Repository:** C:/Users/admin/Documents/Employee Dashboard
**Branch:** ems-cloudflare-deployment
**Commit:** cc71a0c
**Status:** PRE-EXECUTION — Read-only preparation only. No test implementation yet. No commits or pushes.
**Regression baseline:** 294-pass server suite (verified Phase E) must remain green.

---

## 0. SHARED FRAMEWORK

### 0.1 Test execution command (all modules)
```bash
cd "C:/Users/admin/Documents/Employee Dashboard/server"
STAGE3A_RUN_LOCAL_DB_TESTS=true STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED=true TEST_MONGODB_URI="mongodb://stage3a-writer:***@localhost:27017/ems_stage3a_test?authSource=ems_stage3a_test" node --test tests/**/*.test.js
```

Expected: 294 pass, 0 fail, 0 skip, exit code 0.

### 0.2 Role-based access matrix — baseline permissions (server/config/permissions.js)

| Permission | Admin | HR | Project Manager | QC | Employee |
|------------|-------|----|-----------------|----|----------|
| `*` (wildcard) | ✅ | ❌ | ❌ | ❌ | ❌ |
| `attendance:manage` | ✅ | ✅ | ❌ | ❌ | ❌ |
| `attendance:read:self` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `leave:manage` | ✅ | ✅ | ❌ | ❌ | ❌ |
| `leave:request:self` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `leave:read:self` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `payroll:prepare` | ✅ | ✅ | ❌ | ❌ | ❌ |
| `payroll:read` | ✅ | ✅ | ❌ | ❌ | ❌ |
| `payroll:read:self` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `payslips:manage` | ✅ | ✅ | ❌ | ❌ | ❌ |
| `payslips:read:self` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `grievances:manage` | ✅ | ✅ | ❌ | ❌ | ❌ |
| `grievances:create:self` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `grievances:read:self` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `reports:hr` | ✅ | ✅ | ❌ | ❌ | ❌ |
| `reports:projects:scoped` | ✅ | ❌ | ✅ | ❌ | ❌ |
| `reports:qc` | ✅ | ❌ | ❌ | ✅ | ❌ |

### 0.3 Security boundaries — salary data exposure prevention

| Data Element | Admin | HR | Project Manager | QC | Employee |
|--------------|-------|----|-----------------|----|----------|
| Own salary | ✅ | ✅ | ✅ | ✅ | ✅ (self only) |
| Cross-employee salary | ✅ | ✅ (`payroll:prepare`) | ❌ | ❌ | ❌ |
| Own payslip | ✅ | ✅ | ✅ | ✅ | ✅ |
| Cross-employee payslip | ✅ | ✅ (`payslips:manage`) | ❌ | ❌ | ❌ |
| Payroll API (`/api/v1/payroll`) | ✅ | ✅ | ❌ | ❌ | ✅ (self only, `employeeRecordId` must match own) |

**Hard rule:** QC and Project Manager MUST receive 403 FORBIDDEN on any payroll or payslip endpoint. Employee `employeeRecordId` path/query parameter MUST match their own record — cross-employee access returns 403.

### 0.4 Regression gate
Before any Phase F module is accepted, the full 294-test suite must pass (verified in Phase E). Phase F tests must be additive — no existing test may be modified, skipped, or weakened.

---

## 1. ATTENDANCE MODULE

### 1.1 Functional acceptance criteria

| # | Criterion |
|---|-----------|
| ATT-1 | Employee can record clock-in/clock-out for current business date only |
| ATT-2 | Attendance record includes timestamp, timezone, and location metadata |
| ATT-3 | Duplicate attendance for same employee/date rejected (409 CONCURRENT_UPDATE) |
| ATT-4 | Attendance status values: Present, Absent, Late, Half-Day, On-Leave |
| ATT-5 | Employee can view own attendance history (paginated, sorted desc) |
| ATT-6 | HR/PM/Admin can view attendance for employees within their scope |
| ATT-7 | QC has no attendance write access (read-only if scoped) |

### 1.2 Role-based access matrix — Attendance

| Action | Admin | HR | PM | QC | Employee |
|--------|-------|----|----|----|----------|
| Record own attendance | ✅ | ✅ | ✅ | ❌ | ✅ |
| View own attendance | ✅ | ✅ | ✅ | ✅ | ✅ |
| View team attendance (scoped) | ✅ | ✅ | ✅ | ❌ | ❌ |
| Manage all attendance | ✅ | ✅ | ❌ | ❌ | ❌ |
| Attendance reports | ✅ | ✅ | ✅ (scoped) | ❌ | ❌ |

### 1.3 Security boundaries — Attendance

- Attendance records contain no salary data — safe for QC/PM scoped read
- Employee cannot modify another employee's attendance (403 FORBIDDEN)
- Employee cannot back-date attendance (400 VALIDATION_ERROR)
- All attendance mutations require authenticated session (401 UNAUTHENTICATED without cookie)

### 1.4 Integration test scenarios

| Scenario | Steps | Expected |
|----------|-------|----------|
| ATT-INT-1 | Employee clock-in → clock-out → view history | 2 records created, history shows both |
| ATT-INT-2 | Employee attempts duplicate clock-in same day | 409 CONCURRENT_UPDATE |
| ATT-INT-3 | HR views scoped employee attendance | Returns only HR-scope employees |
| ATT-INT-4 | QC attempts to write attendance | 403 FORBIDDEN |
| ATT-INT-5 | Unauthenticated request to attendance endpoint | 401 UNAUTHENTICATED |

### 1.5 Test commands

```bash
# New test file: server/tests/attendance/attendance-functional.test.js
cd "C:/Users/admin/Documents/Employee Dashboard/server"
STAGE3A_RUN_LOCAL_DB_TESTS=true STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED=true TEST_MONGODB_URI="mongodb://stage3a-writer:***@localhost:27017/ems_stage3a_test?authSource=ems_stage3a_test" node --test tests/attendance/attendance-functional.test.js
```

Expected: All tests pass, exit code 0.

---

## 2. LEAVE MANAGEMENT MODULE

### 2.1 Functional acceptance criteria

| # | Criterion |
|---|-----------|
| LEAVE-1 | Employee can submit leave request (type, dates, reason) |
| LEAVE-2 | Leave types: Sick, Casual, Earned, Unpaid, Maternity, Paternity |
| LEAVE-3 | Leave request status: Pending, Approved, Rejected, Cancelled |
| LEAVE-4 | HR/PM can approve/reject leave requests within scope |
| LEAVE-5 | Approved leave blocks attendance submission for those dates |
| LEAVE-6 | Leave balance calculation respects accrual rules |
| LEAVE-7 | Rejection reason required for rejected leave |

### 2.2 Role-based access matrix — Leave

| Action | Admin | HR | PM | QC | Employee |
|--------|-------|----|----|----|----------|
| Request own leave | ✅ | ✅ | ✅ | ✅ | ✅ |
| View own leave | ✅ | ✅ | ✅ | ✅ | ✅ |
| Approve/reject leave (scoped) | ✅ | ✅ | ✅ | ❌ | ❌ |
| Manage all leave | ✅ | ✅ | ❌ | ❌ | ❌ |
| Leave balance reports | ✅ | ✅ | ✅ (scoped) | ❌ | ❌ |

### 2.3 Security boundaries — Leave

- Leave requests contain no salary data
- Employee cannot approve own leave (403 FORBIDDEN)
- Employee cannot modify another employee's leave request (403 FORBIDDEN)
- PM can only approve leave for employees in their assigned projects

### 2.4 Integration test scenarios

| Scenario | Steps | Expected |
|----------|-------|----------|
| LEAVE-INT-1 | Employee submits leave → HR approves → status changes | Status: Approved, version incremented |
| LEAVE-INT-2 | Employee submits leave → PM rejects with reason | Status: Rejected, reason stored |
| LEAVE-INT-3 | Employee attempts to approve own leave | 403 FORBIDDEN |
| LEAVE-INT-4 | HR approves leave for out-of-scope employee | 403 FORBIDDEN |
| LEAVE-INT-5 | Submit attendance during approved leave dates | 409 CONFLICT (leave overlaps) |

### 2.5 Test commands

```bash
cd "C:/Users/admin/Documents/Employee Dashboard/server"
STAGE3A_RUN_LOCAL_DB_TESTS=true STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED=true TEST_MONGODB_URI="mongodb://stage3a-writer:***@localhost:27017/ems_stage3a_test?authSource=ems_stage3a_test" node --test tests/leave/leave-functional.test.js
```

Expected: All tests pass, exit code 0.

---

## 3. PAYROLL PERSISTENCE AND APPROVAL MODULE

### 3.1 Functional acceptance criteria

| # | Criterion | Policy Rule |
|---|-----------|-------------|
| PAY-1 | Payroll record persisted per employee per month | One record per employeeRecordId + month |
| PAY-2 | Achievement % = approved production / adjusted monthly target × 100 | Uncapped (can exceed 100%) |
| PAY-3 | Base earning = salary × min(achievement %, 100%) | Capped at 100% |
| PAY-4 | Zero adjusted monthly target → flagForReview = true | achievementPercent = 0, baseEarning = 0 |
| PAY-5 | Pending/Rejected production excluded from calculation | Only Approved + Partially Approved counted |
| PAY-6 | Partial approval counts approvedQuantity only | Not productionQuantity |
| PAY-7 | No lag deduction | lagDeduction = null always |
| PAY-8 | Monetary precision preserved (Decimal128) | Fractional quantities and salaries exact |
| PAY-9 | Payroll approved by HR only | QC/PM cannot approve payroll |
| PAY-10 | Audit trail for payroll calculation and approval | Every calculation/audit logged |

### 3.2 Role-based access matrix — Payroll

| Action | Admin | HR | PM | QC | Employee |
|--------|-------|----|----|----|----------|
| View own payroll | ✅ | ✅ | ✅ | ✅ | ✅ (`payroll:read:self`) |
| View cross-employee payroll | ✅ | ✅ (`payroll:read`) | ❌ | ❌ | ❌ |
| Prepare/calculate payroll | ✅ | ✅ (`payroll:prepare`) | ❌ | ❌ | ❌ |
| Approve payroll | ✅ | ✅ | ❌ | ❌ | ❌ |
| Export payroll data | ✅ | ✅ | ❌ | ❌ | ❌ |

### 3.3 Security boundaries — Salary data exposure prevention

**Critical:** Salary data must NEVER be exposed to QC or Project Manager.

| Endpoint | QC access | PM access | Employee cross-emp |
|----------|-----------|-----------|-------------------|
| GET /api/v1/payroll/:employeeRecordId | 403 FORBIDDEN | 403 FORBIDDEN | 403 FORBIDDEN (unless own) |
| POST /api/v1/payroll/calculate | 403 FORBIDDEN | 403 FORBIDDEN | 403 FORBIDDEN |
| POST /api/v1/payroll/approve | 403 FORBIDDEN | 403 FORBIDDEN | 403 FORBIDDEN |
| GET /api/v1/payslips/:employeeRecordId | 403 FORBIDDEN | 403 FORBIDDEN | 403 FORBIDDEN (unless own) |

**Parameter bypass prevention:** `employeeRecordId` in request body/query MUST be validated against authenticated user's own record for Employee role. Cross-employee access requires `payroll:prepare` (HR only).

### 3.4 Integration test scenarios

| Scenario | Steps | Expected |
|----------|-------|----------|
| PAY-INT-1 | Calculate payroll: 150 approved / 100 target | achievementPercent = 150, baseEarning = salary |
| PAY-INT-2 | Calculate payroll: 80 approved / 100 target | achievementPercent = 80, baseEarning = 80% salary |
| PAY-INT-3 | Zero target | flagForReview = true, achievementPercent = 0 |
| PAY-INT-4 | Partial approval: 60 approvedQty / 100 submitted | approvedQuantityTotal = 60 |
| PAY-INT-5 | Pending production included in records | Excluded from calculation |
| PAY-INT-6 | QC accesses payroll endpoint | 403 FORBIDDEN |
| PAY-INT-7 | PM accesses payroll endpoint | 403 FORBIDDEN |
| PAY-INT-8 | Employee accesses another's payroll | 403 FORBIDDEN |
| PAY-INT-9 | HR calculates payroll for scoped employee | Success |

### 3.5 Test commands

```bash
cd "C:/Users/admin/Documents/Employee Dashboard/server"
STAGE3A_RUN_LOCAL_DB_TESTS=true STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED=true TEST_MONGODB_URI="mongodb://stage3a-writer:***@localhost:27017/ems_stage3a_test?authSource=ems_stage3a_test" node --test tests/payroll/payroll-persistence.test.js tests/payroll/payroll-approval.test.js
```

Expected: All tests pass, exit code 0.

---

## 4. PAYSLIP GENERATION AND DOWNLOADS MODULE

### 4.1 Functional acceptance criteria

| # | Criterion |
|---|-----------|
| PAYSLIP-1 | Payslip generated from approved payroll record |
| PAYSLIP-2 | Payslip includes: employee info, period, earnings, deductions, net pay |
| PAYSLIP-3 | Payslip downloadable as PDF |
| PAYSLIP-4 | Payslip access logged (audit trail) |
| PAYSLIP-5 | Employee can download own payslip only |
| PAYSLIP-6 | HR can download any employee's payslip |
| PAYSLIP-7 | Payslip contains no unredacted cross-employee data |

### 4.2 Role-based access matrix — Payslips

| Action | Admin | HR | PM | QC | Employee |
|--------|-------|----|----|----|----------|
| View own payslip | ✅ | ✅ | ✅ | ✅ | ✅ |
| Download own payslip | ✅ | ✅ | ✅ | ✅ | ✅ |
| View any payslip | ✅ | ✅ (`payslips:manage`) | ❌ | ❌ | ❌ |
| Download any payslip | ✅ | ✅ (`payslips:manage`) | ❌ | ❌ | ❌ |
| Generate payslip | ✅ | ✅ | ❌ | ❌ | ❌ |

### 4.3 Security boundaries — Payslip

- Payslip PDF contains salary data — MUST NOT be served to QC or PM
- Download endpoint validates `employeeRecordId` against session for Employee role
- Payslip generation requires `payslips:manage` (HR) or `payslips:read:self` (Employee own)
- All downloads audited with actor, timestamp, employeeRecordId

### 4.4 Integration test scenarios

| Scenario | Steps | Expected |
|----------|-------|----------|
| PAYSLIP-INT-1 | HR generates payslip for employee | PDF generated, audit logged |
| PAYSLIP-INT-2 | Employee downloads own payslip | PDF returned |
| PAYSLIP-INT-3 | Employee downloads another's payslip | 403 FORBIDDEN |
| PAYSLIP-INT-4 | QC downloads payslip | 403 FORBIDDEN |
| PAYSLIP-INT-5 | PM downloads payslip | 403 FORBIDDEN |
| PAYSLIP-INT-6 | Download without session cookie | 401 UNAUTHENTICATED |

### 4.5 Test commands

```bash
cd "C:/Users/admin/Documents/Employee Dashboard/server"
STAGE3A_RUN_LOCAL_DB_TESTS=true STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED=true TEST_MONGODB_URI="mongodb://stage3a-writer:***@localhost:27017/ems_stage3a_test?authSource=ems_stage3a_test" node --test tests/payroll/payslip-functional.test.js
```

Expected: All tests pass, exit code 0.

---

## 5. EMPLOYEE GRIEVANCES MODULE

### 5.1 Functional acceptance criteria

| # | Criterion |
|---|-----------|
| GRIEV-1 | Employee can submit grievance (title, description, category, date) |
| GRIEV-2 | Grievance status: Submitted, Under Review, Resolved, Rejected |
| GRIEV-3 | Employee can view own grievances (paginated) |
| GRIEV-4 | HR can view and resolve grievances within scope |
| GRIEV-5 | Resolution requires resolution text and outcome |
| GRIEV-6 | Grievance cannot be modified after resolution |

### 5.2 Role-based access matrix — Grievances

| Action | Admin | HR | PM | QC | Employee |
|--------|-------|----|----|----|----------|
| Submit own grievance | ✅ | ✅ | ✅ | ✅ | ✅ |
| View own grievances | ✅ | ✅ | ✅ | ✅ | ✅ |
| View all grievances (scoped) | ✅ | ✅ | ❌ | ❌ | ❌ |
| Resolve grievance | ✅ | ✅ | ❌ | ❌ | ❌ |
| Reject grievance | ✅ | ✅ | ❌ | ❌ | ❌ |

### 5.3 Security boundaries — Grievances

- Grievance content may contain sensitive info — access scoped by role
- Employee cannot modify resolved grievance (409 CONCURRENT_UPDATE)
- Employee cannot view another employee's grievance (403 FORBIDDEN)
- PM has no grievance management access (not in permissions matrix)

### 5.4 Integration test scenarios

| Scenario | Steps | Expected |
|----------|-------|----------|
| GRIEV-INT-1 | Employee submits grievance → HR resolves | Status: Resolved, resolution stored |
| GRIEV-INT-2 | Employee submits grievance → HR rejects with reason | Status: Rejected, reason stored |
| GRIEV-INT-3 | Employee views own grievances | Returns only own records |
| GRIEV-INT-4 | Employee views another's grievance | 403 FORBIDDEN |
| GRIEV-INT-5 | HR resolves already-resolved grievance | 409 CONCURRENT_UPDATE |
| GRIEV-INT-6 | PM attempts to resolve grievance | 403 FORBIDDEN |

### 5.5 Test commands

```bash
cd "C:/Users/admin/Documents/Employee Dashboard/server"
STAGE3A_RUN_LOCAL_DB_TESTS=true STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED=true TEST_MONGODB_URI="mongodb://stage3a-writer:***@localhost:27017/ems_stage3a_test?authSource=ems_stage3a_test" node --test tests/grievances/grievance-functional.test.js
```

Expected: All tests pass, exit code 0.

---

## 6. ADMIN AND MANAGEMENT REPORTING MODULE

### 6.1 Functional acceptance criteria

| # | Criterion |
|---|-----------|
| REPORT-1 | Admin/HR can generate HR reports (headcount, attendance, leave) |
| REPORT-2 | PM can generate project-scoped reports only |
| REPORT-3 | QC can generate QC reports only |
| REPORT-4 | Reports exclude salary data for non-HR roles |
| REPORT-5 | Report export (CSV/PDF) access-controlled |
| REPORT-6 | Report generation audited |

### 6.2 Role-based access matrix — Reporting

| Report Type | Admin | HR | PM | QC | Employee |
|-------------|-------|----|----|----|----------|
| HR reports (headcount, leave) | ✅ | ✅ | ❌ | ❌ | ❌ |
| Project reports (scoped) | ✅ | ❌ | ✅ | ❌ | ❌ |
| QC reports | ✅ | ❌ | ❌ | ✅ | ❌ |
| Salary exposure in reports | ✅ | ✅ | ❌ | ❌ | ❌ |

### 6.3 Security boundaries — Data exposure prevention

**Critical:** Reports must never expose salary data to non-HR roles.

| Report | Contains Salary? | QC | PM | Employee |
|--------|-----------------|----|----|----------|
| Headcount report | No | ❌ | ❌ | ❌ |
| Attendance report | No | ✅ (scoped) | ✅ (scoped) | ✅ (self) |
| Leave report | No | ✅ (scoped) | ✅ (scoped) | ✅ (self) |
| Payroll report | Yes | ❌ 403 | ❌ 403 | ✅ (self only) |
| Project performance report | No | ❌ | ✅ (scoped) | ❌ |

**Data exposure rule:** Any report endpoint accessed by QC or PM that would contain salary data must return 403 FORBIDDEN. Report responses must filter out salary fields based on requesting role.

### 6.4 Integration test scenarios

| Scenario | Steps | Expected |
|----------|-------|----------|
| REPORT-INT-1 | HR generates headcount report | Returns counts, no salary fields |
| REPORT-INT-2 | PM generates project report | Returns project-scoped data only |
| REPORT-INT-3 | QC attempts payroll report | 403 FORBIDDEN |
| REPORT-INT-4 | PM attempts payroll report | 403 FORBIDDEN |
| REPORT-INT-5 | Employee attempts HR report | 403 FORBIDDEN |
| REPORT-INT-6 | Report export without session | 401 UNAUTHENTICATED |

### 6.5 Test commands

```bash
cd "C:/Users/admin/Documents/Employee Dashboard/server"
STAGE3A_RUN_LOCAL_DB_TESTS=true STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED=true TEST_MONGODB_URI="mongodb://stage3a-writer:***@localhost:27017/ems_stage3a_test?authSource=ems_stage3a_test" node --test tests/reports/report-functional.test.js
```

Expected: All tests pass, exit code 0.

---

## 7. REGRESSION CRITERIA

### 7.1 Regression gate

| Criterion | Requirement |
|-----------|-------------|
| Full suite pass count | 294 pass (baseline from Phase E) |
| Full suite fail count | 0 |
| Full suite skip count | 0 (unless E8 not yet unlocked) |
| Exit code | 0 |
| Existing tests modified | 0 |
| Existing tests skipped | 0 |

### 7.2 Regression test command

```bash
cd "C:/Users/admin/Documents/Employee Dashboard/server"
STAGE3A_RUN_LOCAL_DB_TESTS=true STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED=true TEST_MONGODB_URI="mongodb://stage3a-writer:***@localhost:27017/ems_stage3a_test?authSource=ems_stage3a_test" node --test tests/**/*.test.js
```

**Gate rule:** If any of the 294 existing tests fail or are skipped (beyond the 6 E8 integration tests pending account provisioning), Phase F module is NOT accepted.

---

## 8. DELIVERABLE SUMMARY

| Module | Test File (proposed) | Acceptance Criteria Count | Key Security Rule |
|--------|---------------------|---------------------------|-------------------|
| Attendance | `tests/attendance/attendance-functional.test.js` | 7 | Employee cannot modify another's attendance |
| Leave Management | `tests/leave/leave-functional.test.js` | 7 | PM scoped only; employee cannot self-approve |
| Payroll Persistence & Approval | `tests/payroll/payroll-persistence.test.js`, `tests/payroll/payroll-approval.test.js` | 10 | QC/PM 403 on all payroll endpoints |
| Payslip Generation & Downloads | `tests/payroll/payslip-functional.test.js` | 7 | Payslip PDF never served to QC/PM |
| Employee Grievances | `tests/grievances/grievance-functional.test.js` | 6 | Employee cannot view another's grievance |
| Admin & Management Reporting | `tests/reports/report-functional.test.js` | 6 | Salary data excluded from non-HR reports |

**Total Phase F test files:** 6 new test suites  
**Total acceptance criteria:** 43 criteria  
**Regression baseline:** 294 tests must remain green

---

## 9. NEXT STEPS (PENDING PHASE F IMPLEMENTATION)

1. VT-BACKEND implements Phase F modules per these acceptance criteria
2. VT-QA implements test files per the test commands above
3. VT-QA executes full suite: 294 pass + new Phase F tests, 0 fail
4. VT-QA confirms salary data exposure prevention across all modules
5. Phase F accepted only when regression gate and all module criteria pass
