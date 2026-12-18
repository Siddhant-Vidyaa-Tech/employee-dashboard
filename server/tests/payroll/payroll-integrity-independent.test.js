// PHASE I — VT-QA Independent Verification: Payroll Integrity & Immutability
// Tests: payrollFinalise transition, immutability enforcement (Approved/Finalised cannot change),
// approved production quantity references, concurrency for payroll state transitions.
// Read-only — no source modification. No production DB modifications.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

// ── Module under test ──
const { ProductionService } = require("../../services/productionService");

// ── Helpers ──
async function captureServiceError(fn) {
  try { await fn(); return null; }
  catch (e) { return e; }
}

// ── PayrollFinalise: Prepared → Approved → Finalised ──
test("payrollFinalise — transitions Approved → Finalised", async () => {
  const payrollId = new mongoose.Types.ObjectId();
  const PayrollOrig = require("../../models/Payroll");
  const origFindById = PayrollOrig.findById;
  const origFindByIdAndUpdate = PayrollOrig.findByIdAndUpdate;
  PayrollOrig.findById = (id) => ({
    lean: () => ({
      _id: payrollId,
      status: "Approved",
      grossBaseEarning: "50000",
      unpaidLeaveDeduction: "0",
      netBaseEarning: "50000",
      unpaidLeaveDayEquivalents: "0",
      paidLeaveDayEquivalents: "0",
      scheduledWorkingDays: 20,
      dailySalaryRate: "2500",
      adjustedMonthlyTarget: 100,
    }),
  });
  PayrollOrig.findByIdAndUpdate = (id, { $set }) => {
    assert.equal(id.toString(), payrollId.toString());
    assert.equal($set.status, "Finalised");
    assert.ok($set.finalisedBy);
    assert.ok($set.finalisedAt);
    return { lean: () => ({ _id: payrollId, status: "Finalised", ...$set }) };
  };

  const repository = { findEmployee: async () => null };
  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  try {
    const result = await svc.payrollFinalise(payrollId, "user-hr-1");
    assert.equal(result.status, "Finalised");
    assert.equal(result.finalisedBy, "user-hr-1");
    assert.ok(result.finalisedAt);
  } finally {
    PayrollOrig.findById = origFindById;
    PayrollOrig.findByIdAndUpdate = origFindByIdAndUpdate;
  }
});

test("payrollFinalise — rejects non-Approved status (409 INVALID_TRANSITION)", async () => {
  const payrollId = new mongoose.Types.ObjectId();
  const PayrollOrig = require("../../models/Payroll");
  const origFindById = PayrollOrig.findById;
  PayrollOrig.findById = (id) => ({
    lean: () => ({ _id: payrollId, status: "Prepared" }),
  });

  const repository = { findEmployee: async () => null };
  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  try {
    const err = await captureServiceError(() => svc.payrollFinalise(payrollId, "user-hr-1"));
    assert.ok(err, "Should throw INVALID_TRANSITION for Prepared status");
    assert.equal(err.code, "INVALID_TRANSITION");
    assert.equal(err.status, 409);
  } finally {
    PayrollOrig.findById = origFindById;
  }
});

test("payrollFinalise — rejects missing record (404 NOT_FOUND)", async () => {
  const PayrollOrig = require("../../models/Payroll");
  const origFindById = PayrollOrig.findById;
  PayrollOrig.findById = () => ({ lean: () => null });

  const repository = { findEmployee: async () => null };
  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  try {
    const err = await captureServiceError(() => svc.payrollFinalise(new mongoose.Types.ObjectId(), "user-hr-1"));
    assert.ok(err, "Should throw NOT_FOUND");
    assert.equal(err.code, "NOT_FOUND");
    assert.equal(err.status, 404);
  } finally {
    PayrollOrig.findById = origFindById;
  }
});

// ── Payroll immutability: Approved and Finalised records cannot be modified ──
test("payrollApprove — rejects Finalised payroll (immutable)", async () => {
  const payrollId = new mongoose.Types.ObjectId();
  const PayrollOrig = require("../../models/Payroll");
  const origFindById = PayrollOrig.findById;
  PayrollOrig.findById = () => ({
    lean: () => ({ _id: payrollId, status: "Finalised" }),
  });

  const repository = { findEmployee: async () => null };
  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  try {
    const err = await captureServiceError(() => svc.payrollApprove(payrollId, "user-hr-1"));
    assert.ok(err, "Should reject Finalised payroll approval");
    assert.equal(err.code, "INVALID_TRANSITION");
    assert.equal(err.status, 409);
  } finally {
    PayrollOrig.findById = origFindById;
  }
});

test("payrollPrepare — payroll record status enum includes Finalised (schema)", () => {
  const Payroll = require("../../models/Payroll");
  const statusPath = Payroll.schema.path("status");
  const enumValues = statusPath.enumValues || statusPath.enum;
  assert.ok(enumValues.includes("Finalised"), "Payroll status enum must include 'Finalised'");
  assert.ok(enumValues.includes("Approved"), "Payroll status enum must include 'Approved'");
  assert.ok(enumValues.includes("Prepared"), "Payroll status enum must include 'Prepared'");
  assert.ok(enumValues.includes("Draft"), "Payroll status enum must include 'Draft'");
});

// ── Payroll references only approved production quantities ──
test("payroll — only Approved/Partially Approved production quantities counted", async () => {
  const employeeRecordId = new mongoose.Types.ObjectId();
  const employee = {
    _id: employeeRecordId,
    userId: "user-employee-1",
    salary: "50000",
    workingCalendarId: new mongoose.Types.ObjectId(),
  };

  const repository = {
    findEmployee: async () => employee,
    findCalendar: async () => ({ timeZone: "Asia/Kolkata" }),
    holidaysInPeriod: async () => [],
    assignmentsInPeriod: async () => [{ target: "100" }],
    approvedPaidLeavesInPeriod: async () => [],
    approvedUnpaidLeavesInPeriod: async () => [],
  };

  const ProductionOrig = require("../../models/Production");
  const origFind = ProductionOrig.find;
  ProductionOrig.find = (query) => ({ lean: () => [
    { employeeRecordId, productionDate: "2026-06-15", status: "Approved", productionQuantity: "80", approvedQuantity: "80" },
    { employeeRecordId, productionDate: "2026-06-16", status: "Partially Approved", productionQuantity: "50", approvedQuantity: "30" },
    { employeeRecordId, productionDate: "2026-06-17", status: "Submitted", productionQuantity: "90", approvedQuantity: null },
    { employeeRecordId, productionDate: "2026-06-18", status: "Draft", productionQuantity: "70", approvedQuantity: null },
    { employeeRecordId, productionDate: "2026-06-19", status: "Rejected", productionQuantity: "40", approvedQuantity: null },
  ].filter(r => query.status && query.status.$in.includes(r.status)) });

  const PayrollOrig = require("../../models/Payroll");
  const origCreate = PayrollOrig.create;
  const origFindOne = PayrollOrig.findOne;
  PayrollOrig.findOne = () => ({ lean: () => null });
  PayrollOrig.create = async (f) => ({ _id: new mongoose.Types.ObjectId(), ...f });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  try {
    const breakdown = await svc.payroll(employeeRecordId, "2026-06-01", "2026-06-30");
    // Approved: 80 + Partially Approved: 30 = 110 total approved quantity
    assert.equal(breakdown.approvedQuantityTotal, 110, "Only Approved and Partially Approved quantities count");
    assert.equal(breakdown.achievementPercent, 110, "Achievement = 110/100 * 100 = 110% (calendar path does not cap)");
  } finally {
    ProductionOrig.find = origFind;
    PayrollOrig.create = origCreate;
    PayrollOrig.findOne = origFindOne;
  }
});

// ── Concurrency: payrollApprove version conflict ──
test("payrollApprove — concurrent version conflict detected (findByIdAndUpdate returns null)", async () => {
  const payrollId = new mongoose.Types.ObjectId();
  const PayrollOrig = require("../../models/Payroll");
  const origFindById = PayrollOrig.findById;
  const origFindByIdAndUpdate = PayrollOrig.findByIdAndUpdate;
  PayrollOrig.findById = () => ({
    lean: () => ({
      _id: payrollId,
      status: "Prepared",
      flagForReview: false,
    }),
  });
  PayrollOrig.findByIdAndUpdate = () => ({ lean: () => null }); // version mismatch → no update

  const repository = { findEmployee: async () => null };
  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  try {
    const err = await captureServiceError(() => svc.payrollApprove(payrollId, "user-hr-1"));
    assert.ok(err, "Should throw CONCURRENT_UPDATE when version mismatches");
    assert.equal(err.code, "CONCURRENT_UPDATE");
    assert.equal(err.status, 409);
  } finally {
    PayrollOrig.findById = origFindById;
    PayrollOrig.findByIdAndUpdate = origFindByIdAndUpdate;
  }
});
