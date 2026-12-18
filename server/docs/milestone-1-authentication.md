# Milestone 1 authentication foundation

## Current state

The Express API has versioned authentication endpoints at `/api/v1/auth`. The legacy `/api/auth` mount is retained for compatibility. Public `/register` is disabled; the only account-creation paths are a gated invitation flow and a test-database-only bootstrap command. Invitations may link an Employee record or create an unlinked account with a validated display name.

Authentication uses `User.emailNormalized`, `User.passwordHash`, and a separate `sessions` collection. Raw session tokens are sent only as HTTP-only cookies; invitation and reset tokens appear only in one-time email links. Only token hashes are stored in MongoDB. Password hashes use the installed `bcryptjs` dependency at work factor 12. New passwords require at least 15 characters and no more than 72 UTF-8 bytes. These settings should be reviewed against the organisation's password policy before production use.

The proposed default session lifetime is eight hours, fixed from login time; session checks update `lastSeenAt` but do not extend `expiresAt`. Multiple concurrent sessions are currently allowed. There is no TTL index; expired session, invitation, and reset records require an approved retention/cleanup policy.

## API paths

- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `POST /api/v1/auth/logout-all`
- `GET /api/v1/auth/me`
- `PATCH /api/v1/auth/password`
- `POST /api/v1/auth/password/reset/request`
- `POST /api/v1/auth/password/reset/complete`
- `POST /api/v1/auth/invitations` (Admin/HR permission; HR cannot assign Admin)
- `POST /api/v1/auth/invitations/accept`
- `POST /api/v1/auth/invitations/:invitationId/resend` (Admin/HR permission)
- `POST /api/v1/auth/invitations/:invitationId/revoke` (Admin/HR permission)

Password-reset responses are generic. Invitation and reset messages use an HTTPS provider endpoint in production. For local development, `SECURITY_EMAIL_ENDPOINT` may point to an HTTP mail catcher on loopback only. The adapter sends a JSON request with `to`, `subject`, and `text`; it never writes message content or tokens to application logs. A Cloudflare adapter must attach background delivery promises to `ExecutionContext.waitUntil`.

## Index and provisioning guard

The app does not auto-create collections or indexes. Login requires an unconditional unique `users.emailNormalized` index and a unique `sessions.tokenHash` index. Account provisioning additionally inspects the legacy `users.employeeId` index and blocks if a new User without that field could violate it. Invitation and password-reset writes require their declared token and partial-uniqueness indexes. These checks only read metadata; they never create or change indexes.

Account provisioning defaults to disabled. Enabling invitations requires an authorised review of the live index metadata and account-status lifecycle, then explicit configuration of `EMS_ACCOUNT_PROVISIONING_ENABLED=true` and `EMS_INVITED_ACCOUNT_STATUS=Active`. The business owner must also confirm that the linked Employee record is approved for account creation. `Active` is used only after that explicit configuration; the code does not infer it from employment or verification status.

## Initial Admin bootstrap (isolated test database only)

The command is intentionally restricted to a database named `ems_stage3b_test`. It cannot bootstrap against `ems` or another database.

Prerequisites:

1. Prepare a disposable, non-production replica-set database named `ems_stage3b_test`.
2. Provide `EMS_BOOTSTRAP_MONGODB_URI` in the command process environment. It must use a test-only account scoped to that database. Do not put it in source control or paste it into chat.
3. Run from the `server` directory in an interactive terminal so password input is not echoed.
4. The script checks conflicting legacy indexes, creates only the required unique login-email index in this isolated test database, prevents concurrent bootstrap with an expiring atomic lock, refuses an existing active Admin, creates an `Active` Admin, and records the action in `AuditLog` in a transaction.

Command:

```powershell
node scripts/bootstrap-admin.js
```

This command was not run. No Admin account was created. Do not adapt the test-only guard for live `ems` without separate explicit approval and a completed live read-only index review.

## Production rate limiting and Cloudflare

The Node development fallback uses process memory and is not production protection. In `NODE_ENV=production`, login returns a fail-closed `503` unless an adapter is injected as `app.locals.authRateLimiter`; it receives only hashed IP/account keys. `server/services/cloudflareLoginRateLimiter.js` adapts separate `EMS_LOGIN_IP_LIMITER` and `EMS_LOGIN_ACCOUNT_LIMITER` Worker bindings and returns the `Retry-After` value used by the Express middleware. A Worker entry point must call `attachCloudflareLoginRateLimiter(app, env)` before serving requests. No Worker entry point or binding configuration exists in this repository, so production sign-in remains disabled and the adapter has only been tested with mocks.

Cloudflare's official Express tutorial supports Express on Workers through Node compatibility and `cloudflare:node`'s `httpServerHandler`. Compatibility dates from 2026-08-04 enable Node compatibility by default; earlier dates need the documented compatibility flag. The current repository has no Worker wrapper/configuration, so this support has not been tested with this app's complete dependency graph.

Cloudflare documents that its Workers Rate Limiting binding is approximate and scoped per Cloudflare location; configured periods are 10 or 60 seconds and binding thresholds are set outside each `limit()` call. The adapter routes distinct hashed IP and account keys to separate bindings and fails closed when a binding is missing or malformed. The deployment must configure and review the binding thresholds/periods and retry interval together; passing a desired threshold from Express does not configure Cloudflare. IP-based limiting may affect users sharing an address. For a strict globally coordinated key, Cloudflare recommends a Durable Object per credential/key. Do not put a single global Durable Object in the request path for all users.

Cloudflare's current MongoDB integration documentation states Mongoose 9+ works with Workers Node.js compatibility and demonstrates placing database logic inside a Durable Object. The documented model is to keep all Mongoose operations inside the Durable Object and pass results to the Worker, not pass Mongoose connection objects over RPC. A Durable Object's TCP connection does not survive hibernation (the object may evict after roughly 70–140 seconds idle), and each object has a soft throughput limit. The present Express server has not been adapted to this execution model or tested there.

## Not yet production-ready

- Live User and authentication collection index metadata has not been reviewed because the dedicated read-only process variable was unavailable.
- No isolated MongoDB integration tests have run.
- Employee verification/approval semantics and account-status transitions require business approval.
- No account activation/suspension API exists; middleware revokes all sessions when it encounters an inactive account, but no immediate status-change operation invokes it.
- No Cloudflare Worker entry point, binding configuration, or Durable Object limiter exists; production limiter behavior remains unverified.
- Browser flows for invite acceptance and password reset are not connected to the frontend.
- The generic email HTTP adapter needs a selected provider, secured configuration, and delivery tests.
