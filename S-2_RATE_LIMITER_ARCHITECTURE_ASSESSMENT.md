VIDYAA TECH — PHASE J / M3-R: S-2 PRODUCTION RATE LIMITER ARCHITECTURE ASSESSMENT
Prepared by: VT - Systems (systems-architect), acting as CTO coordinator
Scope: Read-only architectural investigation — Express production login rate limiter
Constraint: Read-only only. No source changes. No Cloudflare changes. No database changes.
       No commits/pushes/deploys. VT-DevOps unavailable — do not assume Cloudflare prod access.
Repo: C:/Users/admin/Documents/Employee Dashboard, branch ems-cloudflare-deployment

================================================================================
1. EXECUTIVE SUMMARY
================================================================================

Express production login returns `503 LOGIN_RATE_LIMITER_UNAVAILABLE` because
`attachCloudflareLoginRateLimiter(app, env)` is never called in
`server/app.js`. Consequently `app.locals.authRateLimiter` is `undefined`, and
`server/middleware/loginRateLimit.js` fails closed with 503 in any non-dev/test
environment when no shared limiter is configured.

The existing Cloudflare Worker (`server/worker/index.js`) and its rate-limiter
adapter (`server/services/cloudflareLoginRateLimiter.js`) are implemented but
not wired into the Express Node.js backend. The Worker runs in a separate
Cloudflare Workers isolate; Express runs in Node.js. They do not share memory,
and Worker bindings (`EMS_LOGIN_IP_LIMITER`, `EMS_LOGIN_ACCOUNT_LIMITER`) are
not accessible from the Express Node.js process unless explicitly passed
through environment variables or the Express app is deployed on Cloudflare
Workers.

Viable integration options:
  A. Express-native rate limiter with shared store (Redis/MongoDB)
  B. Cloudflare Workers binding exposed to Express via environment variables
  C. Hybrid: Express-native in-memory fallback + Cloudflare Worker edge protection

Recommended: Option C (hybrid) for immediate remediation, with Option A as the
longer-term shared-state path for multi-instance production.

================================================================================
2. CURRENT ARCHITECTURE AND COMPONENT INVENTORY
================================================================================

2.1 server/app.js — Express app setup
- Creates Express app, mounts security middleware (headers, CORS, trusted-origin)
- Mounts authRoutes under `/api/auth` and `/api/v1/auth`
- Mounts all other route modules under `/api/v1/*`
- Mounts production routes under `/api/production` and `/api/v1/production`
- Has a 404 handler and a centralized error handler
- Does NOT import or call `attachCloudflareLoginRateLimiter`
- Does NOT set `app.locals.authRateLimiter`

2.2 server/routes/authRoutes.js — rate limiter applied to login
- `const { createLoginRateLimit } = require("../middleware/loginRateLimit");`
- `const rateLimitLogin = createLoginRateLimit({ scope: "login" });`
- `router.post("/login", rateLimitLogin, login);`
- Login is rate-limited; logout, /me, password change require auth
- Password reset request/complete use `rateLimitReset` (scope: "password-reset")

2.3 server/middleware/loginRateLimit.js — createLoginRateLimit()
- In-memory `Map` store (`attempts`) keyed by `scope:ip:<hash>` and
  `scope:account:<hash>`
- Keys: IP and normalized email, both SHA-256 hashed
- Checks `req.app?.locals?.authRateLimiter` for a shared limiter
- Local environment (development/test): uses in-memory `consumeLocal()` fallback
- Non-local environment WITHOUT shared limiter: returns 503
  `LOGIN_RATE_LIMITER_UNAVAILABLE` (fails closed)
- Non-local environment WITH shared limiter: uses `sharedLimiter.consume()`
- On any error in non-local: returns 503 (fails closed)

2.4 server/services/cloudflareLoginRateLimiter.js — Cloudflare adapter
- `createCloudflareLoginRateLimiter({ ipBinding, accountBinding })`
  - Validates both bindings have a `.limit()` function
  - Throws `CloudflareRateLimiterUnavailableError` if validation fails
  - `consume({ key })` delegates to `binding.limit({ key })`, returns
    `{ allowed, retryAfterSeconds }`
- `attachCloudflareLoginRateLimiter(app, env)`
  - Sets `app.locals.authRateLimiter = createCloudflareLoginRateLimiter(...)`
  - Returns the limiter
  - Never called from app.js

2.5 server/worker/index.js — Cloudflare Worker entry point
- Imports `createCloudflareLoginRateLimiter`, `attachCloudflareLoginRateLimiter`
- `fetchHandler(request, env, ctx)`:
  - Calls `attachCloudflareLoginRateLimiter(app, { EMS_LOGIN_IP_LIMITER,
    EMS_LOGIN_ACCOUNT_LIMITER })`
  - Catches binding errors → returns 503 `LOGIN_RATE_LIMITER_UNAVAILABLE`
  - Enforces rate limiting on POST `/api/auth/login` only
  - Hashes IP (`cf-connecting-ip`) and email before passing to bindings
  - Non-login requests return 501 (origin forwarding not configured)
- Runs in Cloudflare Workers isolate, separate from Express Node.js process

2.6 server/config/sessionCookie.js
- `COOKIE_NAME = "ems_session"`, httpOnly: true, sameSite: "lax",
  secure in non-dev/test

2.7 wrangler.toml — Non-production Cloudflare config only
- Declares `name = "ems-login-rate-limiter"`, main = `server/worker/index.js`
- `[env.staging]` with `rate_limiter_bindings` for
  `EMS_LOGIN_IP_LIMITER` and `EMS_LOGIN_ACCOUNT_LIMITER`
- Explicitly states: "DO NOT use this file for production Cloudflare configuration"
- No production wrangler config present

2.8 Tests
- `server/tests/worker/cloudflare-login-rate-limiter.test.js` — Worker-level
  tests (hashed keys, 429+Retry-After, pass-through, 503 on missing bindings)
- `server/tests/auth/auth-routes.test.js` — Auth route structure tests
- No Express-level integration test for `loginRateLimit` with/without shared
  limiter in production mode

================================================================================
3. WHY EXPRESS PRODUCTION LOGIN RETURNS 503
================================================================================

Root cause chain:

1. `server/app.js` never imports `attachCloudflareLoginRateLimiter` and never
   calls it. Therefore `app.locals.authRateLimiter` is never set.

2. `server/routes/authRoutes.js` creates `rateLimitLogin =
   createLoginRateLimit({ scope: "login" })` and applies it to `POST /login`.

3. `server/middleware/loginRateLimit.js` `createLoginRateLimit()`:
   - On each login request, checks `req.app?.locals?.authRateLimiter`
   - In production (`NODE_ENV` not development/test), if `sharedLimiter` is
     `undefined`, returns:
     `res.status(503).json({ code: "LOGIN_RATE_LIMITER_UNAVAILABLE", ... })`
   - This is the fail-closed behaviour: no rate limiter = no login.

4. Since `attachCloudflareLoginRateLimiter` is never called, `sharedLimiter`
   is always `undefined` in the Express Node.js process, so every production
   login attempt returns 503.

Direct evidence: `grep` of `server/app.js` returns zero results for
`attachCloudflare`, `cloudflareLoginRateLimiter`, or `authRateLimiter`.

================================================================================
4. WHY THE WORKER IMPLEMENTATION IS NOT AUTOMATICALLY AVAILABLE TO EXPRESS
================================================================================

- The Worker (`server/worker/index.js`) runs in a Cloudflare Workers isolate.
- Express (`server/app.js`) runs in a Node.js process.
- These are separate runtime environments with separate memory spaces.
- Cloudflare Workers bindings (`EMS_LOGIN_IP_LIMITER`,
  `EMS_LOGIN_ACCOUNT_LIMITER`) are provided by the Cloudflare runtime to the
  Worker isolate only. They are not environment variables accessible to a
  Node.js process.
- `server/worker/index.js` imports `../app.js` and calls
  `attachCloudflareLoginRateLimiter(app, { EMS_LOGIN_IP_LIMITER,
  EMS_LOGIN_ACCOUNT_LIMITER })` using the Worker's `env` parameter — but this
  only happens when the request flows through the Worker, not when Express
  receives a request directly.
- For Express to use the Cloudflare bindings, the binding values would need to
  be passed as environment variables to the Node.js process, OR Express would
  need to be deployed on Cloudflare Workers (which it is not — it's a standard
  Express app).

Conclusion: The Worker and Express are parallel, not integrated. The Worker
does not proxy to Express (origin forwarding returns 501), and Express does
not consult the Worker's bindings.

================================================================================
5. VIABLE INTEGRATION OPTIONS
================================================================================

Option A — Express-native rate limiter with shared store (Redis/MongoDB)
-----------------------------------------------------------------------
- Replace or augment the in-memory `Map` in `loginRateLimit.js` with a shared
  store (Redis or MongoDB collection) accessible by all Express instances.
- `app.locals.authRateLimiter` would be backed by the shared store.
- Pros: Works with standard Node.js Express deployment; shared state across
  instances; no Cloudflare dependency for Express.
- Cons: Requires provisioning and operating Redis/MongoDB; more infrastructure
  complexity; connection management and failure handling needed.

Option B — Cloudflare Workers binding exposed to Express via env vars
---------------------------------------------------------------------
- Expose `EMS_LOGIN_IP_LIMITER` and `EMS_LOGIN_ACCOUNT_LIMITER` as environment
  variables to the Node.js Express process.
- `attachCloudflareLoginRateLimiter(app, process.env)` would create the
  Cloudflare-backed limiter in Express.
- Pros: Reuses existing Cloudflare rate-limiter infrastructure; no new shared
  store to operate.
- Cons: Requires Express to run on Cloudflare Workers (or a hybrid
  Workers+Node runtime) to access the bindings. Standard Node.js Express cannot
  access Cloudflare KV/Rate Limiter bindings directly via env vars — the
  bindings are Worker-specific runtime objects, not string values.
- Verdict: Not viable for a standard Node.js Express deployment without
  migrating to Cloudflare Workers runtime.

Option C — Hybrid: Express-native in-memory fallback + Cloudflare Worker edge
----------------------------------------------------------------------------
- Express keeps an in-memory `Map` rate limiter as the default for
  `app.locals.authRateLimiter` (works in all environments).
- Cloudflare Worker provides edge-level rate limiting as an additional layer
  before requests reach Express.
- `loginRateLimit.js` is modified so that in production, if no shared limiter
  is configured, it falls back to the in-memory `consumeLocal()` instead of
  returning 503.
- Pros: Immediate fix with no new infrastructure; works with current Node.js
  Express deployment; Cloudflare Worker adds edge protection when configured.
- Cons: In-memory rate limiting is per-instance (not shared across multiple
  Express instances); requires sticky sessions or accepts per-instance limits.

================================================================================
6. SHARED-STATE REQUIREMENTS FOR MULTIPLE EXPRESS INSTANCES
================================================================================

- In-memory `Map` is per-process. With N Express instances, each has its own
  counter. A user could make N × 5 attempts before being rate-limited.
- For shared state across instances, a centralized store is required:
  - Redis (with INCR/EXPIRE or a rate-limit library)
  - MongoDB collection with atomic counters
  - Cloudflare Rate Limiter bindings (only accessible from Workers)
- The shared store must support:
  - Atomic increment-and-check (to avoid race conditions)
  - TTL-based expiry (window reset)
  - Per-key isolation (IP key and account key)
  - High availability (single Redis/MongoDB node is an SPOF)

================================================================================
7. SECURE FAILURE BEHAVIOUR
================================================================================

Current behaviour:
- Non-dev/test + no shared limiter → 503 LOGIN_RATE_LIMITER_UNAVAILABLE
  (fails closed — no login at all)
- Rate limiter throws → catch block → 503 (fails closed)
- Rate limiter denies → 429 LOGIN_RATE_LIMITED + Retry-After

Recommended secure failure behaviour:
- Fail closed is correct for rate limiting (better to block login than allow
  brute force).
- However, 503 on missing configuration is an operational problem, not a
  security problem. The fix should ensure a rate limiter is always available
  (in-memory fallback), so 503 never occurs due to misconfiguration.
- If the shared store (Redis/MongoDB) is unavailable, fall back to in-memory
  per-instance limiting rather than 503. Log the degradation.
- Never fail open (unlimited login attempts) in production.

================================================================================
8. RECOMMENDED ARCHITECTURE AND RATIONALE
================================================================================

RECOMMENDED: Option C (hybrid), with Option A as the longer-term path.

Rationale:
1. VT-DevOps is unavailable — no Cloudflare production configuration access.
   Cannot assume Cloudflare Workers bindings will be provisioned for Express.
2. Express runs in Node.js, not Cloudflare Workers. Option B is not viable
   without infrastructure migration.
3. Option C requires no new infrastructure and fixes the immediate 503
   problem by providing an in-memory fallback in `loginRateLimit.js`.
4. Express-native `attachCloudflareLoginRateLimiter` should be called in
   `app.js` when the Cloudflare env vars are present (defensive wiring), but
   the middleware must not 503 when they are absent.
5. When multiple Express instances are deployed, migrate to Option A
   (shared Redis/MongoDB store) to avoid per-instance limit multiplication.

Architecture diagram (text):

[Client] → [Cloudflare Worker (optional edge rate limit)] → [Express Node.js]
                                                  ↑
                              app.locals.authRateLimiter
                              (Cloudflare OR in-memory shared store)

================================================================================
9. EXACT FILES AND CONFIGURATION EXPECTED TO CHANGE
================================================================================

9.1 server/middleware/loginRateLimit.js (MODIFY)
- Change non-local + no-shared-limiter behaviour from 503 to in-memory
  `consumeLocal()` fallback.
- Log degradation when falling back to in-memory in production.
- Keep fail-closed on errors (503 only if in-memory also fails).

9.2 server/app.js (MODIFY)
- Import `attachCloudflareLoginRateLimiter` from
  `../services/cloudflareLoginRateLimiter`.
- Call `attachCloudflareLoginRateLimiter(app, process.env)` after app creation
  (defensive: works if Cloudflare env vars are present, harmless if absent
  because `createCloudflareLoginRateLimiter` throws and is caught).

9.3 server/services/cloudflareLoginRateLimiter.js (REVIEW — likely no change)
- `attachCloudflareLoginRateLimiter` already handles missing bindings by
  throwing `CloudflareRateLimiterUnavailableError`.
- `app.js` must catch this throw and continue without a shared limiter.

9.4 server/worker/index.js (NO CHANGE — already correct for Worker context)

9.5 wrangler.toml (NO CHANGE — non-production only)

9.6 New: server/tests/middleware/loginRateLimit.test.js (CREATE)
- Express-level tests for `loginRateLimit`:
  - Production + no shared limiter → uses in-memory fallback, no 503
  - Production + shared limiter → uses shared limiter
  - Development/test → uses in-memory
  - Rate limit exceeded → 429 + Retry-After
  - Rate limit allowed → next() called
  - Hashed keys (no raw IP/email in Map keys)

================================================================================
10. TESTING AND INDEPENDENT QA ACCEPTANCE CRITERIA
================================================================================

10.1 Unit tests (loginRateLimit middleware)
- AC-1: `loginRateLimit` in production with no `app.locals.authRateLimiter`
  does NOT return 503; it uses in-memory fallback and allows the request.
- AC-2: `loginRateLimit` in production with a shared limiter delegates to
  `sharedLimiter.consume()`.
- AC-3: After 5 failed attempts within 15 minutes, returns 429 with
  `Retry-After` header.
- AC-4: 6th attempt within window is blocked; attempt after window resets.
- AC-5: Map keys are hashed — no raw IP or email stored.
- AC-6: Development/test environments use in-memory fallback regardless of
  shared limiter presence.

10.2 Integration tests
- AC-7: `POST /api/auth/login` with valid credentials returns 200 (or 401 for
  invalid creds), NOT 503, in production-like `NODE_ENV`.
- AC-8: `POST /api/auth/login` with missing `app.locals.authRateLimiter` does
  not 503.

10.3 Independent QA verification
- VT-QA independently confirms AC-1 through AC-8.
- VT-QA verifies no source changes were made until Director approval.
- VT-QA verifies fail-closed behaviour: rate limiter errors → 503, not open.

================================================================================
11. RISKS AND MITIGATIONS
================================================================================

| Risk | Severity | Mitigation |
|------|----------|------------|
| Per-instance rate limit multiplication (N instances × 5 attempts) | MEDIUM | Migrate to Option A (shared Redis/MongoDB) when multi-instance |
| In-memory store lost on restart | LOW | Acceptable for rate limiting; counters reset on restart |
| `attachCloudflareLoginRateLimiter` throw in app.js crashes startup | LOW | Wrap in try/catch; continue without shared limiter |
| No shared state during Worker edge + Express fallback mismatch | MEDIUM | Document that Worker and Express limits are independent |
| 503 if both shared and in-memory fail | LOW | In-memory Map rarely fails; catch-all → 503 only as last resort |

================================================================================
12. DEPENDENCIES ON VT-DEVOPS OR EXTERNAL INFRASTRUCTURE
================================================================================

- VT-DevOps is unavailable. This assessment assumes NO Cloudflare production
  configuration access.
- No production Cloudflare changes are assumed or required for Option C.
- Option A would require Redis or MongoDB provisioning (VT-Database/DevOps).
- Option B would require Express migration to Cloudflare Workers runtime
  (VT-DevOps + infrastructure change).
- wrangler.toml is non-production only; no production wrangler config exists.

================================================================================
13. RELEASE-READINESS IMPACT
================================================================================

S-2 is currently a production blocker: Express login returns 503 in production.
Implementing Option C (hybrid) removes the blocker with no new infrastructure.
Director approval is required before any source changes.

S-2 classification: HIGH — must be fixed before production release.

================================================================================
STATUS: ARCHITECTURE ASSESSMENT COMPLETE — READY FOR DIRECTOR REVIEW
================================================================================