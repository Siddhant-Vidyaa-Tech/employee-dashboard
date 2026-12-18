VIDYAA TECH — PHASE J / M3-R: S-2 REVISED ARCHITECTURE PROPOSAL (PART 1 OF 2)
Prepared by: VT - Systems (systems-architect), acting as CTO coordinator
Joint with: VT - Backend (@backend-developer)
Scope: Revised production rate limiter architecture — Options A, B, C comparison
Constraint: Read-only investigation only. No source changes. No Cloudflare changes.
       No database changes. No commits/pushes/deploys. VT-DevOps unavailable.
Repo: C:/Users/admin/Documents/Employee Dashboard, branch ems-cloudflare-deployment
Director decision: Option C (Express in-memory fallback) REJECTED. Revised proposal required.

================================================================================
1. EXECUTIVE SUMMARY
================================================================================

The Director has rejected Option C (Express in-memory rate limiter fallback).
This revised proposal compares Options A, B, and C from a systems perspective,
evaluates production deployment feasibility, shared-state viability using the
existing MongoDB, Cloudflare integration feasibility, failure modes, and
deployment considerations.

Key finding: **Option A (Express-native rate limiter backed by MongoDB)** is the
only viable production option given current constraints:
- MongoDB is already deployed (127.0.0.1:27017, rs0 PRIMARY, auth enabled) and
  can serve as the shared rate-limit store with no new infrastructure.
- Option B (Cloudflare Workers bindings exposed to Express) is NOT viable —
  Cloudflare bindings are Worker-runtime objects, not accessible to a standard
  Node.js Express process, and VT-DevOps is unavailable for Cloudflare prod
  configuration.
- Option C (in-memory fallback) is rejected by the Director.

================================================================================
2. COMPONENT INVENTORY (RE-STATED FROM PHASE A)
================================================================================

2.1 server/app.js
- Express 5 app; mounts security middleware (headers, CORS, trusted-origin)
- Mounts authRoutes under /api/auth and /api/v1/auth
- Does NOT import or call attachCloudflareLoginRateLimiter
- app.locals.authRateLimiter is never set

2.2 server/routes/authRoutes.js
- rateLimitLogin = createLoginRateLimit({ scope: "login" })
- Applied to POST /api/auth/login

2.3 server/middleware/loginRateLimit.js
- createLoginRateLimit({ limit=5, windowMs=900000, env, scope })
- In-memory Map store (attempts)
- Checks req.app?.locals?.authRateLimiter for shared limiter
- Non-dev/test + no sharedLimiter → 503 LOGIN_RATE_LIMITER_UNAVAILABLE
- On error in non-dev/test → 503 (fails closed)

2.4 server/services/cloudflareLoginRateLimiter.js
- createCloudflareLoginRateLimiter({ ipBinding, accountBinding })
- attachCloudflareLoginRateLimiter(app, env) — sets app.locals.authRateLimiter
- Written but never called from app.js

2.5 server/worker/index.js
- Cloudflare Worker entry point; separate runtime from Express
- Calls attachCloudflareLoginRateLimiter(app, { EMS_LOGIN_IP_LIMITER,
  EMS_LOGIN_ACCOUNT_LIMITER }) using Worker env bindings
- Non-login requests return 501 (origin forwarding not configured)

2.6 wrangler.toml
- Non-production only; declares EMS_LOGIN_IP_LIMITER and
  EMS_LOGIN_ACCOUNT_LIMITER bindings under [env.staging]
- Explicitly states: "DO NOT use this file for production Cloudflare configuration"
- No production wrangler config exists

2.7 Infrastructure (from VT-Chief)
- MongoDB: 127.0.0.1:27017, rs0 PRIMARY, auth enabled
- Express: Node.js process (not Cloudflare Workers)
- VT-DevOps: unavailable — no Cloudflare production configuration access

================================================================================
3. ARCHITECTURAL ASSESSMENT OF OPTIONS A, B, C
================================================================================

3.1 Option A — Express-native rate limiter with MongoDB shared store
---------------------------------------------------------------------

Architecture:
- Express app creates a MongoDB-backed rate limiter at startup
- app.locals.authRateLimiter = createMongoDbLoginRateLimiter(mongoClient, dbName)
- loginRateLimit middleware delegates to sharedLimiter.consume() for all keys
- Each consume() performs an atomic increment-and-check on a MongoDB collection
  with TTL index for window expiry
- Multiple Express instances share the same MongoDB → shared rate-limit state

Systems assessment:
+ Pros:
  - Uses existing MongoDB (already deployed, auth enabled) — no new infrastructure
  - Shared state across all Express instances — no per-instance limit multiplication
  - Works with standard Node.js Express deployment — no Cloudflare dependency
  - Atomic MongoDB operations prevent race conditions
  - TTL index handles automatic window expiry
  - Fail behaviour configurable (fail closed on store error)

- Cons:
  - Adds MongoDB read/write load on every login attempt (mitigable with
    lightweight collection, indexed keys, TTL expiry)
  - Requires MongoDB connection resilience (retry logic, connection pooling)
  - Slightly higher latency than in-memory (single MongoDB round-trip per key)
  - Migration from in-memory Map to MongoDB-backed store

Verdict: **VIABLE — RECOMMENDED**

3.2 Option B — Cloudflare Workers binding exposed to Express via env vars
-----------------------------------------------------------------------

Architecture:
- Expose EMS_LOGIN_IP_LIMITER and EMS_LOGIN_ACCOUNT_LIMITER as environment
  variables to the Node.js Express process
- attachCloudflareLoginRateLimiter(app, process.env) creates Cloudflare-backed
  limiter in Express

Systems assessment:
+ Pros:
  - Reuses existing Cloudflare rate-limiter infrastructure
  - Edge-level protection before requests reach Express
  - No new shared store to operate

- Cons:
  - **NOT viable for standard Node.js Express deployment.** Cloudflare Workers
    bindings are Worker-runtime objects (RateLimiterBinding with .limit()
    method), not string environment variables. A Node.js process cannot
    instantiate or call them directly.
  - Would require migrating Express to Cloudflare Workers runtime
    (server/worker/index.js already imports app.js, but this is a Worker entry
    point, not a replacement for the Node.js Express server)
  - VT-DevOps is unavailable — no Cloudflare production configuration access
  - No production wrangler config exists
  - Login traffic would need to route through Cloudflare Workers to reach
    Express — no evidence this is configured in production

Verdict: **NOT VIABLE** under current constraints

3.3 Option C — Hybrid: Express in-memory fallback + Cloudflare Worker edge
-------------------------------------------------------------------------

Architecture:
- Express keeps in-memory Map as default rate limiter
- Cloudflare Worker provides edge-level rate limiting
- Director has REJECTED this option

Systems assessment:
+ Pros:
  - No new infrastructure
  - Immediate fix

- Cons:
  - **REJECTED by Director**
  - In-memory Map is per-process — no shared state across instances
  - Per-instance limit multiplication (N instances × 5 attempts)
  - Rate limit state lost on restart

Verdict: **REJECTED** (Director decision)

================================================================================
4. RANKING OF VIABLE OPTIONS
================================================================================

| Rank | Option | Viability | Rationale |
|------|--------|-----------|-----------|
| 1 | A — MongoDB shared store | VIABLE | Uses existing MongoDB; shared state; no Cloudflare dependency; works with Node.js Express |
| 2 | B — Cloudflare bindings to Express | NOT VIABLE | Bindings are Worker-runtime objects; not accessible to Node.js; requires Cloudflare prod access (unavailable) |
| 3 | C — In-memory fallback | REJECTED | Director rejected; per-instance state; no shared limiting |

================================================================================
5. PRODUCTION DEPLOYMENT FEASIBILITY
================================================================================

5.1 Infrastructure changes needed for Option A
- No new infrastructure required — MongoDB is already deployed
- MongoDB is at 127.0.0.1:27017, rs0 PRIMARY, auth enabled
- A new collection (e.g., `login_rate_limits`) would be created in the EMS
  database for rate-limit counters
- TTL index on `expireAt` field for automatic window cleanup

5.2 What already exists
- Mongoose 9 is the ODM; models use autoIndex: false (manual index creation)
- MongoDB connection logic exists in server/config/ or server/server.js
- Auth is enabled on MongoDB — credentials needed for rate-limit collection access

5.3 Feasibility rating: HIGH
- MongoDB is running and accessible
- No network changes needed (local MongoDB)
- No Cloudflare changes needed
- No VT-DevOps involvement required

================================================================================
6. SHARED-STATE REQUIREMENTS — MONGODB AS RATE-LIMIT STORE
================================================================================

6.1 Can MongoDB serve as the shared rate-limit store?
YES. MongoDB is already deployed with authentication enabled. A dedicated
collection can store rate-limit counters with atomic operations.

6.2 Required schema (read-only design, no implementation)
Collection: login_rate_limits
Fields:
- _id: ObjectId
- key: String (unique, indexed) — e.g., "login:ip:<sha256>" or
  "login:account:<sha256>"
- count: Integer — current attempt count within window
- windowStart: Date — window start timestamp
- expireAt: Date (TTL index) — automatic document deletion after window

6.3 Required indexes
- Unique index on { key: 1 }
- TTL index on { expireAt: 1 } with expireAfterSeconds: 0

6.4 Atomic operation pattern
- findOneAndUpdate with $inc on count, $set on windowStart/expireAt,
  upsert: true, new: true
- Single MongoDB operation per key per login attempt — prevents race conditions
- Two keys checked per login (IP + account) = two atomic operations

6.5 Shared-state guarantees
- All Express instances connecting to the same MongoDB see the same counters
- No per-instance limit multiplication
- TTL index ensures automatic cleanup without application logic

6.6 Limitations
- MongoDB must be available for login to succeed (fail-closed if store down)
- Connection pool exhaustion under high login volume (mitigable with pooling)
- Additional latency: ~1-2 MongoDB round-trips per login attempt

================================================================================
7. CLOUDFLARE INTEGRATION FEASIBILITY
================================================================================

7.1 Can production login traffic pass through Cloudflare Workers?
NOT CONFIRMED / NOT ASSUMABLE.

Evidence:
- wrangler.toml is explicitly non-production only ("DO NOT use this file for
  production Cloudflare configuration")
- No production wrangler config exists
- server/worker/index.js returns 501 for non-login requests (origin forwarding
  not configured)
- VT-DevOps is unavailable — no Cloudflare production configuration access
- Express runs as a standard Node.js process, not on Cloudflare Workers

7.2 Cloudflare bindings accessibility
- EMS_LOGIN_IP_LIMITER and EMS_LOGIN_ACCOUNT_LIMITER are declared in
  wrangler.toml under [env.staging] only
- These are Worker RateLimiterBinding objects — not accessible to Node.js
- No mechanism exists to pass them to the Express Node.js process

7.3 Conclusion
Cloudflare Workers integration for production login is NOT feasible under
current constraints. Option A (MongoDB-backed Express rate limiter) is the
only path forward without VT-DevOps involvement.

================================================================================
8. FAILURE MODES
================================================================================

| Failure Scenario | Detection | Behaviour | Mitigation |
|------------------|-----------|-----------|------------|
| MongoDB unavailable | Connection error on consume() | Fail closed: 503 LOGIN_RATE_LIMITER_UNAVAILABLE | Connection retry, circuit breaker, alert on MongoDB down |
| MongoDB auth failure | Auth error on consume() | Fail closed: 503 | Verify credentials at startup; alert |
| Rate-limit collection locked | Write concern timeout | Fail closed: 503 | TTL index reduces contention; indexed key lookups |
| Network partition to MongoDB | Connection timeout | Fail closed: 503 | Retry with backoff; alert |
| Single key hot-spot (brute force on one IP/account) | High count on single key | That key is rate-limited; other keys unaffected | Per-key isolation by design |
| TTL index not created | Documents accumulate | Storage growth; slower queries | Manual index creation (autoIndex: false pattern) |
| Restart of Express instance | New process starts | Rate-limit counters persist in MongoDB (shared state survives restart) | None needed — shared store advantage |

Failure behaviour principle: **Fail closed**. If the rate-limit store is
unavailable, login is blocked (503) rather than allowing unlimited attempts.
This is security-correct but operationally visible — monitoring and alerting on
MongoDB availability is required.

================================================================================
9. DEPLOYMENT CONSIDERATIONS
================================================================================

9.1 Code changes (read-only assessment — not yet implemented)
- server/middleware/loginRateLimit.js: Replace in-memory Map with MongoDB-backed
  shared limiter; or create a new MongoDB-backed limiter and wire it via
  app.locals.authRateLimiter
- server/app.js: Import and call the MongoDB-backed limiter factory at startup
- New: MongoDB rate-limit collection creation script / migration
- New: TTL index creation on expireAt field

9.2 Infrastructure changes
- No new servers or services (MongoDB already deployed)
- No Cloudflare changes
- No DNS or load balancer changes

9.3 Data migration
- No existing rate-limit data to migrate (new collection)
- Index creation must be done manually (autoIndex: false pattern consistent
  with other Mongoose models)

9.4 Rollback plan
- Revert to previous behaviour would reintroduce 503 on production login
- Rollback = re-deploy previous version of loginRateLimit.js and app.js
- MongoDB collection can be left in place (harmless) or dropped

9.5 Downtime
- Zero-downtime deploy possible (new code coexists with old until cutover)
- No database migration downtime (new collection, no schema changes to existing
  collections)

================================================================================
10. DEPENDENCIES ON VT-DEVOPS OR EXTERNAL INFRASTRUCTURE
================================================================================

| Dependency | Required? | Status | Notes |
|------------|-----------|--------|-------|
| Cloudflare production configuration | NO | N/A | Option B not viable; wrangler.toml non-production only |
| VT-DevOps involvement | NO | N/A | MongoDB already deployed; no infra provisioning needed |
| New database/provisioning | NO | N/A | Existing MongoDB (127.0.0.1:27017) used |
| MongoDB auth credentials | YES | Available | Auth enabled; credentials needed for rate-limit collection |
| Index creation (manual) | YES | Pending | autoIndex: false — must create indexes manually before production |

================================================================================
11. RECOMMENDATION
================================================================================

**RECOMMENDED: Option A — Express-native rate limiter with MongoDB shared store**

Rationale:
1. Only viable option under current constraints (VT-DevOps unavailable, no
   Cloudflare prod access, Express on Node.js)
2. Uses existing MongoDB — no new infrastructure
3. Shared state across all Express instances — no limit multiplication
4. Fail-closed behaviour maintained (security-correct)
5. TTL index provides automatic cleanup
6. Consistent with existing autoIndex: false pattern for indexes

Next steps (awaiting Director approval):
1. Director approves Option A architecture
2. VT-Backend and VT-Systems jointly prepare implementation plan
3. VT-QA independently verifies acceptance criteria
4. Implementation only after Director approval

================================================================================
STATUS: REVISED ARCHITECTURE PROPOSAL COMPLETE — READY FOR VT-BACKEND JOINT REVIEW AND DIRECTOR APPROVAL
================================================================================