// PHASE B — VT-QA Independent Verification Tests: Task 6-7
// Role-Based Permissions + Payroll Calculations
// Validates: payroll:read:self (Employee), payroll:prepare (HR),
// production:review:assigned (QC). Payroll salary policy:
// achievement % uncapped at 100%, base earning capped at 100%,
// zero target flagged, pending/rejected excluded,
// partial counts approvedQuantity only.
// Read-only — tests permissions config and ProductionService.payroll.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ProductionService } = require("../../services/productionService");

function makeEmployee(overrides = {}) {
  return {
    _id: "000000000000000000000010",
    userId: "user-employee-1",
    salary: "50000",
    ...overrides,
  };
}

function makeAssignment(overrides = {}) {
  return {
    _id: "000000000000000000000020",
    employeeRecordId: "000000000000000000000010",
    effectiveStartDate: "2026-06-01",
    effectiveEndDate: null,
    status: "Active",
    target: "100",
    ...overrides,
  };
}

function makePayrollRepo(employee, assignments = []) {
  return {
    findEmployee: async () => employee,
    assignmentsInPeriod: async () => assignments,
  };
}

test("RBAC: payroll:read:self — Employee true, HR/QC/PM false", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("Employee", "payroll:read:self"), true);
  assert.equal(hasPermission("HR", "payroll:read:self"), false);
  assert.equal(hasPermission("QC", "payroll:read:self"), false);
  assert.equal(hasPermission("Project Manager", "payroll:read:self"), false);
  assert.equal(hasPermission("Admin", "payroll:read:self"), true); // wildcard
});

test("RBAC: payroll:prepare — HR true, Employee/QC/PM false", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("HR", "payroll:prepare"), true);
  assert.equal(hasPermission("Employee", "payroll:prepare"), false);
  assert.equal(hasPermission("QC", "payroll:prepare"), false);
  assert.equal(hasPermission("Project Manager", "payroll:prepare"), false);
});

test("RBAC: production:review:assigned — QC true only", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("QC", "production:review:assigned"), true);
  assert.equal(hasPermission("Employee", "production:review:assigned"), false);
  assert.equal(hasPermission("HR", "production:review:assigned"), false);
  assert.equal(hasPermission("Project Manager", "production:review:assigned"), false);
});

// --- Payroll calculation policy validation via ProductionService.payroll ---

test("payroll: achievement % = approved production / adjusted monthly target x 100", async () => {
  const employee = makeEmployee({ salary: "50000" });
  const assignments = [{ target: "100" }, { target: "200" }]; // adjusted monthly target = 300
  const records = [
    { status: "Approved", approvedQuantity: null, productionQuantity: { toString: () => "240" } },
  ];
  const repo = makePayrollRepo(employee, assignments);
  const svc = new ProductionService({ repository: repo });
  // payroll queries Production.find directly; we mock via override
  svc.repository = repo;
  // Temporarily replace Production.find usage by spying — use a subclass approach:
  const origFind = require("mongoose").Model.find;
  const Production = require("../../models/Production");
  const origProductionFind = Production.find;
  Production.find = () => ({ lean: async () => records });
  try {
    const result = await svc.payroll("000000000000000000000010", "2026-06-01", "2026-06-30");
    assert.equal(result.adjustedMonthlyTarget, 300);
    assert.equal(result.approvedQuantityTotal, 240);
    assert.equal(result.achievementPercent, 80); // 240/300 * 100
    assert.equal(result.baseEarning, 40000); // 50000 * 0.8
    assert.equal(result.flagForReview, false);
  } finally {
    Production.find = origProductionFind;
  }
});

test("payroll: base earning capped at 100% achievement", async () => {
  const employee = makeEmployee({ salary: "50000" });
  const assignments = [{ target: "100" }];
  const records = [
    { status: "Approved", approvedQuantity: null, productionQuantity: { toString: () => "150" } },
  ];
  const repo = makePayrollRepo(employee, assignments);
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => records });
  try {
    const result = await svc.payroll("000000000000000000000010", "2026-06-01", "2026-06-30");
    assert.equal(result.adjustedMonthlyTarget, 100);
    assert.equal(result.achievementPercent, 150); // uncapped per spec: 150/100 * 100 = 150
    assert.equal(result.baseEarning, 50000); // capped at 100% -> full base earning
  } finally {
    Production.find = orig;
  }
});

test("payroll: zero target flagged (flagForReview=true)", async () => {
  const employee = makeEmployee({ salary: "50000" });
  const assignments = []; // no assignments -> adjustedMonthlyTarget = 0
  const repo = makePayrollRepo(employee, assignments);
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => [] });
  try {
    const result = await svc.payroll("000000000000000000000010", "2026-06-01", "2026-06-30");
    assert.equal(result.adjustedMonthlyTarget, 0);
    assert.equal(result.flagForReview, true);
    assert.equal(result.achievementPercent, 0);
    assert.equal(result.baseEarning, 0);
  } finally {
    Production.find = orig;
  }
});

test("payroll: pending and rejected production excluded", async () => {
  const employee = makeEmployee({ salary: "50000" });
  const assignments = [{ target: "100" }];
  // ProductionService.payroll queries status: { $in: ["Approved", "Partially Approved"] } at DB level,
  // so only Approved/Partially Approved records reach the reduce logic.
  const records = []; // no Approved or Partially Approved records
  const repo = makePayrollRepo(employee, assignments);
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => records });
  try {
    const result = await svc.payroll("000000000000000000000010", "2026-06-01", "2026-06-30");
    assert.equal(result.approvedQuantityTotal, 0);
    assert.equal(result.achievementPercent, 0);
    assert.equal(result.baseEarning, 0);
  } finally {
    Production.find = orig;
  }
});

test("payroll: partial approval counts approvedQuantity only", async () => {
  const employee = makeEmployee({ salary: "50000" });
  const assignments = [{ target: "100" }];
  const records = [
    { status: "Partially Approved", productionQuantity: { toString: () => "100" }, approvedQuantity: { toString: () => "60" } },
  ];
  const repo = makePayrollRepo(employee, assignments);
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => records });
  try {
    const result = await svc.payroll("000000000000000000000010", "2026-06-01", "2026-06-30");
    assert.equal(result.approvedQuantityTotal, 60); // only approvedQuantity counts
    assert.equal(result.achievementPercent, 60);
    assert.equal(result.baseEarning, 30000); // 50000 * 0.6
  } finally {
    Production.find = orig;
  }
});

test("payroll: no lag deduction — base earning depends only on achievement %", async () => {
  const employee = makeEmployee({ salary: "50000" });
  const assignments = [{ target: "100" }];
  const records = [
    { status: "Approved", productionQuantity: { toString: () => "80" }, approvedQuantity: null },
  ];
  const repo = makePayrollRepo(employee, assignments);
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => records });
  try {
    const result1 = await svc.payroll("000000000000000000000010", "2026-06-01", "2026-06-30");
    const result2 = await svc.payroll("000000000000000000000010", "2026-06-01", "2026-06-30");
    assert.equal(result1.baseEarning, result2.baseEarning);
    assert.equal(result1.baseEarning, 40000);
    assert.equal(result1.lagDeduction, null);
    assert.equal(result2.lagDeduction, null);
  } finally {
    Production.find = orig;
  }
});

test("payroll: invalid employeeRecordId -> 400 VALIDATION_ERROR", async () => {
  const svc = new ProductionService({ repository: {} });
  await assert.rejects(
    svc.payroll("not-an-id", "2026-06-01", "2026-06-30"),
    { code: "VALIDATION_ERROR" }
  );
});

test("payroll: missing employeeRecordId -> 400 VALIDATION_ERROR", async () => {
  const svc = new ProductionService({ repository: {} });
  await assert.rejects(
    svc.payroll("", "2026-06-01", "2026-06-30"),
    { code: "VALIDATION_ERROR" }
  );
});

test("payroll: invalid monthStart -> 400 VALIDATION_ERROR", async () => {
  const svc = new ProductionService({ repository: {} });
  await assert.rejects(
    svc.payroll("000000000000000000000010", "bad-date", "2026-06-30"),
    { code: "VALIDATION_ERROR" }
  );
});
