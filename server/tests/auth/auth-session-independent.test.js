// PHASE B — VT-QA Independent Verification Tests: Task 9
// Authentication and Session Handling
// Validates: requireAuth, session cookie (httpOnly/secure/sameSite),
// index guard behavior, session token hashing.
// Read-only — tests middleware, config, services directly.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const repoRoot = path.resolve(__dirname, "../../..");

// --- requireAuth: rejects requests without session cookie ---
test("requireAuth: rejects request without session cookie (401 UNAUTHENTICATED)", async () => {
  const { requireAuth } = require("../../middleware/authMiddleware");
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextCalled = false;
  await requireAuth(
    { cookies: {}, headers: {} },
    res,
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.code, "UNAUTHENTICATED");
});

// --- Session cookie config: httpOnly, secure (non-dev), sameSite none (cross-site) ---
test("session cookie config: httpOnly, sameSite none, secure flag configured", () => {
  const content = fs.readFileSync(
    path.join(repoRoot, "server", "config", "sessionCookie.js"),
    "utf8"
  );
  assert.ok(/httpOnly:\s*true/i.test(content), "cookie must be httpOnly");
  assert.ok(/sameSite:\s*['\"]none['\"]/i.test(content), "cookie sameSite must be none");
  assert.ok(/secure:/i.test(content), "cookie secure flag must be configured");
});

// --- Session token stored as SHA-256 hash ---
test("session token stored as SHA-256 hash, not plaintext", () => {
  const content = fs.readFileSync(
    path.join(repoRoot, "server", "services", "authService.js"),
    "utf8"
  );
  assert.ok(/hashToken\(token\)/i.test(content), "session token must be hashed before storage");
  assert.ok(/createHash\("sha256"\)/i.test(content), "SHA-256 must be used for token hashing");
  assert.ok(/tokenHash:/i.test(content), "stored field must be tokenHash (hash only)");
});

// --- Index guard: full unique emailNormalized required ---
test("index guard: provisioning blocked without full unique emailNormalized index", () => {
  const { assertUserIndexesCompatible } = require("../../services/userIndexGuard");
  assert.throws(
    () => assertUserIndexesCompatible([{ key: { _id: 1 } }]),
    /emailNormalized/
  );
  assert.throws(
    () => assertUserIndexesCompatible([
      { key: { emailNormalized: 1 }, unique: true, sparse: true },
    ]),
    /A full unique emailNormalized index is required/
  );
});

// --- Index guard: non-sparse legacy employeeId index blocked ---
test("index guard: non-sparse unique employeeId index blocked; sparse allowed", () => {
  const { assertUserIndexesCompatible } = require("../../services/userIndexGuard");
  assert.throws(
    () => assertUserIndexesCompatible([
      { key: { emailNormalized: 1 }, unique: true },
      { key: { employeeId: 1 }, unique: true },
    ]),
    /employeeId/
  );
  assert.doesNotThrow(() => assertUserIndexesCompatible([
    { key: { emailNormalized: 1 }, unique: true },
    { key: { employeeId: 1 }, unique: true, sparse: true },
  ]));
});

// --- Role middleware: rejects unauthenticated and disallowed roles ---
test("role middleware rejects unauthenticated requests", async () => {
  const { requireRole } = require("../../middleware/authMiddleware");
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextCalled = false;
  await requireRole("Admin")(
    {},
    res,
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});

test("role middleware rejects disallowed role", async () => {
  const { requireRole } = require("../../middleware/authMiddleware");
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextCalled = false;
  await requireRole("Admin")(
    { auth: { role: "Employee" } },
    res,
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
});

// --- Permission middleware: returns 403 for forbidden authenticated role ---
test("permission middleware returns 403 for forbidden authenticated role", async () => {
  const { requirePermission } = require("../../middleware/authMiddleware");
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextCalled = false;
  await requirePermission("production:review:assigned")(
    { auth: { role: "Employee" } },
    res,
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, "FORBIDDEN");
});

test("permission middleware allows authorized role", async () => {
  const { requirePermission } = require("../../middleware/authMiddleware");
  let nextCalled = false;
  await requirePermission("production:review:assigned")(
    { auth: { role: "QC" } },
    { status() { return this; }, json() { return this; } },
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, true);
});
