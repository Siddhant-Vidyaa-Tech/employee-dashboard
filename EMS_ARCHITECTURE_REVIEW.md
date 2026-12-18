VIDYAA TECH — EMS ARCHITECTURE REVIEW (MILESTONE 4)
Prepared by: VT - Systems (systems-architect)
Scope: Systems architecture only — integrations, boundaries, identity management
Constraint honored: Read-only assessment. No application source code modified. No files created or deleted except this report.
Branch verified: ems-cloudflare-deployment (48 uncommitted changes present — left untouched)

================================================================================
1. EMS ARCHITECTURE REVIEW
================================================================================

1.1 System boundaries
------------------------
Frontend: React 19 + Vite, located at C:/Users/admin/Documents/Employee Dashboard/src/
  - Entry: src/main.jsx (production entry), src/entry.jsx
  - Pages/components: LoginPage.jsx, AccountActionPage.jsx, EmployeeHRModule.jsx,
    ProjectManagementModule.jsx, productionLogin.jsx
  - Styles: src/styles.css, component-level CSS overrides
  - API client: src/lib/apiClient.js — thin fetch wrapper, credentials: 'include',
    VITE_API_BASE_URL env-driven, ApiError class with status/code/details,
    dispatches window 'auth:unauthorized' custom event on 401

Backend: Express 5 + Mongoose 9 + MongoDB Atlas, located at
  C:/Users/admin/Documents/Employee Dashboard/server/
  - App entry: server/app.js — middleware stack, route mounting, global error handler
  - Security: server/middleware/securityMiddleware.js — CORS allowlist, trusted-origin
    enforcement, security headers (X-Content-Type-Options, X-Frame-Options, HSTS in prod)
  - Auth middleware: server/middleware/authMiddleware.js — requireAuth, requireRole,
    requirePermission; session validation via Session model + User lookup
  - Rate limiting: server/middleware/loginRateLimit.js — per-IP and per-account login
    throttling; in-memory Map in dev/test; fail-closed 503 in prod without Cloudflare
    Workers binding adapter
  - Controllers: auth, account, employee, hr, project, production
  - Models: User, Session, Employee, Project, SubProject, Assignment, Production,
    ProductionRevision, Attendance, Leave, Payroll, Invitation, PasswordReset, AuditLog,
    WorkingCalendar, CalendarHoliday
  - Config: permissions.js (role-based permission sets), sessionCookie.js (ems_session
    cookie, httpOnly, SameSite=lax, secure in non-dev, 8h fixed TTL)
  - Services: authService, auditService, accountLifecycleService, userIndexGuard,
    authIndexGuard (index guard scripts — read-only metadata checks, no auto-creation)

Database: MongoDB Atlas, database name "ems"
  - Connection: server/config/db.js — mongoose connect with autoIndex:false, autoCreate:false
  - Indexes must be managed externally via migrations/guard scripts
  - No TTL index on sessions/invitations/password resets — cleanup policy not implemented

1.2 Frontend-backend communication
-----------------------------------
API client (src/lib/apiClient.js):
  - Base URL from VITE_API_BASE_URL env var
  - credentials: 'include' on every request (HTTP-only session cookie flows cross-origin)
  - JSON content negotiation; raw mode for file uploads (PDF/JPEG/PNG, 10 MB limit via multer)
  - Blob download support
  - On 401: dispatches CustomEvent('auth:unauthorized') — frontend must listen and redirect
  - Error shape: { success: false, code, message, details? }

CORS (securityMiddleware.js):
  - cors with credentials: true, origin checked against CORS_ORIGINS allowlist
  - Dev fallback: localhost:5173, 127.0.0.1:5173, 5174
  - Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS; maxAge 600
  - requireTrustedOrigin: blocks mutating /api/ calls (POST/PUT/PATCH/DELETE) unless
    Origin header matches allowlist — origin-based CSRF guard, no CSRF token

Auth flow:
  1. POST /api/v1/auth/login (rate-limited) -> verifies credentials, creates session,
     sets ems_session HTTP-only cookie (SameSite=lax, secure in non-dev, maxAge = TTL)
  2. Subsequent requests send cookie automatically; requireAuth hashes token, looks up
     Session (not revoked, not expired), loads User, checks accountStatus == "Active",
     attaches req.auth / req.user, updates lastSeenAt (does NOT extend expiresAt)
  3. GET /api/v1/auth/me returns serialized user profile
  4. POST /api/v1/auth/logout revokes session and clears cookie
  5. Password reset + invitation flows exist server-side but browser flows NOT connected
     to frontend (per milestone-1 doc)

API versioning quirk:
  - Both /api/auth (legacy) and /api/v1/auth (current) mount the same auth router
  - /api/production and /api/v1/production both mount productionRoutes
  - Duplicate surface area; legacy mount should be deprecated

1.3 Authentication and authorisation
-------------------------------------
Identity:
  - User collection: emailNormalized (unique index required), passwordHash (bcryptjs,
    work factor 12), role, employeeId, accountStatus
  - Password policy: min 15 chars, max 72 UTF-8 bytes — needs review against org policy
  - Sessions collection: tokenHash (hash only, raw token never stored), userId, expiresAt,
    revokedAt, lastSeenAt, metadata (userAgent, anonymized IP prefix)

Authorisation:
  - Role-based access control in server/config/permissions.js
  - Roles: Admin (* wildcard), HR, Project Manager (scoped), QC (assigned), Employee (self)
  - Granular permissions: employees:read/manage, payroll:prepare/read, projects:manage:scoped,
    documents:verify, accounts:invite/suspend, etc.
  - Middleware: requireAuth, requireRole(...roles), requirePermission(permission)

Session behavior:
  - Fixed 8-hour TTL from login; activity updates lastSeenAt but does not extend expiresAt
  - Multiple concurrent sessions allowed
  - No TTL index; expired records require external cleanup job (not built)
  - No immediate account suspension API; middleware revokes all sessions on inactive
    account detection but no status-change operation invokes it

Production readiness gap:
  - Login rate limiter fails closed (503) in production unless Cloudflare Workers binding
    adapter (EMS_LOGIN_IP_LIMITER, EMS_LOGIN_ACCOUNT_LIMITER) is injected
  - No Worker entry point or binding configuration exists — production sign-in is
    currently non-operational
  - No email provider configured (SECURITY_EMAIL_ENDPOINT unconfigured); invitation and
    password-reset browser flows not connected

================================================================================
2. CRM INTEGRATION BLUEPRINT
================================================================================

2.1 Guiding principle
---------------------
The CRM must not become a third silo. Website, EMS, and CRM should share identity and
cross-cutting infrastructure wherever possible, without requiring changes to existing
EMS application source code (constraint honored).

2.2 Integration points

A. Shared identity (highest priority)
   - Introduce a single OIDC/OAuth2 identity provider (IdP) — e.g., Cloudflare Access,
     Auth0, Azure AD, or Keycloak — as the authoritative identity source
   - EMS migrates from cookie-session auth to IdP-issued access tokens (or keeps
     session cookies backed by IdP-verified identities)
   - CRM adopts the same IdP from day one — no separate user store
   - Website (future authenticated areas) uses the same IdP
   - Single sign-on across all three systems; single logout; unified user profile

B. API gateway / BFF (Backend for Frontend)
   - Place an API gateway or BFF layer in front of EMS backend and future CRM backend
   - Responsibilities: routing, authentication/token validation, rate limiting,
     request transformation, response aggregation, CORS termination
   - EMS backend remains unchanged; gateway sits in front (reverse proxy pattern)
   - CRM backend registers its routes under the same gateway
   - Frontends call the gateway, not individual backends directly
   - Enables future CRM-to-EMS data aggregation (e.g., CRM contact <-> EMS employee)
     without tight client-server coupling

C. Shared component library
   - Extract shared UI primitives (buttons, forms, tables, layout, auth guards) from
     EMS frontend and website into a versioned, published package
   - CRM consumes the same library — consistent design language, reduced duplication
   - Website (Next.js/Tailwind) and EMS (Vite/custom CSS) may need an adapter layer,
     but CRM should target the shared library natively

D. Event bus / message queue
   - Introduce a lightweight event bus (e.g., Cloudflare Queues, Redis Streams, or
     MongoDB change streams) for cross-system events
   - Events: employee.created, employee.updated, account.suspended, project.closed
   - CRM subscribes to relevant EMS events to provision/update CRM records
   - No direct CRM-to-EMS HTTP calls for asynchronous operations — decouples systems
   - Dead-letter queue and idempotent consumers required

E. Data model alignment
   - Define shared core entities: Person/Party, Organization, Address, Contact
   - EMS Employee record and CRM Contact record reference a shared Party identity
   - Avoid duplicating employee/customer data across EMS MongoDB and CRM database
   - CRM may have its own database but should link via shared Party ID, not duplicate
     personal data

2.3 Integration blueprint (target state)

   [Website]       [EMS Frontend]         [CRM Frontend] (planned)
        \             /                       /
         \           /                       /
   -----------------------------------------------------
   |             API Gateway / BFF Layer               |
   |  (routing, auth, rate limit, CORS, aggregation)   |
   -----------------------------------------------------
        /             |                       \
   /                |                          \
[Website]      [EMS Backend]              [CRM Backend] (planned)
   (Next.js)     (Express 5, unchanged)      (TBD)
        \             |                       /
         \            |                      /
   -----------------------------------------------------
   |              OIDC Identity Provider               |
   |  (shared identity for Website, EMS, CRM)          |
   -----------------------------------------------------
        /             |                       \
   /                |                          \
[Event Bus]   [MongoDB Atlas]          [CRM Database]
   (Queues/Streams)                     (TBD)

2.4 What stays unchanged in EMS
-------------------------------
- Express 5 application source code (per constraint)
- Cookie-session auth (ems_session) — may continue in parallel during migration
- MongoDB Atlas database schema and collections
- Existing route structure (/api/v1/*)
- Role-based permission model (config/permissions.js)

================================================================================
3. CROSS-SYSTEM AUTH RECOMMENDATION
================================================================================

Current state:
- Website (vidyaa-tech.com, Next.js on Cloudflare): no authentication, no user accounts
- EMS: isolated cookie-session auth, no SSO, no OIDC, no shared identity
- CRM: not yet built

Risk of doing nothing:
- CRM builds its own auth -> third silo -> users manage 3 separate credentials
- No single sign-on or single logout across systems
- Cross-system audit trail impossible (no correlated userId)
- CRM-to-EMS data sharing requires ad-hoc auth bridges

Recommended approach (phased):

Phase 1 (before CRM development):
  1. Select and provision an OIDC IdP (Cloudflare Access is natural fit given
     website already on Cloudflare; alternative: Azure AD if org uses Microsoft 365)
  2. Configure IdP with the three audiences/clients: website, EMS, CRM
  3. Map existing EMS roles to IdP groups/roles; preserve config/permissions.js model
  4. Document identity migration path for existing EMS users

Phase 2 (EMS migration, optional for Milestone 4):
  1. Add IdP token validation middleware alongside existing cookie-session auth
  2. Allow both auth methods during transition (cookie-session for existing clients,
     bearer token for new/mobile clients)
  3. Do NOT remove cookie-session auth until all frontends migrated

Phase 3 (CRM):
  1. CRM built IdP-first from day one — no separate session store
  2. CRM consumes EMS events via event bus for employee/contact synchronization
  3. CRM frontends call API gateway, not EMS backend directly

================================================================================
4. SCALABILITY AND HA CONSIDERATIONS (EMS PRODUCTION)
================================================================================

4.1 Current architecture limitations
------------------------------------
- Single Express instance (single process, single container/VM) — vertical scaling only
- No clustering, no worker threads, no load balancer configuration visible
- No health-check endpoint beyond GET / (returns plain text "Employee Dashboard API Running")
- MongoDB Atlas provides database HA (replica set) — good at data layer
- Application tier is a single point of failure
- No caching layer (no Redis/CDN for API responses) — every authenticated request hits MongoDB
- Session lookup performs two DB queries per authenticated request (Session + User)
- File uploads stored locally via multer (10 MB limit) — does not survive redeploys,
  does not scale horizontally; S3/R2 migration is roadmap but not started
- Login rate limiter uses in-memory Map in dev/test; production requires Cloudflare
  Workers binding that is not yet configured

4.2 MongoDB Atlas considerations
--------------------------------
- Connection string present in .env file (security risk — see risk assessment)
- autoIndex: false, autoCreate: false — indexes managed externally via guard scripts
- No application-level read preference configuration (no read replicas offloading)
- No connection pooling tuning visible in db.js

4.3 Recommended production deployment pattern (Cloudflare Workers target)
-------------------------------------------------------------------------
Given branch name ems-cloudflare-deployment, the target platform appears to be
Cloudflare Workers. Recommended architecture:

  [Users] -> [Cloudflare Workers] -> [Express app via nodejs_compat / httpServerHandler]
                                             |
                                    [MongoDB Atlas] (via Durable Object or direct)
                                             |
                                    [Cloudflare KV/R2] (sessions, cache, assets)

Key constraints documented in milestone-1 auth doc:
- Cloudflare Workers Rate Limiting binding is approximate, scoped per location,
  periods of 10 or 60 seconds, thresholds set outside limit() call
- Mongoose 9+ works with Workers Node.js compatibility, but database logic should
  reside inside a Durable Object; do not pass Mongoose connection objects over RPC
- Durable Object TCP connection does not survive hibernation (eviction after ~70-140s
  idle); soft throughput limits per object
- No Worker entry point or binding configuration exists in repo — must be created

4.4 Scalability recommendations
-------------------------------
P1:
  1. Deploy Express behind Cloudflare Workers with nodejs_compat; configure
     EMS_LOGIN_IP_LIMITER and EMS_LOGIN_ACCOUNT_LIMITER bindings
  2. Add TTL indexes on sessions.expiresAt, invitations.expiresAt,
     passwordReset.expiresAt; add cleanup job or rely on TTL
  3. Add application health-check endpoint (/health) returning DB connectivity,
     session store status, version
  4. Configure MongoDB connection pooling (maxPoolSize, minPoolSize, serverSelectionTimeoutMS)

P2:
  1. Move file uploads from local multer disk to Cloudflare R2 (or AWS S3)
  2. Add Redis/KV caching layer for session validation (avoid 2 DB queries per request)
  3. Implement horizontal scaling: multiple Workers instances behind Cloudflare load balancing
  4. Add request ID propagation (x-request-id) end-to-end for distributed tracing

================================================================================
5. ARCHITECTURAL DECISIONS AFFECTING MILESTONE 4
================================================================================

Decision 1: Identity model
--------------------------
Current: EMS-owned cookie-session auth (ems_session cookie, Session collection).
Decision: Adopt shared OIDC IdP before CRM development. CRM must not build separate auth.
Impact on Milestone 4: EMS auth middleware may need IdP token validation added alongside
cookie-session; no changes to existing routes required during transition.

Decision 2: API exposure model
------------------------------
Current: Frontends call Express backend directly (VITE_API_BASE_URL).
Decision: Introduce API gateway/BFF in front of EMS backend; CRM registers under same gateway.
Impact on Milestone 4: EMS backend unchanged; gateway is new infrastructure. Frontend
API_BASE_URL points to gateway instead of Express directly.

Decision 3: Deployment target
-----------------------------
Current: Docs mention Vercel (frontend) + Render (backend).
Branch: ems-cloudflare-deployment indicates Cloudflare Workers target.
Decision: Align on Cloudflare Workers as the production target for EMS backend.
Impact on Milestone 4: Requires Worker entry point, wrangler config, bindings,
Durable Object pattern for Mongoose; production rate limiter must be wired.

Decision 4: Session/storage model
---------------------------------
Current: HTTP-only cookie sessions in MongoDB; local multer uploads.
Decision: Keep cookie-session for EMS (no breaking change); move uploads to R2/S3;
add TTL indexes for session cleanup.
Impact on Milestone 4: New infrastructure (R2 bucket, TTL indexes); no source changes
to existing upload controllers required if storage adapter is abstracted.

Decision 5: Eventing
--------------------
Current: None — systems are synchronous and isolated.
Decision: Introduce event bus for CRM-EMS synchronization.
Impact on Milestone 4: New infrastructure; EMS publishes events (employee.created, etc.),
CRM subscribes. No changes to EMS controllers required if event publishing is added
as a non-blocking side effect.

Decision 6: API versioning
--------------------------
Current: Duplicate /api/auth and /api/v1/auth mounts.
Decision: Deprecate /api/auth; standardise on /api/v1/* for EMS; CRM under /api/v2/* or
/gateway/crm/*.
Impact on Milestone 4: Route documentation update; no functional change to existing
/v1 routes.

================================================================================
6. RISK ASSESSMENT
================================================================================

R1 — Committed secrets (CRITICAL)
  .env file contains real MongoDB Atlas credentials (mongodb+srv://siddhant:***@cluster0...).
  Must be removed from git history and secrets rotated. All secrets must live in the
  deployment secret store (Cloudflare secrets / environment variables), never in source.

R2 — Production login non-operational (CRITICAL)
  Login rate limiter fails closed (503) in production without Cloudflare Workers
  binding adapter. No Worker entry point or binding config exists. EMS cannot go live
  as-is on Cloudflare. Must be resolved before Milestone 4 production deployment.

R3 — No session/record cleanup (HIGH)
  No TTL index on sessions, invitations, password resets. Expired records accumulate
  indefinitely. Storage growth + security exposure. Add TTL indexes + cleanup job.

R4 — No email provider configured (HIGH)
  Invitation acceptance and password-reset browser flows not connected. SECURITY_EMAIL_ENDPOINT
  unconfigured. No delivery tests run. Must be configured before user-facing launch.

R5 — Single Express instance / no HA (HIGH)
  Application tier is a single point of failure. No load balancer, no clustering,
  no health-check beyond GET /. Deploy behind Cloudflare Workers with multiple instances.

R6 — Duplicate auth mount (MEDIUM)
  /api/auth and /api/v1/auth serve identical routes. Duplicate attack surface. Deprecate
  legacy mount.

R7 — Unpinned dependencies (MEDIUM)
  EMS frontend package.json uses "latest" for react, react-dom, vite, typescript, etc.
  Non-reproducible builds. Pin versions and enforce lockfile in CI.

R8 — No structured logging / monitoring (MEDIUM)
  console.error/console.info only. No log aggregation, no metrics, no alerting.
  Add structured logging and basic observability before production.

R9 — Local file storage (MEDIUM)
  multer writes to local disk; does not survive redeploys, does not scale horizontally.
  Migrate to Cloudflare R2 or AWS S3.

R10 — Third silo risk for CRM (HIGH, architectural)
  If CRM builds separate auth, separate API, separate UI library, Vidyaa Tech ends up
  with three isolated systems. Adopt shared IdP, API gateway, shared component library,
  and event bus before CRM development begins.

================================================================================
7. SHORT-TERM PRIORITIES (SYSTEMS ARCHITECTURE)
================================================================================

P0 (immediate, before Milestone 4 production):
  1. Remove .env with credentials from git; rotate MongoDB Atlas password; use secret store
  2. Wire Cloudflare Workers rate-limiter bindings + Worker entry point so production login works
  3. Configure email provider for invitations/password reset; connect browser flows
  4. Add TTL indexes on sessions, invitations, password resets

P1 (Milestone 4 implementation):
  5. Add /health endpoint; structured logging; basic metrics
  6. Pin frontend dependencies; enforce lockfile in CI
  7. Deprecate /api/auth legacy mount; standardise on /api/v1/*
  8. Migrate uploads to R2/S3 (or define migration story)

P2 (CRM foundation, before CRM code):
  9. Select OIDC IdP; configure audiences for Website/EMS/CRM
  10. Provision API gateway/BFF; route EMS backend through it
  11. Define shared component library and event bus contracts
  12. Align data model: shared Party identity for Employee/Contact

P3:
  13. CI/CD pipeline for both systems
  14. Multi-region / failover documentation
  15. Distributed tracing (request ID propagation end-to-end)

================================================================================
END OF REPORT
================================================================================