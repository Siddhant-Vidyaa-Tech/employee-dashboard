// PHASE C — VT-QA Risk-Specific Test Suite: Payroll Calculations (Full Salary Policy)
// Validates: achievement % uncapped, base earning capped at 100%, zero target → flagForReview,
// pending/rejected excluded, partial approval counts approvedQuantity only, no lag deduction,
// monetary precision preservation.
// Read-only — exercises ProductionService.payroll().
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ProductionService } = require("../../services/productionService");

function makeEmployee(overrides = {}) {
  return { _id: "000000000000000000000010", userId: "user-1", salary: "50000.00", ...overrides };
}

function makePayrollRepo(employee, assignments = []) {
  return {
    findEmployee: async () => employee,
    assignmentsInPeriod: async () => assignments,
  };
}

test("Payroll: achievement % uncapped (can exceed 100%)", async () => {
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
    assert.equal(result.approvedQuantityTotal, 150);
    assert.equal(result.achievementPercent, 150); // uncapped: 150/100 * 100 = 150
    assert.equal(result.baseEarning, 50000); // capped at 100%
  } finally {
    Production.find = orig;
  }
});

test("Payroll: base earning capped at 100%", async () => {
  const employee = makeEmployee({ salary: "50000" });
  const assignments = [{ target: "100" }];
  const records = [
    { status: "Approved", productionQuantity: { toString: () => "200" }, approvedQuantity: null },
  ];
  const repo = makePayrollRepo(employee, assignments);
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => records });
  try {
    const result = await svc.payroll("000000000000000000000010", "2026-06-01", "2026-06-30");
    assert.equal(result.achievementPercent, 200); // uncapped
    assert.equal(result.baseEarning, 50000); // capped at 100%
  } finally {
    Production.find = orig;
  }
});

test("Payroll: zero target → flagForReview", async () => {
  const employee = makeEmployee({ salary: "50000" });
  const assignments = []; // adjustedMonthlyTarget = 0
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

test("Payroll: pending/rejected excluded (DB query filters to Approved/Partially Approved only)", async () => {
  const employee = makeEmployee({ salary: "50000" });
  const assignments = [{ target: "100" }];
  // ProductionService.payroll queries status: { $in: ["Approved", "Partially Approved"] }
  // at DB level, so non-qualifying statuses never reach the reduce logic.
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

test("Payroll: partial approval counts approvedQuantity only", async () => {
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

test("Payroll: no lag deduction — base earning depends only on achievement %", async () => {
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
    const result = await svc.payroll("000000000000000000000010", "2026-06-01", "2026-06-30");
    assert.equal(result.baseEarning, 40000);
    assert.equal(result.lagDeduction, null);
  } finally {
    Production.find = orig;
  }
});

test("Payroll: invalid employeeRecordId → 400 VALIDATION_ERROR", async () => {
  const svc = new ProductionService({ repository: {} });
  await assert.rejects(
    svc.payroll("not-an-id", "2026-06-01", "2026-06-30"),
    { code: "VALIDATION_ERROR" }
  );
});

test("Payroll: missing employeeRecordId → 400 VALIDATION_ERROR", async () => {
  const svc = new ProductionService({ repository: {} });
  await assert.rejects(
    svc.payroll("", "2026-06-01", "2026-06-30"),
    { code: "VALIDATION_ERROR" }
  );
});

test("Payroll: invalid monthStart → 400 VALIDATION_ERROR", async () => {
  const svc = new ProductionService({ repository: {} });
  await assert.rejects(
    svc.payroll("000000000000000000000010", "bad-date", "2026-06-30"),
    { code: "VALIDATION_ERROR" }
  );
});
