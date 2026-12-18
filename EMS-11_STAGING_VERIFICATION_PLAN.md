VIDYAA TECH — EMS MANDATE V2.0 — STAGING DEPLOYMENT: INDEPENDENT VERIFICATION PLAN
Owner: VT-QA (@qa-and-security-engineer)
Repo: C:/Users/admin/Documents/Employee Dashboard, branch ems-cloudflare-deployment
Status: PREPARATION ONLY — no live testing, no file modifications, no commits/pushes, no database access, no deployment, no secret exposure

================================================================================
1. DOCUMENT PURPOSE
================================================================================

This plan defines independent verification test cases for the complete EMS staging
deployment. VT-QA will execute these tests against the live staging environment once
provisioned. Implementation agents (VT-Backend, VT-Frontend, VT-DevOps) must NOT
self-certify — VT-QA performs independent verification against actual observed
behaviour.

Constraints: No source file modifications. No commits or pushes. No database
access for modification. No secret exposure. Independent verification only.

================================================================================
2. STAGING ENVIRONMENT CHARACTERISTICS (FREE TIER)
================================================================================

| Component | Specification | Limitation |
|-----------|--------------|------------|
| Frontend | Cloudflare Pages Free | 500 builds/month; 20,000 requests/day; no custom domain SSL management |
| Backend | Render Web Service Free | 512 MB RAM; cold start 10-30s after 15 min idle; sleeps after inactivity |
| Database | MongoDB Atlas M0 Shared | 512 MB storage; shared compute tier; no dedicated shards; rate limits apply |
| CI/CD | GitHub Actions (if committed) | Free tier minutes; no self-hosted runners |
| Auth | Cookie-session (ems_session) | httpOnly, sameSite=lax, secure (non-dev) |
| Rate Limiting | MongoDB-backed shared store | Fail-closed: 503 if shared limiter unavailable in production |
| CSP | Report-Only mode | Reports collected at /api/v1/csp/report; policy not enforced |

Expected behaviours to account for in tests:
- First request to backend after idle period may take 10-30s (cold start)
- Do not interpret cold-start delays as API failures
- MongoDB M0 may throttle under concurrent write load; retry with backoff

================================================================================
3. ROLE-BASED ACCESS MATRIX
================================================================================

| Permission | Admin | HR | Project Manager | QC Reviewer | Employee |
|------------|-------|----|-----------------|-------------|----------|
| employees:read | ✅ (*) | ✅ | ❌ | ❌ | ❌ (self only via profile:read:self) |
| employees:manage | ✅ (*) | ✅ | ❌ | ❌ | ❌ |
| profile:read:self | ✅ | ✅ | ✅ | ✅ | ✅ |
| profile:update:self | ✅ | ✅ | ✅ | ✅ | ✅ |
| production:submit:self | ❌ | ❌ | ❌ | ❌ | ✅ |
| production:read:self | ✅ | ✅ | ✅ | ✅ | ✅ |
| production:read:scoped | ❌ | ❌ | ✅ | ❌ | ❌ |
| production:review:assigned | ❌ | ❌ | ❌ | ✅ | ❌ |
| payroll:prepare | ✅ (*) | ✅ | ❌ | ❌ | ❌ |
| payroll:read | ✅ (*) | ✅ | ❌ | ❌ | ❌ |
| payroll:read:self | ✅ | ✅ | ✅ | ✅ | ✅ |
| payslips:manage | ✅ (*) | ✅ | ❌ | ❌ | ❌ |
| payslips:read:self | ✅ | ✅ | ✅ | ✅ | ✅ |
| reports:hr | ✅ (*) | ✅ | ❌ | ❌ | ❌ |
| reports:qc | ✅ (*) | ❌ | ❌ | ✅ | ❌ |
| reports:projects:scoped | ✅ (*) | ❌ | ✅ | ❌ | ❌ |
| onboarding:manage | ✅ (*) | ✅ | ❌ | ❌ | ❌ |
| documents:verify | ✅ (*) | ✅ | ❌ | ❌ | ❌ |
| attendance:manage | ✅ (*) | ✅ | ❌ | ❌ | ❌ |
| leave:manage | ✅ (*) | ✅ | ❌ | ❌ | ❌ |
| leave:request:self | ✅ | ✅ | ✅ | ✅ | ✅ |
| grievances:manage | ✅ (*) | ✅ | ❌ | ❌ | ❌ |
| grievances:create:self | ✅ | ✅ | ✅ | ✅ | ✅ |
| accounts:invite | ✅ (*) | ✅ | ❌ | ❌ | ❌ |
| accounts:suspend | ✅ (*) | ✅ | ❌ | ❌ | ❌ |

(*) Admin has wildcard "*" permission — access to all.

Cross-cutting denial rules:
- Employee accessing another employee's record → 403 FORBIDDEN
- Employee downloading another employee's payslip → 403 FORBIDDEN
- QC/PM accessing payroll endpoints → 403 FORBIDDEN
- Direct API with manipulated ObjectId → 400/404/403
- QC accessing projects outside assignment scope → 403 FORBIDDEN

================================================================================
4. VERIFICATION AREA 1: AUTHENTICATION AND ROLE PERMISSIONS
================================================================================

| ID | Test Case | Steps | Expected Result | Pass/Fail Criteria | Evidence Required |
|----|-----------|-------|-----------------|-------------------|-------------------|
| AUTH-01 | Login as Admin | Navigate to login, enter Admin credentials, submit | HTTP 200, session cookie set, redirect to dashboard, Admin role visible | PASS if session cookie (httpOnly, sameSite=lax, secure) set and dashboard loads | Screenshot of dashboard; cookie attributes |
| AUTH-02 | Login as HR | Same as AUTH-01 with HR credentials | HTTP 200, HR role visible | PASS if HR dashboard loads | Screenshot |
| AUTH-03 | Login as Project Manager | Same with PM credentials | HTTP 200, PM role visible | PASS if PM dashboard loads | Screenshot |
| AUTH-04 | Login as QC Reviewer | Same with QC credentials | HTTP 200, QC role visible | PASS if QC dashboard loads | Screenshot |
| AUTH-05 | Login as Employee | Same with Employee credentials | HTTP 200, Employee role visible | PASS if Employee dashboard loads | Screenshot |
| AUTH-06 | Logout | Click logout, verify redirect to login | Session revoked, subsequent API calls return 401 | PASS if cookie cleared and 401 on protected endpoint | Network tab showing 401 |
| AUTH-07 | Session expiry | Wait for session TTL (28800s) or manipulate cookie expiry | Expired session → 401 on API call | PASS if expired session rejected | Console/network evidence |
| AUTH-08 | Invalid login | Enter wrong password | HTTP 401, generic error message | PASS if no account enumeration | Response body |
| AUTH-09 | Password reset flow | Request reset, receive token, complete reset with 15-72 char password | Reset successful, new password works, old sessions revoked | PASS if new password authenticates | Screenshot of success |
| AUTH-10 | GET /password/reset/complete does not exist | GET the reset complete endpoint | Route does not exist (404 or method not allowed) | PASS if endpoint not accessible | Network 404/405 |
| AUTH-11 | Role-based API enforcement | As Employee, call GET /api/v1/employees/:otherId | HTTP 403 FORBIDDEN | PASS if 403 returned | Network response |
| AUTH-12 | Role-based API enforcement | As QC, call GET /api/v1/payroll | HTTP 403 FORBIDDEN | PASS if 403 returned | Network response |

================================================================================
5. VERIFICATION AREA 2: EMPLOYEE ONBOARDING
================================================================================

| ID | Test Case | Steps | Expected Result | Pass/Fail Criteria | Evidence Required |
|----|-----------|-------|-----------------|-------------------|-------------------|
| ONB-01 | Invite new employee | HR sends invitation email | Invitation email sent, invitation record created | PASS if invitation token generated | Email log / API response |
| ONB-02 | Accept invitation | Click link, set password (15-72 chars) | Account activated, sign-in works with new password | PASS if login succeeds | Screenshot |
| ONB-03 | Document upload | Upload PDF document (under 10MB) | Document stored, verification status "Pending" | PASS if document stored | File metadata |
| ONB-04 | Document verification | HR verifies uploaded document | Status changes to "Verified"/"Rejected", audit event recorded | PASS if status updated | Audit log |
| ONB-05 | Employee activation | HR approves onboarding | Employment status becomes "Active" | PASS if status updated | Employee record |
| ONB-06 | Employee termination | HR terminates employee | Status becomes "Terminated", account suspended | PASS if status updated | Employee record |
| ONB-07 | Document type validation | Upload non-PDF/JPEG/PNG file | Rejected with 400 INVALID_DOCUMENT | PASS if rejected | Response body |
| ONB-08 | Document size validation | Upload file over 10MB | Rejected with 400 | PASS if rejected | Response body |

================================================================================
6. VERIFICATION AREA 3: PROJECT AND EMPLOYEE ASSIGNMENT
================================================================================

| ID | Test Case | Steps | Expected Result | Pass/Fail Criteria | Evidence Required |
|----|-----------|-------|-----------------|-------------------|-------------------|
| PRJ-01 | Create project (Admin/HR) | Navigate to projects, create new project | Project created, appears in project list | PASS if project visible | Project list |
| PRJ-02 | Create sub-project | Navigate to project, create sub-project | Sub-project created under project | PASS if sub-project visible | Project detail |
| PRJ-03 | Set targets | Navigate to project targets, set monthly targets | Targets saved, visible in project view | PASS if targets displayed | Target view |
| PRJ-04 | Assign employee to project | HR/PM assigns employee to project/sub-project | Assignment recorded, employee visible in project | PASS if assignment created | Assignment record |
| PRJ-05 | PM cannot assign outside scope | PM tries to assign employee outside their projects | 403 FORBIDDEN | PASS if 403 returned | Network response |
| PRJ-06 | Project unit cost configuration | Admin configures unit costs for project | Costs saved, used in payroll calculations | PASS if costs stored | Cost config view |

================================================================================
7. VERIFICATION AREA 4: PRODUCTION SUBMISSION
================================================================================

| ID | Test Case | Steps | Expected Result | Pass/Fail Criteria | Evidence Required |
|----|-----------|-------|-----------------|-------------------|-------------------|
| PROD-01 | Submit production (current date) | Navigate to production, select current date, project/sub-project, enter quantity, submit | Submission created, status "Draft" | PASS if submission created | Submission record |
| PROD-02 | Submit future date rejected | Select future date, submit | Rejected with INVALID_PRODUCTION_DATE | PASS if rejected | Response body |
| PROD-03 | Zero quantity without remarks rejected | Enter quantity 0, no remarks | Rejected with INVALID_QUANTITY | PASS if rejected | Response body |
| PROD-04 | Zero quantity with remarks accepted | Enter quantity 0, add remarks | Submission created as Draft | PASS if accepted | Submission record |
| PROD-05 | Duplicate submission rejected | Submit same employee+assignment+date twice | Second submission rejected with DUPLICATE_PRODUCTION | PASS if rejected | Response body |
| PROD-06 | Submit for another employee | Employee tries to submit for another employee | 403 FORBIDDEN / 404 NOT_FOUND | PASS if rejected | Network response |
| PROD-07 | Production history | Navigate to history, view past submissions | All past submissions visible with status | PASS if history displayed | History view |

================================================================================
8. VERIFICATION AREA 5: QC REVIEW
================================================================================

| ID | Test Case | Steps | Expected Result | Pass/Fail Criteria | Evidence Required |
|----|-----------|-------|-----------------|-------------------|-------------------|
| QC-01 | Login as QC | Navigate to login, enter QC credentials | Dashboard loads, QC role visible | PASS if QC dashboard loads | Screenshot |
| QC-02 | View pending production queue | Navigate to QC review, view pending productions | Only assigned project/sub-project records shown | PASS if scoped queue | Queue view |
| QC-03 | Approve production | Select submitted production, approve with quantity | Status "Approved", audit event recorded | PASS if status updated | Submission record |
| QC-04 | Reject production with reason | Select submitted production, reject with reason | Status "Rejected", reason stored | PASS if status updated | Submission record |
| QC-05 | Partially approve production | Select submitted production, approve partial quantity | Status "Partially Approved", approvedQuantity stored | PASS if status updated | Submission record |
| QC-06 | Approve quantity exceeds production quantity rejected | Try to approve more than production quantity | Rejected with INVALID_QUANTITY | PASS if rejected | Response body |
| QC-07 | QC out of scope rejected | QC tries to approve record outside assignment scope | 403 FORBIDDEN | PASS if 403 returned | Network response |
| QC-08 | Audit history | Navigate to QC audit history, view QC actions | All QC actions logged with timestamps | PASS if history displayed | Audit history |

================================================================================
9. VERIFICATION AREA 6: ATTENDANCE AND LEAVE
================================================================================

| ID | Test Case | Steps | Expected Result | Pass/Fail Criteria | Evidence Required |
|----|-----------|-------|-----------------|-------------------|-------------------|
| ATT-01 | Check-in/check-out | Employee checks in, later checks out | Attendance record created with timestamps | PASS if record created | Attendance view |
| ATT-02 | QC/PM cannot check-in | QC/PM tries to check in | 403 FORBIDDEN | PASS if rejected | Network response |
| ATT-03 | Apply for leave | Employee applies for leave with dates, type, reason | Leave record created, status "Pending" | PASS if leave created | Leave record |
| ATT-04 | HR approves leave | HR views pending leave, approves with reason | Leave status "Approved" | PASS if status updated | Leave record |
| ATT-05 | Multi-day leave calculation | Apply for multi-day leave, verify day equivalent | dayFraction Full=1.0, Half=0.5 | PASS if calculation correct | Leave record |
| ATT-06 | Leave overlap prevention | Try to apply for overlapping leave | 409 LEAVE_OVERLAP | PASS if rejected | Response body |

================================================================================
10. VERIFICATION AREA 7: GRIEVANCES
================================================================================

| ID | Test Case | Steps | Expected Result | Pass/Fail Criteria | Evidence Required |
|----|-----------|-------|-----------------|-------------------|-------------------|
| GRV-01 | Submit grievance | Employee submits grievance form | Grievance created, status "Open" | PASS if grievance created | Grievance record |
| GRV-02 | HR resolves grievance | HR views pending grievances, resolves | Grievance status updated, employee notified | PASS if status updated | Grievance record |
| GRV-03 | QC/PM denied grievance access | QC/PM tries to access grievance endpoints | 403 FORBIDDEN | PASS if rejected | Network response |

================================================================================
11. VERIFICATION AREA 8: PAYROLL CALCULATIONS
================================================================================

| ID | Test Case | Steps | Expected Result | Pass/Fail Criteria | Evidence Required |
|----|-----------|-------|-----------------|-------------------|-------------------|
| PAY-01 | Production below target | Submit production below target, run payroll | achievementPercent < 100 | PASS if < 100% | Payroll record |
| PAY-02 | Production at target | Submit production at target, run payroll | achievementPercent = 100 | PASS if = 100% | Payroll record |
| PAY-03 | Production above target | Submit production above target, run payroll | achievementPercent > 100 (uncapped), baseEarning capped at 100% | PASS if achievement > 100% but earning capped | Payroll record |
| PAY-04 | Zero target flagged | Set target to 0, submit production, run payroll | flagForReview = true, reviewReasons includes "ZERO_TARGET" | PASS if flagged | Payroll record |
| PAY-05 | Partial QC approval | Submit production, QC approves partial quantity, run payroll | Only approvedQuantity counts in achievement | PASS if only approved qty counts | Payroll record |
| PAY-06 | Rejected production excluded | Submit production, QC rejects, run payroll | Rejected production excluded from achievement | PASS if excluded | Payroll record |
| PAY-07 | Pending production excluded | Submit production, leave pending, run payroll | Pending production excluded | PASS if excluded | Payroll record |
| PAY-08 | Prorated targets | Employee joins/exits mid-month, run payroll | Targets prorated by employment period | PASS if prorated | Payroll record |
| PAY-09 | Decimal precision | Submit production with fractional quantities, run payroll | Decimal128 precision, ROUND_HALF_UP rounding | PASS if precision correct | Payroll record |
| PAY-10 | QC-only quantities count | Submit production, only Approved/Partially Approved counts | Draft/Submitted/Rejected excluded | PASS if only approved counts | Payroll record |

================================================================================
12. VERIFICATION AREA 9: PAYSLIP ACCESS RESTRICTIONS
================================================================================

| ID | Test Case | Steps | Expected Result | Pass/Fail Criteria | Evidence Required |
|----|-----------|-------|-----------------|-------------------|-------------------|
| PAYSLIP-01 | Employee views own payslip | Employee navigates to payslips, views own | Own payslip data displayed | PASS if own data shown | Payslip view |
| PAYSLIP-02 | Employee downloads own payslip | Employee clicks download | PDF downloaded with own data | PASS if download succeeds | Downloaded file |
| PAYSLIP-03 | Employee downloads another's payslip | Employee tries GET /api/v1/payslips/:otherId/download | 403 FORBIDDEN | PASS if 403 returned | Network response |
| PAYSLIP-04 | HR downloads any payslip | HR navigates to payslips, downloads any employee's | PDF downloaded | PASS if download succeeds | Downloaded file |
| PAYSLIP-05 | Admin downloads any payslip | Admin downloads any employee's payslip | PDF downloaded | PASS if download succeeds | Downloaded file |
| PAYSLIP-06 | QC downloads payslip | QC tries to download payslip | 403 FORBIDDEN | PASS if 403 returned | Network response |
| PAYSLIP-07 | PM downloads payslip | PM tries to download payslip | 403 FORBIDDEN | PASS if 403 returned | Network response |

================================================================================
13. VERIFICATION AREA 10: SECURITY AND CROSS-ROLE ACCESS
================================================================================

| ID | Test Case | Steps | Expected Result | Pass/Fail Criteria | Evidence Required |
|----|-----------|-------|-----------------|-------------------|-------------------|
| SEC-01 | Employee cross-record access | Employee GET /employees/:otherId | 403 FORBIDDEN | PASS if 403 | Network response |
| SEC-02 | Employee cross-employee payslip | Employee GET /payslips/:otherId/download | 403 FORBIDDEN | PASS if 403 | Network response |
| SEC-03 | Manipulated ObjectId | GET /employees/:invalidObjectId | 400/404 | PASS if 400/404 | Network response |
| SEC-04 | Rate limiting (per-IP) | Multiple rapid login attempts from same IP | 429 after threshold, Retry-After header | PASS if 429 with Retry-After | Network response |
| SEC-05 | Rate limiting (per-account) | Multiple rapid login attempts for same account | 429 after threshold | PASS if 429 | Network response |
| SEC-06 | Rate limiting fail-closed | Backend without shared rate limiter in production | 503 LOGIN_RATE_LIMITER_UNAVAILABLE | PASS if 503 | Network response |
| SEC-07 | CSRF origin validation | POST /api/* with untrusted Origin header | 403 UNTRUSTED_ORIGIN | PASS if 403 | Network response |
| SEC-08 | CSP Report-Only header | Any response | Content-Security-Policy-Report-Only header present | PASS if header present | Response headers |
| SEC-09 | No unsafe-inline/unsafe-eval | CSP header inspection | Neither unsafe-inline nor unsafe-eval present | PASS if absent | Response headers |
| SEC-10 | Authentication middleware | Unauthenticated POST /api/* | 401 UNAUTHORIZED | PASS if 401 | Network response |
| SEC-11 | Session revocation | Revoke session, try API call | 401 | PASS if 401 | Network response |
| SEC-12 | Cookie attributes | Inspect ems_session cookie | httpOnly=true, sameSite=lax, secure (non-dev) | PASS if all set | Cookie attributes |

================================================================================
14. VERIFICATION AREA 11: RESPONSIVE LAYOUTS AND ACCESSIBILITY (WCAG 2.1 AA)
================================================================================

| ID | Test Case | Steps | Expected Result | Pass/Fail Criteria | Evidence Required |
|----|-----------|-------|-----------------|-------------------|-------------------|
| ACC-01 | Keyboard navigation | Tab through all interactive elements | All elements reachable via keyboard | PASS if all reachable | Keyboard test |
| ACC-02 | Visible focus | Tab through elements, observe focus indicator | Focus indicator visible on focused elements | PASS if visible | Screenshot |
| ACC-03 | Colour contrast | Inspect text/background contrast ratios | WCAG AA (4.5:1) met | PASS if contrast adequate | Contrast checker |
| ACC-04 | Form labels | Inspect all form fields | Each field has associated label | PASS if all labeled | DOM inspection |
| ACC-05 | Accessible errors | Trigger form validation error | Error message associated with field, role="alert" | PASS if error accessible | DOM inspection |
| ACC-06 | Screen-reader support | Inspect ARIA attributes | ARIA attributes present where needed | PASS if ARIA present | DOM inspection |
| ACC-07 | Responsive layouts | View on different screen sizes | Layout adapts to screen size | PASS if responsive | Screenshots |

================================================================================
15. VERIFICATION AREA 12: API ERRORS AND DATABASE RELIABILITY
================================================================================

| ID | Test Case | Steps | Expected Result | Pass/Fail Criteria | Evidence Required |
|----|-----------|-------|-----------------|-------------------|-------------------|
| API-01 | Invalid JSON body | Send malformed JSON to POST endpoint | 400 MALFORMED_PAYLOAD | PASS if 400 | Network response |
| API-02 | Missing required field | POST without required field | 400 VALIDATION_ERROR | PASS if 400 | Network response |
| API-03 | Database connectivity | Hit any authenticated endpoint | Response received (not 500 DB error) | PASS if responsive | Network response |
| API-04 | Query performance | Hit complex query endpoint | Response < 2s (95th percentile) | PASS if < 2s | Timing |
| API-05 | Error format | Any error response | JSON with success:false, code, message | PASS if format correct | Response body |
| API-06 | Cold start | First request after idle period | Response within 30s | PASS if < 30s | Timing |

================================================================================
16. PASS/FAIL CRITERIA SUMMARY
================================================================================

| Status | Definition |
|--------|------------|
| PASS | All steps completed, expected result matches actual behaviour |
| FAIL | Any step fails, or actual behaviour deviates from expected |
| PARTIAL | Some steps pass but material gaps remain (document specific gaps) |
| NOT VERIFIED | Test could not be executed (e.g., staging not provisioned) |

**Blocking failures (must be resolved before production consideration):**
- Any cross-role access that should be denied but succeeds (403 expected, 200 received)
- Any salary exposure to unauthorized roles
- Any IDOR vulnerability (manipulated ID returns data)
- Rate limiting not enforced in production
- CSP header missing
- Payroll calculation errors (wrong quantities, wrong achievement %)

**Non-blocking observations:**
- Cold start delays (expected on free tier)
- Minor UI inconsistencies (documented but not blocking)

================================================================================
17. EVIDENCE STANDARDS
================================================================================

All test results must include:
- Test ID and name
- Steps executed
- Actual result (observed behaviour)
- Expected result
- Pass/Fail/Partial determination
- Screenshot or network tab capture (for UI tests)
- Response status code and body (for API tests)
- Timestamp and tester name

No secrets, passwords, or credentials may be included in evidence.

================================================================================
18. SIGN-OFF
================================================================================

VT-QA independent verification complete. Results to be reviewed by VT-Chief before staging promotion to production.

| Role | Name | Signature | Date |
|------|------|-----------|------|
| VT-QA | @qa-and-security-engineer | | |
| VT-Chief | @vidyaa-tech--cto | | |

================================================================================
END OF STAGING VERIFICATION PLAN
================================================================================
