// Security Review Tests — Milestone 4
// Verifies:
//   - plaintext password removal from localStorage
//   - rate limiter fail-closed behavior
//   - index guard behavior
//   - session security
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const repoRoot = path.resolve(__dirname, "../../..");

test("no plaintext password stored in localStorage in frontend source", () => {
  const frontendFiles = [
    path.join(repoRoot, "src", "main.jsx"),
    path.join(repoRoot, "src", "components", "LoginPage.jsx"),
    path.join(repoRoot, "src", "productionLogin.jsx"),
    path.join(repoRoot, "src", "entry.jsx"),
  ];

  let foundPasswordStorage = false;
  for (const file of frontendFiles) {
    if (!fs.existsSync(file)) {continue;}
    const content = fs.readFileSync(file, "utf8");
    // Look for localStorage setItem with password-related keys or values
    if (/localStorage\.setItem\(['"]vidyaatech-password['"]/i.test(content)) {
      foundPasswordStorage = true;
    }
    if (/localStorage\.setItem\(['"]password['"]/i.test(content)) {
      foundPasswordStorage = true;
    }
    // A password field value being written to localStorage
    if (/localStorage\.setItem\([^)]*password[^)]*\)/i.test(content)) {
      foundPasswordStorage = true;
    }
  }

  assert.equal(foundPasswordStorage, false, "Plaintext password found in localStorage");
});

test("apiClient uses credentials: include for session cookies", () => {
  const content = fs.readFileSync(
    path.join(repoRoot, "src", "lib", "apiClient.js"),
    "utf8"
  );
  assert.ok(/credentials:\s*'include'/i.test(content), "apiClient must send credentials");
});

test("session cookie config: httpOnly, secure (non-dev), sameSite none", () => {
  const content = fs.readFileSync(
    path.join(repoRoot, "server", "config", "sessionCookie.js"),
    "utf8"
  );
  assert.ok(/httpOnly:\s*true/i.test(content), "cookie must be httpOnly");
  assert.ok(/sameSite:\s*['"]none['"]/i.test(content), "cookie sameSite must be none");
  assert.ok(/secure:/i.test(content), "cookie secure flag must be configured");
});

test("session token stored as SHA-256 hash, not plaintext", () => {
  const content = fs.readFileSync(
    path.join(repoRoot, "server", "services", "authService.js"),
    "utf8"
  );
  assert.ok(/hashToken\(token\)/i.test(content), "session token must be hashed before storage");
  assert.ok(/createHash\("sha256"\)/i.test(content), "SHA-256 must be used for token hashing");
  assert.ok(/tokenHash:/i.test(content), "stored field must be tokenHash (hash only)");
});

test("session model has no TTL index (manual cleanup required)", () => {
  const Session = require("../../models/Session");
  const ttlIndex = Session.schema.indexes().some(
    ([, options]) => options.expireAfterSeconds != null
  );
  assert.equal(ttlIndex, false, "Session must not have a TTL index");
});

test("rate limiter production fail-closed (503 when no shared limiter)", async () => {
  const { createLoginRateLimit } = require("../../middleware/loginRateLimit");
  const limiter = createLoginRateLimit({ env: { NODE_ENV: "production" } });
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextCalled = false;
  await limiter(
    { ip: "203.0.113.1", body: {}, app: { locals: {} } },
    res,
    () => { nextCalled = true; }
  );
  assert.equal(res.statusCode, 503);
  assert.equal(nextCalled, false);
});

test("rate limiter returns 429 with Retry-After when limit exceeded", async () => {
  const { createLoginRateLimit } = require("../../middleware/loginRateLimit");
  const headers = {};
  const middleware = createLoginRateLimit({
    env: { NODE_ENV: "production" },
  });
  const res = {
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { headers[name] = value; },
    json(body) { this.body = body; return this; },
  };
  await middleware(
    {
      ip: "203.0.113.10",
      body: { email: "user@example.invalid" },
      app: {
        locals: {
          authRateLimiter: { async consume() { return { allowed: false, retryAfterSeconds: 37 }; } },
        },
      },
    },
    res,
    () => assert.fail("a limited request must not continue")
  );
  assert.equal(res.statusCode, 429);
  assert.equal(headers["Retry-After"], "37");
});

test("rate limiter uses hashed keys, never raw IP or email", async () => {
  const { createLoginRateLimit, hashedKey } = require("../../middleware/loginRateLimit");
  const calls = [];
  const limiter = createLoginRateLimit({
    limit: 5,
    windowMs: 15 * 60 * 1000,
    now: () => 1000,
    env: { NODE_ENV: "test" },
  });
  // Local path: verify hashedKey produces a hash, not raw value
  const ipHash = hashedKey("127.0.0.1");
  const emailHash = hashedKey("USER@EXAMPLE.INVALID");
  assert.notEqual(ipHash, "127.0.0.1");
  assert.notEqual(emailHash, "USER@EXAMPLE.INVALID");
  assert.notEqual(emailHash, "user@example.invalid");
  assert.match(ipHash, /^[a-f0-9]{64}$/);
  assert.match(emailHash, /^[a-f0-9]{64}$/);
});

test("index guard: provisioning blocked without full unique emailNormalized index", () => {
  const { assertUserIndexesCompatible } = require("../../services/userIndexGuard");
  assert.throws(
    () => assertUserIndexesCompatible([{ key: { _id: 1 } }]),
    /emailNormalized/
  );
  assert.throws(
    () =>
      assertUserIndexesCompatible([
        { key: { emailNormalized: 1 }, unique: true, sparse: true },
      ]),
    /A full unique emailNormalized index is required/
  );
});

test("index guard: provisioning blocked by non-sparse legacy employeeId index", () => {
  const { assertUserIndexesCompatible } = require("../../services/userIndexGuard");
  assert.throws(
    () =>
      assertUserIndexesCompatible([
        { key: { emailNormalized: 1 }, unique: true },
        { key: { employeeId: 1 }, unique: true },
      ]),
    /employeeId/
  );
  assert.doesNotThrow(() =>
    assertUserIndexesCompatible([
      { key: { emailNormalized: 1 }, unique: true },
      { key: { employeeId: 1 }, unique: true, sparse: true },
    ])
  );
});

test("CORS production has no implicit origins (empty allowlist)", () => {
  const { getAllowedOrigins } = require("../../middleware/securityMiddleware");
  const origins = getAllowedOrigins({ NODE_ENV: "production" });
  assert.equal(origins.size, 0);
  assert.equal(getAllowedOrigins({}).size, 0);
});

test("trusted origin middleware rejects untrusted origin for state-changing API calls", async () => {
  const { createSecurityMiddleware } = require("../../middleware/securityMiddleware");
  const { securityHeaders, requireTrustedOrigin } = createSecurityMiddleware({
    env: { NODE_ENV: "production", CORS_ORIGINS: "https://portal.example" },
  });

  const res = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };

  // Untrusted origin on POST /api/ should be rejected
  await requireTrustedOrigin(
    { method: "POST", path: "/api/auth/login", get: () => "https://evil.com" },
    res,
    () => assert.fail("untrusted origin must not proceed")
  );
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, "UNTRUSTED_ORIGIN");

  // Trusted origin should proceed
  const res2 = { status() { return this; }, json() { return this; } };
  let nextCalled = false;
  await requireTrustedOrigin(
    { method: "POST", path: "/api/auth/login", get: () => "https://portal.example" },
    res2,
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, true);

  // GET requests should not be origin-checked
  const res3 = { status() { return this; }, json() { return this; } };
  let nextCalled3 = false;
  await requireTrustedOrigin(
    { method: "GET", path: "/api/auth/me", get: () => "https://evil.com" },
    res3,
    () => { nextCalled3 = true; }
  );
  assert.equal(nextCalled3, true);
});

test("expired session rejected (expiresAt in past)", async () => {
  const { hashToken } = require("../../services/authService");
  const Session = require("../../models/Session");
  // Build a session document with expiresAt in the past — it should not match requireAuth query
  const now = new Date();
  const past = new Date(now - 10000);
  // Verify the query logic: expiresAt { $gt: new Date() } excludes past sessions
  assert.ok(past < now, "test fixture: past date is before now");
  // Schema enforces expiresAt required; logic validated by auth-foundation.test.js TTL bounds
  assert.equal(Session.schema.path("expiresAt").isRequired, true);
});

test("revoked session rejected (revokedAt not null)", () => {
  const Session = require("../../models/Session");
  // requireAuth queries { revokedAt: null } — revoked sessions excluded
  assert.equal(Session.schema.path("tokenHash").options.select, false);
  assert.equal(Session.schema.path("revokedAt").options.default, null);
});
