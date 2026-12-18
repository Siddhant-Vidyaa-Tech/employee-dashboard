const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Session = require("../../models/Session");
const Invitation = require("../../models/Invitation");
const PasswordReset = require("../../models/PasswordReset");
const { hashToken, hashPassword, validatePassword, getSessionTtlSeconds, verifyCredentials } = require("../../services/authService");
const { requireRole, requirePermission } = require("../../middleware/authMiddleware");
const { createLoginRateLimit } = require("../../middleware/loginRateLimit");
const { getAllowedOrigins } = require("../../middleware/securityMiddleware");
const { hasPermission } = require("../../config/permissions");
const { assertUserIndexesCompatible } = require("../../services/userIndexGuard");
const { validateBootstrapUri, TEST_DATABASE } = require("../../scripts/bootstrap-admin");
const { createSecurityEmailService } = require("../../services/securityEmailService");
const { createCloudflareLoginRateLimiter, attachCloudflareLoginRateLimiter } = require("../../services/cloudflareLoginRateLimiter");

test("session schema stores only hashed token field and has no TTL index", () => {
  assert.equal(Session.schema.options.collection, "sessions");
  assert.equal(Session.schema.path("userId").options.ref, "User");
  assert.equal(Session.schema.path("tokenHash").options.select, false);
  assert.equal(Session.schema.indexes().some(([, options]) => options.expireAfterSeconds != null), false);
});

test("session token hashing is deterministic and does not return its input", () => {
  const token = "random-session-token-placeholder";
  const digest = hashToken(token);
  assert.notEqual(digest, token);
  assert.equal(digest, hashToken(token));
  assert.match(digest, /^[a-f0-9]{64}$/);
});

test("invitation and reset tokens are hash-only, single-use lifecycle records without TTL deletion", async () => {
  for (const model of [Invitation, PasswordReset]) {
    assert.equal(model.schema.path("tokenHash").options.select, false);
    assert.equal(model.schema.indexes().some(([, options]) => options.expireAfterSeconds != null), false);
  }
  assert.equal(Invitation.schema.path("employeeRecordId").options.ref, "Employee");
  assert.notEqual(Invitation.schema.path("employeeRecordId").isRequired, true);
  assert.equal(Invitation.schema.path("displayName").options.maxlength, 120);
  const unlinkedInvitation = new Invitation({
    emailNormalized: "admin@example.invalid",
    tokenHash: "a".repeat(64),
    role: "Admin",
    inviterUserId: new mongoose.Types.ObjectId(),
    expiresAt: new Date(Date.now() + 60_000),
    displayName: "Test Admin",
  });
  await assert.doesNotReject(() => unlinkedInvitation.validate());
  assert.equal(PasswordReset.schema.path("userId").options.ref, "User");
  assert.equal(Invitation.schema.indexes().some(([keys, options]) => keys.emailNormalized === 1 && options.unique && options.partialFilterExpression?.acceptedAt === null && options.partialFilterExpression?.revokedAt === null), true);
});

test("Cloudflare login limiter routes hashed IP and account keys to separate bindings", async () => {
  const calls = { ip: [], account: [] };
  const limiter = createCloudflareLoginRateLimiter({
    ipBinding: { async limit(value) { calls.ip.push(value); return { success: true }; } },
    accountBinding: { async limit(value) { calls.account.push(value); return { success: false }; } },
  });
  const ipKey = "login:ip:" + "a".repeat(64);
  const accountKey = "login:account:" + "b".repeat(64);
  assert.deepEqual(await limiter.consume({ key: ipKey }), { allowed: true, retryAfterSeconds: 60 });
  assert.deepEqual(await limiter.consume({ key: accountKey }), { allowed: false, retryAfterSeconds: 60 });
  assert.deepEqual(calls.ip, [{ key: ipKey }]);
  assert.deepEqual(calls.account, [{ key: accountKey }]);
  assert.throws(() => createCloudflareLoginRateLimiter(), /bindings are unavailable/);
  await assert.rejects(limiter.consume({ key: "login:account:user@example.invalid" }), /hashed login rate-limit key/);
});

test("Cloudflare rate limiter can be attached to Express app locals", () => {
  const app = { locals: {} };
  const limiter = attachCloudflareLoginRateLimiter(app, {
    EMS_LOGIN_IP_LIMITER: { limit: async () => ({ success: true }) },
    EMS_LOGIN_ACCOUNT_LIMITER: { limit: async () => ({ success: true }) },
  });
  assert.equal(app.locals.authRateLimiter, limiter);
});

test("password hashes are salted and verify without storing plaintext", async () => {
  const { default: bcrypt } = await import("bcryptjs");
  const raw = "milestone-test-password";
  const hash = await hashPassword(raw);
  assert.notEqual(hash, raw);
  assert.equal(await bcrypt.compare(raw, hash), true);
  await assert.rejects(hashPassword(""));
  assert.throws(() => validatePassword("short"));
  assert.throws(() => validatePassword("a".repeat(73)));
  assert.doesNotThrow(() => validatePassword("long-enough-demo-passphrase"));
});

test("session TTL is bounded and configurable", () => {
  assert.equal(getSessionTtlSeconds({}), 28800);
  assert.equal(getSessionTtlSeconds({ SESSION_TTL_SECONDS: "1800" }), 1800);
  assert.throws(() => getSessionTtlSeconds({ SESSION_TTL_SECONDS: "1" }));
  assert.throws(() => getSessionTtlSeconds({ SESSION_TTL_SECONDS: "not-a-number" }));
});

test("credential verification uses normalized email, canonical hash and active account state", async () => {
  let query;
  const user = { accountStatus: "Active", role: "Employee", passwordHash: "hash" };
  const model = { find(value) { query = value; return { limit: () => ({ select: async () => [user] }) }; } };
  const verified = await verifyCredentials({ email: "  USER@EXAMPLE.INVALID ", password: "secret", userModel: model, passwordVerifier: async (raw, hash) => raw === "secret" && hash === "hash" });
  assert.deepEqual(query, { emailNormalized: "user@example.invalid" });
  assert.equal(verified, user);

  user.accountStatus = "Suspended";
  assert.equal(await verifyCredentials({ email: "user@example.invalid", password: "secret", userModel: model, passwordVerifier: async () => true }), null);
});

test("credential verification refuses ambiguous duplicate normalized emails", async () => {
  const model = { find: () => ({ limit: () => ({ select: async () => [{ accountStatus: "Active" }, { accountStatus: "Active" }] }) }) };
  assert.equal(await verifyCredentials({ email: "duplicate@example.invalid", password: "secret", userModel: model, passwordVerifier: async () => true }), null);
});

test("role middleware rejects unauthenticated and disallowed roles", () => {
  const makeResponse = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });
  let res = makeResponse();
  requireRole("Admin")({}, res, () => assert.fail("must not allow missing auth"));
  assert.equal(res.statusCode, 401);
  res = makeResponse();
  requireRole("Admin")({ auth: { role: "Employee" } }, res, () => assert.fail("must not allow employee"));
  assert.equal(res.statusCode, 403);
  let allowed = false;
  requireRole("Admin")({ auth: { role: "Admin" } }, makeResponse(), () => { allowed = true; });
  assert.equal(allowed, true);
});

test("login limiter caps both hashed IP and account keys within the configured window", async () => {
  let time = 1000;
  const calls = [];
  const limiter = createLoginRateLimit({ limit: 2, windowMs: 1000, now: () => time, env: { NODE_ENV: "test" } });
  const req = { ip: "127.0.0.1", body: { email: " USER@EXAMPLE.INVALID " }, socket: {}, app: { locals: { authRateLimiter: { async consume(value) { calls.push(value.key); return { allowed: true }; } } } } };
  const next = () => {};
  await limiter(req, { setHeader() {}, status() { return this; }, json() {} }, next);
  assert.equal(calls.length, 2);
  assert.equal(calls.every(key => !key.includes("user@example.invalid") && !key.includes("127.0.0.1")), true);
  for (let i = 0; i < 2; i++) {await limiter({ ip: "127.0.0.1" }, { setHeader() {}, status() { return this; }, json() {} }, next);}
  let status;
  await limiter({ ip: "127.0.0.1" }, { setHeader() {}, status(code) { status = code; return this; }, json() {} }, next);
  assert.equal(status, 429);
  time += 1001;
  status = undefined;
  await limiter({ ip: "127.0.0.1" }, { setHeader() {}, status(code) { status = code; return this; }, json() {} }, next);
  assert.equal(status, undefined);
});

test("production login fails closed without an injected shared rate limiter", async () => {
  const limiter = createLoginRateLimit({ env: { NODE_ENV: "production" } });
  const res = { status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  let nextCalled = false;
  await limiter({ ip: "203.0.113.1", body: {}, app: { locals: {} } }, res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 503);
  assert.equal(nextCalled, false);
});

test("shared login limiter returns 429 with Retry-After and rejects unavailable providers", async () => {
  const middleware = createLoginRateLimit({ env: { NODE_ENV: "production" } });
  const headers = {};
  const res = {
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { headers[name] = value; },
    json(body) { this.body = body; return this; },
  };
  let calls = 0;
  await middleware({
    ip: "203.0.113.10",
    body: { email: "user@example.invalid" },
    app: { locals: { authRateLimiter: { async consume() { calls += 1; return { allowed: false, retryAfterSeconds: 37 }; } } } },
  }, res, () => assert.fail("a limited request must not continue"));
  assert.equal(calls, 2);
  assert.equal(res.statusCode, 429);
  assert.equal(headers["Retry-After"], "37");

  const unavailable = { status(code) { this.statusCode = code; return this; }, json() { return this; } };
  await middleware({
    ip: "203.0.113.10",
    app: { locals: { authRateLimiter: { async consume() { throw new Error("provider unavailable"); } } } },
  }, unavailable, () => assert.fail("an unavailable production limiter must fail closed"));
  assert.equal(unavailable.statusCode, 503);
});

test("production CORS has no implicit origins", () => {
  assert.deepEqual([...getAllowedOrigins({ NODE_ENV: "production" })], []);
  assert.deepEqual([...getAllowedOrigins({})], []);
  assert.deepEqual([...getAllowedOrigins({ CORS_ORIGINS: "https://portal.example, https://portal.example.test" })], ["https://portal.example", "https://portal.example.test"]);
});

test("new session references User ObjectId", () => {
  assert.equal(Session.schema.path("userId").instance, "ObjectId");
  assert.ok(new mongoose.Types.ObjectId());
});

test("role permission matrix protects sensitive administrative and cross-record actions", () => {
  assert.equal(hasPermission("Admin", "system:settings"), true);
  assert.equal(hasPermission("HR", "payroll:prepare"), true);
  assert.equal(hasPermission("HR", "system:settings"), false);
  assert.equal(hasPermission("Project Manager", "projects:manage:scoped"), true);
  assert.equal(hasPermission("Project Manager", "payroll:read"), false);
  assert.equal(hasPermission("QC", "production:review:assigned"), true);
  assert.equal(hasPermission("QC", "payroll:prepare"), false);
  assert.equal(hasPermission("Employee", "payroll:read:self"), true);
  assert.equal(hasPermission("Employee", "payroll:read"), false);
});

test("permission middleware returns 403 for a forbidden authenticated role", () => {
  const res = { status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  let nextCalled = false;
  requirePermission("system:settings")({ auth: { role: "HR" } }, res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 403);
  assert.equal(nextCalled, false);
});

test("security email adapter accepts only HTTPS providers in production and loopback HTTP in development", async () => {
  assert.equal(createSecurityEmailService({ env: { NODE_ENV: "production", SECURITY_EMAIL_ENDPOINT: "http://localhost:8025", SECURITY_EMAIL_API_KEY: "configured-secret" } }).isConfigured(), false);
  assert.equal(createSecurityEmailService({ env: { NODE_ENV: "production", SECURITY_EMAIL_ENDPOINT: "https://mail.example.invalid/send", SECURITY_EMAIL_API_KEY: "configured-secret" } }).isConfigured(), true);
  assert.equal(createSecurityEmailService({ env: { NODE_ENV: "development", SECURITY_EMAIL_ENDPOINT: "http://127.0.0.1:8025/send" } }).isConfigured(), true);
  assert.equal(createSecurityEmailService({ env: { NODE_ENV: "development", SECURITY_EMAIL_ENDPOINT: "http://192.0.2.3/send" } }).isConfigured(), false);
});

test("provisioning index guard requires full unique login email and safe legacy employeeId index", () => {
  assert.throws(() => assertUserIndexesCompatible([{ key: { _id: 1 } }]), /emailNormalized/);
  assert.throws(() => assertUserIndexesCompatible([
    { key: { emailNormalized: 1 }, unique: true }, { key: { employeeId: 1 }, unique: true },
  ]), /employeeId/);
  assert.doesNotThrow(() => assertUserIndexesCompatible([
    { key: { emailNormalized: 1 }, unique: true }, { key: { employeeId: 1 }, unique: true, sparse: true },
  ]));
});

test("initial Admin bootstrap accepts only the isolated test database URI", () => {
  assert.throws(() => validateBootstrapUri(undefined), /required/);
  assert.throws(() => validateBootstrapUri("mongodb://host/ems"), /restricted/);
  assert.equal(validateBootstrapUri(`mongodb://host/${TEST_DATABASE}`), true);
});
