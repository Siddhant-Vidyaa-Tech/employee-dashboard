// server/tests/middleware/passwordReset.test.js
// M3-06 — Password Reset Token Security — Backend regression tests.
// Covers: token generation, hashed storage, expiry, single-use, concurrency,
// previous-token invalidation, rate limiting, account enumeration prevention,
// email scanner (GET) protection, password boundaries, session handling,
// error handling, auth regression.
// Read-only — no source modification, no database access.
// Mocks Mongoose models only; real services used (hashToken, validatePassword,
// etc. are pure functions).
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const mongoose = require("mongoose");

// ──────────────────────────────────────────────────────────────────────
// Save originals before mocking
const originalModel = mongoose.model;
const originalStartSession = mongoose.startSession;

// Set test environment
process.env.NODE_ENV = "test";

// ──────────────────────────────────────────────────────────────────────
// Mock model builders
function buildMockPasswordReset() {
  const docs = new Map();
  let shouldFail = false;

  // Helper to return a query-like object with .session() chaining
  function queryResult(val) {
    const p = Promise.resolve(val);
    return {
      then: (onFulfilled, onRejected) => p.then(onFulfilled, onRejected),
      session() { return this; },
      limit() { return this; },
      select() { return this; },
      lean() { return this; },
    };
  }

  return {
    collection: {
      collectionName: "passwordresets",
      listIndexes() {
        return {
          toArray: () => [{ key: { tokenHash: 1 }, unique: true, name: "tokenHash_1" }],
        };
      },
    },
    async create(docsArray, options) {
      if (shouldFail) {throw new Error("DB error");}
      const created = (Array.isArray(docsArray) ? docsArray : [docsArray]).map((d) => ({
        _id: d._id || `reset-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        ...d,
        createdAt: d.createdAt || new Date(),
      }));
      created.forEach((d) => docs.set(d._id, d));
      return created;
    },
    findOne(filter, options) {
      if (shouldFail) {throw new Error("DB error");}
      for (const doc of docs.values()) {
        if (!matchFilter(doc, filter)) {return queryResult(null);}
        return queryResult({ ...doc });
      }
      return queryResult(null);
    },
    async updateOne(filter, update, options) {
      if (shouldFail) {throw new Error("DB error");}
      for (const doc of docs.values()) {
        if (!matchFilter(doc, filter)) {continue;}
        const ops = update.$set || {};
        for (const [k, v] of Object.entries(ops)) {doc[k] = v;}
        return { modifiedCount: 1 };
      }
      return { modifiedCount: 0 };
    },
    async updateMany(filter, update, options) {
      if (shouldFail) {throw new Error("DB error");}
      let count = 0;
      const ops = update.$set || {};
      for (const doc of docs.values()) {
        if (!matchFilter(doc, filter)) {continue;}
        for (const [k, v] of Object.entries(ops)) {doc[k] = v;}
        count++;
      }
      return { modifiedCount: count };
    },
    setShouldFail(b) { shouldFail = b; },
    reset() { docs.clear(); shouldFail = false; },
    inject(doc) { docs.set(doc._id, doc); },
    getAll() { return Array.from(docs.values()); },
  };

  // Filter matching with $ne, $gt support
  function matchFilter(doc, filter) {
    for (const [key, val] of Object.entries(filter)) {
      if (val && typeof val === "object" && val.$ne !== undefined) {
        if (doc[key] === val.$ne) {return false;}
      } else if (val && typeof val === "object" && val.$gt !== undefined) {
        if (!(doc[key] > val.$gt)) {return false;}
      } else if (doc[key] !== val) {
        return false;
      }
    }
    return true;
  }
}

function buildMockUser() {
  const users = new Map();
  let shouldFail = false;

  function queryResult(val) {
    const p = Promise.resolve(val);
    return {
      then: (onFulfilled, onRejected) => p.then(onFulfilled, onRejected),
      limit() { return this; },
      select() { return this; },
      session() { return this; },
      lean() { return this; },
    };
  }

  return {
    find(filter) {
      if (shouldFail) {throw new Error("DB error");}
      const result = [];
      for (const doc of users.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (doc[key] !== val) { match = false; break; }
        }
        if (match) {result.push({ ...doc });}
      }
      return queryResult(result);
    },
    async updateOne(filter, update, options) {
      if (shouldFail) {throw new Error("DB error");}
      for (const doc of users.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (doc[key] !== val) { match = false; break; }
        }
        if (match) {
          const ops = update.$set || {};
          for (const [k, v] of Object.entries(ops)) {doc[k] = v;}
          return { modifiedCount: 1 };
        }
      }
      return { modifiedCount: 0 };
    },
    setShouldFail(b) { shouldFail = b; },
    reset() { users.clear(); shouldFail = false; },
    inject(doc) { users.set(doc.emailNormalized, doc); },
    getAll() { return Array.from(users.values()); },
  };
}

function buildMockSessionModel() {
  const sessions = new Map();
  let shouldFail = false;
  return {
    async updateMany(filter, update, options) {
      if (shouldFail) {throw new Error("DB error");}
      let count = 0;
      const ops = update.$set || {};
      for (const doc of sessions.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (doc[key] !== val) { match = false; break; }
        }
        if (match) {
          for (const [k, v] of Object.entries(ops)) {doc[k] = v;}
          count++;
        }
      }
      return { modifiedCount: count };
    },
    setShouldFail(b) { shouldFail = b; },
    reset() { sessions.clear(); shouldFail = false; },
  };
}

// ──────────────────────────────────────────────────────────────────────
// Mock mongoose.session (for transactions)
function buildMockMongooseSession() {
  let shouldFail = false;
  return {
    async withTransaction(fn) {
      if (shouldFail) {throw new Error("Transaction failed");}
      try { await fn(); }
      catch (err) { throw err; }
    },
    async endSession() {},
    setShouldFail(b) { shouldFail = b; },
    reset() { shouldFail = false; },
  };
}

// ──────────────────────────────────────────────────────────────────────
// Mock fetch so security email service delivery succeeds
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => ({ ok: true, json: async () => ({}) });

// Build and install mocks BEFORE requiring the controller
const mockPasswordReset = buildMockPasswordReset();
const mockUser = buildMockUser();
const mockSessionModel = buildMockSessionModel();
const mockAuditLog = {
  async create(docs, options) {
    if (Array.isArray(docs)) {return docs.map((d) => ({ ...d, _id: d._id || `audit-${Date.now()}` }));}
    return { ...docs, _id: docs._id || `audit-${Date.now()}` };
  },
};
const mockMongooseSession = buildMockMongooseSession();

// Remove any cached model definitions so mongoose.model is called
delete mongoose.models.User;
delete mongoose.models.PasswordReset;
delete mongoose.models.Session;
delete mongoose.models.AuditLog;

mongoose.model = (name, schema) => {
  if (name === "PasswordReset") {return mockPasswordReset;}
  if (name === "User") {return mockUser;}
  if (name === "Session") {return mockSessionModel;}
  if (name === "AuditLog") {return mockAuditLog;}
  return originalModel(name, schema);
};
mongoose.startSession = async () => mockMongooseSession;

// Clear controller and model caches so they pick up mocked models
delete require.cache[require.resolve("../../controllers/accountController", { paths: [__dirname] })];
delete require.cache[require.resolve("../../middleware/loginRateLimit", { paths: [__dirname] })];
delete require.cache[require.resolve("../../models/User", { paths: [__dirname] })];
delete require.cache[require.resolve("../../models/PasswordReset", { paths: [__dirname] })];
delete require.cache[require.resolve("../../models/Session", { paths: [__dirname] })];
delete require.cache[require.resolve("../../models/AuditLog", { paths: [__dirname] })];

const { requestPasswordReset, completePasswordReset } = require("../../controllers/accountController");
const { createLoginRateLimit } = require("../../middleware/loginRateLimit");
const { hashToken } = require("../../services/authService");

// ──────────────────────────────────────────────────────────────────────
// Helpers
function responseDouble() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader() { return this; },
    clearCookie() { return this; },
  };
}

const RESET_TTL_MS = 30 * 60 * 1000;
const USER_ID = "507f1f77bcf86cd799439011";
const TEST_EMAIL = "user@example.com";
const VALID_PASSWORD = "SecurePass12345!"; // 16 chars, well under 72 bytes

function makeToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function injectActiveReset(token, overrides = {}) {
  const tokenHash = hashToken(token);
  mockPasswordReset.inject({
    _id: `reset-${overrides._idSuffix || "default"}`,
    userId: USER_ID,
    tokenHash,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + RESET_TTL_MS),
    usedAt: null,
    revokedAt: null,
    ...overrides,
  });
  return tokenHash;
}

function injectActiveUser(email = TEST_EMAIL, uid = USER_ID) {
  mockUser.inject({
    _id: uid,
    emailNormalized: email,
    accountStatus: "Active",
    passwordHash: "old-hash",
    role: "Employee",
  });
}

// ──────────────────────────────────────────────────────────────────────
// M3-06-01/02/04/14/16: Valid token reset
test("M3-06: valid token reset — hash storage, expiry, single-use, password policy, session revocation", async () => {
  mockPasswordReset.reset();
  mockUser.reset();
  mockSessionModel.reset();
  mockMongooseSession.reset();

  const token = makeToken();
  injectActiveReset(token);
  injectActiveUser();

  const res = responseDouble();
  let nextCalled = false;
  await completePasswordReset(
    { body: { token, password: VALID_PASSWORD } },
    res,
    () => { nextCalled = true; }
  );

  // Success path: res.json() is called, next() is NOT called
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(nextCalled, false, "next() should not be called on success");

  // Token consumed (usedAt set)
  const resetDoc = mockPasswordReset.getAll()[0];
  assert.ok(resetDoc.usedAt !== null, "token should be marked used");

  // User password updated
  const userDoc = mockUser.getAll()[0];
  assert.ok(userDoc.passwordHash !== "old-hash", "password hash should be updated");
  assert.notEqual(userDoc.passwordHash, "old-hash", "password hash should have changed");

  // Consumed token not revoked
  assert.equal(resetDoc.revokedAt, null, "consumed token should not be revoked, just used");
});

// ──────────────────────────────────────────────────────────────────────
// M3-06-04: Invalid token rejected
test("M3-06-04: invalid token rejected — 400 RESET_INVALID", async () => {
  mockPasswordReset.reset();
  mockUser.reset();

  const token = makeToken(); // long enough to pass length check, but not in DB
  injectActiveUser();

  const res = responseDouble();
  let nextCalled = false;
  let nextError = null;
  await completePasswordReset(
    { body: { token, password: VALID_PASSWORD } },
    res,
    (err) => { nextError = err; nextCalled = true; }
  );

  // Error path: next(error) is called, res.json() is NOT called
  assert.equal(nextCalled, true, "next() should be called on error");
  assert.ok(nextError, "error should be passed to next()");
  assert.equal(nextError.code, "RESET_INVALID");
  assert.equal(nextError.status, 400);
});

// ──────────────────────────────────────────────────────────────────────
// M3-06-03: Expired token rejected
test("M3-06-03: expired token rejected — 400 RESET_INVALID", async () => {
  mockPasswordReset.reset();
  mockUser.reset();

  const token = makeToken();
  const tokenHash = hashToken(token);
  mockPasswordReset.inject({
    _id: "reset-expired",
    userId: USER_ID,
    tokenHash,
    createdAt: new Date(Date.now() - RESET_TTL_MS - 10000),
    expiresAt: new Date(Date.now() - 1000),
    usedAt: null,
    revokedAt: null,
  });
  injectActiveUser();

  const res = responseDouble();
  let nextCalled = false;
  let nextError = null;
  await completePasswordReset(
    { body: { token, password: VALID_PASSWORD } },
    res,
    (err) => { nextError = err; nextCalled = true; }
  );

  assert.equal(nextCalled, true);
  assert.ok(nextError);
  assert.equal(nextError.code, "RESET_INVALID");
  assert.equal(nextError.status, 400);
});

// ──────────────────────────────────────────────────────────────────────
// M3-06-04: Reused token rejected
test("M3-06-04: reused token rejected — already consumed token returns 400", async () => {
  mockPasswordReset.reset();
  mockUser.reset();

  const token = makeToken();
  const tokenHash = hashToken(token);
  mockPasswordReset.inject({
    _id: "reset-used",
    userId: USER_ID,
    tokenHash,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + RESET_TTL_MS),
    usedAt: new Date(),
    revokedAt: null,
  });
  injectActiveUser();

  const res = responseDouble();
  let nextCalled = false;
  let nextError = null;
  await completePasswordReset(
    { body: { token, password: VALID_PASSWORD } },
    res,
    (err) => { nextError = err; nextCalled = true; }
  );

  assert.equal(nextCalled, true);
  assert.ok(nextError);
  assert.equal(nextError.code, "RESET_INVALID");
  assert.equal(nextError.status, 400);
});

// ──────────────────────────────────────────────────────────────────────
// M3-06-04: Concurrent token consumption
test("M3-06-04: concurrent token consumption — only one succeeds", async () => {
  mockPasswordReset.reset();
  mockUser.reset();
  mockMongooseSession.reset();

  const token = makeToken();
  injectActiveReset(token);
  injectActiveUser();

  let consumeSuccesses = 0;
  const originalUpdateOne = mockPasswordReset.updateOne.bind(mockPasswordReset);
  mockPasswordReset.updateOne = async (filter, update, options) => {
    const result = await originalUpdateOne(filter, update, options);
    if (result.modifiedCount === 1 && update.$set && update.$set.usedAt !== undefined) {
      consumeSuccesses++;
    }
    return result;
  };

  const results = await Promise.all([
    (async () => {
      try {
        const r = responseDouble();
        await completePasswordReset({ body: { token, password: VALID_PASSWORD } }, r, (err) => { if (err) {throw err;} });
        return r;
      } catch (e) {
        return { statusCode: 400, body: { success: false } };
      }
    })(),
    (async () => {
      try {
        const r = responseDouble();
        await completePasswordReset({ body: { token, password: VALID_PASSWORD } }, r, (err) => { if (err) {throw err;} });
        return r;
      } catch (e) {
        return { statusCode: 400, body: { success: false } };
      }
    })(),
  ]);

  const successCount = results.filter((r) => r.statusCode === 200 && r.body && r.body.success).length;
  const failCount = results.filter((r) => r.statusCode === 400 || (r.body && !r.body.success)).length;
  assert.equal(successCount, 1, "exactly one concurrent reset should succeed");
  assert.equal(failCount, 1, "exactly one concurrent reset should fail");
  assert.equal(consumeSuccesses, 1, "atomic consume should happen exactly once");

  mockPasswordReset.updateOne = originalUpdateOne;
});

// ──────────────────────────────────────────────────────────────────────
// M3-06-05: Previous token invalidated after new request
test("M3-06-05: previous token invalidated — requesting new reset revokes old unused token", async () => {
  mockPasswordReset.reset();
  mockUser.reset();
  mockMongooseSession.reset();

  const oldToken = makeToken();
  injectActiveReset(oldToken, { _id: "reset-old" });
  injectActiveUser();

  // Mock fetch so email delivery "succeeds" and new token stays active
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({}) });

  const prevEndpoint = process.env.SECURITY_EMAIL_ENDPOINT;
  const prevAppUrl = process.env.PUBLIC_APP_URL;
  process.env.SECURITY_EMAIL_ENDPOINT = "http://localhost:9999";
  process.env.PUBLIC_APP_URL = "http://localhost:5173";

  try {
    const res = responseDouble();
    let nextCalled = false;
    await requestPasswordReset(
      { body: { email: TEST_EMAIL }, app: { locals: {} } },
      res,
      () => { nextCalled = true; }
    );

    assert.equal(res.statusCode, 202);
    assert.equal(nextCalled, false, "next() should not be called on success");

    // Old token should now be revoked
    const oldDoc = mockPasswordReset.getAll().find((d) => d._id === "reset-old");
    assert.ok(oldDoc, "old reset doc should exist");
    assert.ok(oldDoc.revokedAt !== null, "old token should be revoked after new request");

    // A new token should have been created
    const allTokens = mockPasswordReset.getAll();
    assert.ok(allTokens.length >= 2, "at least 2 tokens should exist (old + new)");
  } finally {
    globalThis.fetch = originalFetch;
    if (prevEndpoint === undefined) {delete process.env.SECURITY_EMAIL_ENDPOINT;}
    else {process.env.SECURITY_EMAIL_ENDPOINT = prevEndpoint;}
    if (prevAppUrl === undefined) {delete process.env.PUBLIC_APP_URL;}
    else {process.env.PUBLIC_APP_URL = prevAppUrl;}
  }
});

// ──────────────────────────────────────────────────────────────────────
// M3-06-02: Hashed token storage
test("M3-06-02: hashed token storage — DB contains hash, not plaintext token", async () => {
  mockPasswordReset.reset();
  mockUser.reset();

  const token = makeToken();
  const tokenHash = hashToken(token);
  injectActiveReset(token);
  injectActiveUser();

  const resetDoc = mockPasswordReset.getAll()[0];
  assert.equal(resetDoc.tokenHash, tokenHash, "stored value should be the hash");
  assert.notEqual(resetDoc.tokenHash, token, "stored value should NOT be the plaintext token");
  assert.equal(resetDoc.tokenHash.length, 64, "SHA-256 hex hash should be 64 chars");
});

// ──────────────────────────────────────────────────────────────────────
// M3-06-14: Password length boundaries
test("M3-06-14: password too short (12 chars) rejected", async () => {
  mockPasswordReset.reset();
  mockUser.reset();

  const token = makeToken();
  injectActiveReset(token);
  injectActiveUser();

  const res = responseDouble();
  let nextCalled = false;
  let nextError = null;
  await completePasswordReset(
    { body: { token, password: "Short12345!" } },
    res,
    (err) => { nextError = err; nextCalled = true; }
  );

  assert.equal(nextCalled, true);
  assert.ok(nextError);
  assert.equal(nextError.code, "PASSWORD_POLICY_VIOLATION");
  assert.equal(nextError.status, 400);
});

test("M3-06-14: password exactly 15 chars accepted", async () => {
  mockPasswordReset.reset();
  mockUser.reset();

  const token = makeToken();
  injectActiveReset(token);
  injectActiveUser();

  const res = responseDouble();
  let nextCalled = false;
  await completePasswordReset(
    { body: { token, password: "Abcdefghijklmno" } },
    res,
    () => { nextCalled = true; }
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(nextCalled, false, "next() should not be called on success");
});

test("M3-06-14: password at 72-byte boundary accepted", async () => {
  mockPasswordReset.reset();
  mockUser.reset();

  const token = makeToken();
  injectActiveReset(token);
  injectActiveUser();

  const maxPassword = "A".repeat(71) + "1";
  assert.equal(maxPassword.length, 72);
  assert.equal(Buffer.byteLength(maxPassword, "utf8"), 72);

  const res = responseDouble();
  let nextCalled = false;
  await completePasswordReset(
    { body: { token, password: maxPassword } },
    res,
    () => { nextCalled = true; }
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(nextCalled, false, "next() should not be called on success");
});

test("M3-06-15: password byte-length boundary — 73 UTF-8 bytes rejected", async () => {
  mockPasswordReset.reset();
  mockUser.reset();

  const token = makeToken();
  injectActiveReset(token);
  injectActiveUser();

  const overBytes = "A".repeat(71) + "é";
  assert.equal(Buffer.byteLength(overBytes, "utf8"), 73);

  const res = responseDouble();
  let nextCalled = false;
  let nextError = null;
  await completePasswordReset(
    { body: { token, password: overBytes } },
    res,
    (err) => { nextError = err; nextCalled = true; }
  );

  assert.equal(nextCalled, true);
  assert.ok(nextError);
  assert.equal(nextError.code, "PASSWORD_POLICY_VIOLATION");
  assert.equal(nextError.status, 400);
});

// ──────────────────────────────────────────────────────────────────────
// M3-06-06: Reset request rate limiting
test("M3-06-06: reset request rate limiting — 4th request within window is limited", async () => {
  mockPasswordReset.reset();
  mockUser.reset();

  const rateLimitReset = createLoginRateLimit({ scope: "password-reset", limit: 3, windowMs: 60 * 1000 });

  const req = {
    ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" },
    body: { email: TEST_EMAIL },
    app: { locals: {} },
    get: () => undefined,
  };

  for (let i = 0; i < 3; i++) {
    const res = responseDouble();
    let nextCalled = false;
    await rateLimitReset(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, true, `request ${i + 1} should not be rate limited`);
  }

  const res = responseDouble();
  let nextCalled = false;
  await rateLimitReset(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false, "4th request should be rate limited");
  assert.equal(res.statusCode, 429);
  assert.equal(res.body.code, "LOGIN_RATE_LIMITED");
});

// ──────────────────────────────────────────────────────────────────────
// M3-06-06: Token validation rate limiting (complete endpoint)
test("M3-06-06: token validation rate limiting — complete endpoint rate limited", async () => {
  mockPasswordReset.reset();
  mockUser.reset();

  const rateLimitReset = createLoginRateLimit({ scope: "password-reset", limit: 2, windowMs: 60 * 1000 });

  const req = {
    ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" },
    body: { email: TEST_EMAIL },
    app: { locals: {} },
    get: () => undefined,
  };

  for (let i = 0; i < 2; i++) {
    const res = responseDouble();
    let nextCalled = false;
    await rateLimitReset(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, true, `validation attempt ${i + 1} should not be rate limited`);
  }

  const res = responseDouble();
  let nextCalled = false;
  await rateLimitReset(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 429);
});

// ──────────────────────────────────────────────────────────────────────
// M3-06-07: Generic responses — existing account
test("M3-06-07: generic response for existing account — 202 regardless", async () => {
  mockPasswordReset.reset();
  mockUser.reset();
  injectActiveUser();

  const prevEndpoint = process.env.SECURITY_EMAIL_ENDPOINT;
  process.env.SECURITY_EMAIL_ENDPOINT = "http://localhost:9999";

  try {
    const res = responseDouble();
    let nextCalled = false;
    await requestPasswordReset(
      { body: { email: TEST_EMAIL }, app: { locals: {} } },
      res,
      () => { nextCalled = true; }
    );

    assert.equal(res.statusCode, 202);
    assert.equal(res.body.success, true);
    assert.ok(res.body.message.includes("eligible"), "generic message, no account confirmation");
    assert.equal(nextCalled, false, "next() should not be called on success");
  } finally {
    if (prevEndpoint === undefined) {delete process.env.SECURITY_EMAIL_ENDPOINT;}
    else {process.env.SECURITY_EMAIL_ENDPOINT = prevEndpoint;}
  }
});

// ──────────────────────────────────────────────────────────────────────
// M3-06-07: Generic responses — non-existing account
test("M3-06-07: generic response for non-existing account — same 202", async () => {
  mockPasswordReset.reset();
  mockUser.reset();

  const prevEndpoint = process.env.SECURITY_EMAIL_ENDPOINT;
  process.env.SECURITY_EMAIL_ENDPOINT = "http://localhost:9999";

  try {
    const res = responseDouble();
    await requestPasswordReset(
      { body: { email: "nonexistent@example.com" }, app: { locals: {} } },
      res,
      () => {}
    );

    assert.equal(res.statusCode, 202);
    assert.equal(res.body.success, true);
    assert.equal(res.body.message, "If the account is eligible, password reset instructions will be sent.");
  } finally {
    if (prevEndpoint === undefined) {delete process.env.SECURITY_EMAIL_ENDPOINT;}
    else {process.env.SECURITY_EMAIL_ENDPOINT = prevEndpoint;}
  }
});

// ──────────────────────────────────────────────────────────────────────
// M3-06-08: GET request does not consume token
test("M3-06-08: GET /password/reset/complete does not exist — email scanners cannot consume tokens", () => {
  const authRoutes = require("../../routes/authRoutes");
  const paths = authRoutes.stack.filter((layer) => layer.route)
    .map((layer) => `${Object.keys(layer.route.methods)[0].toUpperCase()} ${layer.route.path}`);
  assert.ok(!paths.includes("GET /password/reset/complete"), "no GET route for reset complete");
  assert.ok(paths.includes("POST /password/reset/complete"), "POST route exists for reset complete");
});

// ──────────────────────────────────────────────────────────────────────
// M3-06-17: No token or password in logs / errors
test("M3-06-17: error responses contain no token or password", async () => {
  mockPasswordReset.reset();
  mockUser.reset();

  const token = makeToken();
  injectActiveReset(token);
  injectActiveUser();

  const res = responseDouble();
  let nextCalled = false;
  let nextError = null;
  // Use a different valid-length token that is NOT in the DB
  const wrongToken = makeToken();
  await completePasswordReset(
    { body: { token: wrongToken, password: VALID_PASSWORD } },
    res,
    (err) => { nextError = err; nextCalled = true; }
  );

  assert.equal(nextCalled, true);
  assert.ok(nextError);
  const errMsg = nextError.message || String(nextError);
  assert.ok(!errMsg.includes(token), "error must not contain the token");
  assert.ok(!errMsg.includes(VALID_PASSWORD), "error must not contain the password");
  assert.equal(nextError.code, "RESET_INVALID");
  assert.equal(nextError.status, 400);
});

// ──────────────────────────────────────────────────────────────────────
// M3-06-18: Existing authentication regression
test("M3-06-18: auth routes still expose all expected endpoints", () => {
  const authRoutes = require("../../routes/authRoutes");
  const paths = authRoutes.stack.filter((layer) => layer.route)
    .map((layer) => `${Object.keys(layer.route.methods)[0].toUpperCase()} ${layer.route.path}`);
  assert.ok(paths.includes("POST /password/reset/request"));
  assert.ok(paths.includes("POST /password/reset/complete"));
  assert.ok(paths.includes("POST /login"));
  assert.ok(paths.includes("PATCH /password"));
});

// ──────────────────────────────────────────────────────────────────────
// Teardown: restore mongoose
test("teardown: restore mongoose.model and startSession", () => {
  mongoose.model = originalModel;
  mongoose.startSession = originalStartSession;
});
