VIDYAA TECH — PHASE E INDEPENDENT ARCHITECTURE REVIEW: PHASE E WORKSTREAMS
Prepared by: VT - Systems (systems-architect)
Scope: Independent architecture review of Phase E workstream plans
Constraint honored: Read-only only. No application source code modified. No files created or deleted
       except this report.
Branch verified: ems-cloudflare-deployment (48 uncommitted changes present — left untouched)
Repo: C:/Users/admin/Documents/Employee Dashboard

================================================================================
1. EXECUTIVE SUMMARY
================================================================================

This Phase E review evaluates five workstream plans against the current codebase
state:

  Workstream 1: VT-BACKEND P1 remediation plan (R1 fail-closed QC assignment,
                R4 Decimal128 consistency, R5 MongoDB transactions)
  Workstream 2: VT-DEVOPS local MongoDB installation plan (replica set rs0,
                127.0.0.1 binding, two databases, unique indexes)
  Workstream 3: VT-FRONTEND local integration preview mode (real Express API,
                server-side auth, no localStorage bypass, no devRole bypass)
  Workstream 4: CI/CD workflow file plan (no production deployment, no secrets,
                no commits)

Key findings:
- The .env file at repo root contains committed real MongoDB Atlas credentials
  (MONGODB_URI and DATABASE_URL with embedded password). This is a critical
  security risk affecting ALL workstreams.
- main.jsx uses localStorage to seed employee data — a localStorage bypass that
  conflicts with Workstream 3's "no localStorage bypass" requirement.
- .env.development sets VITE_ENABLE_DEV_ROLE_PREVIEW=true — a devRole bypass
  that conflicts with Workstream 3's "no devRole bypass" requirement.
- No .github directory exists — CI/CD workflow plan has no existing artifacts to
  review against.
- MongoDB connection uses SRV (mongodb+srv://) to Atlas — a local replica set
  (rs0 on 127.0.0.1) is a different topology requiring connection string changes.

================================================================================
2. WORKSTREAM 1: VT-BACKEND P1 REMEDIATION PLAN
================================================================================

2.1 Plan scope
--------------
The P1 plan addresses three risks carried from Phase C/D:
- R1: Fail-closed QC assignment scoping (object-level authorization)
- R4: Decimal128 consistency (replace unsafe Number() conversions)
- R5: MongoDB transactions (atomic revision + update + audit)

2.2 Current code state (as observed)
-------------------------------------
productionService.js:
- assertAssignmentScope(actor, record) exists but has skip-if-no-repo-support
  bypass: `if (!findEmployeeByUserId || !assignmentsForEmployee) return;`
- decGt/decGte helpers exist and are used in approve()/partialApprove()
- calculations(), create(), updateDraft(), payroll() still use Number()
- createRevision() runs AFTER updateReview() (orphaned fix applied)
- No MongoDB transaction wraps updateReview + createRevision + audit

2.3 Architecture-level risks in the P1 plan
-------------------------------------------

Risk W1-1 — R1 fail-closed bypass vector persists (HIGH)
  The assertAssignmentScope() method contains:
    if (!findEmployeeByUserId || !assignmentsForEmployee) return;
  If repository methods are missing (future refactor), QC scoping is silently
  skipped instead of failing closed. A fail-closed design should throw 403 or
  500 when scoping cannot be performed, not return (allowing the request).
  Recommendation: Replace the silent return with err(503, "SCOPING_UNAVAILABLE",
  "QC assignment scoping is unavailable.") or err(403, "FORBIDDEN", ...).

Risk W1-2 — R4 Decimal128 consistency incomplete (MEDIUM)
  The plan targets consistency but the observed code still uses Number() in:
    calculations(): const q = Number(qty), t = Number(target)
    create(): Number(input.quantity)===0
    updateDraft(): Number(input.quantity)===0
    payroll(): achievementPercent and baseEarning use Number()
  If the P1 plan only patches approve()/partialApprove(), the Decimal128 precision
  risk persists across the broader code path. The plan must cover all call sites.

Risk W1-3 — R5 MongoDB transactions introduce operational complexity (MEDIUM)
  Wrapping updateReview + createRevision + audit in a MongoDB multi-document
  transaction requires:
    - Replica set (Atlas provides this; local dev must run replica set)
    - Session management (mongoose.startSession() / session.withTransaction())
    - Error handling for transaction abort/retry
  The productionRepository methods currently use standalone model calls
  (Production.findOneAndUpdate, Revision.create) with no session parameter.
  Refactoring to session-aware operations is a non-trivial change across the
  repository layer. Audit logging (this.audit()) is a callback — it must be
  invoked inside or after the transaction correctly (side effects outside a
  transaction are not rolled back on abort).

Risk W1-4 — R5 audit consistency not fully addressed (MEDIUM)
  Even with transactions, this.audit() is an async callback injected via
  constructor. If the audit callback fails after the transaction commits, the
  audit record is lost with no compensation. If it fails before commit, the
  transaction aborts (correct) but the caller may not distinguish audit failure
  from business failure. Recommendation: audit should be best-effort with
  separate retry, or the transaction should commit first and audit as a
  non-blocking side effect with dead-letter handling.

Risk W1-5 — R1 scope check depends on productionDate for assignment lookup (MEDIUM)
  assertAssignmentScope calls assignmentsForEmployee(employee._id, record.productionDate).
  If an assignment's effective date range doesn't include the production date
  (e.g., assignment ended before the record was submitted), the QC reviewer may
  be incorrectly denied access to a historical record they should be able to
  review. Recommendation: scope check should consider the assignment active at
  submission time, not just the production date, or allow historical review
  with a separate permission.

2.4 Verification summary
------------------------
- R1 fail-closed: PARTIAL — bypass vector present (W1-1)
- R4 Decimal128 consistency: PARTIAL — not yet applied to all call sites (W1-2)
- R5 MongoDB transactions: NOT YET APPLIED — architectural complexity underestimated (W1-3, W1-4)

================================================================================
3. WORKSTREAM 2: VT-DEVOPS LOCAL MONGODB INSTALLATION PLAN
================================================================================

3.1 Plan scope
--------------
- Local MongoDB replica set rs0
- 127.0.0.1 binding
- Two databases (likely ems + ems_stage3a_test)
- Unique indexes

3.2 Current code state (as observed)
-------------------------------------
- .env uses mongodb+srv://siddhant:***@cluster0.qqpe50g.mongodb.net/ (Atlas SRV)
- server/config/db.js: mongoose.connect(uri, { dbName: "ems", autoIndex: false,
  autoCreate: false })
- QA test plan references mongodb://localhost/ems_stage3a_test as test target
- No docker-compose, no mongod config, no replica set initiation script visible
- Database name "ems" hardcoded in db.js (DATABASE_NAME constant)

3.3 Architecture-level risks
-----------------------------

Risk W2-1 — Connection string mismatch between Atlas SRV and local rs0 (HIGH)
  The app connects via mongodb+srv:// (Atlas SRV DNS seedlist). A local replica
  set rs0 on 127.0.0.1 uses mongodb://127.0.0.1:27017/ (or with replicaSet=rs0).
  The connection string must change between environments. If db.js hardcodes or
  expects SRV format, local dev will fail. Recommendation: support both URI
  formats via MONGODB_URI env var; document local dev URI separately.

Risk W2-2 — 127.0.0.1 binding limits external access (MEDIUM)
  Binding only to 127.0.0.1 prevents access from other containers/hosts. If the
  Express backend runs in Docker and MongoDB on the host (or vice versa), 127.0.0.1
  is unreachable. Recommendation: bind to 0.0.0.0 in dev with firewall rules, or
  use Docker networking (docker-compose with service name) instead of 127.0.0.1.

Risk W2-3 — Two databases with unique indexes require manual index creation (MEDIUM)
  db.js uses autoIndex: false, autoCreate: false. Indexes must be created
  externally (migrations/guard scripts). A local rs0 with two databases means
  indexes must be created on BOTH databases. The index guard scripts
  (userIndexGuard, authIndexGuard) only read metadata — they never create
  indexes. Recommendation: add a seed/migration script that creates required
  unique indexes on both databases in local dev.

Risk W2-4 — Committed credentials in .env (CRITICAL — carried from Phase A)
  .env contains real MongoDB Atlas credentials (siddhant:***@cluster0...).
  Local dev should NOT use production credentials. Recommendation: remove .env
  from git history, rotate the Atlas password, use a local-only URI with no
  credentials or a local dev user.

Risk W2-5 — Replica set initiation not automated (MEDIUM)
  MongoDB replica set requires rs.initiate() after installation. No script
  visible in repo. Local dev onboarding requires manual steps. Recommendation:
  add a local dev setup script (mongod --replSet rs0 + rs.initiate()).

Risk W2-6 — Database name hardcoded (LOW)
  DATABASE_NAME = "ems" hardcoded in db.js. Two-database local setup (ems +
  ems_stage3a_test) requires the app to connect to the test database for tests.
  The connectDB function accepts env override, which is good, but the default
  is hardcoded. Recommendation: keep env override; document TEST_MONGODB_URI
  usage (already referenced in QA test plan).

================================================================================
4. WORKSTREAM 3: VT-FRONTEND LOCAL INTEGRATION PREVIEW MODE
================================================================================

4.1 Plan scope
--------------
- Real Express API (not mocked)
- Server-side auth (cookie-session)
- No localStorage bypass
- No devRole bypass

4.2 Current code state (as observed)
-------------------------------------
- main.jsx: getEmployees() uses localStorage.getItem('vidyaatech-employees') and
  localStorage.setItem('vidyaatech-employees', ...) — SEEDS EMPLOYEE DATA TO
  localStorage. This IS a localStorage bypass.
- .env.development: VITE_ENABLE_DEV_ROLE_PREVIEW=true — dev role preview is
  ENABLED by default in development.
- apiClient.js: uses credentials: 'include' (cookie-based), dispatches
  auth:unauthorized on 401 — server-side auth, no bearer token.
- No Vitest installed (QA test plan notes it must be added).
- No production login bypass visible beyond the dev role preview flag.

4.3 Architecture-level risks
-----------------------------

Risk W3-1 — localStorage employee seed data (HIGH — conflicts with plan goal)
  main.jsx getEmployees() writes seed employee data to localStorage and reads it
  back. This means:
    - Employee data is stored client-side (not from the real Express API)
    - The "real Express API" preview mode would be bypassed for employee data
    - localStorage persists across sessions — stale data risk
    - Security: sensitive employee data (salary, email, dob, phone) in localStorage
  Recommendation: Remove localStorage seeding. Fetch employee data from the real
  Express API (/api/v1/employees) with server-side auth. Keep localStorage only
  for non-sensitive UI preferences.

Risk W3-2 — VITE_ENABLE_DEV_ROLE_PREVIEW=true by default (HIGH — conflicts with plan goal)
  .env.development enables dev role preview. If this flag gates any auth bypass,
  role escalation, or preview-only features, development mode has weaker security
  than production. Recommendation: default to false; enable only via explicit
  opt-in. Remove from .env.development or set to false.

Risk W3-3 — apiClient.js has no bearer token support (MEDIUM)
  cookie-based auth only. If the local preview mode needs to work with both
  cookie-session and future OIDC bearer tokens, apiClient.js must be extended.
  Current design is consistent with server-side auth but not OIDC-ready.
  Recommendation: add optional Authorization header support for future OIDC
  migration without breaking cookie-based flow.

Risk W3-4 — 401 auth:unauthorized event depends on frontend listener (LOW)
  apiClient dispatches window CustomEvent('auth:unauthorized') on 401, but the
  frontend must listen and redirect to login. If no listener exists, 401 errors
  are silently swallowed (ApiError thrown but no UI redirect).
  Recommendation: add a global auth:unauthorized listener in main.jsx or App
  root that redirects to /login.

Risk W3-5 — No Vitest installed (MEDIUM)
  QA test plan requires Vitest for frontend tests but it's not a devDependency.
  Local preview mode testing cannot run frontend tests without it.
  Recommendation: add vitest as devDependency and configure vite.config.js for
  test mode.

================================================================================
5. WORKSTREAM 4: CI/CD WORKFLOW FILE PLAN
================================================================================

5.1 Plan scope
--------------
- No production deployment
- No secrets in workflow files
- No commits/pushes from CI

5.2 Current code state (as observed)
-------------------------------------
- No .github directory exists — no workflow files
- No docker-compose, no Dockerfile
- package.json has dev/build/lint/preview scripts but no CI script
- .env with committed credentials (CRITICAL risk if CI runs)

5.3 Architecture-level risks
-----------------------------

Risk W4-1 — No CI/CD artifacts exist (MEDIUM)
  The plan describes a workflow file but none exists. The first version must be
  created from scratch. Recommendation: start with a minimal workflow that runs
  lint + tests on pull requests only.

Risk W4-2 — Committed .env credentials would be exposed if CI runs (CRITICAL)
  If CI checks out the repo and runs tests, the committed .env with real MongoDB
  Atlas credentials is present in the working directory. Any CI log or artifact
  could leak credentials. Recommendation: remove .env from git (git rm --cached),
  add to .gitignore, rotate Atlas password, use CI secrets for test DB URI.

Risk W4-3 — Tests may write to databases (MEDIUM)
  QA test plan gates integration tests behind STAGE3A_RUN_LOCAL_DB_TESTS=true
  and targets ems_stage3a_test only. CI should NOT set this flag (or set it only
  with a local test DB). Unit tests should not write to production Atlas.
  Recommendation: CI runs node --test without STAGE3A flag (unit tests only);
  integration tests run locally only with explicit opt-in.

Risk W4-4 — No production deployment (aligned with plan) (INFO)
  The plan correctly excludes production deployment from CI. This reduces risk
  but means deployment remains manual. Recommendation: document manual deployment
  process separately.

Risk W4-5 — No secrets management (MEDIUM)
  If CI needs a test MongoDB URI, it must come from GitHub Actions secrets (or
  equivalent), not from committed files. Recommendation: configure
  MONGODB_URI as a repository secret; reference it in the workflow.

================================================================================
6. CROSS-MODULE DEPENDENCIES AND TECHNICAL RISKS
================================================================================

6.1 Dependency map
------------------
Workstream 1 (Backend P1) depends on:
  - MongoDB replica set (Workstream 2) for transaction support
  - Repository layer session-aware refactor (internal)
  - assertAssignmentScope bypass fix (internal)

Workstream 2 (DevOps MongoDB) depends on:
  - Connection string format compatibility with backend (Workstream 1)
  - .env credential removal (security, all workstreams)

Workstream 3 (Frontend preview) depends on:
  - Real Express API running locally (Workstream 1 backend + Workstream 2 DB)
  - Server-side auth cookie-session (unchanged)
  - Removal of localStorage seeding (internal)

Workstream 4 (CI/CD) depends on:
  - .env credential removal before any CI run (security)
  - Test database availability (Workstream 2)

6.2 Cross-cutting technical risks
---------------------------------

Risk X1 — Committed .env credentials (CRITICAL — all workstreams)
  .env contains real MongoDB Atlas credentials. Every workstream that touches
  the repo risks exposing them. Must be resolved first: git rm --cached .env,
  add to .gitignore, rotate password, use local dev URI.

Risk X2 — localStorage employee data conflicts with "real API" preview (HIGH)
  Workstream 3's goal of real Express API integration is undermined by
  main.jsx localStorage seeding. Must remove localStorage seeding before
  preview mode can be validated against real API.

Risk X3 — Dev role preview flag enabled by default (HIGH)
  VITE_ENABLE_DEV_ROLE_PREVIEW=true in .env.development weakens dev security.
  Must default to false.

Risk X4 — Decimal128 inconsistency across code path (MEDIUM)
  R4 partial remediation leaves calculations(), create(), updateDraft(),
  payroll() using Number(). Must be consistent across all call sites.

Risk X5 — No transaction support in repository layer (MEDIUM)
  R5 requires MongoDB transactions, but repository methods use standalone calls.
  Requires session parameter threading through all repository methods.

Risk X6 — History endpoint unscoped (MEDIUM — carried from A4)
  GET /history returns all revisions globally. Must scope by role before
  frontend preview mode exposes it.

Risk X7 — Queue default "Under Review" unused (LOW — carried from A5)
  queue() defaults to a status no transition sets. Must change default or add
  transition before frontend preview uses it.

================================================================================
7. CRM INTEGRATION ALIGNMENT FOR LOCAL PREVIEW MODE
================================================================================

7.1 Shared OIDC IdP
-------------------
Local preview mode uses cookie-session auth (ems_session). No OIDC, no bearer
token in apiClient.js. CRM integration requires shared OIDC IdP.

Alignment: NOT ALIGNED. Local preview mode should NOT introduce OIDC yet —
cookie-session is appropriate for local dev. OIDC migration should be planned
separately before CRM scaffolding. The preview mode can document that future
OIDC migration will require apiClient.js bearer token support.

7.2 API gateway / BFF
---------------------
Local preview mode calls Express directly (VITE_API_BASE_URL). No gateway.

Alignment: PARTIALLY COMPATIBLE. Direct Express calls work for local preview.
When API gateway/BFF is introduced, VITE_API_BASE_URL should point to the
gateway. No changes needed to local preview mode for this future transition,
but the env var should remain configurable (it already is).

7.3 Event bus
-------------
No event bus in local preview mode. Audit events via this.audit() callback only.

Alignment: NOT ALIGNED (but acceptable for local dev). Event bus is a
production/CRM integration concern, not a local preview concern. Local preview
mode can document that audit events will be published to an event bus in
production.

7.4 Shared Party identity / data model
--------------------------------------
Local preview mode uses Employee + User linkage. main.jsx localStorage seed
data includes employee records with baseSalary, email, role — this duplicates
the Employee model schema client-side.

Alignment: NOT ALIGNED. The localStorage seed data creates a client-side
duplicate of the Employee model. This conflicts with the shared Party identity
principle (single source of truth in Employee/User models). Recommendation:
remove localStorage seeding; fetch from real API so the Employee model remains
the single source of truth.

7.5 Local preview mode CRM-specific recommendations
---------------------------------------------------
- Do NOT introduce OIDC in local preview — keep cookie-session for simplicity
- Do NOT introduce API gateway — direct Express calls are fine for local dev
- DO remove localStorage seeding (conflicts with shared identity principle)
- DO set VITE_ENABLE_DEV_ROLE_PREVIEW=false by default
- DO ensure apiClient credentials: 'include' works with local Express + CORS
- Document that CRM will require OIDC + gateway + event bus (future work)

================================================================================
8. CONSOLIDATED RISK REGISTER (PHASE E)
================================================================================

| ID | Risk | Workstream | Severity | Status |
|----|------|------------|----------|--------|
| X1 | Committed .env credentials | All | CRITICAL | Open |
| W1-1 | R1 assertAssignmentScope bypass vector | Backend P1 | HIGH | Open |
| W1-2 | R4 Decimal128 not consistent across all call sites | Backend P1 | MEDIUM | Open |
| W1-3 | R5 MongoDB transaction complexity | Backend P1 | MEDIUM | Open |
| W1-4 | R5 audit consistency with transactions | Backend P1 | MEDIUM | Open |
| W1-5 | R1 scope check depends on productionDate | Backend P1 | MEDIUM | Open |
| W2-1 | Atlas SRV vs local rs0 connection string mismatch | DevOps | HIGH | Open |
| W2-2 | 127.0.0.1 binding limits container access | DevOps | MEDIUM | Open |
| W2-3 | Two databases need manual index creation | DevOps | MEDIUM | Open |
| W2-4 | Committed production credentials for local dev | DevOps | CRITICAL | Open (X1) |
| W2-5 | Replica set initiation not automated | DevOps | MEDIUM | Open |
| W3-1 | localStorage employee seed data (real API bypass) | Frontend | HIGH | Open |
| W3-2 | VITE_ENABLE_DEV_ROLE_PREVIEW=true by default | Frontend | HIGH | Open |
| W3-3 | No bearer token support in apiClient.js | Frontend | MEDIUM | Open |
| W3-4 | No global auth:unauthorized redirect listener | Frontend | LOW | Open |
| W3-5 | Vitest not installed | Frontend | MEDIUM | Open |
| W4-1 | No CI/CD artifacts exist | CI/CD | MEDIUM | Open |
| W4-2 | Committed .env exposed if CI runs | CI/CD | CRITICAL | Open (X1) |
| W4-3 | Tests may write to databases | CI/CD | MEDIUM | Open |
| W4-4 | No secrets management for CI | CI/CD | MEDIUM | Open |
| X2 | localStorage conflicts with real API preview | Frontend | HIGH | Open (W3-1) |
| X3 | Dev role preview weakens dev security | Frontend | HIGH | Open (W3-2) |
| X4 | Decimal128 inconsistency | Backend P1 | MEDIUM | Open (W1-2) |
| X5 | No transaction support in repository layer | Backend P1 | MEDIUM | Open (W1-3) |
| X6 | History endpoint unscoped | Backend/A4 | MEDIUM | Open |
| X7 | Queue default "Under Review" unused | Backend/A5 | LOW | Open |

================================================================================
9. RECOMMENDATIONS
================================================================================

P0 (immediate, all workstreams):
  1. Remove .env from git (git rm --cached), add to .gitignore, rotate Atlas
     password, use local dev URI without production credentials.
  2. Remove localStorage employee seeding from main.jsx; fetch from real API.
  3. Set VITE_ENABLE_DEV_ROLE_PREVIEW=false in .env.development (or remove).

P1 (Workstream 1 — Backend P1):
  4. Fix assertAssignmentScope to throw 503/403 instead of silently skipping
     when repository methods are missing.
  5. Apply Decimal128-safe comparison to calculations(), create(), updateDraft(),
     payroll() (not just approve()/partialApprove()).
  6. Refactor repository to support MongoDB sessions; wrap updateReview +
     createRevision + audit in a transaction.
  7. Make audit best-effort with separate retry (non-blocking after commit).

P1 (Workstream 2 — DevOps):
  8. Support both SRV (Atlas) and localhost (local rs0) connection strings via
     MONGODB_URI env var.
  9. Add local dev setup script: mongod --replSet rs0 + rs.initiate().
  10. Add seed script to create unique indexes on both ems and ems_stage3a_test.

P1 (Workstream 3 — Frontend):
  11. Remove localStorage seeding; use real Express API for employee data.
  12. Set VITE_ENABLE_DEV_ROLE_PREVIEW=false by default.
  13. Add vitest devDependency and configure vite.config.js for tests.
  14. Add global auth:unauthorized listener redirecting to /login.

P1 (Workstream 4 — CI/CD):
  15. Create minimal .github/workflows/ci.yml: lint + unit tests on PR only,
      no production deploy, no secrets in file, MONGODB_URI from repo secrets.
  16. Do NOT set STAGE3A_RUN_LOCAL_DB_TESTS=true in CI (integration tests
      remain local-only opt-in).

P2 (CRM alignment):
  17. Plan OIDC IdP migration separately — not in local preview mode.
  18. Plan API gateway/BFF; keep VITE_API_BASE_URL configurable.
  19. Plan event bus wiring from audit callback for production/CRM.
  20. Preserve Employee→User as shared Party identity join key.

================================================================================
END OF REPORT
================================================================================