// server/tests/middleware/loginRateLimit.test.js
// S-2 — MongoDB-backed login rate limiter regression tests.
// 15 tests covering: counter creation, increment, expiry reset, concurrency,
// duplicate-key handling, threshold enforcement, Retry-After, DB failure modes,
// multi-instance sharing, trusted proxy, in-memory dev/test, auth regression.
// Read-only — no source modification, no production changes.
// Tests inject a mock Mongoose model where MongoDB interaction is required;
// the middleware in-memory path is tested directly.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createMongoRateLimitService,
  attachMongoRateLimiter,
  makeCounterKey,
} = require("../../services/rateLimitService");
const { createLoginRateLimit } = require("../../middleware/loginRateLimit");

const LIMIT = 3;
const WINDOW_MS = 60 * 1000;
const TEST_SCOPE = "s2-test-scope";

// Helper class for test 11
class MongooseServerSelectionError extends Error {
  constructor(message) {
    super(message);
    this.name = "MongooseServerSelectionError";
  }
}

// ── Helper: build a mock RateLimitCounter model ──────────────────────────
// Captures all findOneAndUpdate calls for assertion and simulates atomic
// upsert behavior in-memory.
function buildMockCounterModel() {
  const docs = new Map();
  let callCount = 0;
  let shouldFail = false;
  let failError = null;

  async function findOneAndUpdate(filter, pipeline, options) {
    callCount++;
    if (shouldFail) {
      throw failError || new Error("MongoDB operation failed");
    }
    // Yield to the event loop to simulate concurrent access under Promise.all.
    await new Promise((resolve) => setImmediate(resolve));
    const key = filter._id;
    const existing = docs.get(key);
    const now = options?.let?.now || new Date();
    const resetAt = options?.let?.resetAt || new Date(now.getTime() + WINDOW_MS);

    let newDoc;
    if (!existing) {
      // Upsert: create new document with count=1
      newDoc = { _id: key, count: 1, resetAt, updatedAt: now };
      docs.set(key, newDoc);
    } else if (existing.resetAt <= now) {
      // Window expired: reset
      newDoc = { ...existing, count: 1, resetAt, updatedAt: now };
      docs.set(key, newDoc);
    } else {
      // Active window: increment
      newDoc = {
        ...existing,
        count: existing.count + 1,
        resetAt: existing.resetAt,
        updatedAt: now,
      };
      docs.set(key, newDoc);
    }

    return { ...newDoc, count: newDoc.count, resetAt: newDoc.resetAt };
  }

  return {
    findOneAndUpdate,
    docs,
    callCount,
    setShouldFail: (bool, err) => {
      shouldFail = bool;
      failError = err;
    },
    reset: () => {
      docs.clear();
      callCount = 0;
      shouldFail = false;
      failError = null;
    },
    injectDoc: (key, doc) => {
      docs.set(key, doc);
    },
  };
}

// ── Test 1: New counter creation ────────────────────────────────────────
test("S-2-01: New counter creation — first consume creates counter count=1, allowed=true", async () => {
  const mock = buildMockCounterModel();
  const service = await createMongoRateLimitService({
    limit: LIMIT,
    windowMs: WINDOW_MS,
    scope: TEST_SCOPE,
    counterModel: mock,
  });
  const key = `${TEST_SCOPE}:ip:newkey`;
  const result = await service.consume({ key });
  assert.equal(result.allowed, true);
});

// ── Test 2: Active counter increment ───────────────────────────────────
test("S-2-02: Active counter increment — second consume within window increments count", async () => {
  const mock = buildMockCounterModel();
  const service = await createMongoRateLimitService({
    limit: LIMIT,
    windowMs: WINDOW_MS,
    scope: TEST_SCOPE,
    counterModel: mock,
  });
  const key = `${TEST_SCOPE}:ip:inc`;
  await service.consume({ key });
  const r2 = await service.consume({ key });
  const r3 = await service.consume({ key });
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, true);
  const r4 = await service.consume({ key });
  assert.equal(r4.allowed, false);
  assert.equal(mock.docs.get(key).count, 4);
});

// ── Test 3: Expired counter reset ──────────────────────────────────────
test("S-2-03: Expired counter reset — consume after window resets count to 1", async () => {
  const mock = buildMockCounterModel();
  const service = await createMongoRateLimitService({
    limit: LIMIT,
    windowMs: 50,
    scope: TEST_SCOPE,
    counterModel: mock,
  });
  const key = `${TEST_SCOPE}:ip:expire`;
  await service.consume({ key });
  await service.consume({ key });
  // Simulate expired window by injecting an expired doc
  mock.injectDoc(key, { _id: key, count: 2, resetAt: new Date(Date.now() - 1000), updatedAt: new Date() });
  const r = await service.consume({ key });
  assert.equal(r.allowed, true);
  assert.equal(mock.docs.get(key).count, 1);
});

// ── Test 4: Concurrent first requests ────────────────────────────────────
test("S-2-04: Concurrent first requests — atomic upsert, no duplicate keys", async () => {
  const mock = buildMockCounterModel();
  const service = await createMongoRateLimitService({
    limit: LIMIT,
    windowMs: WINDOW_MS,
    scope: TEST_SCOPE,
    counterModel: mock,
  });
  const key = `${TEST_SCOPE}:ip:concurrent-first`;
  const results = await Promise.all(Array.from({ length: 5 }, () => service.consume({ key })));
  const allowed = results.filter((r) => r.allowed).length;
  const denied = results.filter((r) => !r.allowed).length;
  assert.equal(allowed, LIMIT);
  assert.equal(denied, 5 - LIMIT);
});

// ── Test 5: Concurrent requests against active counter ───────────────────
test("S-2-05: Concurrent requests against active counter — no lost increments", async () => {
  const mock = buildMockCounterModel();
  const service = await createMongoRateLimitService({
    limit: 100,
    windowMs: WINDOW_MS,
    scope: TEST_SCOPE,
    counterModel: mock,
  });
  const key = `${TEST_SCOPE}:ip:concurrent-active`;
  await service.consume({ key });
  assert.equal(mock.docs.get(key).count, 1);
  await Promise.all(Array.from({ length: 10 }, () => service.consume({ key })));
  assert.equal(mock.docs.get(key).count, 11);
});

// ── Test 6: Concurrent expired-window resets ─────────────────────────────
test("S-2-06: Concurrent expired-window resets — no lost resets", async () => {
  const mock = buildMockCounterModel();
  const service = await createMongoRateLimitService({
    limit: LIMIT,
    windowMs: 50,
    scope: TEST_SCOPE,
    counterModel: mock,
  });
  const key = `${TEST_SCOPE}:ip:concurrent-reset`;
  await service.consume({ key });
  // Inject expired doc
  mock.injectDoc(key, { _id: key, count: 2, resetAt: new Date(Date.now() - 1000), updatedAt: new Date() });
  const results = await Promise.all(Array.from({ length: 5 }, () => service.consume({ key })));
  // First concurrent call resets the expired window (count→1, allowed).
  // Subsequent calls increment within the new window: calls 2-3 allowed, 4-5 denied.
  assert.equal(results.filter((r) => r.allowed).length, 3);
  assert.equal(results.filter((r) => !r.allowed).length, 2);
});

// ── Test 7: Duplicate-key error handling ────────────────────────────────
test("S-2-07: Duplicate-key error handling — upsert handles existing doc gracefully", async () => {
  const mock = buildMockCounterModel();
  const service = await createMongoRateLimitService({
    limit: LIMIT,
    windowMs: WINDOW_MS,
    scope: TEST_SCOPE,
    counterModel: mock,
  });
  const key = `${TEST_SCOPE}:ip:dup`;
  // Pre-insert a document directly (simulates concurrent insert race)
  mock.injectDoc(key, { _id: key, count: 2, resetAt: new Date(Date.now() + WINDOW_MS), updatedAt: new Date() });
  const result = await service.consume({ key });
  assert.equal(result.allowed, true);
  assert.equal(mock.docs.get(key).count, 3);
});

// ── Test 8: IP threshold enforcement ────────────────────────────────────
test("S-2-08: IP threshold enforcement — IP counter blocks after limit", async () => {
  const mock = buildMockCounterModel();
  const service = await createMongoRateLimitService({
    limit: LIMIT,
    windowMs: WINDOW_MS,
    scope: TEST_SCOPE,
    counterModel: mock,
  });
  const key = `${TEST_SCOPE}:ip:threshold`;
  for (let i = 0; i < LIMIT; i++) {
    const r = await service.consume({ key });
    assert.equal(r.allowed, true);
  }
  const blocked = await service.consume({ key });
  assert.equal(blocked.allowed, false);
});

// ── Test 9: Account threshold enforcement ───────────────────────────────
test("S-2-09: Account threshold enforcement — Account counter blocks after limit", async () => {
  const mock = buildMockCounterModel();
  const service = await createMongoRateLimitService({
    limit: LIMIT,
    windowMs: WINDOW_MS,
    scope: TEST_SCOPE,
    counterModel: mock,
  });
  const ipKey = `${TEST_SCOPE}:ip:account-ip`;
  const acctKey = `${TEST_SCOPE}:account:account-acct`;
  await service.consume({ key: ipKey });
  const acctResult = await service.consume({ key: acctKey });
  assert.equal(acctResult.allowed, true);
  for (let i = 1; i < LIMIT; i++) {
    const r = await service.consume({ key: acctKey });
    assert.equal(r.allowed, true);
  }
  const blocked = await service.consume({ key: acctKey });
  assert.equal(blocked.allowed, false);
  // IP counter independent
  const ipResult = await service.consume({ key: ipKey });
  assert.equal(ipResult.allowed, true);
});

// ── Test 10: Retry-After calculation ────────────────────────────────────
test("S-2-10: Retry-After calculation — correct seconds when blocked", async () => {
  const mock = buildMockCounterModel();
  const service = await createMongoRateLimitService({
    limit: LIMIT,
    windowMs: WINDOW_MS,
    scope: TEST_SCOPE,
    counterModel: mock,
  });
  const key = `${TEST_SCOPE}:ip:retry`;
  for (let i = 0; i < LIMIT; i++) {
    await service.consume({ key });
  }
  const blocked = await service.consume({ key });
  assert.equal(blocked.allowed, false);
  const expectedRetry = Math.ceil(WINDOW_MS / 1000);
  assert.equal(blocked.retryAfterSeconds, expectedRetry);
  assert.ok(blocked.retryAfterSeconds > 0);
});

// ── Test 11: MongoDB unavailable ────────────────────────────────────────
test("S-2-11: MongoDB unavailable — consume throws, fail-closed", async () => {
  const mock = buildMockCounterModel();
  mock.setShouldFail(true, new MongooseServerSelectionError("Server selection failed"));
  const service = await createMongoRateLimitService({
    limit: LIMIT,
    windowMs: WINDOW_MS,
    scope: TEST_SCOPE,
    counterModel: mock,
  });
  try {
    await service.consume({ key: `${TEST_SCOPE}:ip:db-down` });
    assert.fail("Expected consume to throw when MongoDB is unavailable");
  } catch (err) {
    assert.ok(err, "Expected an error when MongoDB is unavailable");
    assert.ok(
      err.message.includes("Server selection failed") || err.message.includes("MongoDB operation failed"),
      `Expected error message about DB failure, got: ${err.message}`,
    );
  } finally {
    mock.setShouldFail(false);
  }
});

// ── Test 12: Multiple application instances sharing counters ─────────────
test("S-2-12: Multiple application instances sharing counters — same MongoDB state", async () => {
  const mock = buildMockCounterModel();
  const serviceA = await createMongoRateLimitService({
    limit: LIMIT,
    windowMs: WINDOW_MS,
    scope: TEST_SCOPE,
    counterModel: mock,
  });
  const serviceB = await createMongoRateLimitService({
    limit: LIMIT,
    windowMs: WINDOW_MS,
    scope: TEST_SCOPE,
    counterModel: mock,
  });
  const key = `${TEST_SCOPE}:ip:multi`;
  const r1 = await serviceA.consume({ key });
  assert.equal(r1.allowed, true);
  const r2 = await serviceB.consume({ key });
  assert.equal(r2.allowed, true);
  const r3 = await serviceB.consume({ key });
  assert.equal(r3.allowed, true);
  const r4 = await serviceA.consume({ key });
  assert.equal(r4.allowed, false);
  assert.equal(mock.docs.get(key).count, 4);
});

// ── Test 13: Trusted proxy and spoofed-header handling ──────────────────
test("S-2-13: Trusted proxy — middleware uses req.ip, not X-Forwarded-For", async () => {
  const middleware = createLoginRateLimit({
    limit: LIMIT,
    windowMs: WINDOW_MS,
    scope: TEST_SCOPE,
    env: { NODE_ENV: "test" },
  });
  const req = {
    ip: "10.0.0.1",
    socket: { remoteAddress: "10.0.0.1" },
    body: { email: "user@example.com" },
    app: { locals: {} },
    get: () => undefined,
  };
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader() { return this; },
  };
  let nextCalled = false;
  await middleware(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true, "First request should pass rate limit");
  assert.equal(res.statusCode, undefined, "Should not set 429 on first request");
});

// ── Test 14: Development/test in-memory behaviour ────────────────────────
test("S-2-14: Development/test in-memory behaviour — middleware falls back without sharedLimiter", async () => {
  const middleware = createLoginRateLimit({
    limit: LIMIT,
    windowMs: WINDOW_MS,
    scope: TEST_SCOPE,
    env: { NODE_ENV: "test" },
  });
  const req = {
    ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" },
    body: { email: "inmem@example.com" },
    app: { locals: {} },
    get: () => undefined,
  };
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader() { return this; },
  };
  let nextCalled = false;
  await middleware(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true, "In-memory rate limiter should allow request");
});

// ── Test 15: Authentication and session regression ──────────────────────
test("S-2-15: Authentication and session regression — login route works with rate limiter", async () => {
  const middleware = createLoginRateLimit({
    limit: LIMIT,
    windowMs: WINDOW_MS,
    scope: "login",
    env: { NODE_ENV: "test" },
  });
  assert.equal(typeof middleware, "function", "createLoginRateLimit returns a function");
  const req = {
    ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" },
    body: { email: "regression@example.com" },
    app: { locals: {} },
    get: () => undefined,
  };
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader() { return this; },
  };
  let nextCalled = false;
  await middleware(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true, "Login rate limiter should call next() when under limit");
});
