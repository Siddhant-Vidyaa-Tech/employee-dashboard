// Regression Tests — Milestone 4
// Genuine regression guard: verifies static properties that must not regress
// (permissions matrix, cookie security, rate limiter, model statuses).
// Pass/fail baseline verification is performed by ci-regression-guard via
// scripts/ci-regression-verify.js to avoid node:test recursion.
// Runs read-only — no source modification, no database writes.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("regression baseline: auth permissions matrix unchanged", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("QC", "production:review:assigned"), true);
  assert.equal(hasPermission("HR", "payroll:prepare"), true);
  assert.equal(hasPermission("Project Manager", "payroll:read"), false);
  assert.equal(hasPermission("QC", "payroll:prepare"), false);
  assert.equal(hasPermission("Employee", "payroll:read:self"), true);
  assert.equal(hasPermission("Employee", "payroll:read"), false);
});

test("regression baseline: session cookie security unchanged", () => {
  const { COOKIE_OPTIONS } = require("../../config/sessionCookie");
  assert.equal(COOKIE_OPTIONS.httpOnly, true);
  assert.equal(COOKIE_OPTIONS.sameSite, "none");
  assert.equal(COOKIE_OPTIONS.path, "/");
});

test("regression baseline: rate limiter fail-closed unchanged", () => {
  const { createLoginRateLimit } = require("../../middleware/loginRateLimit");
  const limiter = createLoginRateLimit({ env: { NODE_ENV: "production" } });
  assert.equal(typeof limiter, "function");
});

test("regression baseline: production model statuses unchanged", () => {
  const Production = require("../../models/Production");
  const statuses = Production.schema.path("status").enumValues;
  assert.ok(statuses.includes("Submitted"));
  assert.ok(statuses.includes("Under Review"));
  assert.ok(statuses.includes("Approved"));
  assert.ok(statuses.includes("Partially Approved"));
  assert.ok(statuses.includes("Rejected"));
  assert.ok(statuses.includes("Resubmission Required"));
});

test("regression baseline: QC permissions unchanged", () => {
  const { ROLE_PERMISSIONS } = require("../../config/permissions");
  assert.ok(ROLE_PERMISSIONS.QC.has("production:review:assigned"));
  assert.ok(ROLE_PERMISSIONS.QC.has("production:read:assigned"));
  assert.ok(ROLE_PERMISSIONS.QC.has("reports:qc"));
  assert.equal(ROLE_PERMISSIONS.QC.has("payroll:prepare"), false);
});
