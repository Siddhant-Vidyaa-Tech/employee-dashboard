VIDYAA TECH — PHASE I: I5 DIRECTOR DEMONSTRATION GUIDE (ALL FIVE ROLES)
Prepared by: VT - Systems (systems-architect)
Scope: Final local EMS demonstration covering Admin, HR, Project Manager, QC, Employee
Constraint honored: No commits or pushes. No production database modifications.
       Real local backend + authenticated MongoDB. Synthetic demonstration accounts only.
       Leave operations use /api/v1/leave (NOT /api/v1/grievances) per Director instruction.
Repo: C:/Users/admin/Documents/Employee Dashboard, branch ems-cloudflare-deployment

================================================================================
1. OVERVIEW
================================================================================

This guide prepares the local EMS for a Director demonstration covering all five
roles through a complete end-to-end workflow:

  Role-based flow:
    Employee   → login, attendance check-in/out, leave application, production submission, payslip download, grievance submission
    QC         → login, QC queue review, approve/reject/partial-approve production
    HR         → login, leave approval, payroll generation, payroll approval, grievance resolution, management reporting
    Project Manager → login, project/assignment management, production reading, project reports
    Admin      → login, user/employee management, oversight reporting

KEY DIRECTOR REQUIREMENT: Leave operations MUST use /api/v1/leave (NOT /api/v1/grievances).
  - Leave apply:    POST /api/v1/leave/apply
  - Leave my requests: GET /api/v1/leave/my-requests
  - Leave pending:  GET /api/v1/leave/pending
  - Leave review:   PATCH /api/v1/leave/:id/review
  - Grievance submit: POST /api/v1/grievances/
  - Grievance list:   GET /api/v1/grievances/
  - Grievance resolve: PATCH /api/v1/grievances/:id/resolve

================================================================================
2. SYSTEM STATE VERIFICATION (PRE-DEMO)
================================================================================

All modules are now implemented. Verify before demonstration:

Backend routes (verified in server/app.js):
  /api/auth and /api/v1/auth          → authRoutes
  /api/v1/employees                   → employeeRoutes
  /api/v1/hr                          → hrRoutes
  /api/v1/leave                       → leaveRoutes  ← LEAVE OPERATIONS (per Director)
  /api/v1/payslips                    → payslipRoutes
  /api/v1/attendance                  → attendanceRoutes
  /api/v1/reports                     → reportRoutes
  /api/v1/grievances                  → grievanceRoutes
  /api/v1                             → projectRoutes (projects, subprojects, assignments)
  /api/v1/production and /api/production → productionRoutes

Models implemented (verified in server/models/):
  Attendance.js, Leave.js, Payroll.js, Payslip.js, Grievance.js — all present
  WorkingCalendar.js, CalendarHoliday.js, Employee.js, EmployeeAssignment.js
  User.js, Session.js, Production.js, ProductionRevision.js, Project.js, SubProject.js

No source code modifications are required. All APIs are ready for demonstration.

================================================================================
3. SYNTHETIC DEMONSTRATION ACCOUNTS
================================================================================

All accounts are synthetic. Do not use real credentials. Password policy: min 15
chars, max 72 UTF-8 bytes (all below comply).

| # | Role | Email | Password | Employee ID | Primary Steps |
|---|------|-------|----------|-------------|---------------|
| 1 | Employee | emp.demo@vidyaatech.test | DemoEmp2026!Rule | EMP-DEMO-01 | 1,2,3,5,9,10 |
| 2 | QC Reviewer | qc.demo@vidyaatech.test | DemoQC2026!Rule | EMP-DEMO-02 | 6 |
| 3 | HR Manager | hr.demo@vidyaatech.test | DemoHR2026!Rule | EMP-DEMO-03 | 4,7,8,11,12 |
| 4 | Project Manager | pm.demo@vidyaatech.test | DemoPM2026!Rule | EMP-DEMO-04 | 12 |
| 5 | Admin | admin.demo@vidyaatech.test | DemoAdmin2026!Rule | EMP-DEMO-05 | 12 (oversight) |

Create these in MongoDB ems database (users + employees collections) via mongosh
or MongoDB Compass BEFORE the demo. Password hashes: bcryptjs work factor 12.

MongoDB URI (from .env — DO NOT display during demo):
  MONGODB_URI=mongodb+srv://siddhant:***@cluster0.qqpe50g.mongodb.net/?appName=Cluster0

================================================================================
4. PRE-DEMONSTRATION SETUP (VS CODE)
================================================================================

Step 0 — Open repo in VS Code:
  code "C:/Users/admin/Documents/Employee Dashboard"

Step 0a — Verify branch:
  git branch --show-current   # ems-cloudflare-deployment

Step 0b — Install dependencies:
  npm install                 # frontend (root)
  cd server && npm install    # backend

Step 0c — Start backend (Express 5, port 5000):
  cd server && npm run dev

Step 0d — Start frontend (Vite, port 5173):
  cd "C:/Users/admin/Documents/Employee Dashboard" && npm run dev

Step 0e — Verify both running:
  - Backend: http://localhost:5000/ → "Employee Dashboard API Running..."
  - Frontend: http://localhost:5173/ → Login page

Step 0f — Create synthetic accounts in MongoDB (ems database):
  Insert into users and employees collections for the 5 demo accounts.
  Ensure employee records link to users via userId, with correct roles.

================================================================================
5. ROLE-BASED DEMONSTRATION WALKTHROUGH
================================================================================

Each step shows: Actor, Frontend action, Backend API (real), Expected outcome,
Verification evidence.

--------------------------------------------------------------------------------
PHASE A — EMPLOYEE (emp.demo@vidyaatech.test)
--------------------------------------------------------------------------------

STEP 1 — Employee login
  Frontend: Open http://localhost:5173/, enter email/password, click "Sign in securely"
  API: POST /api/v1/auth/login  { email, password }
  Backend: Sets ems_session HTTP-only cookie (SameSite=lax, secure in non-dev, 8h TTL)
  Expected: 200 { success: true, user: {...} }, redirect to dashboard
  Verify: Cookies → ems_session present; Network → 200 on login

STEP 2 — Attendance check-in/check-out
  Frontend: Attendance module → "Check In" → work → "Check Out"
  API: POST /api/v1/attendance/check-in  → POST /api/v1/attendance/check-out
  Backend: Creates attendance record with status, timestamps
  Expected: 200 on check-in and check-out; attendance status "Present"
  Verify: Network → 200 on both; UI shows check-in/check-out times

STEP 3 — Leave application (USE /api/v1/leave, NOT /api/v1/grievances)
  Frontend: Leave module → "Apply for Leave"
  API: POST /api/v1/leave/apply
  Body: { leaveType: "Unpaid" | "Paid", startDate: "2025-02-10", endDate: "2025-02-10",
          dayFraction: "Full", reason: "Personal appointment" }
  Backend: Validates dates, leave type, reason; creates Leave record status "Pending"
  Expected: 200 { success: true, data: { status: "Pending", dayEquivalent: "1.0" } }
  Verify: Network → 200 on POST /api/v1/leave/apply; UI shows "Pending"

STEP 5 — Production submission
  Frontend: Production module → "My Assignments" → select assignment → enter quantity → "Submit Production"
  API: POST /api/v1/production/  { assignmentId, productionDate, quantity, remarks }
  Then: POST /api/v1/production/:id/submit
  Backend: Validates date = today's business date, assignment ownership, Active project/subProject
  Creates Draft → Submitted, creates ProductionRevision
  Expected: 201 on create, 200 on submit; status "Submitted"
  Verify: Network → 201/200; "My Records" shows submitted record

STEP 9 — Payslip download
  Frontend: Payslips module → select approved payroll → "Download Payslip"
  API: GET /api/v1/payslips/:id/download
  Backend: Returns PDF buffer with Content-Disposition attachment
  Expected: 200 with PDF binary; file downloads
  Verify: Network → 200 with binary payload; download completes

STEP 10 — Employee grievance submission
  Frontend: Grievances module → enter title/description → "Submit Grievance"
  API: POST /api/v1/grievances/  { title, description, ... }
  Backend: Creates Grievance record status "Open"
  Expected: 200 { success: true, data: { status: "Open" } }
  Verify: Network → 200; UI shows grievance "Open"

--------------------------------------------------------------------------------
PHASE B — QC REVIEWER (qc.demo@vidyaatech.test)
--------------------------------------------------------------------------------

STEP 6 — QC approval or partial approval
  Frontend: Log in as QC → QC Queue → select submitted production record
  API: GET /api/v1/production/queue  (lists Submitted/Resubmission Required)
  Then: POST /api/v1/production/:id/approve  { approvedQuantity: "80" }
  OR:   POST /api/v1/production/:id/partial-approve  { approvedQuantity: "60", reason: "..." }
  Backend: Validates assignment scoping, Decimal128-safe comparison, status transition
  Creates ProductionRevision, audit event
  Expected: 200 { status: "Approved", approvedQuantity } or { status: "Partially Approved" }
  Verify: Network → 200; record status updated; revision created

RBAC negative test: Employee calling QC approve → 403 FORBIDDEN

--------------------------------------------------------------------------------
PHASE C — HR MANAGER (hr.demo@vidyaatech.test)
--------------------------------------------------------------------------------

STEP 4 — HR leave approval
  Frontend: Log in as HR → Leave approvals → select pending leave from Step 3
  API: GET /api/v1/leave/pending  → PATCH /api/v1/leave/:id/review  { status: "Approved" }
  Backend: Validates leave:manage permission, status = "Pending", transitions to Approved
  Expected: 200 { status: "Approved", reviewedByUserId, reviewedAt }
  Verify: Network → 200; leave status "Approved"

STEP 7 — Payroll generation
  Frontend: Payroll module → select employee + month period → "Generate Payroll"
  API: POST /api/v1/production/payroll/prepare
  Body: { employeeRecordId, monthStart: "2025-02-01", monthEnd: "2025-02-28" }
  Backend: Validates payroll:prepare permission (QC/PM blocked); calculates achievement %,
  base earning, unpaid leave deduction; creates Payroll status "Prepared"
  Expected: 201 { status: "Prepared", netBaseEarning, achievementPercent }
  Verify: Network → 201; payroll record shows all monetary fields

STEP 8 — HR payroll approval
  Frontend: Payroll approvals → select prepared record → "Approve Payroll"
  API: PATCH /api/v1/production/payroll/:id/approve
  Backend: Validates payroll:prepare, status = "Prepared", not flagged for review
  Transitions → Approved, sets approvedBy/approvedAt
  Expected: 200 { status: "Approved" }
  Verify: Network → 200; payroll status "Approved"

STEP 11 — HR grievance resolution
  Frontend: Grievances → select open grievance from Step 10 → enter resolution → "Resolve"
  API: PATCH /api/v1/grievances/:id/resolve  { status: "Resolved", resolution: "..." }
  Backend: Validates grievances:manage, transitions to Resolved
  Expected: 200 { status: "Resolved" }
  Verify: Network → 200; grievance status "Resolved"

STEP 12 — Management reporting (HR portion)
  Frontend: Reports → Dashboard / Employee Summary
  API: GET /api/v1/hr/dashboard  GET /api/v1/hr/reports/employee-summary
  Backend: Returns employee counts by status, pending review counts
  Expected: 200 with dashboard data
  Verify: Network → 200; UI displays dashboard

--------------------------------------------------------------------------------
PHASE D — PROJECT MANAGER (pm.demo@vidyaatech.test)
--------------------------------------------------------------------------------

STEP 12 — Management reporting (PM portion)
  Frontend: Log in as PM → Projects → view projects, subprojects, assignments
  API: GET /api/v1/projects  GET /api/v1/projects/:id/summary  GET /api/v1/reports/projects
  Backend: Validates projects:read:scoped/manage:scoped permissions
  Expected: 200 with project/assignment data scoped to PM's assignments
  Verify: Network → 200; UI shows PM-scoped project data

RBAC negative test: PM calling payroll prepare → 403 (no payroll:prepare)

--------------------------------------------------------------------------------
PHASE E — ADMIN (admin.demo@vidyaatech.test)
--------------------------------------------------------------------------------

STEP 12 — Management reporting (Admin oversight)
  Frontend: Log in as Admin → Reports → oversight dashboard
  API: GET /api/v1/reports/qc  GET /api/v1/reports/attendance  GET /api/v1/reports/payroll
  Backend: Admin has "*" wildcard permission; sees all reports
  Expected: 200 with all report data
  Verify: Network → 200; UI displays cross-module reports

================================================================================
6. API REFERENCE CARD (ALL ENDPOINTS USED IN DEMO)
================================================================================

Authentication:
  POST   /api/v1/auth/login           → Employee/HR/QC/PM/Admin login
  POST   /api/v1/auth/logout          → Logout
  GET    /api/v1/auth/me              → Current user profile

Employee module:
  GET    /api/v1/employees/me         → Own employee profile
  GET    /api/v1/employees            → List employees (HR/Admin)

Attendance (Step 2):
  POST   /api/v1/attendance/check-in  → Check in
  POST   /api/v1/attendance/check-out → Check out
  GET    /api/v1/attendance/monthly   → Monthly attendance

Leave (Step 3, 4) — USE /api/v1/leave, NOT /api/v1/grievances:
  POST   /api/v1/leave/apply          → Apply for leave (Employee)
  GET    /api/v1/leave/my-requests    → My leave requests (Employee)
  GET    /api/v1/leave/pending        → Pending leave requests (HR)
  PATCH  /api/v1/leave/:id/review     → Approve/reject leave (HR)

Production (Step 5, 6):
  POST   /api/v1/production/          → Create production record (Employee)
  GET    /api/v1/production/my-records → My production records (Employee)
  GET    /api/v1/production/my-assignments → My assignments (Employee)
  POST   /api/v1/production/:id/submit → Submit for QC (Employee)
  GET    /api/v1/production/queue     → QC queue (QC)
  POST   /api/v1/production/:id/approve → QC approve (QC)
  POST   /api/v1/production/:id/reject → QC reject (QC)
  POST   /api/v1/production/:id/partial-approve → QC partial approve (QC)

Payroll (Step 7, 8, 9):
  POST   /api/v1/production/payroll/prepare   → Generate payroll (HR)
  PATCH  /api/v1/production/payroll/:id/approve → Approve payroll (HR)
  GET    /api/v1/payslips/              → List payslips (Employee/HR)
  POST   /api/v1/payslips/generate      → Generate payslip (HR)
  GET    /api/v1/payslips/:id/download  → Download payslip PDF (Employee/HR)

Grievances (Step 10, 11):
  POST   /api/v1/grievances/          → Submit grievance (Employee)
  GET    /api/v1/grievances/          → List grievances (Employee/HR)
  PATCH  /api/v1/grievances/:id/resolve → Resolve grievance (HR)

Reports (Step 12):
  GET    /api/v1/hr/dashboard         → HR dashboard (HR/Admin)
  GET    /api/v1/hr/reports/employee-summary → Employee summary (HR)
  GET    /api/v1/reports/qc           → QC report (QC/Admin)
  GET    /api/v1/reports/attendance   → Attendance report (HR/Admin)
  GET    /api/v1/reports/leave        → Leave report (HR/Admin)
  GET    /api/v1/reports/payroll      → Payroll report (HR/Admin)
  GET    /api/v1/reports/projects     → Project report (PM/Admin)

Projects (Step 12 PM):
  GET    /api/v1/projects             → List projects (PM)
  GET    /api/v1/projects/:id/summary → Project summary (PM)

================================================================================
7. RBAC MATRIX FOR DEMONSTRATION
================================================================================

| Permission | Admin | HR | PM | QC | Employee |
|------------|-------|----|----|----|----------|
| * (all) | YES | — | — | — | — |
| leave:request:self | — | — | — | — | YES |
| leave:read:self | — | — | — | — | YES |
| leave:manage | — | YES | — | — | — |
| production:submit:self | — | — | — | — | YES |
| production:review:assigned | — | — | — | YES | — |
| payroll:prepare | — | YES | — | — | — |
| payroll:read | — | YES | — | — | — |
| payslips:read:self | — | — | — | — | YES |
| payslips:manage | — | YES | — | — | — |
| grievances:create:self | — | — | — | — | YES |
| grievances:manage | — | YES | — | — | — |
| attendance:read:self | — | — | — | — | YES |
| attendance:manage | — | YES | — | — | — |
| reports:hr | — | YES | — | — | — |
| reports:qc | — | — | — | YES | — |
| reports:projects:scoped | — | — | YES | — | — |
| projects:read:scoped | — | — | YES | — | — |

Negative tests to demonstrate:
- Employee → POST /api/v1/production/:id/approve → 403 FORBIDDEN
- QC → POST /api/v1/production/payroll/prepare → 403 FORBIDDEN
- PM → POST /api/v1/production/payroll/prepare → 403 FORBIDDEN
- Unauthenticated → any /api/ → 401 UNAUTHENTICATED

================================================================================
8. KNOWN LIMITATIONS AND DEMONSTRATION NOTES
================================================================================

1. Committed credentials in .env (CRITICAL):
   .env contains real MongoDB Atlas credentials. DO NOT display .env contents
   during the demo. Use synthetic accounts only.

2. Production login rate limiter:
   In NODE_ENV=production, login returns 503 unless Cloudflare Workers binding
   (EMS_LOGIN_IP_LIMITER, EMS_LOGIN_ACCOUNT_LIMITER) is configured. For local
   demo (NODE_ENV=development), login works with in-memory rate limiter.

3. Decimal128 precision:
   approve()/partialApprove() use Decimal128-safe comparison. calculations()
   and payroll() may use Number() in some paths. Monitor with large quantities.

4. Leave operations must use /api/v1/leave:
   Per Director instruction, do NOT use /api/v1/grievances for leave operations.
   Grievances is a separate module for employee complaints.

5. Synthetic data only:
   All accounts, employees, leave requests, production records, and payroll
   records must be synthetic. No real employee data.

================================================================================
9. VERIFICATION EVIDENCE CHECKLIST
================================================================================

Before demonstration:
 [ ] Backend running on http://localhost:5000/
 [ ] Frontend running on http://localhost:5173/
 [ ] All 5 synthetic accounts created in MongoDB ems database
 [ ] Login works for all 5 roles
 [ ] ems_session cookie set after login

During demonstration, capture for each step:
 [ ] Network tab screenshot showing 200/201 response
 [ ] Browser console (no errors)
 [ ] Correct API path used (/api/v1/leave for leave, NOT /api/v1/grievances)
 [ ] RBAC negative tests return 403 where expected
 [ ] Unauthenticated requests return 401

Post-demonstration:
 [ ] MongoDB document counts verified (productions, productionrevisions,
     leaves, payrolls, payslips, grievances, attendances, sessions)
 [ ] No commits or pushes made
 [ ] No production database modifications

================================================================================
END OF PHASE I DEMONSTRATION GUIDE
================================================================================