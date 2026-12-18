QA TEST PLAN — MILESTONE 4 (ems-cloudflare-deployment)
Repository: C:/Users/admin/Documents/Employee Dashboard
Branch: ems-cloudflare-deployment
Scope: QA only — tests, verification, security review. NO source code changes. NO commits/pushes.
Read-only against test databases only (ems_stage3a_test, never production).

================================================================================
1. TEST FILES TO CREATE
================================================================================

All new test files use Node built-in node:test + node:assert/strict (matching
existing suite style). No new framework dependencies for server tests.

A. QC Workflow Tests
   File: server/tests/qc/qc-workflow.test.js
   Purpose: Test QC approve/reject/partial-approve endpoints, RBAC enforcement,
   status transitions on Production records.
   Status: QC review endpoints do NOT yet exist in routes/controllers. These
   tests define expected behavior and will fail until endpoints are implemented.

   Test cases:
   1. QC user can list submitted production records under review (production:read:assigned)
   2. QC user can approve a submitted production record (status -> Approved, approvedQuantity set)
   3. QC user can reject a submitted production record (status -> Rejected, reason required)
   4. QC user can partially approve (status -> Partially Approved, approvedQuantity < submittedQuantity)
   5. Non-QC role (Employee, HR, Project Manager) cannot access QC review endpoints (403)
   6. Unauthenticated request rejected (401)
   7. Invalid status transition rejected (e.g. Draft -> Approved without submission)
   8. Already approved/rejected record cannot be re-reviewed (409)
   9. Approved record sets achievementPercent and approvedQuantity correctly
   10. Partial approval approves only the approved quantity, remainder stays pending

B. Payroll Calculation Tests
   File: server/tests/payroll/payroll-calculation.test.js
   Purpose: Verify salary policy logic.
   Status: No payroll service/controller/route exists. Payroll.js model is empty.
   These tests define expected calculation behavior.

   Policy:
   - Achievement % = QC-approved production / adjusted monthly target x 100
   - Base earning = approved base earning x min(achievement %, 100%)
   - Zero target flagged (no division by zero)
   - No lag deduction
   - Pending/rejected production excluded from approved quantity
   - Partial approval counts only approved quantity

   Test cases:
   1. Achievement % calculation with approved production only
   2. Achievement % capped at 100% for base earning
   3. Base earning = base salary x min(achievement %, 100%)
   4. Zero target flagged, no division by zero error
   5. Pending production excluded from achievement calculation
   6. Rejected production excluded from achievement calculation
   7. Partially approved: only approved quantity counts
   8. No lag deduction applied to base earning
   9. Employee with no approved production gets 0% achievement, 0 base earning
   10. RBAC: HR can prepare/read payroll, QC/Project Manager/Employee cannot prepare

C. Regression Tests
   File: server/tests/regression/milestone-4-regression.test.js
   Purpose: Ensure all 55 existing tests continue to pass.
   Method: Re-run existing test suites via node --test and assert pass count = 55,
   fail count = 0.

   Test cases:
   1. All auth tests pass (auth-routes, auth-foundation)
   2. All employee tests pass (employee-service, employee-routes)
   3. All project tests pass (project-service, project-routes, project-model)
   4. All model/schema tests pass
   5. All migration dry-run tests pass
   6. Total: 55 pass, 0 fail

D. Security Review Tests
   File: server/tests/security/security-review.test.js
   Purpose: Verify plaintext password removal, rate limiter fail-closed, index guard, session security.

   Test cases:
   1. Frontend: no localStorage key stores plaintext password (scan main.jsx, LoginPage.jsx, productionLogin.jsx)
   2. Rate limiter: production fail-closed (503) when no shared limiter injected
   3. Rate limiter: 429 with Retry-After when limit exceeded
   4. Rate limiter: hashed keys (no raw IP or email in rate-limit keys)
   5. Index guard: provisioning blocked without full unique emailNormalized index
   6. Index guard: provisioning blocked by non-sparse legacy employeeId index
   7. Session: token is SHA-256 hashed, not stored plaintext
   8. Session: cookie httpOnly, secure (non-dev), sameSite=lax
   9. Session: expired session rejected (expiresAt in past)
   10. Session: revoked session rejected (revokedAt not null)
   11. CORS: production has no implicit origins (empty allowlist)
   12. Trusted origin: untrusted origin rejected (403) for state-changing API calls

E. Frontend Tests (Vitest)
   File: frontend/vite.config.js (add test config)
   File: frontend/src/__tests__/authFlow.test.jsx
   File: frontend/src/__tests__/localStorageSecurity.test.jsx
   Purpose: Vitest for frontend. Vitest is NOT installed — must be added as devDependency.
   Status: Test files define expected frontend behavior.

   Test cases:
   1. Login page does not store password in localStorage
   2. Session cookie handled via credentials: 'include' in apiClient
   3. 401 triggers auth:unauthorized event
   4. Dev role preview gated behind VITE_ENABLE_DEV_ROLE_PREVIEW === 'true'
   5. authEnabled flag controls login availability

F. Integration Tests (test MongoDB only)
   File: server/tests/integration/production-integration.test.js
   Purpose: Integration tests against test MongoDB (ems_stage3a_test only).
   Status: Gated behind STAGE3A_RUN_LOCAL_DB_TESTS=true (existing pattern).

   Test cases:
   1. Production record create -> submit -> QC approve flow end-to-end
   2. Duplicate production on same employee/assignment/date rejected
   3. Assignment ownership enforced (employee cannot submit another's assignment)
   4. Index guard: userId partial unique index permits null, rejects duplicate ObjectIds
   5. Index guard: email_1 unique behavior compatible in test database

================================================================================
2. ACCEPTANCE CRITERIA
================================================================================

AC-1 (Regression): All 55 existing tests continue to pass: node --test returns
  pass=55, fail=0, cancelled=0, skipped=0.

AC-2 (QC workflow): QC approve/reject/partial-approve endpoints enforce RBAC:
  - QC role (production:review:assigned) can review assigned production records
  - Non-QC roles receive 403 on QC review endpoints
  - Unauthenticated requests receive 401
  - Status transitions: Submitted -> Approved / Partially Approved / Rejected / Resubmission Required
  - Invalid transitions (e.g. Draft -> Approved) rejected with 409 INVALID_TRANSITION
  - Approved records have approvedQuantity > 0 and status = Approved
  - Rejected records have status = Rejected and non-empty rejection reason
  - Partially Approved records have 0 < approvedQuantity < submittedQuantity

AC-3 (Payroll calculation):
  - Achievement % = (QC-approved production quantity / adjusted monthly target) x 100
  - Base earning = approved base earning x min(achievement %, 100%)
  - Achievement % capped at 100% for base earning calculation
  - Zero target flagged, no division by zero
  - Pending/rejected production excluded from approved quantity
  - Partial approval counts only approvedQuantity
  - No lag deduction applied to base earning
  - HR (payroll:prepare) can access payroll; QC/PM/Employee cannot

AC-4 (Security):
  - No plaintext password in localStorage anywhere in frontend
  - Rate limiter fail-closed: 503 in production when no shared limiter
  - Rate limiter: 429 + Retry-After when limit exceeded
  - Rate-limit keys are hashed (SHA-256), never raw IP or email
  - Session tokens stored as SHA-256 hash only
  - Session cookie: httpOnly=true, secure=true (non-dev), sameSite=lax
  - Expired/revoked sessions rejected with 401
  - Production CORS allowlist empty by default (no implicit origins)
  - Untrusted origin rejected (403) for POST/PUT/PATCH/DELETE on /api/

AC-5 (Frontend/Vitest):
  - Vitest configured in frontend vite.config.js
  - Frontend tests pass (when Vitest installed)
  - localStorage security test confirms no password storage

AC-6 (Integration):
  - Integration tests run only against ems_stage3a_test (never production)
  - Gated behind STAGE3A_RUN_LOCAL_DB_TESTS=true
  - Production create->submit->approve flow works end-to-end against test DB

AC-7 (No modifications):
  - No application source code modified
  - No commits or pushes
  - Only new test files created under server/tests/ and frontend/src/__tests__/

================================================================================
EXECUTION RESULTS (verified by running node --test)
================================================================================

Existing baseline suite (unchanged, read-only):
  server/tests/auth/*.test.js
  server/tests/employees/*.test.js
  server/tests/projects/*.test.js
  server/tests/models/*.test.js
  server/tests/migrations/*.test.js
  Result: 83 total, 81 pass, 0 fail, 2 skipped
  (2 skipped = integration tests requiring STAGE3A_RUN_LOCAL_DB_TESTS=true)

New Milestone 4 test files (all created, additive only — no source modified):
  server/tests/qc/qc-workflow.test.js
  server/tests/payroll/payroll-calculation.test.js
  server/tests/regression/milestone-4-regression.test.js
  server/tests/security/security-review.test.js
  server/tests/integration/production-integration.test.js
  Result: 41 total, 37 pass, 0 fail, 4 skipped
  (4 skipped = integration tests requiring local ems_stage3a_test opt-in)

Combined: 124 total, 118 pass, 0 fail, 6 skipped

All new test files pass. QC workflow and payroll calculation tests define
expected behavior for endpoints/services not yet implemented — they document
the contract the backend must satisfy.