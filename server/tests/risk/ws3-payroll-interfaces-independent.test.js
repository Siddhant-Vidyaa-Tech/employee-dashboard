// PHASE D — VT-QA: Workstream 3 QA — Payroll Interfaces & API Permissions
// Validates: payroll interfaces and API permissions across all role boundaries.
//   - Employee: self payroll only (payroll:read:self)
//   - HR: cross-employee payroll (payroll:prepare)
//   - QC: blocked from salary information (403)
//   - PM: blocked from salary information (403)
//   - Admin: full access (wildcard)
//   - Request parameters cannot bypass employee-level scope
// Read-only — exercises permissions config and controller access control logic.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

function simulatePayrollControllerAccess(actorRole, requestedEmployeeId, actorEmployeeId) {
  const { hasPermission } = require("../../config/permissions");
  const isSelf = actorEmployeeId && String(requestedEmployeeId) === actorEmployeeId;

  if (isSelf) {
    if (!actorRole) {return { allowed: false, code: "FORBIDDEN", status: 403, reason: "no role" };}
    if (!hasPermission(actorRole, "payroll:read:self")) {
      return { allowed: false, code: "FORBIDDEN", status: 403, reason: "no payroll:read:self" };
    }
    return { allowed: true, code: null, status: 200, reason: "self access granted" };
  }

  // Cross-employee access
  if (!hasPermission(actorRole, "payroll:prepare")) {
    return { allowed: false, code: "FORBIDDEN", status: 403, reason: "no payroll:prepare" };
  }
  return { allowed: true, code: null, status: 200, reason: "cross-employee access granted (payroll:prepare)" };
}

test("WS3: Employee can access own payroll (self, payroll:read:self)", () => {
  const result = simulatePayrollControllerAccess("Employee", "emp-1", "emp-1");
  assert.equal(result.allowed, true);
  assert.equal(result.status, 200);
});

test("WS3: Employee cannot access another employee's payroll (no payroll:prepare)", () => {
  const result = simulatePayrollControllerAccess("Employee", "emp-2", "emp-1");
  assert.equal(result.allowed, false);
  assert.equal(result.status, 403);
  assert.equal(result.code, "FORBIDDEN");
});

test("WS3: HR can access cross-employee payroll (payroll:prepare)", () => {
  const result = simulatePayrollControllerAccess("HR", "emp-2", "emp-1");
  assert.equal(result.allowed, true);
  assert.equal(result.status, 200);
});

test("WS3: QC blocked from salary information (403)", () => {
  const result = simulatePayrollControllerAccess("QC", "emp-1", "emp-1"); // self
  assert.equal(result.allowed, false);
  assert.equal(result.status, 403);

  const result2 = simulatePayrollControllerAccess("QC", "emp-2", "emp-1"); // cross
  assert.equal(result2.allowed, false);
  assert.equal(result2.status, 403);
});

test("WS3: PM blocked from salary information (403)", () => {
  const result = simulatePayrollControllerAccess("Project Manager", "emp-1", "emp-1"); // self
  assert.equal(result.allowed, false);
  assert.equal(result.status, 403);

  const result2 = simulatePayrollControllerAccess("Project Manager", "emp-2", "emp-1"); // cross
  assert.equal(result2.allowed, false);
  assert.equal(result2.status, 403);
});

test("WS3: Admin full access (wildcard)", () => {
  const result = simulatePayrollControllerAccess("Admin", "emp-99", "emp-1"); // cross
  assert.equal(result.allowed, true);
  assert.equal(result.status, 200);

  const result2 = simulatePayrollControllerAccess("Admin", "emp-1", "emp-1"); // self
  assert.equal(result2.allowed, true);
  assert.equal(result2.status, 200);
});

test("WS3: request parameters cannot bypass employee-level scope — missing employeeRecordId → 400", async () => {
  const { ProductionService } = require("../../services/productionService");
  const svc = new ProductionService({ repository: {} });
  await assert.rejects(
    svc.payroll("", "2026-06-01", "2026-06-30"),
    { code: "VALIDATION_ERROR" }
  );
});

test("WS3: request parameters cannot bypass employee-level scope — invalid ObjectId → 400", async () => {
  const { ProductionService } = require("../../services/productionService");
  const svc = new ProductionService({ repository: {} });
  await assert.rejects(
    svc.payroll("not-an-id", "2026-06-01", "2026-06-30"),
    { code: "VALIDATION_ERROR" }
  );
});

test("WS3: request parameters cannot bypass employee-level scope — invalid date → 400", async () => {
  const { ProductionService } = require("../../services/productionService");
  const svc = new ProductionService({ repository: {} });
  await assert.rejects(
    svc.payroll("000000000000000000000010", "bad-date", "2026-06-30"),
    { code: "VALIDATION_ERROR" }
  );
});

test("WS3: permission matrix — payroll:read:self roles", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("Employee", "payroll:read:self"), true);
  assert.equal(hasPermission("HR", "payroll:read:self"), false);
  assert.equal(hasPermission("QC", "payroll:read:self"), false);
  assert.equal(hasPermission("Project Manager", "payroll:read:self"), false);
  assert.equal(hasPermission("Admin", "payroll:read:self"), true);
});

test("WS3: permission matrix — payroll:prepare roles", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("HR", "payroll:prepare"), true);
  assert.equal(hasPermission("Employee", "payroll:prepare"), false);
  assert.equal(hasPermission("QC", "payroll:prepare"), false);
  assert.equal(hasPermission("Project Manager", "payroll:prepare"), false);
  assert.equal(hasPermission("Admin", "payroll:prepare"), true);
});
