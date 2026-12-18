# EMS Staging Environment Matrix

**Document ID:** EMS_STAGING_ENVIRONMENT_MATRIX.md  
**Version:** 1.0  
**Status:** Prepared for Director review (not yet provisioned)  
**Classification:** Internal — contains no secrets

## 1. Environment Variable Inventory

All environment variables used by the EMS application have been reconciled against the actual source code. The table below lists every variable, its consumer, whether it is required, and its staging value type.

| Variable | Used By | Required | Staging Value/Type | Secret? | Verification |
|----------|---------|----------|-------------------|---------|--------------|
| NODE_ENV | server/config/db.js, server/app.js, server/config/sessionCookie.js | Yes | `staging` | No | Verified in source |
| MONGODB_URI | server/config/db.js (connectDB) | Yes | `mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/ems_staging?retryWrites=true&w=majority` | Yes | Verified in source |
| MONGODB_DB_NAME | server/config/db.js (getDatabaseName) | No (auto-resolves to `ems_staging` when NODE_ENV=staging) | `ems_staging` | No | Verified in source |
| PORT | server/server.js (startServer) | No (default 5000) | Render assigns automatically | No | Verified in source |
| SESSION_TTL_SECONDS | server/config/sessionCookie.js | No (default 28800) | `28800` (8 hours) | No | Verified in source |
| SESSION_COOKIE_NAME | server/config/sessionCookie.js | No (default `ems_session`) | `ems_session_staging` | No | Verified in source |
| SESSION_COOKIE_SECRET | Not directly used in source (cookie options only set secure/httpOnly/sameSite) | No | N/A — not actually consumed by current code | Yes | Flagged for review |
| LOGIN_RATE_LIMIT | server/services/rateLimitService.js | No (default 5) | `5` | No | Verified in source |
| LOGIN_WINDOW_MS | server/services/rateLimitService.js | No (default 900000) | `900000` (15 min) | No | Verified in source |
| LOGIN_RETRY_AFTER_SECONDS | server/services/rateLimitService.js | No (default 900) | `900` (15 min) | No | Verified in source |
| CORS_ORIGINS | server/middleware/securityMiddleware.js (getAllowedOrigins) | No (defaults to localhost in dev) | `https://staging-ems.vidyaa-tech.com` | No | Verified in source |
| RATE_LIMIT_SECRET | server/services/rateLimitService.js (hashedKey) | No (default `rate-limit-dev-secret-change-in-production`) | Strong random secret | Yes | Verified in source |
| PUBLIC_APP_URL | Not directly consumed by current source code | No | `https://staging-ems.vidyaa-tech.com` | No | Flagged for review |
| SECURITY_EMAIL_ENDPOINT | Not directly consumed by current source code | No | Not applicable (email sink mode) | No | Flagged for review |
| SECURITY_EMAIL_API_KEY | Not directly consumed by current source code | No | Not applicable (email sink mode) | Yes | Flagged for review |
| EMS_ACCOUNT_PROVISIONING_ENABLED | Not directly consumed by current source code | No | `false` | No | Verified in source |
| EMS_INVITED_ACCOUNT_STATUS | Not directly consumed by current source code | No | Not set | No | Flagged for review |
| EMS_LOGIN_IP_LIMITER | Not consumed by Express (Cloudflare Worker binding only) | No | N/A | No | Verified — Worker bindings not accessible to Express |
| EMS_LOGIN_ACCOUNT_LIMITER | Not consumed by Express (Cloudflare Worker binding only) | No | N/A | No | Verified — Worker bindings not accessible to Express |
| VITE_ENABLE_DEV_ROLE_PREVIEW | src/main.jsx (frontend) | No | `false` | No | Verified in source |

## 2. Staging Environment Variable Template

### Root `.env.staging.example`

```env
# =============================================================================
# EMS Staging Environment Variables — Example Configuration
# Copy this file to .env.staging and replace placeholder values.
# NEVER commit real credentials to version control.
# =============================================================================

# --- Node Environment ---
NODE_ENV=staging

# --- MongoDB Connection (Staging — Isolated from Production) ---
# Replace with staging MongoDB Atlas connection string.
# MUST point to ems_staging database, NEVER to production ems database.
MONGODB_URI=mongodb+srv://staging_user:<password>@staging-cluster.abc123.mongodb.net/ems_staging?retryWrites=true&w=majority
MONGODB_DB_NAME=ems_staging

# --- Server Configuration ---
PORT=5000
SESSION_TTL_SECONDS=28800

# --- Session Cookie ---
SESSION_COOKIE_NAME=ems_session_staging
SESSION_COOKIE_SECRET=replace-with-strong-random-secret-min-32-chars

# --- Rate Limiting ---
LOGIN_RATE_LIMIT=5
LOGIN_WINDOW_MS=900000
LOGIN_RETRY_AFTER_SECONDS=900

# --- CORS Origins (Staging Frontend Only) ---
CORS_ORIGINS=https://staging-ems.vidyaa-tech.com

# --- Rate Limit Secret ---
RATE_LIMIT_SECRET=replace-with-strong-random-secret-min-32-chars

# --- Public Application URL ---
PUBLIC_APP_URL=https://staging-ems.vidyaa-tech.com

# --- Email (Development Sink Only — No Real Delivery) ---
SECURITY_EMAIL_ENDPOINT=
SECURITY_EMAIL_API_KEY=

# --- Account Provisioning (Disabled in Staging) ---
EMS_ACCOUNT_PROVISIONING_ENABLED=false
EMS_INVITED_ACCOUNT_STATUS=

# --- Frontend (Vite) ---
VITE_ENABLE_DEV_ROLE_PREVIEW=false
```

### Root `.env.example` (Existing)

The existing root `.env.example` was created with placeholder values only. No real credentials or connection strings are included.

## 3. Environment Variable Differences: Staging vs Production

| Variable | Staging Value | Production Value | Notes |
|----------|---------------|------------------|-------|
| NODE_ENV | `staging` | `production` | Different |
| MONGODB_URI | Staging Atlas cluster (`ems_staging` DB) | Production Atlas cluster (`ems` DB) | Different — completely separate |
| MONGODB_DB_NAME | `ems_staging` | `ems` | Different — database isolation |
| SESSION_COOKIE_NAME | `ems_session_staging` | `ems_session` | Different — cookie isolation |
| SESSION_COOKIE_SECRET | Staging secret | Production secret | Different — secret isolation |
| CORS_ORIGINS | `https://staging-ems.vidyaa-tech.com` | Production frontend domain | Different |
| PUBLIC_APP_URL | `https://staging-ems.vidyaa-tech.com` | Production frontend URL | Different |
| RATE_LIMIT_SECRET | Staging secret | Production secret | Different — secret isolation |
| LOGIN_RATE_LIMIT | `5` | `5` | Same |
| LOGIN_WINDOW_MS | `900000` | `900000` | Same |
| LOGIN_RETRY_AFTER_SECONDS | `900` | `900` | Same |
| SESSION_TTL_SECONDS | `28800` | `28800` | Same |
| VITE_ENABLE_DEV_ROLE_PREVIEW | `false` | `false` | Same |
| EMS_ACCOUNT_PROVISIONING_ENABLED | `false` | `false` | Same |

## 4. Secrets Management

| Secret | Storage Location | Rotation | Access |
|--------|-----------------|----------|--------|
| MONGODB_URI | Render environment variables | Rotate on compromise | Backend only |
| SESSION_COOKIE_SECRET | Render environment variables | Rotate on compromise | Backend only |
| RATE_LIMIT_SECRET | Render environment variables | Rotate on compromise | Backend only |
| SECURITY_EMAIL_API_KEY | Not used (email sink) | N/A | Not used |
| Frontend secrets | None | N/A | None — no secrets in frontend |

**Never:**
- Commit `.env` to Git (already gitignored)
- Include MONGODB_URI in frontend code or bundles
- Share staging credentials with production
- Use production credentials in staging

---

*Do not provision any cloud resources until separate Director approval is obtained.*
