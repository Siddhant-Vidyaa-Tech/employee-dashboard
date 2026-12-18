# =============================================================================
# File Storage & Email Isolation — EMS Staging Preparation
# =============================================================================
# PREPARATION ONLY — NO BUCKETS, NO EMAIL ACCOUNTS, NO SECRETS COMMITTED.
# This document describes how file storage and email are isolated for staging.
# =============================================================================

# ---------------------------------------------------------------
# 1. FILE STORAGE — CURRENT STATE (fail-closed by default)
# ---------------------------------------------------------------
# server/services/employeeDocumentStorage.js:
#   createDocumentStorage() returns { putPrivate, getPrivate }.
#   With no adapter (staging default), both methods throw:
#     Error: "Private employee document storage is not configured."
#     code: "DOCUMENT_STORAGE_UNAVAILABLE"
#     status: 503
#
# server/routes/employeeRoutes.js line 13:
#   POST /:employeeRecordId/documents — requires employees:manage (HR/Admin)
#   Uses express.raw() middleware (10 MB limit, PDF/JPEG/PNG only)
#   Calls documentStorage.putPrivate() — fails closed if storage not configured.
#
# server/controllers/employeeController.js:
#   uploadDocument() — validates MIME type + content, calls putPrivate, then
#     records document metadata in Employee.documents[] (storageKey is select:false)
#   downloadDocument() — ownership-based access, calls getPrivate, streams back
#     with Cache-Control: private, no-store
#
# → Staging default: document upload returns 503. No documents are stored.
#    No bucket creation required. No storage credentials needed.

# ---------------------------------------------------------------
# 2. FILE STORAGE — R2 EVALUATION (placeholder only, not activated)
# ---------------------------------------------------------------
# If secure isolated storage is approved, evaluate Cloudflare R2 free tier:
#   - 10 GB storage / month
#   - 1 million Class A operations / month
#   - No egress charges
#   - Private buckets only — NO public document URLs
#   - Access-controlled uploads and downloads (signed URLs or proxy via backend)
#   - File type and size validation enforced by backend (not client)
#   - Safe filenames (sanitized, no path traversal)
#
# Required env vars (placeholders only — set in platform dashboard):
#   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_ENDPOINT
#
# Do NOT create buckets yet. Do NOT commit credentials.

# ---------------------------------------------------------------
# 3. FILE STORAGE — WHAT IS FORBIDDEN
# ---------------------------------------------------------------
#   ✗ No storage on Render's ephemeral filesystem (lost on redeploy/sleep)
#   ✗ No public document URLs
#   ✗ No production storage credentials
#   ✗ No document uploads in staging until isolated storage is approved
#   ✗ No commits or pushes of credential files

# ---------------------------------------------------------------
# 4. EMAIL — CURRENT STATE (sink/test mode by default)
# ---------------------------------------------------------------
# server/services/securityEmailService.js:
#   createSecurityEmailService().isConfigured() returns true ONLY when:
#     a) SECURITY_EMAIL_ENDPOINT is https:// (no credentials in URL) AND
#        SECURITY_EMAIL_API_KEY is set, OR
#     b) Local development endpoint (http://localhost/127.0.0.1) and
#        NODE_ENV is not production/test
#
#   With no endpoint configured (staging default), send() throws:
#     Error: "Security email delivery is not configured"
#     code: "EMAIL_DELIVERY_NOT_CONFIGURED"
#
# server/controllers/accountController.js — requestPasswordReset():
#   Checks emailService.isConfigured() BEFORE creating/sending reset token.
#   If not configured: records PASSWORD_RESET_REQUESTED (NOT_ISSUED) audit event,
#     returns generic 202 "If the account is eligible, password reset instructions
#     will be sent." — no token created, no email sent, no account enumeration.
#
# → Staging default: no email is delivered. No email service account required.

# ---------------------------------------------------------------
# 5. EMAIL WORKFLOW TEST PLAN (staging, sink mode only)
# ---------------------------------------------------------------
# Each workflow must be verified with EMS_EMAIL_MODE=sink:
#
#   Workflow 1: Employee registration / invitation acceptance
#     - Trigger: HR creates invitation, employee accepts
#     - Expected: No email sent; generic invitation-accepted response
#     - Audit: no EMAIL_DELIVERY_FAILED events
#
#   Workflow 2: HR notifications (new employee, document verification)
#     - Trigger: HR uploads/verifies employee document
#     - Expected: No email sent; document metadata recorded only
#
#   Workflow 3: Password reset
#     - Trigger: employee requests reset via /api/v1/auth/password/reset/request
#     - Expected: 202 generic response; NO token created; NO email sent
#     - Audit: PASSWORD_RESET_REQUESTED (NOT_ISSUED)
#
#   Workflow 4: Leave approval / rejection
#     - Trigger: HR reviews leave request
#     - Expected: No email sent; leave status updated in DB only
#
#   Workflow 5: Grievance submission / resolution
#     - Trigger: employee submits grievance; HR resolves
#     - Expected: No email sent; grievance status updated in DB only
#
#   Workflow 6: Payslip generation / download
#     - Trigger: HR generates payslip; employee downloads
#     - Expected: No email sent; payslip PDF stored privately (if storage enabled)
#
# Verification checklist (ALL must pass):
#   [ ] No outbound network calls to real email providers
#   [ ] No messages delivered to real employee email addresses
#   [ ] All email API calls return EMAIL_DELIVERY_NOT_CONFIGURED
#   [ ] Password reset tokens NOT created in sink mode (by design)
#   [ ] Generic, non-enumerating responses to all email-triggering endpoints
#   [ ] Audit logs record email-not-configured events where applicable

# ---------------------------------------------------------------
# 6. EMAIL — SWITCHING TO PROPER PROVIDER (paid staging only)
# ---------------------------------------------------------------
# When paid staging is approved:
#   1. Provision email service account (e.g., transactional email provider)
#   2. Set SECURITY_EMAIL_ENDPOINT (https://, no credentials in URL)
#   3. Set SECURITY_EMAIL_API_KEY (via platform dashboard, never in repo)
#   4. Set EMS_EMAIL_MODE=provider
#   5. Re-run email workflow test plan with real provider (test addresses only)
#   6. Verify all six workflows deliver to test addresses
#   7. Update documentation; notify VT-QA for verification

# ---------------------------------------------------------------
# 7. ISOLATION SUMMARY
# ---------------------------------------------------------------
#   - Storage: fails closed (503) until R2 bucket + credentials approved
#   - Email: fails closed (not configured) until provider + credentials approved
#   - No production credentials in any template file
#   - No real employee emails contacted in staging
#   - No object storage buckets created
#   - No email service accounts created
#   - No commits or pushes
