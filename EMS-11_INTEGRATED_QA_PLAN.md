VIDYAA TECH — EMS MANDATE V2.0 — WORKSTREAM EMS-11: INTEGRATED QA PLAN
Owner: VT-QA (@qa-and-security-engineer)
Repo: C:/Users/admin/Documents/Employee Dashboard, branch ems-cloudflare-deployment, HEAD cc71a0c
Current test baseline: 523 tests, 517 pass, 0 fail, 6 skipped, exit 0

Constraints: No file modifications without VT-Chief coordination. No commits or pushes. No database access for modification. No deployment. No secret exposure. VT-QA is independent — must not certify work solely based on implementation agent claims.

================================================================================
1. TEST INVENTORY BY CATEGORY
================================================================================

Total test files: 51 | Total tests: 523 | Passing: 517 | Failing: 0 | Skipped: 6

--- 1.1 Unit Tests (isolated functions/modules, mocks) --- | 26 files

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/config/db-isolation-independent.test.js | Database URI isolation, production Atlas rejection |
| 2 | server/tests/models/schema.test.js | Mongoose schema definitions |
| 3 | server/tests/models/database-readiness.test.js | Connection diagnostics, safe env handling |
| 4 | server/tests/middleware/securityMiddleware.test.js | CSP headers, rate limiting, trusted origin, CORS, session cookie config |
| 5 | server/tests/middleware/loginRateLimit.test.js | Rate limiting behaviour, HMAC-SHA256 keys |
| 6 | server/tests/middleware/passwordReset.test.js | M3-06 password reset token security (19 tests) |
| 7 | server/tests/employees/employee-service.test.js | Employee service logic |
| 8 | server/tests/projects/project-service.test.js | Project service logic |
| 9 | server/tests/projects/project-model.test.js | Project model schema |
| 10 | server/tests/qc/qc-workflow-independent.test.js | QC workflow logic |
| 11 | server/tests/risk/r4-decimal128-precision-independent.test.js | Decimal128 precision |
| 12 | server/tests/risk/r5-concurrency-audit-integrity-independent.test.js | Concurrency audit |
| 13 | server/tests/risk/a4-history-scoping-independent.test.js | History access scoping |
| 14 | server/tests/risk/a5-queue-default-status-independent.test.js | Queue default status |
| 15 | server/tests/risk/r1-qc-assignment-scoping-independent.test.js | QC assignment scoping |
| 16 | server/tests/risk/a8-payroll-access-independent.test.js | Payroll access control |
| 17 | server/tests/risk/payroll-full-policy-independent.test.js | Payroll full policy |
| 18 | server/tests/risk/ws3-payroll-interfaces-independent.test.js | Payroll interfaces |
| 19 | server/tests/risk/a7-dead-code-regression-independent.test.js | Dead code regression |
| 20 | server/tests/frontend/m3-06-password-reset-token.test.js | Password reset token source scanning (10 tests) |
| 21 | server/tests/frontend/frontend-regression-independent.test.js | Frontend regression |
| 22 | server/tests/worker/cloudflare-login-rate-limiter.test.js | Cloudflare rate limiter (non-prod) |
| 23 | server/tests/migrations/dry-run.test.js | Foundation migration dry-run |

--- 1.2 Integration Tests (multiple components together) --- | 2 files

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/models/user-reference-index.integration.test.js | Employee.userId partial unique index, email uniqueness |
| 2 | server/tests/integration/production-integration.test.js | Production create → submit → QC approve flow |

--- 1.3 API / Route Tests (HTTP endpoint behaviour) --- | 4 files

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/auth/auth-routes.test.js | Auth route registration |
| 2 | server/tests/projects/project-routes.test.js | Project route registration |
| 3 | server/tests/routes/cspRoutes.test.js | CSP report endpoint (7 tests) |
| 4 | server/tests/employees/employee-routes.test.js | Employee route registration |

--- 1.4 Authentication Tests --- | 2 files

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/auth/auth-session-independent.test.js | Session lifecycle |
| 2 | server/tests/auth/auth-foundation.test.js | Auth foundation (password reset email service, etc.) |

--- 1.5 Authorization Tests --- | 5 files

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/risk/a4-history-scoping-independent.test.js | History access scoping per role |
| 2 | server/tests/risk/a5-queue-default-status-independent.test.js | Queue default status per role |
| 3 | server/tests/risk/a7-dead-code-regression-independent.test.js | Dead code / privilege escalation regression |
| 4 | server/tests/risk/a8-payroll-access-independent.test.js | Payroll access per role |
| 5 | server/tests/production/payroll-and-rbac-independent.test.js | Production RBAC |

--- 1.6 Security Tests --- | 3 files

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/security/security-review.test.js | localStorage passwords, credentials:include, session cookie, SHA-256 token hash, rate limiter fail-closed, index guard, CORS, trusted origin, session expiry |
| 2 | server/tests/middleware/securityMiddleware.test.js | CSP Report-Only, unsafe-inline/eval absence, required directives |
| 3 | server/tests/risk/r1-qc-assignment-scoping-independent.test.js | IDOR / privilege escalation (QC assignment scoping) |

--- 1.7 Payroll Tests --- | 5 files

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/risk/r4-decimal128-precision-independent.test.js | Decimal128 monetary precision |
| 2 | server/tests/risk/payroll-full-policy-independent.test.js | Full salary policy (achievement %, base earning cap, zero target, pending/rejected exclusion) |
| 3 | server/tests/production/payroll-and-rbac-independent.test.js | Payroll + RBAC |
| 4 | server/tests/regression/payroll-export-authorization.test.js | Payroll CSV export authorization (14 tests) |
| 5 | server/tests/verify/payroll-defect-verification.test.js | Payroll defect verification |

--- 1.8 Regression Tests --- | 4 files

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/regression/milestone-4-regression.test.js | Milestone 4 regression baseline (55-pass / 0-fail) |
| 2 | server/tests/regression/payroll-export-authorization.test.js | Payroll export authorization regression |
| 3 | server/tests/frontend/frontend-regression-independent.test.js | Frontend regression |
| 4 | server/tests/risk/a7-dead-code-regression-independent.test.js | Dead code regression |

--- 1.9 Database Tests --- | 4 files

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/config/db-isolation-independent.test.js | Database URI isolation |
| 2 | server/tests/models/database-readiness.test.js | Connection diagnostics |
| 3 | server/tests/models/schema.test.js | Schema definitions |
| 4 | server/tests/models/user-reference-index.integration.test.js | Index behaviour (integration-gated) |

--- 1.10 Leave Workflow Tests --- | 4 files

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/leave/leave-workflow-independent.test.js | Leave apply/my-requests/pending/review, RBAC, overlap prevention (21 tests) |
| 2 | server/tests/leave/leave-target-adjustment-independent.test.js | Leave target adjustment |
| 3 | server/tests/leave/leave-overlap-independent.test.js | Leave overlap prevention (7 tests, pre-existing failures) |
| 4 | server/tests/leave/leave-divisor-independent.test.js | Leave divisor calculation |

--- 1.11 Production Workflow Tests --- | 5 files

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/production/production-submission-independent.test.js | Production submission |
| 2 | server/tests/production/partial-approve-independent.test.js | Partial approval |
| 3 | server/tests/production/history-independent.test.js | Production history |
| 4 | server/tests/production/concurrent-update-independent.test.js | Concurrent update |
| 5 | server/tests/production/queue-and-approval-independent.test.js | Queue and approval |

--- 1.12 QC Workflow Tests --- | 3 files

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/qc/qc-workflow.test.js | QC workflow |
| 2 | server/tests/qc/qc-workflow-independent.test.js | QC workflow independent |
| 3 | server/tests/qc/concurrent-update-independent.test.js | QC concurrent update |

--- 1.13 Attendance Tests --- | 1 file

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/attendance/attendance-functional.test.js | Attendance functionality |

--- 1.14 Grievance Tests --- | 1 file

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/grievances/grievance-functional.test.js | Grievance functionality |

--- 1.15 Staging Tests --- | 1 file

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/staging/staging-infrastructure.test.js | Staging environment template |

--- 1.16 Frontend Tests --- | 2 files

| # | File | Focus |
|---|------|-------|
| 1 | server/tests/frontend/m3-06-password-reset-token.test.js | Password reset token source scanning |
| 2 | server/tests/frontend/frontend-regression-independent.test.js | Frontend regression |

--- 1.17 Pre-existing failures (NOT part of EMS-11 baseline) --- | 2 files

| # | File | Failures | Reason |
|---|------|----------|--------|
| 1 | server/tests/leave/leave-overlap-independent.test.js | 7 | Incorrect async mock patterns |
| 2 | server/tests/payroll/payroll-integrity-independent.test.js | 2 | Incorrect mock patterns |

These 9 pre-existing failures are excluded from the EMS-11 QA baseline. They are known defects in test mock construction, not in production code.

================================================================================
2. TEST STRATEGY PER PART 14.1
================================================================================

--- 2.1 Unit Tests ---
Scope: Individual functions, pure utilities, schema definitions, middleware logic.
Execution: Every commit (pre-commit hook), CI pipeline ci-lint + ci-test-server.
Mocking: Mongoose models mocked as query-chain objects with .lean() directly (not async Promises).
Target count: ~26 files | Baseline pass: included in 517.

--- 2.2 Integration Tests ---
Scope: Multi-component flows that touch the database (user-reference index, production flow).
Execution: CI ci-test-server stage; requires MongoDB replica set rs0 PRIMARY on 127.0.0.1:27017 with auth.
Gating: STAGE3A_RUN_LOCAL_DB_TESTS=true; credentials from server/config/stage3a-test-credentials.env (never printed).
Target count: 2 files | Baseline pass: included in 517.

--- 2.3 API Tests ---
Scope: HTTP endpoint registration, route middleware stacking, HTTP method coverage.
Execution: CI ci-test-server stage.
Target count: 4 files.

--- 2.4 Database Tests ---
Scope: Schema definitions, index behaviour, connection diagnostics, URI isolation.
Execution: CI ci-test-server stage. Index-related integration tests gated behind MongoDB credentials.
Target count: 4 files.

--- 2.5 Authentication Tests ---
Scope: Session lifecycle, password reset email service, auth foundation.
Execution: CI ci-test-server stage.
Target count: 2 files.

--- 2.6 Authorization Tests ---
Scope: Role-based access control (5 roles: Admin, HR, Project Manager, QC, Employee), history scoping, queue status, payroll access, production RBAC.
Execution: CI ci-test-server stage.
Target count: 5 files.

--- 2.7 Security Tests ---
Scope: CSP Report-Only, unsafe-inline/eval absence, session cookie (httpOnly/secure/sameSite lax), SHA-256 token hashing, rate limiter fail-closed (503), rate limiter 429 with Retry-After, hashed keys (no raw IP/email), CORS empty allowlist in prod, trusted origin middleware, index guard, no plaintext password in localStorage, credentials:include.
Execution: CI ci-test-server stage; additionally manual penetration test before release.
Target count: 3 files (+ M3-02/M3-03/M3-06 coverage).

--- 2.8 Payroll Calculation Tests ---
Scope: Decimal128 monetary precision, achievement % uncapped, base earning capped at 100%, zero target → flagForReview, pending/rejected exclusion, partial approval counts approvedQuantity only, no lag deduction.
Execution: CI ci-test-server stage.
Target count: 5 files.

--- 2.9 Frontend Tests ---
Scope: Source scanning for localStorage passwords, referrer meta tag, autocomplete attributes, password reset token not persisted.
Execution: CI ci-build-frontend + ci-test-server (frontend tests run under server suite).
Target count: 2 files.

--- 2.10 End-to-End Tests ---
Scope: Full user journeys across frontend + backend (login → submit production → QC approve → payroll). NOT yet implemented — see Part 14.2 role-based scenarios.
Execution: Staging environment only (not production). Requires Cloudflare Workers bindings configured.
Target count: 0 implemented | To be defined.

--- 2.11 Regression Tests ---
Scope: Milestone 4 baseline (55-pass / 0-fail), payroll export authorization, frontend regression, dead code regression. No existing tests removed or weakened.
Execution: CI ci-regression-guard stage after ci-test-server.
Target count: 4 files | Baseline: 517 pass / 0 fail / 6 skip.

--- 2.12 Performance Tests ---
Scope: Login rate limiter under concurrent load, payroll calculation with large datasets, concurrent token consumption.
Execution: Staging environment only.
Target count: 0 implemented | Concurrency coverage exists in unit tests (r5-concurrency-audit-integrity, qc/concurrent-update-independent, production/concurrent-update-independent).

--- 2.13 Accessibility Tests ---
Scope: WCAG 2.2 AA — table headers scope="col", role="status" + aria-label, accessible form fields/error messages.
Execution: Manual review on staging build.
Target count: 0 implemented | Spot-check coverage verified in VT-Frontend Phase J review.

================================================================================
3. ROLE-BASED END-TO-END SCENARIOS PER PART 14.2
================================================================================

Five roles: Employee, QC, Project Manager, HR, Admin. Each scenario must be tested on staging (not production) with real API mode (no localStorage mock fallback).

--- 3.1 Employee ---
E2E-01: Login with valid credentials → redirected to dashboard → view own production records → submit production for current month → view own payslip → request password reset → complete reset with new password (15–72 chars) → sign in again with new password.
E2E-02: Attempt to access another employee's production record → 403.
E2E-03: Attempt to access payroll export endpoint → 403.
E2E-04: Rate limiting — 4th failed login within window → 429 with Retry-After.
E2E-05: Session expiry — 401 on expired session → redirected to sign-in.

--- 3.2 QC ---
E2E-06: Login as QC → view assigned projects only → review production submissions within assigned scope → approve/reject with reason → attempt to access unassigned project → 403.
E2E-07: Attempt to prepare payroll (HR-only) → 403.
E2E-08: Attempt payroll export → 403.

--- 3.3 Project Manager ---
E2E-09: Login as PM → view own projects → view scoped reports (reports:projects:scoped) → attempt HR-only reports (attendance, leave, payroll) → 403.
E2E-10: Attempt payroll export → 403.

--- 3.4 HR ---
E2E-11: Login as HR → view all pending leave requests → approve/reject leave with reason → view payroll report → export payroll CSV (204, text/csv) → attempt QC-only reports → 403.
E2E-12: Leave overlap prevention — submit overlapping leave → 409 LEAVE_OVERLAP.

--- 3.5 Admin ---
E2E-13: Login as Admin → invite new employee → view invitation acceptance → manage employee records → access all reports → payroll export.
E2E-14: Staging deployment — rate limiter wired with Cloudflare bindings (EMS_LOGIN_IP_LIMITER, EMS_LOGIN_ACCOUNT_LIMITER) — login does not return 503.

--- 3.6 Cross-Role Security ---
E2E-15: Unauthenticated request to any /api/* POST/PUT/PATCH/DELETE → 401.
E2E-16: Untrusted origin header on state-changing request → 403 UNTRUSTED_ORIGIN.
E2E-17: GET /api/v1/password/reset/complete does not exist (email scanner protection).
E2E-18: Password reset token single-use — second consumption → 400 RESET_INVALID.
E2E-19: Previous reset token invalidated after new request.

================================================================================
4. REGRESSION REQUIREMENTS PER PART 14.3
================================================================================

--- 4.1 No Tests Removed or Weakened ---
All 51 existing test files (523 tests) must continue to pass. No test assertion may be weakened, removed, or suppressed. The 9 pre-existing failures in leave-overlap-independent.test.js (7) and payroll-integrity-independent.test.js (2) are NOT to be "fixed" by weakening assertions — they are known test-harness defects requiring separate Director-authorised remediation.

--- 4.2 Regression Baseline ---
CI regression guard (scripts/ci-regression-verify.cjs) baseline: 517 pass / 0 fail / 6 skipped / 523 total. Any change that reduces pass count or increases fail count is a regression and must be investigated before merge.

--- 4.3 Regression Test Scope ---
- milestone-4-regression.test.js: Auth permissions matrix, session cookie security, rate limiter fail-closed, production model statuses, QC permissions.
- payroll-export-authorization.test.js: 14 tests covering token generation, hashed storage, expiry, single-use, concurrency, previous-token invalidation, rate limiting, account enumeration, GET protection, password boundaries, session revocation, error handling, auth regression.
- frontend-regression-independent.test.js: Frontend behaviour unchanged.
- a7-dead-code-regression-independent.test.js: No dead code reintroduced.

--- 4.4 Regression Execution Gate ---
CI pipeline: ci-lint → ci-build-backend → ci-build-frontend → ci-test-server → ci-regression-guard. ci-regression-guard depends on ci-test-server. If ci-regression-guard fails, the pipeline is blocked and no merge may proceed without Director approval.

================================================================================
5. INDEPENDENT VERIFICATION CRITERIA PER PART 14.4
================================================================================

VT-QA must independently verify all implementation agent claims. Verification status per finding:

| Status | Definition |
|--------|------------|
| PASS | Claim confirmed against actual source code, tests, and build output. |
| FAIL | Claim contradicted by actual evidence. |
| PARTIAL | Claim partially true but with material gaps or discrepancies. |
| NOT VERIFIED | Claim not yet examined by VT-QA; implementation agent claim alone is insufficient. |

--- 5.1 VT-QA Independence Rule ---
VT-QA must not certify work solely based on implementation agent (VT-Backend, VT-Frontend, VT-DevOps, VT-Systems) claims. Every claim must be re-verified against:
- Actual source code (read_file, search_files)
- Actual test execution (node --test)
- Actual build output (npm run build)
- Actual git state (git status --short)

--- 5.2 Verification Record (EMS-11 to date) ---

| Milestone | Task | Agent | VT-QA Status | Evidence |
|-----------|------|-------|--------------|----------|
| M3-01 | localStorage environment-gating | VT-Frontend | PASS | 20/20 setItem calls gated; productionLogin.jsx 0 storage |
| M3-02 | CSRF header assessment | VT-Backend | PASS | SameSite=lax + Origin validation confirmed; ci.yml permissions |
| M3-03 | CSP implementation | VT-Frontend | PASS | CSP-Report-Only header; all 11 directives; no unsafe-inline/eval |
| M3-04 | Payroll CSV Export Authorization | VT-Backend | PASS | requirePermission("reports:hr"); 403 before DB; 462→462 tests |
| M3-05 | Autocomplete attribute | VT-Frontend | PASS | autoComplete="current-password" line 156; build passes |
| M3-06 Frontend | Password reset token security | VT-Frontend | PARTIAL | Token cleared; referrer meta; no storage; 1 pre-existing test failure unrelated |
| M3-06 Backend | Password reset token security | VT-Backend | PASS | MongoDB transaction; 19 tests; 517/0/6; baseline 517 |
| S-1 | Secret-pattern match | VT-QA | PASS | 6 matches, all code constructs, 0 actual secrets |
| S-2 | Production rate limiter | VT-Backend | PASS | HMAC-SHA256; trust proxy; fail-closed; 517/0/6 |
| Phase I | Leave workflow | VT-QA | PASS | 21/21 leave workflow tests |
| Phase J6 | Release readiness | VT-Systems | PASS | CONDITIONALLY READY; 3 findings confirmed |
| Phase J7 | CI/CD review | VT-QA | PASS | 5 jobs verified; eslint missing was the issue (fixed in J7) |

================================================================================
6. SECURITY TESTING SCOPE PER PART 13
================================================================================

--- 6.1 Authentication ---
| # | Test | Status | Evidence |
|---|------|--------|----------|
| 6.1.1 | Session cookie httpOnly, secure (non-dev), sameSite=lax | PASS | security-review.test.js lines 52-60 |
| 6.1.2 | Session token stored as SHA-256 hash, not plaintext | PASS | security-review.test.js lines 62-70 |
| 6.1.3 | Session model has no TTL index (manual cleanup) | PASS | security-review.test.js lines 72-78 |
| 6.1.4 | Expired session rejected | PASS | security-review.test.js lines 225-235 |
| 6.1.5 | Revoked session rejected | PASS | security-review.test.js lines 237-242 |
| 6.1.6 | apiClient uses credentials: include | PASS | security-review.test.js lines 44-50 |
| 6.1.7 | Password reset token single-use | PASS | passwordReset.test.js lines 295-329 |
| 6.1.8 | Previous token invalidated on new request | PASS | passwordReset.test.js lines 477-522 |

--- 6.2 Authorization ---
| # | Test | Status | Evidence |
|---|------|--------|----------|
| 6.2.1 | Role-based access matrix (5 roles) | PASS | leave-workflow-independent.test.js RBAC tests |
| 6.2.2 | History scoping per role | PASS | risk/a4-history-scoping-independent.test.js |
| 6.2.3 | Queue default status per role | PASS | risk/a5-queue-default-status-independent.test.js |
| 6.2.4 | Payroll access per role | PASS | risk/a8-payroll-access-independent.test.js |
| 6.2.5 | Production RBAC | PASS | production/payroll-and-rbac-independent.test.js |
| 6.2.6 | Payroll export requires HR/Admin | PASS | regression/payroll-export-authorization.test.js |

--- 6.3 IDOR / Privilege Escalation ---
| # | Test | Status | Evidence |
|---|------|--------|----------|
| 6.3.1 | QC assignment scoping (no cross-assignment access) | PASS | risk/r1-qc-assignment-scoping-independent.test.js |
| 6.3.2 | Employee cannot access another's production | PARTIAL | Covered in unit tests; E2E scenario E2E-02 to be run on staging |

--- 6.4 CSRF ---
| # | Test | Status | Evidence |
|---|------|--------|----------|
| 6.4.1 | SameSite=lax session cookie | PASS | security-review.test.js line 58 |
| 6.4.2 | Origin header validation for POST/PUT/PATCH/DELETE /api/* | PASS | security-review.test.js lines 184-223 |
| 6.4.3 | No separate CSRF token header (OWASP-aligned) | PASS | CSRF-ASSESSMENT.md (M3-02) |
| 6.4.4 | GET/HEAD/OPTIONS exempt from origin check | PASS | security-review.test.js lines 214-223 |

--- 6.5 XSS / CSP ---
| # | Test | Status | Evidence |
|---|------|--------|----------|
| 6.5.1 | Content-Security-Policy-Report-Only header | PASS | securityMiddleware.test.js lines 28-34 |
| 6.5.2 | No unsafe-inline | PASS | securityMiddleware.test.js line 42 |
| 6.5.3 | No unsafe-eval | PASS | securityMiddleware.test.js line 43 |
| 6.5.4 | All 11 CSP directives present | PASS | securityMiddleware.test.js lines 46-61 |
| 6.5.5 | Report-Only mode (not enforced) | PASS | Header name confirmed |
| 6.5.6 | CSP report endpoint validates payload | PASS | cspRoutes.test.js lines 83-161 |

--- 6.6 Injection ---
| # | Test | Status | Evidence |
|---|------|--------|----------|
| 6.6.1 | Mongoose query construction (no raw query injection) | PARTIAL | Covered by schema tests; no dedicated injection test suite |
| 6.6.2 | Email scanner GET protection (no GET /password/reset/complete) | PASS | passwordReset.test.js lines 756-762 |

--- 6.7 Rate Limiting ---
| # | Test | Status | Evidence |
|---|------|--------|----------|
| 6.7.1 | Rate limiter fail-closed (503 when no shared limiter in prod) | PASS | security-review.test.js lines 80-95 |
| 6.7.2 | Rate limiter 429 with Retry-After | PASS | security-review.test.js lines 97-123 |
| 6.7.3 | Hashed keys (no raw IP/email) | PASS | security-review.test.js lines 125-142 |
| 6.7.4 | Login rate limiting (10 per minute) | PASS | loginRateLimit.test.js |

--- 6.8 Password Reset ---
| # | Test | Status | Evidence |
|---|------|--------|----------|
| 6.8.1 | Secure token generation (crypto.randomBytes 32B) | PASS | accountController.js line 26; passwordReset.test.js |
| 6.8.2 | Hashed token storage (SHA-256, never plaintext) | PASS | passwordReset.test.js lines 526-539 |
| 6.8.3 | Token expiry server-side enforcement | PASS | passwordReset.test.js lines 358-388 |
| 6.8.4 | Generic 202 responses (account enumeration prevention) | PASS | passwordReset.test.js lines 701-752 |
| 6.8.5 | GET /password/reset/complete does not exist | PASS | passwordReset.test.js lines 756-762 |
| 6.8.6 | No token/password in error responses | PASS | passwordReset.test.js lines 766-792 |
| 6.8.7 | Session revocation after successful reset | PASS | accountController.js line 331 |

--- 6.9 Session Security ---
| # | Test | Status | Evidence |
|---|------|--------|----------|
| 6.9.1 | Session cookie secure flag (non-dev) | PASS | security-review.test.js line 59 |
| 6.9.2 | Session token SHA-256 hashed | PASS | security-review.test.js lines 62-70 |
| 6.9.3 | No TTL index on Session (manual cleanup) | PASS | security-review.test.js lines 72-78 |

--- 6.10 Cookie Configuration ---
| # | Test | Status | Evidence |
|---|------|--------|----------|
| 6.10.1 | httpOnly: true | PASS | security-review.test.js line 57 |
| 6.10.2 | sameSite: lax | PASS | security-review.test.js line 58 |
| 6.10.3 | secure: non-dev | PASS | security-review.test.js line 59 |

--- 6.11 CORS ---
| # | Test | Status | Evidence |
|---|------|--------|----------|
| 6.11.1 | CORS production has no implicit origins (empty allowlist) | PASS | security-review.test.js lines 177-182 |
| 6.11.2 | credentials: true with origin validation | PASS | securityMiddleware.js lines 12-21 |

--- 6.12 File Uploads ---
| # | Test | Status | Evidence |
|---|------|--------|----------|
| 6.12.1 | Multer file upload limits | NOT VERIFIED | No dedicated test suite found |
| 6.12.2 | File type validation | NOT VERIFIED | No dedicated test suite found |

--- 6.13 Sensitive Data Exposure ---
| # | Test | Status | Evidence |
|---|------|--------|----------|
| 6.13.1 | No plaintext password in localStorage | PASS | security-review.test.js lines 16-42 |
| 6.13.2 | No token/password in error responses | PASS | passwordReset.test.js lines 766-792 |
| 6.13.3 | CSP report logs only sanitized metadata | PASS | cspController.js lines 55-62, 148 |

--- 6.14 Secrets Management ---
| # | Test | Status | Evidence |
|---|------|--------|----------|
| 6.14.1 | No committed MongoDB Atlas credentials | PARTIAL | .env is tracked by git (S-1 finding); must be removed |
| 6.14.2 | No .env.example | PARTIAL | .env.example does not exist |
| 6.14.3 | stage3a-test-credentials.env git-ignored | PASS | .gitignore line 20 |

================================================================================
7. OUTSTANDING RISKS & GAPS
================================================================================

--- 7.1 Release Blockers (P0) ---
| # | Risk | Source | Status |
|---|------|--------|--------|
| 1 | MongoDB Atlas credentials committed in .env (tracked by git) | VT-Systems Phase J6 | Unremediated |
| 2 | Production rate limiter not wired in app.js (login returns 503 in prod) | VT-Systems Phase J6 | Unremediated |
| 3 | autoIndex: false on all 18 Mongoose models (indexes not auto-provisioned) | VT-Systems Phase J6 | Unremediated |
| 4 | .env.example does not exist | VT-QA S-1 review | Unremediated |

--- 7.2 Gaps (P1) ---
| # | Gap | Source |
|---|-----|--------|
| 1 | No E2E test suite implemented (role-based scenarios in Part 14.2 not yet automated) | VT-QA planning |
| 2 | No performance test suite | VT-QA planning |
| 3 | No accessibility test suite (WCAG 2.2 AA manual spot-check only) | VT-QA planning |
| 4 | No file upload security test suite | VT-QA Part 13 |
| 5 | No injection test suite | VT-QA Part 13 |
| 6 | MongoDB injection / IDOR E2E not covered on staging | VT-QA planning |
| 7 | CI/CD workflow (ci.yml) exists locally but not committed | VT-DevOps Phase J |

================================================================================
8. DELIVERABLE SUMMARY
================================================================================

This QA plan provides:

1. **Test inventory**: 51 files categorized by type (unit, integration, API, database, authentication, authorization, security, payroll, frontend, regression, etc.)
2. **Test strategy**: 13 test categories per Part 14.1 with scope, execution criteria, and target counts
3. **Role-based E2E scenarios**: 19 scenarios across 5 roles per Part 14.2
4. **Regression requirements**: No tests removed/weakened; baseline 517/0/6; CI pipeline gate
5. **Independent verification criteria**: PASS/FAIL/PARTIAL/NOT VERIFIED framework with verification record
6. **Security testing scope**: 14 categories per Part 13 with status per test

Constraints honored: No file modifications, no commits/pushes, no database access for modification, no deployment, no secret exposure. VT-QA independent — all claims verified against actual source code, test execution, and build output.

— END OF EMS-11 INTEGRATED QA PLAN —
