VIDYAA TECH — EMS MANDATE V2.0 — PHASE C WORKSTREAM EMS-11: STAGING PREPARATION
Phase G — Security Review & Phase H — Functional Testing Plan
Owner: VT-QA (@qa-and-security-engineer)
Repo: C:/Users/admin/Documents/Employee Dashboard, branch ems-cloudflare-deployment, HEAD cc71a0c
Status: PREPARATION ONLY — no live testing, no file modifications, no commits/pushes, no database access, no deployment, no secret exposure

================================================================================
CURRENT SECURITY ARCHITECTURE (BASELINE FOR PLANNING)
================================================================================

| Component | Implementation | Source |
|-----------|---------------|--------|
| Session cookie | ems_session, httpOnly, sameSite=lax, secure (non-dev) | server/config/sessionCookie.js lines 2-7 |
| Password hashing | bcrypt cost 12 | server/controllers/authController.js |
| Token generation | crypto.randomBytes(32) → base64url | server/controllers/accountController.js line 26 |
| Rate limiting | MongoDB-backed shared store, HMAC-SHA256 key derivation | server/services/rateLimitService.js, server/middleware/loginRateLimit.js |
| CORS | Origin-checked with credentials | server/middleware/securityMiddleware.js lines 12-21 |
| CSP | Report-Only header, report endpoint /api/v1/csp/report | server/middleware/securityMiddleware.js lines 29-42 |
| Trusted-origin middleware | For state-changing APIs (POST/PUT/PATCH/DELETE /api/*) | server/middleware/securityMiddleware.js lines 32-39 |
| Roles | Admin, HR, Project Manager, Employee, QC Reviewer | server/config/permissions.js lines 1-20 |
| Permission matrix | ROLE_PERMISSIONS Set + hasPermission() | server/config/permissions.js lines 1-25 |

================================================================================
PHASE G — SECURITY REVIEW CHECKLIST
================================================================================

Each check includes: test objective, pass/fail criteria, source file reference, and expected evidence.

--- G.1 Authentication ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.1.1 | Login with valid credentials returns session | HTTP 200, session cookie set, redirect to dashboard | HTTP 401/403, no session cookie | server/controllers/authController.js |
| G.1.2 | Login with invalid credentials rejected | HTTP 401, generic error message (no account enumeration) | HTTP 200, account existence revealed | server/controllers/authController.js |
| G.1.3 | Logout clears session | Session revoked, redirect to login, subsequent API calls 401 | Session still valid after logout | server/controllers/authController.js line 177-188 |
| G.1.4 | Session expiry | Expired session (expiresAt in past) rejected with 401 | Expired session still authorized | server/config/sessionCookie.js, authMiddleware requireAuth |
| G.1.5 | Session token stored as SHA-256 hash | tokenHash field populated, no plaintext token in DB | Plaintext token visible in DB or logs | server/services/authService.js hashToken() |

--- G.2 Authorisation ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.2.1 | Employee can access own record | HTTP 200, own employee data returned | HTTP 403/404 for own record | server/services/employeeService.js getForActor() line 136 |
| G.2.2 | Employee accessing another employee's record → 403 | HTTP 403 FORBIDDEN | HTTP 200 with other's data | server/services/employeeService.js line 136 |
| G.2.3 | HR can access any employee record | HTTP 200 for any employeeRecordId | HTTP 403 for HR | permissions.js HR has employees:read |
| G.2.4 | QC/PM blocked from payroll | HTTP 403 | HTTP 200 with salary data | permissions.js QC/PM lack payroll:prepare/payroll:read |
| G.2.5 | Admin wildcard access | HTTP 200 for all resources | HTTP 403 for Admin | permissions.js Admin has "*" |
| G.2.6 | Project Manager scoped to assigned projects | Can only access assigned project/sub-project | Can access unassigned project | server/services/projectService.js line 108 |

--- G.3 IDOR (Insecure Direct Object Reference) ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.3.1 | Direct API GET /employees/:otherId as Employee → 403 | HTTP 403 FORBIDDEN | HTTP 200 with other's data | employeeService.getForActor() line 136 |
| G.3.2 | Direct API GET /payslips/:otherId/download as Employee → 403 | HTTP 403 FORBIDDEN | HTTP 200 with other's payslip | payslipService.downloadPayslip() line 241 |
| G.3.3 | Manipulated ObjectId → 400/404 | HTTP 400 INVALID_EMPLOYEE_ID or 404 NOT_FOUND | HTTP 500 or data leak | employeeService.getForActor() line 133-135 |
| G.3.4 | Missing employeeRecordId → 400 | HTTP 400 VALIDATION_ERROR | HTTP 500 | productionService.payroll() line 77-83 |

--- G.4 CSRF ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.4.1 | SameSite=lax session cookie | cookie sameSite=lax | cookie sameSite=none or missing | server/config/sessionCookie.js line 5 |
| G.4.2 | Origin validation on POST/PUT/PATCH/DELETE /api/* | Untrusted origin → 403 UNTRUSTED_ORIGIN | Request proceeds | securityMiddleware.requireTrustedOrigin() lines 32-39 |
| G.4.3 | Trusted origin allowed | Request from allowed origin proceeds | Trusted origin rejected | securityMiddleware.js lines 32-39, CORS_ORIGINS env |
| G.4.4 | GET/HEAD/OPTIONS exempt from origin check | GET requests proceed regardless of origin | GET blocked by origin middleware | securityMiddleware.js line 47 |
| G.4.5 | No separate CSRF token header (OWASP-aligned) | Documented architectural decision | CSRF token required | CSRF-ASSESSMENT.md (M3-02) |

--- G.5 XSS / CSP ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.5.1 | Content-Security-Policy-Report-Only header present | Header returned on all responses | Header missing | securityMiddleware.js lines 29-42 |
| G.5.2 | No unsafe-inline | CSP does not contain unsafe-inline | unsafe-inline present | securityMiddleware.js lines 31-41 |
| G.5.3 | No unsafe-eval | CSP does not contain unsafe-eval | unsafe-eval present | securityMiddleware.js lines 31-41 |
| G.5.4 | All 11 CSP directives present | default-src, script-src, style-src, font-src, img-src, connect-src, frame-ancestors, base-uri, form-action, object-src, report-uri | Any directive missing | securityMiddleware.js lines 31-41 |
| G.5.5 | Report-Only mode (not enforced) | Header name is Content-Security-Policy-Report-Only | Header is Content-Security-Policy (enforcement) | securityMiddleware.js line 30 |
| G.5.6 | CSP report endpoint validates payload | Invalid content-type → 400, oversized → 413, malformed JSON → 400, valid → 204 | Sensitive data reflected | cspController.js lines 77-151 |
| G.5.7 | CSP report logs sanitized metadata only | Log contains { receivedAt, hasReport } only | Log contains document URIs, referrers, blocked URIs | cspController.js lines 55-62, 148 |

--- G.6 Injection ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.6.1 | Mongoose query construction (no raw query injection) | No raw queries with user input | Raw query strings with user input | server/models/*.js, server/services/*.js |
| G.6.2 | Input validation on all endpoints | Invalid input → 400 VALIDATION_ERROR | Invalid input → 500 or data leak | server/services/*.js validation functions |
| G.6.3 | Email scanner GET protection | GET /password/reset/complete does not exist | GET endpoint accessible | passwordReset.test.js lines 756-762 |

--- G.7 Rate Limiting ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.7.1 | Per-IP rate limiting | IP blocked after threshold | IP not blocked | loginRateLimit.js lines 26-27 |
| G.7.2 | Per-account rate limiting | Account blocked after threshold | Account not blocked | loginRateLimit.js lines 27-30 |
| G.7.3 | Fail-closed (503 when no shared limiter in prod) | NODE_ENV=production without sharedLimiter → 503 | Request proceeds without limiter | loginRateLimit.js lines 34-36 |
| G.7.4 | 429 with Retry-After when limit exceeded | HTTP 429, Retry-After header set | No Retry-After, wrong status | loginRateLimit.js lines 42-48 |
| G.7.5 | Hashed keys (no raw IP/email in counter keys) | Keys are SHA-256 hashes | Raw IP or email in keys | loginRateLimit.js lines 26-27, rateLimitService.js line 40 |

--- G.8 Password Reset ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.8.1 | Secure token generation (crypto.randomBytes 32B) | Token is 32 bytes base64url | Short or predictable token | accountController.js line 26 |
| G.8.2 | Hashed token storage (SHA-256, never plaintext) | tokenHash stored, plaintext never stored | Plaintext token in DB | accountController.js, passwordReset.test.js |
| G.8.3 | Token expiry server-side enforcement | Expired token → 400/404 | Expired token accepted | accountController.js, passwordReset.test.js |
| G.8.4 | Single-use atomic consumption | Second use → 400 RESET_INVALID | Second use succeeds | accountController.js transaction |
| G.8.5 | Previous token invalidated on new request | Old token → 400 after new request | Old token still valid | accountController.js updateMany revocation |
| G.8.6 | Generic 202 responses (account enumeration prevention) | Same message for existing/non-existing account | Different messages | accountController.js |
| G.8.7 | GET /password/reset/complete does not exist | Route returns 404 | GET endpoint accessible | passwordReset.test.js lines 756-762 |
| G.8.8 | Password policy (15-72 chars, UTF-8 bytes) | <15 or >72 bytes → error | Accepted | productionLogin.jsx line 140, AccountActionPage.jsx line 39 |
| G.8.9 | Session revocation after successful reset | User sessions revoked | Sessions remain valid | accountController.js line 331 |

--- G.9 Session Security ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.9.1 | Cookie httpOnly: true | JavaScript cannot read cookie | cookie accessible via document.cookie | sessionCookie.js line 3 |
| G.9.2 | Cookie sameSite: lax | Cross-site requests don't send cookie | cookie sent cross-site | sessionCookie.js line 5 |
| G.9.3 | Cookie secure (non-dev) | secure flag set in production/test | secure missing in production | sessionCookie.js line 4 |
| G.9.4 | Expired session rejected | expiresAt in past → 401 | Expired session authorized | authMiddleware requireAuth |
| G.9.5 | Revoked session rejected | revokedAt not null → 401 | Revoked session authorized | Session schema, requireAuth queries revokedAt: null |

--- G.10 Cookie Configuration ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.10.1 | httpOnly flag | true | false or missing | sessionCookie.js line 3 |
| G.10.2 | sameSite flag | lax | none/strict (unexpected) | sessionCookie.js line 5 |
| G.10.3 | secure flag (non-dev) | true in production/test | false in production | sessionCookie.js line 4 |

--- G.11 CORS ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.11.1 | Production has no implicit origins | Empty allowlist in production | Origins present without explicit config | securityMiddleware.getAllowedOrigins() line 6-7 |
| G.11.2 | credentials: true with origin validation | Credentials only for allowed origins | Credentials for all origins | securityMiddleware.js lines 17-16 |
| G.11.3 | Preflight OPTIONS handled | OPTIONS responds correctly | OPTIONS blocked or 500 | securityMiddleware.corsMiddleware |

--- G.12 File Uploads ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.12.1 | File type validation | Only PDF, JPEG, PNG accepted | Executable/other types accepted | employeeController.js line 88-92, rawDocument middleware |
| G.12.2 | File size limit (10MB) | Files >10MB rejected | Large files accepted | employeeRoutes.js line 6 |
| G.12.3 | Safe filenames | Storage keys sanitized | Original filenames used as storage keys | employeeController.js line 97, employeeDocumentStorage |

--- G.13 Sensitive Data Exposure ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.13.1 | No plaintext password in localStorage | 0 matches in frontend source | Password in localStorage | security-review.test.js lines 16-42 |
| G.13.2 | No token/password in error responses | Generic messages only | Token/password in error body | passwordReset.test.js lines 766-792 |
| G.13.3 | CSP report logs sanitized metadata only | { receivedAt, hasReport } | document URIs, referrers, blocked URIs logged | cspController.js lines 55-62, 148 |
| G.13.4 | Salaries replaced with ₹— in frontend | Salary cells show ₹— | Raw salary values in frontend | src/main.jsx lines 4052, 4278, 5511 |

--- G.14 Secrets Management ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.14.1 | No credentials in frontend bundles | 0 secrets in frontend source | API keys/passwords in frontend | src/lib/apiClient.js, src/productionLogin.jsx |
| G.14.2 | env var handling (no hardcoded secrets) | Secrets from process.env only | Hardcoded secrets in source | server/config/db.js, server/services/rateLimitService.js |
| G.14.3 | stage3a-test-credentials.env git-ignored | File in .gitignore, untracked | File tracked by git | .gitignore line 20, git ls-files |
| G.14.4 | No committed MongoDB Atlas credentials | .env not tracked by git | .env in git index | git ls-files .env (currently tracked — REMEDIATE) |

--- G.15 Dependency Vulnerabilities ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.15.1 | package.json dependencies reviewed | No known vulnerable versions | Vulnerable packages present | package.json, server/package.json |
| G.15.2 | ESLint security rules | No security lint errors | Security issues flagged | eslint.config.js |

--- G.16 API Abuse ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.16.1 | Rate limiting threshold enforcement | Threshold enforced per IP/account | Threshold not enforced | loginRateLimit.js |
| G.16.2 | Request size limits | 100KB body limit, 10MB file limit | No size limits | server/app.js line 26, employeeRoutes.js line 6 |

--- G.17 Database Privileges ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.17.1 | Staging uses least-privilege user | Staging user has minimal permissions | Staging user has admin privileges | stage3a-test-credentials.env |
| G.17.2 | Production credentials not in staging | Staging config references staging DB only | Production URI in staging config | server/config/db.js ENV_DB_MAP |

--- G.18 Backup Access ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.18.1 | Staging backup isolation | Staging backups separate from production | Staging backups accessible from production | mongodump-backup.js (not yet executable) |

--- G.19 Infrastructure Exposure ---

| # | Check | Pass Criteria | Fail Criteria | Source |
|---|-------|--------------|---------------|--------|
| G.19.1 | No production access from staging | Staging cannot reach production DB | Staging can reach production | server/config/db.js ENV_DB_MAP isolation |
| G.19.2 | Production Atlas forbidden for staging/test | isProductionAtlasUri() rejects production URI | Staging connects to production | server/config/db.js lines 74-86 |

================================================================================
PHASE H — FUNCTIONAL TESTING PLAN
================================================================================

Test environment: Staging (not yet provisioned). These are test scenarios to be executed once staging is available.

--- H.1 Employee Role (7 scenarios) ---

| # | Scenario | Steps | Expected Result |
|---|----------|-------|-----------------|
| H.1.1 | Login/logout, session management | Navigate to login, enter valid credentials, submit, verify dashboard loads, click logout, verify redirect to login | HTTP 200, dashboard loads, session cookie set, logout clears session, subsequent API calls 401 |
| H.1.2 | Dashboard | Access dashboard, verify projects, production, earnings, attendance, leave widgets | All widgets render with own data only |
| H.1.3 | Production submission | Navigate to production, select current date, project/sub-project, enter quantity, submit | Submission created, status "Submitted", appears in queue |
| H.1.4 | Leave application | Navigate to leave, select dates, type, reason, submit | Leave record created, status "Pending" |
| H.1.5 | Grievance submission | Navigate to grievances, fill form, submit | Grievance created, status "Open" |
| H.1.6 | Payslip view/download (own only) | Navigate to payslips, view own payslip, click download | PDF downloaded, contains own data only |
| H.1.7 | Password reset | Request reset, receive token, complete reset with new password (15-72 chars), sign in with new password | Reset successful, new password works, old sessions revoked |

--- H.2 QC Reviewer Role (5 scenarios) ---

| # | Scenario | Steps | Expected Result |
|---|----------|-------|-----------------|
| H.2.1 | Login | Navigate to login, enter QC credentials | Dashboard loads, QC role visible |
| H.2.2 | Pending production queue | Navigate to QC review, view pending productions | Only assigned project/sub-project records shown |
| H.2.3 | Approve production | Select submitted production, approve with quantity | Status "Approved", audit event recorded |
| H.2.4 | Reject production with reason | Select submitted production, reject with reason | Status "Rejected", reason stored, employee notified |
| H.2.5 | Partially approve production | Select submitted production, approve partial quantity | Status "Approved", only approvedQuantity counts in payroll |
| H.2.6 | View audit history | Navigate to audit history, view QC actions | All QC actions logged with timestamps |

--- H.3 Project Manager Role (6 scenarios) ---

| # | Scenario | Steps | Expected Result |
|---|----------|-------|-----------------|
| H.3.1 | Login | Navigate to login, enter PM credentials | Dashboard loads, PM role visible |
| H.3.2 | Create project | Navigate to projects, create new project | Project created, PM assigned as owner |
| H.3.3 | Create sub-project | Navigate to project, create sub-project | Sub-project created under project |
| H.3.4 | Set targets | Navigate to project targets, set monthly targets | Targets saved, visible in project view |
| H.3.5 | Assign employees | Navigate to project assignments, assign employees | Employees can only be assigned within scope |
| H.3.6 | Review production | Navigate to project reports, view production progress | Project-scoped data only, cross-project → 403 |

--- H.4 HR Role (7 scenarios) ---

| # | Scenario | Steps | Expected Result |
|---|----------|-------|-----------------|
| H.4.1 | Login | Navigate to login, enter HR credentials | Dashboard loads, HR role visible |
| H.4.2 | Employee registration review | Navigate to invitations, review pending invitations, approve/reject | Invitation status updated, account created on approval |
| H.4.3 | Document review/verification | Navigate to documents, verify uploaded documents | Document verification status updated |
| H.4.4 | Attendance management | Navigate to attendance, view/manage attendance records | HR can view all attendance records |
| H.4.5 | Leave approval | Navigate to leave, view pending requests, approve/reject | Leave status updated, audit event recorded |
| H.4.6 | Grievance resolution | Navigate to grievances, resolve submitted grievances | Grievance status updated, employee notified |
| H.4.7 | Payslip generation | Navigate to payroll, generate payslips for employees | Payslips generated, PDF available |
| H.4.8 | Payroll access (payroll:prepare) | Navigate to payroll reports, view cross-employee payroll | HR can view all employee payroll data |

--- H.5 Admin Role (5 scenarios) ---

| # | Scenario | Steps | Expected Result |
|---|----------|-------|-----------------|
| H.5.1 | Login | Navigate to login, enter Admin credentials | Dashboard loads, Admin role visible |
| H.5.2 | Project unit cost configuration | Navigate to project costs, configure unit costs | Costs saved, used in payroll calculations |
| H.5.3 | Earnings/revenue reports | Navigate to reports, view earnings/revenue | Reports generated with accurate data |
| H.5.4 | Payroll access | Navigate to payroll, view all employee payroll | Admin can view all payroll data (wildcard "*") |
| H.5.5 | Administrative reporting | Navigate to admin reports, view system metrics | System reports generated |

--- H.6 Cross-Role Security Tests (Critical) ---

| # | Scenario | Steps | Expected Result |
|---|----------|-------|-----------------|
| H.6.1 | Employee accessing another employee's record | Login as Employee, GET /employees/:otherId | HTTP 403 FORBIDDEN |
| H.6.2 | Employee downloading another employee's payslip | Login as Employee, GET /payslips/:otherId/download | HTTP 403 FORBIDDEN |
| H.6.3 | Direct API calls with manipulated record identifiers | GET /employees/:manipulatedId as any role | HTTP 400/404/403 |
| H.6.4 | Cross-project access by PM | Login as PM, access unassigned project | HTTP 403 FORBIDDEN |
| H.6.5 | QC/PM accessing payroll | Login as QC/PM, access payroll endpoints | HTTP 403 FORBIDDEN |

--- H.7 Payroll Reconciliation Scenarios (12 scenarios) ---

| # | Scenario | Steps | Expected Result |
|---|----------|-------|-----------------|
| H.7.1 | Production below target → achievement < 100% | Submit production below target, run payroll | achievementPercent < 100, baseEarning proportional |
| H.7.2 | Production exactly at target → achievement = 100% | Submit production at target, run payroll | achievementPercent = 100, baseEarning = full |
| H.7.3 | Production above target → achievement > 100%, capped at 100% | Submit production above target, run payroll | achievementPercent > 100 (uncapped), baseEarning capped at 100% |
| H.7.4 | Zero adjusted target → flagged for review | Set target to 0, submit production, run payroll | flagForReview = true, INVALID_QUANTITY |
| H.7.5 | Partial QC approval → only approved quantity counts | Submit production, QC approves partial quantity, run payroll | Only approvedQuantity counts in achievement |
| H.7.6 | Rejected production → excluded from achievement | Submit production, QC rejects, run payroll | Rejected production excluded from achievement |
| H.7.7 | Pending production → excluded from achievement | Submit production, leave pending, run payroll | Pending production excluded from achievement |
| H.7.8 | Employee leave → target adjustment | Submit leave, run payroll | dayFraction/dayEquivalent applied to target |
| H.7.9 | Multi-day leave → day equivalent calculation | Submit multi-day leave, run payroll | dayEquivalent = 1.0 (Full) or 0.5 (Half) |
| H.7.10 | Multiple projects with different targets/unit costs | Submit production across projects, run payroll | Per-project targets and unit costs applied |
| H.7.11 | Mid-month joining/exit → prorated targets | Employee joins/exits mid-month, run payroll | Targets prorated by employment period |
| H.7.12 | Rounding and decimal precision | Submit production with fractional quantities, run payroll | Decimal128 precision, ROUND_HALF_UP rounding |

--- H.8 Accessibility Checklist (WCAG 2.1 AA) ---

| # | Check | Pass Criteria | Status |
|---|-------|--------------|--------|
| H.8.1 | Keyboard navigation | All interactive elements reachable via Tab | NOT VERIFIED (requires live frontend) |
| H.8.2 | Visible focus | Focus indicator visible on focused elements | NOT VERIFIED |
| H.8.3 | Colour contrast | Text meets WCAG AA contrast ratios (4.5:1) | NOT VERIFIED |
| H.8.4 | Form labels | All form fields have associated labels | PARTIAL (productionLogin.jsx lines 200-202 have labels) |
| H.8.5 | Accessible errors | Error messages associated with fields, role="alert" | PARTIAL (LoginPage.jsx lines 97-102) |
| H.8.6 | Screen-reader support | Semantic HTML, ARIA attributes where needed | PARTIAL (role="status", aria-label present) |
| H.8.7 | Responsive layouts | Layout adapts to different screen sizes | NOT VERIFIED |

--- H.9 Performance Test Plan ---

| # | Test | Objective | Pass Criteria | Status |
|---|------|-----------|---------------|--------|
| H.9.1 | API response times | Measure response times for key endpoints | < 2s for 95th percentile | NOT VERIFIED |
| H.9.2 | Database query performance | Measure query times with realistic data volume | < 500ms for indexed queries | NOT VERIFIED |
| H.9.3 | Error rates | Measure error rates under load | < 1% error rate | NOT VERIFIED |
| H.9.4 | Resource consumption | Monitor CPU, memory, database connections | Within staging limits | NOT VERIFIED |
| H.9.5 | Concurrent production submissions | 50+ concurrent employees submitting production | All submissions processed, no data corruption | PARTIAL (unit-tested via concurrency tests) |
| H.9.6 | Concurrent dashboard access | 50+ concurrent users accessing dashboard | All dashboards load within 2s | NOT VERIFIED |

================================================================================
TEST EXECUTION GATE
================================================================================

All Phase G security checks and Phase H functional tests must PASS on staging before production deployment consideration. The following release blockers (from Phase J6) must be remediated first:

| # | Blocker | Severity | Required Action |
|---|---------|----------|-----------------|
| 1 | MongoDB Atlas credentials committed in .env | CRITICAL | Remove .env from git tracking, rotate credentials, create .env.example |
| 2 | Production rate limiter not wired in app.js | HIGH | Wire attachMongoRateLimiter into app.js, configure Cloudflare bindings |
| 3 | autoIndex: false on all 18 Mongoose models | MEDIUM | Create all production indexes via migration script |
| 4 | .env.example does not exist | MEDIUM | Create .env.example with placeholder values |

================================================================================
CONSTRAINTS COMPLIANCE
================================================================================

- No file modifications without VT-Chief coordination ✅ (plan document only)
- No commits or pushes ✅
- No database access for modification ✅
- No deployment ✅
- No secret exposure ✅ (no credentials printed or transmitted)
- No live testing (staging not yet provisioned) ✅

================================================================================
END OF PHASE G & H PLANNING DOCUMENT
================================================================================
