VIDYAA TECH — PHASE H: H6 DIRECTOR DEMONSTRATION PREPARATION
Prepared by: VT - Systems (systems-architect)
Scope: Demonstration guide for working local EMS via VS Code
Constraint honored: No commits or pushes. No production database modifications.
       Synthetic demonstration accounts and data only.
Repo: C:/Users/admin/Documents/Employee Dashboard, branch ems-cloudflare-deployment

================================================================================
1. OVERVIEW
================================================================================

This guide prepares the local EMS for a Director demonstration of the 12-step
workflow:

  1. Employee login
  2. Attendance check-in/check-out
  3. Leave application
  4. HR leave approval
  5. Production submission
  6. QC approval or partial approval
  7. Payroll generation
  8. HR payroll approval
  9. Payslip generation and employee download
  10. Employee grievance submission
  11. HR grievance resolution
  12. Management reporting

IMPLEMENTATION STATUS (verified by reading source code):

Implemented backend endpoints:
- Auth: login, logout, me, password, reset, invitations
- Production: my-assignments, my-records, create, read, update, submit, resubmit,
  approve, reject, partial-approve, queue, history, payroll, payroll/prepare,
  payroll/:id/approve
- Employee: list, me, getById, create, update, documents, account-suspension,
  onboarding-decision
- Project: full CRUD for projects, subprojects, assignments
- HR: dashboard, employee-summary

NOT implemented (models empty, no service/controller/route):
- Attendance module (Attendance.js: 0 lines)
- Leave module (Leave.js: 0 lines)
- Payroll model (Payroll.js: 0 lines) — but payroll service methods exist
- Grievances module (no model file)

Frontend: Uses localStorage seed data for employees, projects, leaves, grievances,
  onboarding links, system settings, audit logs. Backend API calls are made for
  production and some employee data, but many modules are localStorage-only.

Therefore Steps 2, 3, 4, 10, 11 require frontend-only simulation (localStorage)
or manual backend data entry via MongoDB shell. Steps 1, 5, 6, 7, 8, 9, 12 can
use real backend API calls where endpoints exist.

================================================================================
2. SYNTHETIC DEMONSTRATION ACCOUNTS
================================================================================

All accounts are synthetic. Do not use real credentials.

| # | Role | Email | Password | Employee ID | Purpose |
|---|------|-------|----------|-------------|---------|
| 1 | Employee | emp.demo@vidyaatech.test | DemoEmp2026! | EMP-DEMO-01 | Steps 1, 2, 3, 5, 9, 10 |
| 2 | QC Reviewer | qc.demo@vidyaatech.test | DemoQC2026! | EMP-DEMO-02 | Steps 6 |
| 3 | HR Manager | hr.demo@vidyaatech.test | DemoHR2026! | EMP-DEMO-03 | Steps 4, 8, 11, 12 |
| 4 | Admin | admin.demo@vidyaatech.test | DemoAdmin2026! | EMP-DEMO-04 | Step 12 (oversight) |

Password policy: min 15 chars, max 72 UTF-8 bytes (all above comply).

MongoDB Atlas connection (from .env — DO NOT expose in demo):
  MONGODB_URI=mongodb+srv://siddhant:***@cluster0.qqpe50g.mongodb.net/?appName=Cluster0

Database name: ems
Collections: users, employees, sessions, employeeassignments, projects, subprojects,
             productions, productionrevisions, workingcalendars, calendarholidays

================================================================================
3. PRE-DEMONSTRATION SETUP (VS CODE)
================================================================================

Step 0 — Open the repo in VS Code:
  code "C:/Users/admin/Documents/Employee Dashboard"

Step 0a — Verify branch:
  git branch --show-current   # should output: ems-cloudflare-deployment

Step 0b — Install dependencies (if not already):
  npm install                 # frontend
  cd server && npm install    # backend

Step 0c — Start backend (Express 5 on port 5000):
  cd server && npm run dev    # or: node server/app.js

Step 0d — Start frontend (Vite on port 5173):
  cd "C:/Users/admin/Documents/Employee Dashboard" && npm run dev

Step 0e — Verify both are running:
  - Backend: http://localhost:5000/ → "Employee Dashboard API Running..."
  - Frontend: http://localhost:5173/ → Login page

Step 0f — Create synthetic accounts in MongoDB (via mongosh or MongoDB Compass):
  Use the ems database. Insert into users and employees collections for the 4
  demo accounts above. Password hashes must be bcryptjs work factor 12.

================================================================================
4. 12-STEP DEMONSTRATION WALKTHROUGH
================================================================================

--------------------------------------------------------------------------------
STEP 1 — Employee login
--------------------------------------------------------------------------------
Actor: Employee (emp.demo@vidyaatech.test)

Frontend action:
  1. Open http://localhost:5173/
  2. Enter email: emp.demo@vidyaatech.test
  3. Enter password: DemoEmp2026!
  4. Click "Sign in securely"

Backend API (real):
  POST /api/v1/auth/login
  Body: { email, password }
  Sets ems_session HTTP-only cookie (SameSite=lax, secure in non-dev, 8h TTL)

Expected outcome:
  - 200 response: { success: true, user: { id, name, email, role, employeeId } }
  - Frontend redirects to dashboard
  - Cookie ems_session set in browser

Verification evidence:
  - Browser DevTools → Application → Cookies → ems_session present
  - Network tab → POST /api/v1/auth/login → 200
  - Frontend shows dashboard with employee name

Failure mode:
  - 401: { success: false, code: "INVALID_CREDENTIALS" }
  - 503: Production rate limiter not wired (Cloudflare Workers binding missing)

--------------------------------------------------------------------------------
STEP 2 — Attendance check-in/check-out
--------------------------------------------------------------------------------
Actor: Employee

STATUS: NOT IMPLEMENTED in backend. Attendance.js is empty (0 lines).
        No attendance service, controller, or route exists.

Frontend-only simulation:
  1. Navigate to Attendance module in dashboard
  2. Click "Check In" → localStorage stores attendance record
  3. Work through the day
  4. Click "Check Out" → localStorage updates checkout time

Expected outcome (simulated):
  - localStorage key "vidyaatech-attendance" updated
  - Check-in timestamp and check-out timestamp recorded
  - Attendance status shown as "Present" for the day

Verification evidence:
  - Browser DevTools → Application → Local Storage → vidyaatech-attendance
  - UI shows check-in/check-out times

Gap to note for Director:
  - Backend has no attendance API. Data persists only in browser localStorage.
  - No cross-module integration with payroll (working days not calculated).

--------------------------------------------------------------------------------
STEP 3 — Leave application
--------------------------------------------------------------------------------
Actor: Employee

STATUS: NOT IMPLEMENTED in backend. Leave.js is empty (0 lines).
        No leave service, controller, or route exists.
        Permission "leave:request:self" declared but unenforced.

Frontend-only simulation:
  1. Navigate to Leave module
  2. Select leave type: "Unpaid Leave" or "Paid Leave"
  3. Enter start date and end date (YYYY-MM-DD)
  4. Enter reason
  5. Click "Apply for Leave"

Expected outcome (simulated):
  - localStorage key "vidyaatech-leaves" updated with new leave request
  - Status: "Pending"
  - Leave appears in employee's leave list

Verification evidence:
  - Browser DevTools → Application → Local Storage → vidyaatech-leaves
  - UI shows leave request with "Pending" status

Gap to note for Director:
  - Backend has no leave API. No HR approval workflow.
  - No integration with payroll deduction calculation.

--------------------------------------------------------------------------------
STEP 4 — HR leave approval
--------------------------------------------------------------------------------
Actor: HR Manager (hr.demo@vidyaatech.test)

STATUS: NOT IMPLEMENTED in backend.
        Permission "leave:manage" declared but unenforced.

Frontend-only simulation:
  1. Log in as HR Manager
  2. Navigate to Leave approvals
  3. Select the pending leave request from Step 3
  4. Click "Approve"

Expected outcome (simulated):
  - localStorage leave record status changes to "Approved"
  - HR manager name recorded as approver

Verification evidence:
  - Browser DevTools → Application → Local Storage → vidyaatech-leaves
  - UI shows status "Approved"

Gap to note for Director:
  - No backend enforcement. No audit trail of approval.
  - No integration with payroll (unpaid leave days not deducted).

--------------------------------------------------------------------------------
STEP 5 — Production submission
--------------------------------------------------------------------------------
Actor: Employee

STATUS: IMPLEMENTED in backend.

Frontend action:
  1. Navigate to Production module
  2. View "My Assignments" → GET /api/v1/production/my-assignments
  3. Select an active assignment
  4. Enter production quantity (decimal string, e.g. "80")
  5. Enter optional remarks
  6. Click "Submit Production"

Backend API (real):
  POST /api/v1/production/
  Body: { assignmentId, productionDate, quantity, remarks }
  Validates: date = today's business date, assignment ownership, project/subProject Active
  Creates Production record with status "Draft", version 1

  Then:
  POST /api/v1/production/:id/submit
  Transitions Draft → Submitted, creates ProductionRevision

Expected outcome:
  - 201 response: { success: true, data: { productionId: "PRD-XXXXX", status: "Draft", ... } }
  - 200 response on submit: { success: true, data: { status: "Submitted", ... } }

Verification evidence:
  - Network tab → POST /api/v1/production/ → 201
  - Network tab → POST /api/v1/production/:id/submit → 200
  - Production record visible in "My Records"

--------------------------------------------------------------------------------
STEP 6 — QC approval or partial approval
--------------------------------------------------------------------------------
Actor: QC Reviewer (qc.demo@vidyaatech.test)

STATUS: IMPLEMENTED in backend.

QC action:
  1. Log in as QC Reviewer
  2. Navigate to QC Queue → GET /api/v1/production/queue
  3. Select the submitted production record from Step 5
  4. Choose: Approve (full) or Partial Approve (reduced quantity)

Backend API (real):
  POST /api/v1/production/:id/approve
  Body: { approvedQuantity: "80" }
  Validates: record status is Submitted/Resubmission Required, assignment scoping,
  Decimal128-safe comparison (approvedQty <= submittedQty)
  Transitions → Approved, creates ProductionRevision, audit event

  OR:
  POST /api/v1/production/:id/partial-approve
  Body: { approvedQuantity: "60", reason: "Quality issues on 10 units" }
  Validates: 0 < approvedQty < submittedQty, reason required
  Transitions → Partially Approved

Expected outcome:
  - 200 response: { success: true, data: { status: "Approved", approvedQuantity: "80" } }
  - OR: { success: true, data: { status: "Partially Approved", approvedQuantity: "60" } }

Verification evidence:
  - Network tab → POST /api/v1/production/:id/approve → 200
  - Production record status updated
  - ProductionRevision record created

RBAC check (negative test):
  - Non-QC role (Employee) calling POST /api/v1/production/:id/approve → 403 FORBIDDEN

--------------------------------------------------------------------------------
STEP 7 — Payroll generation
--------------------------------------------------------------------------------
Actor: HR Manager (hr.demo@vidyaatech.test)

STATUS: PARTIALLY IMPLEMENTED. payrollPrepare endpoint exists but Payroll.js model
        is empty (0 lines). Payroll calculation reads Production directly.

HR action:
  1. Log in as HR Manager
  2. Navigate to Payroll module
  3. Select employee and month period (e.g., 2025-01-01 to 2025-01-31)
  4. Click "Generate Payroll"

Backend API (real):
  POST /api/v1/production/payroll/prepare
  Body: { employeeRecordId, monthStart, monthEnd }
  Validates: HR role with payroll:prepare permission (QC/PM blocked)
  Calls service.payroll() → calculates achievement %, base earning, unpaid leave deduction
  Creates Payroll record with status "Prepared"
  Audit event: PAYROLL_PREPARED

Expected outcome:
  - 201 response: { success: true, data: { status: "Prepared", netBaseEarning, ... } }
  - OR: 409 PAYROLL_REVIEW_REQUIRED if zero target or other flags

Verification evidence:
  - Network tab → POST /api/v1/production/payroll/prepare → 201
  - Payroll record shows adjustedMonthlyTarget, approvedQuantityTotal, achievementPercent

Gap to note:
  - Payroll.js model is empty — Payroll.create() may fail at runtime
  - Leave deduction not integrated (Leave.js empty)
  - Attendance working days not integrated (Attendance.js empty)

--------------------------------------------------------------------------------
STEP 8 — HR payroll approval
--------------------------------------------------------------------------------
Actor: HR Manager

STATUS: IMPLEMENTED endpoint, depends on Payroll model (empty).

HR action:
  1. Navigate to Payroll approvals
  2. Select the prepared payroll record from Step 7
  3. Click "Approve Payroll"

Backend API (real):
  POST /api/v1/production/payroll/:id/approve
  Validates: payroll:prepare permission, status = "Prepared", not flagged for review
  Transitions → Approved, sets approvedBy, approvedAt
  Audit event: PAYROLL_APPROVED

Expected outcome:
  - 200 response: { success: true, data: { status: "Approved", ... } }
  - OR: 409 if flagged for review or invalid transition

Verification evidence:
  - Network tab → POST /api/v1/production/payroll/:id/approve → 200

--------------------------------------------------------------------------------
STEP 9 — Payslip generation and employee download
--------------------------------------------------------------------------------
Actor: Employee

STATUS: NOT IMPLEMENTED. No payslip generation endpoint or document download
        for payroll. Document download exists only for employee documents
        (GET /api/v1/employees/:id/documents/:documentId/download).

Employee action (simulated):
  1. Log in as Employee
  2. Navigate to Payslips
  3. View approved payroll record for the month
  4. Click "Download Payslip" → simulated PDF generation

Expected outcome (simulated):
  - Payslip shows: gross base earning, achievement %, unpaid leave deduction, net earning
  - Download action simulated (no actual PDF generation)

Verification evidence:
  - UI shows payslip details
  - Download button click logged (simulated)

Gap to note:
  - No payslip PDF generation endpoint
  - No document download for payroll records

--------------------------------------------------------------------------------
STEP 10 — Employee grievance submission
--------------------------------------------------------------------------------
Actor: Employee

STATUS: NOT IMPLEMENTED. No Grievances model file exists.
        Permission "grievances:create:self" declared but unenforced.

Frontend-only simulation:
  1. Navigate to Grievances module
  2. Enter grievance title and description
  3. Click "Submit Grievance"

Expected outcome (simulated):
  - localStorage key "vidyaatech-grievances" updated
  - Status: "Open"
  - Grievance appears in employee's list

Verification evidence:
  - Browser DevTools → Application → Local Storage → vidyaatech-grievances

Gap to note:
  - No backend API. No HR notification. No audit trail.

--------------------------------------------------------------------------------
STEP 11 — HR grievance resolution
--------------------------------------------------------------------------------
Actor: HR Manager

STATUS: NOT IMPLEMENTED.
        Permission "grievances:manage" declared but unenforced.

Frontend-only simulation:
  1. Log in as HR Manager
  2. Navigate to Grievances
  3. Select the open grievance from Step 10
  4. Enter resolution and click "Resolve"

Expected outcome (simulated):
  - localStorage grievance record status changes to "Resolved"
  - Resolution text and HR manager recorded

Verification evidence:
  - Browser DevTools → Application → Local Storage → vidyaatech-grievances

Gap to note:
  - No backend API. No enforcement. No audit trail.

--------------------------------------------------------------------------------
STEP 12 — Management reporting
--------------------------------------------------------------------------------
Actor: Admin or HR Manager

STATUS: PARTIALLY IMPLEMENTED. HR dashboard and reports exist.

Admin/HR action:
  1. Navigate to Reports / Dashboard
  2. View: GET /api/v1/hr/dashboard (employees:read)
  3. View: GET /api/v1/hr/reports/employee-summary (reports:hr)
  4. View production history: GET /api/v1/production/history (scoped by role)

Backend API (real):
  GET /api/v1/hr/dashboard → employee counts by status, pending review
  GET /api/v1/hr/reports/employee-summary → HR report
  GET /api/v1/production/history → scoped revision history

Expected outcome:
  - Dashboard shows employee counts by employment status
  - Reports show summary data
  - Production history shows scoped revisions (Employee: own only; QC/PM: assigned scope)

Verification evidence:
  - Network tab → GET /api/v1/hr/dashboard → 200
  - UI displays dashboard data

================================================================================
5. EXPECTED OUTCOMES SUMMARY BY STEP
================================================================================

| Step | Backend API | Frontend | Expected Outcome | Verification |
|------|-------------|----------|------------------|--------------|
| 1. Login | POST /api/v1/auth/login | Real | 200, ems_session cookie | Network + Cookies |
| 2. Attendance | NONE (not implemented) | localStorage sim | Check-in/out recorded | LocalStorage |
| 3. Leave application | NONE (not implemented) | localStorage sim | Leave request "Pending" | LocalStorage |
| 4. HR leave approval | NONE (not implemented) | localStorage sim | Leave "Approved" | LocalStorage |
| 5. Production submit | POST /api/v1/production/ + /submit | Real | Record "Submitted" | Network |
| 6. QC approve | POST /api/v1/production/:id/approve | Real | Record "Approved" | Network |
| 7. Payroll generate | POST /api/v1/production/payroll/prepare | Real | Payroll "Prepared" | Network |
| 8. HR payroll approve | POST /api/v1/production/payroll/:id/approve | Real | Payroll "Approved" | Network |
| 9. Payslip download | NONE (not implemented) | Simulated PDF | Payslip displayed/download | UI only |
| 10. Grievance submit | NONE (not implemented) | localStorage sim | Grievance "Open" | LocalStorage |
| 11. Grievance resolve | NONE (not implemented) | localStorage sim | Grievance "Resolved" | LocalStorage |
| 12. Management reporting | GET /api/v1/hr/dashboard, /history | Real | Dashboard data | Network |

Implemented: Steps 1, 5, 6, 7, 8, 12 (6 of 12)
Simulated: Steps 2, 3, 4, 9, 10, 11 (6 of 12)

================================================================================
6. KNOWN GAPS AND DEMONSTRATION NOTES
================================================================================

Gap 1 — Attendance module not implemented (Attendance.js: 0 lines)
  Impact: Step 2 cannot use backend API. Simulate with localStorage.
  Recommendation: Implement Attendance model, service, controller, routes.

Gap 2 — Leave module not implemented (Leave.js: 0 lines)
  Impact: Steps 3, 4 cannot use backend API. Simulate with localStorage.
  Recommendation: Implement Leave model, service, controller, routes.

Gap 3 — Payroll model empty (Payroll.js: 0 lines)
  Impact: Step 7 payrollPrepare() calls Payroll.create() which may fail.
  Recommendation: Implement Payroll model before demo, or mock the response.

Gap 4 — Grievances module absent (no model file)
  Impact: Steps 10, 11 cannot use backend API. Simulate with localStorage.
  Recommendation: Implement Grievances model, service, controller, routes.

Gap 5 — No payslip generation/download endpoint
  Impact: Step 9 cannot generate actual PDF.
  Recommendation: Implement payslip generation or simulate for demo.

Gap 6 — Committed credentials in .env (CRITICAL)
  .env contains real MongoDB Atlas credentials. Do not display .env contents
  during the demo. Use synthetic accounts only.

Gap 7 — Production login rate limiter not wired for Cloudflare
  In production (non-dev), login returns 503 unless Cloudflare Workers binding
  is configured. For local demo (NODE_ENV=development), login works with
  in-memory rate limiter.

Gap 8 — Decimal128 precision partially fixed
  approve()/partialApprove() use Decimal128-safe comparison, but calculations()
  and payroll() still use Number() in some paths. Monitor for precision issues
  with large quantities.

================================================================================
7. VERIFICATION EVIDENCE CHECKLIST
================================================================================

Before the demonstration, verify:

[ ] Backend running on http://localhost:5000/
[ ] Frontend running on http://localhost:5173/
[ ] Login works with synthetic employee account
[ ] ems_session cookie set after login
[ ] Production submission creates record (POST /api/v1/production/)
[ ] Production submit transitions to "Submitted"
[ ] QC queue lists submitted records (GET /api/v1/production/queue)
[ ] QC approval transitions to "Approved" (POST /api/v1/production/:id/approve)
[ ] Payroll prepare creates "Prepared" record (POST /api/v1/production/payroll/prepare)
[ ] Payroll approve transitions to "Approved" (POST /api/v1/production/payroll/:id/approve)
[ ] HR dashboard returns employee counts (GET /api/v1/hr/dashboard)
[ ] Non-QC role blocked from QC endpoints (403 FORBIDDEN)
[ ] 401 response on unauthenticated requests

During demonstration, capture:
[ ] Network tab screenshots for each API call
[ ] Browser console logs (no errors)
[ ] localStorage contents for simulated steps
[ ] MongoDB document counts (productions, productionrevisions, sessions)

================================================================================
END OF DEMONSTRATION GUIDE
================================================================================