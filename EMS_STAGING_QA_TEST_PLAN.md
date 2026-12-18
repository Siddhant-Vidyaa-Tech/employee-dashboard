# EMS Staging QA Test Plan

**Document ID:** EMS_STAGING_QA_TEST_PLAN.md  
**Version:** 1.0  
**Status:** Prepared for VT-QA review (not yet executed)  
**Classification:** Internal — contains no secrets

## 1. Test Environment

- **Environment:** EMS Staging (free tier — Cloudflare Pages + Render + MongoDB Atlas M0)
- **Data:** Synthetic data only — no production data, no real employee PII
- **Access:** Restricted to authorised testers only
- **Timing:** To be executed after staging provisioning is authorised

## 2. Test Roles

| Role | Username Pattern | Permissions |
|------|-----------------|-------------|
| Admin | `admin_staging_01` | Full administrative access |
| HR | `hr_staging_01` | Employee management, leave approval, grievance resolution, payslip access |
| Project Manager | `pm_staging_01` | Project creation, sub-project management, employee assignment |
| Employee | `emp_staging_01` | Own profile, production submission, leave request, payslip view |
| QC Reviewer | `qc_staging_01` | Production queue review, approve/reject/partial-approve |

## 3. Test Workflows

### 3.1 Employee Workflow

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| EMP-01 | Login with valid credentials | Dashboard loads, user role displayed |
| EMP-02 | Login with invalid credentials | Error message, no session created |
| EMP-03 | Submit daily production | Production record created, status "Draft" |
| EMP-04 | Submit duplicate production (same project/date) | Error: duplicate submission |
| EMP-05 | View production history | Own records displayed |
| EMP-06 | Submit leave application | Leave request created, status "Pending" |
| EMP-07 | View own payslip | Own payslip displayed, no other employee data |
| EMP-08 | Attempt to access another employee's record | 403 Forbidden |
| EMP-09 | Attempt to download another employee's payslip | 403 Forbidden |
| EMP-10 | Logout | Session terminated, redirected to login |

### 3.2 QC Reviewer Workflow

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| QC-01 | Login with QC credentials | Dashboard loads, QC role displayed |
| QC-02 | View pending production queue | All pending submissions listed |
| QC-03 | Approve production | Status changes to "Approved", reviewer recorded |
| QC-04 | Reject production | Status changes to "Rejected", reason recorded |
| QC-05 | Partially approve production | Status changes to "Partially Approved", approved quantity recorded |
| QC-06 | View audit history | All actions with reviewer identity and timestamps |
| QC-07 | Attempt to access payroll data | 403 Forbidden (QC not authorised for payroll) |

### 3.3 Project Manager Workflow

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| PM-01 | Login with PM credentials | Dashboard loads, PM role displayed |
| PM-02 | Create project | Project created, PM assigned as owner |
| PM-03 | Create sub-project | Sub-project created under project |
| PM-04 | Set project target | Target saved, effective-dated |
| PM-05 | Assign employee to project | Assignment created, employee notified |
| PM-06 | View project progress | Aggregated production data displayed |
| QC-07 | Attempt to access another PM's project | 403 Forbidden (scoped access) |

### 3.4 HR Workflow

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| HR-01 | Login with HR credentials | Dashboard loads, HR role displayed |
| HR-02 | Review employee registration | Registration details displayed |
| HR-03 | Approve employee registration | Employee status changed to "Active" |
| HR-04 | Reject employee registration | Employee status changed to "Rejected", reason recorded |
| HR-05 | Review employee documents | Document metadata displayed, no public URL |
| HR-06 | Verify document | Document status changed to "Verified" |
| HR-07 | Approve leave request | Leave status changed to "Approved" |
| HR-08 | Reject leave request | Leave status changed to "Rejected", reason recorded |
| HR-09 | View grievances | All grievances listed |
| HR-10 | Resolve grievance | Grievance status changed to "Resolved", resolution recorded |
| HR-11 | Generate payslip | Payslip created for selected employee |
| HR-12 | View payroll report | Payroll data displayed for authorised employees |
| HR-13 | Attempt to access another employee's payslip without permission | 403 Forbidden |

### 3.5 Admin Workflow

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| ADM-01 | Login with Admin credentials | Dashboard loads, Admin role displayed |
| ADM-02 | View project revenue | Revenue data displayed |
| ADM-03 | View daily/monthly earnings | Earnings data displayed |
| ADM-04 | View employee earnings | Employee-level earnings displayed |
| ADM-05 | Access payroll report | Payroll data displayed (Admin has `*` permission) |
| ADM-06 | Configure project unit cost | Unit cost saved, effective-dated |
| ADM-07 | View project performance | Project-level performance metrics displayed |
| ADM-08 | Attempt to access another employee's payslip | 403 Forbidden (Admin must own or have `payslips:manage`) |

### 3.6 Cross-Role Security Tests

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| SEC-01 | Employee attempts to access another employee's record via direct API | 403 Forbidden |
| SEC-02 | Employee attempts to download another employee's payslip via direct API | 403 Forbidden |
| SEC-03 | QC attempts to access payroll data | 403 Forbidden |
| SEC-04 | Project Manager attempts to access another PM's project | 403 Forbidden |
| SEC-05 | Direct API call with manipulated record identifier | 400/404/403 |
| SEC-06 | Session cookie tampering | 401 Unauthorized |
| SEC-07 | Rate limiting: repeated failed login attempts | 429 Too Many Requests after threshold |
| SEC-08 | Password reset with valid token | Password reset succeeds |
| SEC-09 | Password reset with expired token | Error: token expired |
| SEC-010 | Password reset with reused token | Error: token already used |

### 3.7 Payroll Reconciliation Tests

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| PAY-01 | Production below target | Achievement % < 100%, base earning reduced proportionally |
| PAY-02 | Production exactly at target | Achievement % = 100%, base earning = full amount |
| PAY-03 | Production above target | Achievement % > 100%, capped at 100% |
| PAY-04 | Zero adjusted target | Flagged for review, no base earning calculated |
| PAY-05 | Partial QC approval | Only approved quantity contributes to achievement |
| PAY-06 | Rejected production | Excluded from achievement calculation |
| PAY-07 | Pending production | Excluded from achievement calculation |
| PAY-08 | Employee on leave | Target adjusted based on leave days |
| PAY-09 | Multi-day leave | Day equivalent calculated correctly |
| PAY-010 | Multiple projects | Production aggregated across all assigned projects |
| PAY-011 | Different unit costs | Revenue calculated using correct unit cost per sub-project |
| PAY-012 | Mid-month joining | Target prorated for partial month |
| PAY-013 | Mid-month exit | Target prorated for partial month |
| PAY-014 | Target change mid-month | Historical payroll not affected, new target applies going forward |
| PAY-015 | Rounding and decimal precision | Decimal128 arithmetic, no floating-point errors |
| PAY-016 | Payroll reconciliation | Payroll records match QC-approved production records |

### 3.8 Accessibility Tests (WCAG 2.1 AA)

| Test ID | Scenario | Expected Result |
|---------|----------|-----------------|
| ACC-01 | Keyboard navigation | All interactive elements reachable via keyboard |
| ACC-02 | Visible focus indicator | Focus visible on all interactive elements |
| ACC-03 | Form labels | All form fields have associated labels |
| ACC-04 | Error messages | Error messages are descriptive and associated with fields |
| ACC-05 | Screen reader support | ARIA attributes present on dynamic content |
| ACC-06 | Colour contrast | Text meets WCAG AA contrast ratios |

## 4. Payroll Reconciliation Verification

Payroll must reconcile across all layers:

```
Production Records (QC-approved only)
    ↓
Payroll Calculation (achievement % × base earning, capped at 100%)
    ↓
Payroll Records (prepared, approved, finalised)
    ↓
Reports (employee earnings, project revenue)
    ↓
Payslips (individual employee pay statements)
```

Each layer must produce identical figures for the same employee and period.

## 5. Test Execution Order

1. Authentication tests (all roles)
2. Employee workflow tests
3. QC workflow tests
4. Project Manager workflow tests
5. HR workflow tests
6. Admin workflow tests
7. Cross-role security tests
8. Payroll reconciliation tests
9. Accessibility tests
10. Performance tests

## 6. Exit Criteria

- All PASS tests must pass
- All PARTIAL items must have documented workaround or acceptance
- All NOT VERIFIED items must be documented with reason
- No critical defects unresolved
- Payroll reconciliation must match across all layers
- No security vulnerabilities identified

---

*Do not execute tests against production. Staging environment only.*
