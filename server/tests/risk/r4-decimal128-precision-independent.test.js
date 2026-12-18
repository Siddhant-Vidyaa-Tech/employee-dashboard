// PHASE C — VT-QA Risk-Specific Test Suite: R4 Decimal128 Precision
// Validates: fractional quantities, boundary conditions, partial approval with fractional
// approvedQuantity, payroll monetary precision preservation.
// Read-only — exercises ProductionService.calculations() and payroll() via Decimal128.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { ProductionService, calculations } = require("../../services/productionService");

function makeEmployee(overrides = {}) {
  return { _id: "000000000000000000000010", userId: "user-1", salary: "50000.00", ...overrides };
}

// decimal() is module-private; validate Decimal128 through calculations() output instead
function decimal128FromString(v) { return mongoose.Types.Decimal128.fromString(v); }

test("R4: Decimal128 preserves fractional quantities (e.g., 10.5 units)", () => {
  const d = decimal128FromString("10.5");
  assert.equal(d.toString(), "10.5");
});

test("R4: Decimal128 accepts various fractional formats", () => {
  assert.equal(decimal128FromString("0.5").toString(), "0.5");
  assert.equal(decimal128FromString("100.25").toString(), "100.25");
  assert.equal(decimal128FromString("0.0001").toString(), "0.0001");
  assert.equal(decimal128FromString("999999.99").toString(), "999999.99");
});

test("R4: calculations() preserves Decimal128 precision for fractional achievement", () => {
  const calc = calculations("10.5", "100");
  assert.equal(calc.achievementPercent.toString(), "10.5000");
  assert.equal(calc.lag.toString(), "0.895000");
});

test("R4: calculations() boundary: zero quantity", () => {
  const calc = calculations("0", "100");
  assert.equal(calc.achievementPercent.toString(), "0.0000");
});

test("R4: calculations() boundary: very large values", () => {
  const calc = calculations("999999999", "1000");
  assert.equal(calc.achievementPercent.toString(), "99999999.9000"); // uncapped, Decimal128 precision
});

test("R4: calculations() boundary: target of 1 (minimal)", () => {
  const calc = calculations("1", "1");
  assert.equal(calc.achievementPercent.toString(), "100.0000");
});

test("R4: partial approval with fractional approvedQuantity", async () => {
  const record = {
    _id: "rec-1", employeeRecordId: "emp-1", assignmentId: "asg-1",
    projectId: "proj-1", subProjectId: "sub-1",
    productionQuantity: { toString: () => "80" }, status: "Submitted", version: 1,
  };
  let revisions = [];
  const repo = {
    async findById(id) { return record; },
    async updateReview(id, empId, version, fields) {
      Object.assign(record, fields);
      record.version += 1;
      return { ...record };
    },
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "proj-1", subProjectId: "sub-1" }]; },
    async createRevision(fields) { revisions.push(fields); return { ...fields }; },
    async latestRevisionNumber() { return { revisionNumber: 1 }; },
  };
  const svc = new ProductionService({ repository: repo });
  const actor = { userId: "qc-1", role: "QC" };
  const result = await svc.partialApprove("rec-1", actor, "40.5", "fractional partial");
  assert.equal(result.approvedQuantity.toString(), "40.5");
  assert.equal(result.status, "Partially Approved");
});

test("R4: payroll monetary precision preservation — Decimal128 salary", async () => {
  const employee = makeEmployee({ salary: "50000.00" });
  const assignments = [{ target: "100" }];
  const records = [
    { status: "Approved", approvedQuantity: null, productionQuantity: { toString: () => "150" } },
  ];
  const repo = {
    findEmployee: async () => employee,
    assignmentsInPeriod: async () => assignments,
  };
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => records });
  try {
    const result = await svc.payroll("000000000000000000000010", "2026-06-01", "2026-06-30");
    // achievementPercent uncapped: 150/100 * 100 = 150
    assert.equal(result.achievementPercent, 150);
    // baseEarning capped at 100%: 50000.00 * min(150/100, 1) = 50000.00
    assert.equal(result.baseEarning, 50000);
  } finally {
    Production.find = orig;
  }
});

test("R4: payroll with fractional production quantity preserves precision", async () => {
  const employee = makeEmployee({ salary: "60000.50" });
  const assignments = [{ target: "200" }];
  const records = [
    { status: "Partially Approved", productionQuantity: { toString: () => "100" }, approvedQuantity: { toString: () => "75.5" } },
  ];
  const repo = {
    findEmployee: async () => employee,
    assignmentsInPeriod: async () => assignments,
  };
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => records });
  try {
    const result = await svc.payroll("000000000000000000000010", "2026-06-01", "2026-06-30");
    // 75.5 / 200 * 100 = 37.75
    assert.equal(result.approvedQuantityTotal, 75.5);
    assert.equal(result.achievementPercent, 37.75);
    // baseEarning = 60000.50 * 0.3775 = 22650.18875
    assert.equal(result.baseEarning, 22650.18875);
  } finally {
    Production.find = orig;
  }
});
