// PHASE 3 regression tests: VT-Backend login HTTP 500.
//
// Root cause: getSessionTtlSeconds() (server/services/authService.js) throws a
// plain `Error` (no .status, no .code) when SESSION_TTL_SECONDS is set to an
// invalid value. authController.login() let that propagate through next(), and
// the Express error handler (server/app.js:83-101) maps any plain Error to
// HTTP 500 with a generic INTERNAL_ERROR body. The index guards throw
// classified 503 errors (ProvisioningBlockedError / AuthStorageBlockedError),
// so they are not the source of the 500.
//
// Fix: authController.login() now catches the TTL configuration error, logs it
// (the problem is surfaced, not hidden), and falls back to the default TTL so
// a malformed SESSION_TTL_SECONDS cannot take down every login.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const {
  getSessionTtlSeconds,
  DEFAULT_SESSION_TTL_SECONDS,
} = require("../../services/authService");

// ---------------------------------------------------------------------------
// Unit: the operation that throws the plain Error (root cause, candidate (a)).
// ---------------------------------------------------------------------------

test("getSessionTtlSeconds: invalid SESSION_TTL_SECONDS throws a plain Error with no .status and no .code", () => {
  assert.equal(getSessionTtlSeconds({}), DEFAULT_SESSION_TTL_SECONDS);
  assert.equal(getSessionTtlSeconds({ SESSION_TTL_SECONDS: "1800" }), 1800);

  assert.throws(() => getSessionTtlSeconds({ SESSION_TTL_SECONDS: "1" }));
  assert.throws(() => getSessionTtlSeconds({ SESSION_TTL_SECONDS: "999999" }));

  let err;
  try {
    getSessionTtlSeconds({ SESSION_TTL_SECONDS: "not-a-number" });
  } catch (e) {
    err = e;
  }
  assert.ok(err instanceof Error);
  assert.match(err.message, /SESSION_TTL_SECONDS/);
  assert.strictEqual(err.status, undefined, "plain Error must not carry .status");
  assert.strictEqual(err.code, undefined, "plain Error must not carry .code");
});

// ---------------------------------------------------------------------------
// Controller: invalid TTL must not 500 login; fall back to default + log.
// ---------------------------------------------------------------------------

test("login falls back to default TTL instead of propagating a 500 when SESSION_TTL_SECONDS is invalid", async () => {
  const authServicePath = require.resolve("../../services/authService");
  const userIndexGuardPath = require.resolve("../../services/userIndexGuard");
  const authIndexGuardPath = require.resolve("../../services/authIndexGuard");
  const sessionCookiePath = require.resolve("../../config/sessionCookie");
  const auditServicePath = require.resolve("../../services/auditService");
  const authControllerPath = require.resolve("../../controllers/authController");

  const fakeUser = {
    _id: new mongoose.Types.ObjectId(),
    emailNormalized: "user@example.invalid",
    name: "User",
    role: "Employee",
    employeeId: null,
  };

  // Stub authController's dependencies so no MongoDB connection is needed.
  const setExports = (resolved, exports) => {
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
  };
  setExports(authServicePath, {
    verifyCredentials: async () => fakeUser,
    createSession: async () => "stub-session-token",
    // Simulate the production failure: an invalid SESSION_TTL_SECONDS.
    getSessionTtlSeconds: () => {
      throw new Error("SESSION_TTL_SECONDS must be an integer from 300 to 86400");
    },
    revokeSession: async () => {},
    hashToken: () => "stub-hash",
    DEFAULT_SESSION_TTL_SECONDS,
  });
  setExports(userIndexGuardPath, { ensureLoginEmailIndexCompatible: async () => true });
  setExports(authIndexGuardPath, { ensureSessionTokenIndex: async () => true });
  setExports(sessionCookiePath, {
    COOKIE_NAME: "ems_session",
    COOKIE_OPTIONS: { httpOnly: true, secure: false, sameSite: "none", path: "/" },
  });
  setExports(auditServicePath, { recordAuthEvent: async () => {} });

  // Force authController to reload with the stubbed dependencies above.
  delete require.cache[authControllerPath];
  const { login } = require("../../controllers/authController");

  let logged = null;
  const origConsoleError = console.error;
  console.error = (...args) => {
    logged = args;
  };

  const req = {
    body: { email: "  USER@EXAMPLE.INVALID ", password: "long-enough-demo-passphrase" },
    ip: "127.0.0.1",
    socket: {},
    app: { locals: {} },
    get: () => undefined,
  };
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    setHeader() { return this; },
    cookie(name, value, options) { this.cookie_ = { name, value, options }; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextCalled = false;
  await login(req, res, () => { nextCalled = true; });
  console.error = origConsoleError;

  assert.strictEqual(nextCalled, false, "login must not propagate the TTL error to next()");
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.body.success, true);
  assert.ok(res.cookie_, "session cookie should be set");
  assert.strictEqual(
    res.cookie_.options.maxAge,
    DEFAULT_SESSION_TTL_SECONDS * 1000,
    "cookie maxAge falls back to the default TTL"
  );
  assert.ok(logged, "invalid SESSION_TTL_SECONDS must be logged, not hidden");
});
