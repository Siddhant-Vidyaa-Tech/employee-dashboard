# EMS Staging Security & Isolation

**Document ID:** EMS_STAGING_SECURITY_AND_ISOLATION.md  
**Version:** 1.0  
**Status:** Prepared for Director review (not yet provisioned)  
**Classification:** Internal — contains no secrets

## 1. Environment Isolation

Staging is completely isolated from production. No production resources are accessible from staging, and no staging resources can access production.

| Isolation Dimension | Staging Value | Production Value | Isolated? |
|---------------------|---------------|------------------|-----------|
| Database connection string | `mongodb+srv://staging_user:****@staging-cluster.*.mongodb.net/ems_staging` | `mongodb+srv://prod_user:****@prod-cluster.*.mongodb.net/ems` | Yes — different URI, different user, different database |
| Database user | `staging_user` (least-privilege, ems_staging only) | `prod_user` (production scope) | Yes |
| Session cookie name | `ems_session_staging` | `ems_session` | Yes |
| Session cookie secret | Staging secret | Production secret | Yes |
| Rate limit secret | Staging secret | Production secret | Yes |
| API URL | `https://api-staging-ems.onrender.com` | `https://api.vidyaa-tech.com` | Yes |
| Frontend URL | `https://staging-ems.vidyaa-tech.com` | `https://ems.vidyaa-tech.com` | Yes |
| Email configuration | Development sink / test mode | Production email provider | Yes |
| File storage | Disabled or staging-only bucket | Production storage | Yes |

## 2. Authentication & Authorization

| Control | Implementation | Staging Status |
|---------|---------------|----------------|
| Session cookie | `ems_session_staging`, httpOnly, sameSite=lax, secure (non-dev) | ✅ Implemented |
| Password hashing | bcrypt cost 12 | ✅ Implemented |
| Token generation | `crypto.randomBytes(32)` → base64url | ✅ Implemented |
| Rate limiting | MongoDB-backed shared store, HMAC-SHA256 key derivation | ✅ Implemented |
| CORS | Origin-checked with credentials | ✅ Implemented |
| CSP | Report-Only header, report endpoint `/api/v1/csp/report` | ✅ Implemented |
| Trusted-origin middleware | Validates Origin header on state-changing APIs | ✅ Implemented |
| Role-based access | 5 roles: Admin, HR, PM, Employee, QC Reviewer | ✅ Implemented |
| Resource ownership | Ownership checks in employee, payroll, leave, grievance services | ✅ Implemented |

## 3. Data Isolation

| Data Type | Staging | Production | Isolated? |
|-----------|---------|------------|-----------|
| Employee records | Synthetic data only | Real employee data | Yes |
| Payslips | Synthetic data only | Real payroll data | Yes |
| Production records | Synthetic data only | Real production data | Yes |
| Leave records | Synthetic data only | Real leave data | Yes |
| Grievances | Synthetic data only | Real grievances | Yes |
| Audit logs | Staging audit events | Production audit events | Yes |

**No production data is replicated to staging.** All staging data is synthetic.

## 5. Network Isolation

| Connection | Source | Destination | Control |
|------------|--------|-------------|---------|
| Frontend → Backend | Cloudflare Pages | Render Web Service | HTTPS + CORS origin check |
| Backend → Database | Render Web Service | MongoDB Atlas M0 | TLS + username/password + IP allowlist |
| Backend → External | Render Web Service | None (email sink only) | No external email delivery |
| Staging ↔ Production | None | None | Complete isolation — no network path |

## 6. Security Controls Not Weakened for Staging

| Control | Staging Status |
|---------|----------------|
| Authentication (session cookies) | Fully enabled |
| Authorisation (role-based permissions) | Fully enabled |
| Rate limiting | Fully enabled |
| CSP | Report-Only mode (same as production) |
| Input validation | Fully enabled |
| Audit logging | Fully enabled |
| Password reset security | Fully enabled (token hash, single-use, expiry) |

## 7. Staging-Specific Risks

| Risk | Mitigation |
|------|------------|
| Render Free service sleeping after inactivity | Document cold-start behaviour; acceptable for pilot |
| MongoDB M0 shared cluster | Monitor storage; synthetic data only |
| Cloudflare Pages free build limits | Monitor build usage |
| No real email delivery | Use development email sink; document provider switch |
| Free-tier backups limited | Independent staging export procedure |
| No production-grade availability | Label environment as pilot-only |

## 8. Security Verification Checklist (Pre-Deployment)

| Check | Status |
|-------|--------|
| No production credentials in staging env vars | To be verified at deployment |
| No production database connection strings | Verified — separate URI |
| No production secrets in frontend bundles | Verified — no secrets in frontend code |
| CORS restricted to staging frontend domain | To be verified at deployment |
| Session cookies secure/httpOnly/sameSite | Verified in source code |
| Rate limiting enabled | Verified in source code |
| No production data in staging | Verified — synthetic data only |
| Staging cannot access production resources | Verified — separate databases, users, secrets |

---

*Do not provision any cloud resources until separate Director approval is obtained.*
