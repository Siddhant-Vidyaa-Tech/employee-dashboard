// Phase F Payroll Defect Verification — Independent Test Suite
// Verifies each checkpoint against the Director-approved specification
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { ProductionService, calculations, dateOnly } = require("../../services/productionService");
const { ProductionRepository } = require("../../repositories/productionRepository");
const Leave = require("../../models/Leave");
const CalendarHoliday = require("../../models/CalendarHoliday");
const Employee = require("../../models/Employee");
const Payroll = require("../../models/Payroll");

let passed = 0;
let failed = 0;
const results = [];

function check(name, fn) {
  test(name, async () => {
    try {
      await fn();
      passed++;
      results.push({ name, status: "PASS" });
    } catch (e) {
      failed++;
      results.push({ name, status: "FAIL", error: e.message });
    }
  });
}

// ── Checkpoint 1: Working-calendar holiday retrieval ──────────────────────────
check("CP1: CalendarHoliday model exists and is importable", () => {
  assert.ok(CalendarHoliday, "CalendarHoliday model must be defined");
  assert.ok(CalendarHoliday.schema, "CalendarHoliday must have a schema");
  assert.ok(CalendarHoliday.schema.paths.workingCalendarId, "workingCalendarId field");
  assert.ok(CalendarHoliday.schema.paths.date, "date field");
  assert.ok(CalendarHoliday.schema.paths.label, "label field");
});

check("CP1: holidaysInPeriod repository method exists", () => {
  const repo = new ProductionRepository();
  assert.ok(typeof repo.holidaysInPeriod === "function", "holidaysInPeriod must be a function");
});

check("CP1: payroll() calls holidaysInPeriod when calendar present", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    workingCalendarId: new mongoose.Types.ObjectId(),
    salary: "50000",
    employmentStatus: "Active",
    onboardingStatus: "Active",
  };
  let holidaysCalled = false;
  const repo = {
    findEmployee: async () => employee,
    findCalendar: async () => ({ _id: employee.workingCalendarId, calendarCode: "CAL-1", timeZone: "Asia/Kolkata", status: "Active" }),
    holidaysInPeriod: async (cid, start, end) => { holidaysCalled = true; return [{ date: "2026-06-15", label: "Holiday", workingCalendarId: cid }]; },
    assignmentsInPeriod: async () => [{ target: "100" }],
    approvedPaidLeavesInPeriod: async () => [],
    approvedUnpaidLeavesInPeriod: async () => [],
  };
  const svc = new ProductionService({ repository: repo });
  const origFind = Payroll.find;
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => [] });
  try {
    await svc.payroll(employee._id, "2026-06-01", "2026-06-30");
  } finally {
    Production.find = orig;
  }
  assert.ok(holidaysCalled, "holidaysInPeriod must be invoked during payroll calculation");
});

// ── Checkpoint 2 & 3 & 4: Paid/unpaid leave target reduction & half-day ────────
check("CP2/3/4: Leave model uses dayFraction (Full/Half) not dayType", () => {
  assert.ok(Leave.schema.paths.dayFraction, "Leave model must have dayFraction field");
  assert.deepEqual(
    Leave.schema.paths.dayFraction.enumValues,
    ["Full", "Half"],
    "dayFraction enum must be [Full, Half]"
  );
  assert.ok(!Leave.schema.paths.dayType, "Leave model must NOT have a dayType field (code uses dayType incorrectly)");
});

check("CP2/3/4: Half-day approved leave reduces target by 50% of daily assignment target", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    workingCalendarId: new mongoose.Types.ObjectId(),
    salary: "50000",
  };
  // June 2026: 22 scheduled working days
  // Daily target = 100 / 22 = 4.5454...
  // Half-day leave reduction = 4.5454... × 0.5 = 2.2727...
  // Adjusted target = 100 - 2.2727... = 97.7272...
  const halfDayLeave = {
    _id: new mongoose.Types.ObjectId(),
    employeeRecordId: employee._id,
    leaveType: "Unpaid",
    startDate: "2026-06-10",
    endDate: "2026-06-10",
    dayFraction: "Half",
    halfDaySlot: "First Half",
    dayEquivalent: mongoose.Types.Decimal128.fromString("0.5"),
    status: "Approved",
  };
  const repo = {
    findEmployee: async () => employee,
    findCalendar: async () => ({ _id: employee.workingCalendarId, calendarCode: "CAL-1", timeZone: "Asia/Kolkata", status: "Active" }),
    holidaysInPeriod: async () => [],
    assignmentsInPeriod: async () => [{ target: "100" }],
    approvedPaidLeavesInPeriod: async () => [],
    approvedUnpaidLeavesInPeriod: async () => [halfDayLeave],
  };
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => [] });
  try {
    const result = await svc.payroll(employee._id, "2026-06-01", "2026-06-30");
    // Half-day reduces target by ~2.27, so adjusted target ~97.73 (not 50, not 100)
    assert.ok(result.adjustedMonthlyTarget < 100, `Half-day leave should reduce target below 100, got ${result.adjustedMonthlyTarget}`);
    assert.ok(result.adjustedMonthlyTarget > 90, `Half-day leave should reduce target by ~2.27 (expect ~97.73), got ${result.adjustedMonthlyTarget}`);
  } finally {
    Production.find = orig;
  }
});

// ── Checkpoint 5: Decimal128 arithmetic for monetary fields ──────────────────
check("CP5: payroll() applies string-based decimal rounding (no Number() precision loss)", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    workingCalendarId: new mongoose.Types.ObjectId(),
    salary: "50000.50",
  };
  const repo = {
    findEmployee: async () => employee,
    findCalendar: async () => ({ _id: employee.workingCalendarId, calendarCode: "CAL-1", timeZone: "Asia/Kolkata", status: "Active" }),
    holidaysInPeriod: async () => [],
    assignmentsInPeriod: async () => [{ target: "100" }],
    approvedPaidLeavesInPeriod: async () => [],
    approvedUnpaidLeavesInPeriod: async () => [],
  };
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => [{ status: "Approved", approvedQuantity: null, productionQuantity: { toString: () => "100" } }] });
  try {
    const result = await svc.payroll(employee._id, "2026-06-01", "2026-06-30");
    // June 2026 has 24 scheduled working days: 50000.50 / 24 = 2083.35...
    assert.ok(result.dailyRate.includes("."), "dailyRate must preserve decimal precision");
    assert.ok(result.grossBaseEarning > 0, "grossBaseEarning must be computed");
  } finally {
    Production.find = orig;
  }
});

const path = require("node:path");
const SRC = path.join(__dirname, "..", "..", "services", "productionService.js");

check("CP5: ROUND_HALF_UP rounding verified via source inspection", () => {
  const fs = require("fs");
  const src = fs.readFileSync(SRC, "utf8");
  assert.ok(src.includes("function decRoundHalfUpStr"), "decRoundHalfUpStr must exist");
  assert.ok(src.includes("nextDigit >= 5"), "ROUND_HALF_UP logic must round up at >=5");
});

check("CP5: Payroll model stores monetary fields as Decimal128", () => {
  assert.ok(Payroll.schema.paths.dailySalaryRate.instance === "Decimal128", "dailySalaryRate must be Decimal128");
  assert.ok(Payroll.schema.paths.unpaidLeaveDeduction.instance === "Decimal128", "unpaidLeaveDeduction must be Decimal128");
  assert.ok(Payroll.schema.paths.grossBaseEarning.instance === "Decimal128", "grossBaseEarning must be Decimal128");
  assert.ok(Payroll.schema.paths.netBaseEarning.instance === "Decimal128", "netBaseEarning must be Decimal128");
  assert.ok(Payroll.schema.paths.adjustedMonthlyTarget.instance === "Decimal128", "adjustedMonthlyTarget must be Decimal128");
  assert.ok(Payroll.schema.paths.approvedQuantityTotal.instance === "Decimal128", "approvedQuantityTotal must be Decimal128");
  assert.ok(Payroll.schema.paths.achievementPercent.instance === "Decimal128", "achievementPercent must be Decimal128");
});

// ── Checkpoint 6: Unpaid-leave deduction = Daily Rate × Approved Unpaid Leave Day Equivalents ────────
check("CP6: payroll() computes unpaidLeaveDeduction = dailyRate × unpaidLeaveDayEquivalents", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    workingCalendarId: new mongoose.Types.ObjectId(),
    salary: "30000",
  };
  // June 2026: 24 scheduled working days (22 weekdays + 3rd & 4th Saturdays)
  // Daily rate = 30000 / 24 = 1250
  const unpaidLeave = {
    _id: new mongoose.Types.ObjectId(),
    employeeRecordId: employee._id,
    leaveType: "Unpaid",
    startDate: "2026-06-10",
    endDate: "2026-06-10",
    dayFraction: "Full",
    dayEquivalent: mongoose.Types.Decimal128.fromString("1.0"),
    status: "Approved",
  };
  const repo = {
    findEmployee: async () => employee,
    findCalendar: async () => ({ _id: employee.workingCalendarId, calendarCode: "CAL-1", timeZone: "Asia/Kolkata", status: "Active" }),
    holidaysInPeriod: async () => [],
    assignmentsInPeriod: async () => [{ target: "100" }],
    approvedPaidLeavesInPeriod: async () => [],
    approvedUnpaidLeavesInPeriod: async () => [unpaidLeave],
  };
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => [] });
  try {
    const result = await svc.payroll(employee._id, "2026-06-01", "2026-06-30");
    // 30000 / 24 = 1250 × 1.0 = 1250.00
    assert.equal(result.unpaidLeaveDayEquivalents, "1.0", "unpaidLeaveDayEquivalents should be 1.0");
    assert.equal(result.dailyRate, "1250", `Daily rate should be 30000/24 = 1250, got ${result.dailyRate}`);
    assert.equal(result.unpaidLeaveDeduction, "1250.00", `Unpaid deduction should be 1250.00, got ${result.unpaidLeaveDeduction}`);
  } finally {
    Production.find = orig;
  }
});

// ── Checkpoint 7: ROUND_HALF_UP rounding to 2 decimal places ──────────────────
check("CP7: ROUND_HALF_UP rounding verified via payroll() deduction computation", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    workingCalendarId: new mongoose.Types.ObjectId(),
    salary: "10000",
  };
  // June 2026: 24 scheduled working days
  // 10000 / 24 = 416.6666... × 1 = 416.67 (half-up rounds 416.6666 -> 416.67)
  const unpaidLeave = {
    _id: new mongoose.Types.ObjectId(),
    employeeRecordId: employee._id,
    leaveType: "Unpaid",
    startDate: "2026-06-10",
    endDate: "2026-06-10",
    dayFraction: "Full",
    dayEquivalent: mongoose.Types.Decimal128.fromString("1.0"),
    status: "Approved",
  };
  const repo = {
    findEmployee: async () => employee,
    findCalendar: async () => ({ _id: employee.workingCalendarId, calendarCode: "CAL-1", timeZone: "Asia/Kolkata", status: "Active" }),
    holidaysInPeriod: async () => [],
    assignmentsInPeriod: async () => [{ target: "100" }],
    approvedPaidLeavesInPeriod: async () => [],
    approvedUnpaidLeavesInPeriod: async () => [unpaidLeave],
  };
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => [] });
  try {
    const result = await svc.payroll(employee._id, "2026-06-01", "2026-06-30");
    assert.equal(result.unpaidLeaveDeduction, "416.67", `Deduction should be 416.67 (half-up from 416.6666...), got ${result.unpaidLeaveDeduction}`);
  } finally {
    Production.find = orig;
  }
});

check("CP7: decRoundHalfUpStr function exists in source", () => {
  const fs = require("fs");
  const src = fs.readFileSync(SRC, "utf8");
  assert.ok(src.includes("function decRoundHalfUpStr"), "decRoundHalfUpStr must exist");
  assert.ok(src.includes("nextDigit >= 5"), "ROUND_HALF_UP must round up when next digit >= 5");
});

check("CP7: payroll() applies decRoundHalfUpStr to unpaidLeaveDeduction", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    workingCalendarId: new mongoose.Types.ObjectId(),
    salary: "10000",
  };
  const unpaidLeave = {
    _id: new mongoose.Types.ObjectId(),
    employeeRecordId: employee._id,
    leaveType: "Unpaid",
    startDate: "2026-06-10",
    endDate: "2026-06-10",
    dayFraction: "Full",
    dayEquivalent: mongoose.Types.Decimal128.fromString("1.0"),
    status: "Approved",
  };
  const repo = {
    findEmployee: async () => employee,
    findCalendar: async () => ({ _id: employee.workingCalendarId, calendarCode: "CAL-1", timeZone: "Asia/Kolkata", status: "Active" }),
    holidaysInPeriod: async () => [],
    assignmentsInPeriod: async () => [{ target: "100" }],
    approvedPaidLeavesInPeriod: async () => [],
    approvedUnpaidLeavesInPeriod: async () => [unpaidLeave],
  };
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => [] });
  try {
    const result = await svc.payroll(employee._id, "2026-06-01", "2026-06-30");
    // 10000 / 24 = 416.6666... × 1 = 416.67 (half-up)
    assert.equal(result.unpaidLeaveDeduction, "416.67", `Deduction should be 416.67 (half-up), got ${result.unpaidLeaveDeduction}`);
  } finally {
    Production.find = orig;
  }
});

// ── Checkpoint 8: Excess deduction review flags ───────────────────────────────
check("CP8: deduction > gross → net = 0, flagForReview = true, UNPAID_DEDUCTION_EXCEEDS_EARNING", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    workingCalendarId: new mongoose.Types.ObjectId(),
    salary: "10000", // low salary so deduction can exceed
  };
  // 10 unpaid leave days → deduction = 454.55 × 10 = 4545.50, gross might be lower
  const unpaidLeave = {
    _id: new mongoose.Types.ObjectId(),
    employeeRecordId: employee._id,
    leaveType: "Unpaid",
    startDate: "2026-06-01",
    endDate: "2026-06-10",
    dayFraction: "Full",
    dayEquivalent: mongoose.Types.Decimal128.fromString("10.0"),
    status: "Approved",
  };
  const repo = {
    findEmployee: async () => employee,
    findCalendar: async () => ({ _id: employee.workingCalendarId, calendarCode: "CAL-1", timeZone: "Asia/Kolkata", status: "Active" }),
    holidaysInPeriod: async () => [],
    assignmentsInPeriod: async () => [{ target: "100" }],
    approvedPaidLeavesInPeriod: async () => [],
    approvedUnpaidLeavesInPeriod: async () => [unpaidLeave],
  };
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => [] });
  try {
    const result = await svc.payroll(employee._id, "2026-06-01", "2026-06-30");
    assert.equal(result.netBaseEarning, 0, "netBaseEarning must be 0 when deduction exceeds gross");
    assert.equal(result.flagForReview, true, "flagForReview must be true");
    assert.ok(result.reviewReasons.includes("UNPAID_DEDUCTION_EXCEEDS_EARNING"), `reviewReasons must include UNPAID_DEDUCTION_EXCEEDS_EARNING, got ${JSON.stringify(result.reviewReasons)}`);
  } finally {
    Production.find = orig;
  }
});

check("CP8: deduction <= gross → net = gross - deduction, no excess flag", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    workingCalendarId: new mongoose.Types.ObjectId(),
    salary: "50000",
  };
  const unpaidLeave = {
    _id: new mongoose.Types.ObjectId(),
    employeeRecordId: employee._id,
    leaveType: "Unpaid",
    startDate: "2026-06-10",
    endDate: "2026-06-10",
    dayFraction: "Full",
    dayEquivalent: mongoose.Types.Decimal128.fromString("1.0"),
    status: "Approved",
  };
  const repo = {
    findEmployee: async () => employee,
    findCalendar: async () => ({ _id: employee.workingCalendarId, calendarCode: "CAL-1", timeZone: "Asia/Kolkata", status: "Active" }),
    holidaysInPeriod: async () => [],
    assignmentsInPeriod: async () => [{ target: "100" }],
    approvedPaidLeavesInPeriod: async () => [],
    approvedUnpaidLeavesInPeriod: async () => [unpaidLeave],
  };
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const orig = Production.find;
  Production.find = () => ({ lean: async () => [{ status: "Approved", approvedQuantity: null, productionQuantity: { toString: () => "100" } }] });
  try {
    const result = await svc.payroll(employee._id, "2026-06-01", "2026-06-30");
    // 100% achievement → grossBaseEarning = 50000. Deduction = 50000/24 × 1 = 2083.33.
    // Net = 50000 - 2083.33 = 47916.67 > 0, no excess flag
    assert.ok(result.netBaseEarning > 0, "netBaseEarning should be positive when deduction < gross");
    assert.equal(result.flagForReview, false, "flagForReview should be false when no excess");
    assert.ok(!result.reviewReasons.includes("UNPAID_DEDUCTION_EXCEEDS_EARNING"), "No excess deduction flag");
  } finally {
    Production.find = orig;
  }
});

// ── Checkpoint 9: Payroll persistence (payrollPrepare → Payroll collection) ────
check("CP9: payrollPrepare() creates a Payroll record", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    workingCalendarId: new mongoose.Types.ObjectId(),
    salary: "50000",
  };
  let payrollCreated = null;
  const repo = {
    findEmployee: async () => employee,
    findCalendar: async () => ({ _id: employee.workingCalendarId, calendarCode: "CAL-1", timeZone: "Asia/Kolkata", status: "Active" }),
    holidaysInPeriod: async () => [],
    assignmentsInPeriod: async () => [{ target: "100" }],
    approvedPaidLeavesInPeriod: async () => [],
    approvedUnpaidLeavesInPeriod: async () => [],
  };
  const svc = new ProductionService({ repository: repo });
  const Production = require("../../models/Production");
  const origFind = Production.find;
  Production.find = () => ({ lean: async () => [{ status: "Approved", approvedQuantity: null, productionQuantity: { toString: () => "80" } }] });
  const PayrollOrig = require("../../models/Payroll");
  const origCreate = PayrollOrig.create;
  const origFindOne = PayrollOrig.findOne;
  PayrollOrig.findOne = () => ({ lean: () => null }); // no existing payroll record
  PayrollOrig.create = async (fields) => { payrollCreated = fields; return { _id: new mongoose.Types.ObjectId(), ...fields, toObject: () => ({ ...fields }) }; };
  try {
    const record = await svc.payrollPrepare(employee._id, "2026-06-01", "2026-06-30", "user-hr-1");
    assert.ok(payrollCreated, "Payroll.create must be called");
    assert.equal(payrollCreated.employeeRecordId.toString(), employee._id.toString(), "employeeRecordId must match");
    assert.equal(payrollCreated.status, "Prepared", "status must be Prepared");
    assert.ok(payrollCreated.preparedBy, "preparedBy must be set");
    assert.ok(payrollCreated.preparedAt, "preparedAt must be set");
    assert.ok(payrollCreated.scheduledWorkingDays > 0, "scheduledWorkingDays must be set");
    assert.ok(payrollCreated.dailySalaryRate, "dailySalaryRate must be set");
    assert.ok(payrollCreated.unpaidLeaveDeduction, "unpaidLeaveDeduction must be set");
    assert.ok(payrollCreated.netBaseEarning, "netBaseEarning must be set");
  } finally {
    Production.find = origFind;
    PayrollOrig.create = origCreate;
    PayrollOrig.findOne = origFindOne;
  }
});

// ── Checkpoint 10: Payroll approval (payrollApprove → Prepared → Approved) ─────
check("CP10: payrollApprove() transitions Prepared → Approved", async () => {
  const payrollId = new mongoose.Types.ObjectId();
  let updatedRecord = null;
  const PayrollOrig = require("../../models/Payroll");
  const origFindById = PayrollOrig.findById;
  PayrollOrig.findById = (id) => {
    assert.equal(id.toString(), payrollId.toString(), "findById called with correct id");
    return {
      lean: () => ({ _id: payrollId, status: "Prepared", flagForReview: false }),
    };
  };
  const origFindByIdAndUpdate = PayrollOrig.findByIdAndUpdate;
  PayrollOrig.findByIdAndUpdate = (id, fields, opts) => {
    assert.equal(id.toString(), payrollId.toString(), "findByIdAndUpdate called with correct id");
    assert.ok(fields.$set.status === "Approved", "status must be set to Approved");
    assert.ok(fields.$set.approvedBy, "approvedBy must be set");
    assert.ok(fields.$set.approvedAt, "approvedAt must be set");
    updatedRecord = { _id: payrollId, status: "Approved", ...fields.$set };
    return { lean: () => ({ ...updatedRecord }) };
  };
  const svc = new ProductionService({ repository: {} });
  try {
    const result = await svc.payrollApprove(payrollId, "user-hr-1");
    assert.equal(result.status, "Approved", "Record must be Approved");
    assert.equal(result.approvedBy, "user-hr-1", "approvedBy must be user-hr-1");
  } finally {
    PayrollOrig.findById = origFindById;
    PayrollOrig.findByIdAndUpdate = origFindByIdAndUpdate;
  }
});

check("CP10: payrollApprove() rejects non-Prepared status", async () => {
  const PayrollOrig = require("../../models/Payroll");
  const origFindById = PayrollOrig.findById;
  PayrollOrig.findById = () => ({
    lean: () => ({ _id: "x", status: "Draft", flagForReview: false }),
  });
  const svc = new ProductionService({ repository: {} });
  try {
    await assert.rejects(svc.payrollApprove(new mongoose.Types.ObjectId(), "user-hr-1"), { code: "INVALID_TRANSITION" });
  } finally {
    PayrollOrig.findById = origFindById;
  }
});

check("CP10: payrollApprove() rejects flagged-for-review payroll", async () => {
  const PayrollOrig = require("../../models/Payroll");
  const origFindById = PayrollOrig.findById;
  PayrollOrig.findById = () => ({
    lean: () => ({ _id: "x", status: "Prepared", flagForReview: true }),
  });
  const svc = new ProductionService({ repository: {} });
  try {
    await assert.rejects(svc.payrollApprove(new mongoose.Types.ObjectId(), "user-hr-1"), { code: "PAYROLL_REVIEW_REQUIRED" });
  } finally {
    PayrollOrig.findById = origFindById;
  }
});

// ── Checkpoint 11: Audit trail ────────────────────────────────────────────────
check("CP11: payrollPrepare() invokes audit callback", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    workingCalendarId: new mongoose.Types.ObjectId(),
    salary: "50000",
  };
  const auditEvents = [];
  const repo = {
    findEmployee: async () => employee,
    findCalendar: async () => ({ _id: employee.workingCalendarId, calendarCode: "CAL-1", timeZone: "Asia/Kolkata", status: "Active" }),
    holidaysInPeriod: async () => [],
    assignmentsInPeriod: async () => [{ target: "100" }],
    approvedPaidLeavesInPeriod: async () => [],
    approvedUnpaidLeavesInPeriod: async () => [],
  };
  const svc = new ProductionService({ repository: repo, audit: async (e) => auditEvents.push(e) });
  const Production = require("../../models/Production");
  const origFind = Production.find;
  Production.find = () => ({ lean: async () => [] });
  const PayrollOrig = require("../../models/Payroll");
  const origCreate = PayrollOrig.create;
  PayrollOrig.create = async (fields) => ({ _id: new mongoose.Types.ObjectId(), ...fields, toObject: () => ({ ...fields }) });
  try {
    await svc.payrollPrepare(employee._id, "2026-06-01", "2026-06-30", "user-hr-1");
    assert.ok(auditEvents.length > 0, "Audit events must be recorded");
    const prepEvent = auditEvents.find(e => e.action === "PAYROLL_PREPARED");
    assert.ok(prepEvent, "PAYROLL_PREPARED audit event must exist");
    assert.equal(prepEvent.actorUserId, "user-hr-1", "audit must record actor");
    assert.equal(prepEvent.entityType, "Payroll", "audit entityType must be Payroll");
  } finally {
    Production.find = origFind;
    PayrollOrig.create = origCreate;
  }
});

check("CP11: payrollApprove() invokes audit callback", async () => {
  const auditEvents = [];
  const PayrollOrig = require("../../models/Payroll");
  const origFindById = PayrollOrig.findById;
  PayrollOrig.findById = async () => ({ _id: new mongoose.Types.ObjectId(), status: "Prepared", flagForReview: false });
  const origFindByIdAndUpdate = PayrollOrig.findByIdAndUpdate;
  PayrollOrig.findByIdAndUpdate = async () => ({ _id: new mongoose.Types.ObjectId(), status: "Approved", toObject: () => ({}) });
  const svc = new ProductionService({ repository: {}, audit: async (e) => auditEvents.push(e) });
  try {
    await svc.payrollApprove(new mongoose.Types.ObjectId(), "user-hr-1");
    const approveEvent = auditEvents.find(e => e.action === "PAYROLL_APPROVED");
    assert.ok(approveEvent, "PAYROLL_APPROVED audit event must exist");
  } finally {
    PayrollOrig.findById = origFindById;
    PayrollOrig.findByIdAndUpdate = origFindByIdAndUpdate;
  }
});

check("CP11: DEFECT — audit trail does not record monetary amounts (original, applied, excess)", async () => {
  // Verify by source inspection: payrollPrepare() audit call at line 622 passes only { actorUserId, action, entityType, entityId }
  // No monetary fields are passed. payrollApprove() audit at line 637 also doesn't pass amounts.
  const fs = require("fs");
  const src = fs.readFileSync(SRC, "utf8");
  const prepAudit = src.match(/action: "PAYROLL_PREPARED"/);
  const approveAudit = src.match(/action: "PAYROLL_APPROVED"/);
  assert.ok(prepAudit, "PAYROLL_PREPARED audit call exists");
  assert.ok(approveAudit, "PAYROLL_APPROVED audit call exists");
  // Check that no monetary fields are in the audit payload
  const prepContext = src.substring(src.indexOf("PAYROLL_PREPARED") - 200, src.indexOf("PAYROLL_PREPARED") + 200);
  const approveContext = src.substring(src.indexOf("PAYROLL_APPROVED") - 200, src.indexOf("PAYROLL_APPROVED") + 200);
  assert.ok(!prepContext.includes("grossBaseEarning") && !prepContext.includes("unpaidLeaveDeduction") && !prepContext.includes("netBaseEarning"),
    "DEFECT: PAYROLL_PREPARED audit does not record monetary amounts");
  assert.ok(!approveContext.includes("grossBaseEarning") && !approveContext.includes("unpaidLeaveDeduction") && !approveContext.includes("netBaseEarning"),
    "DEFECT: PAYROLL_APPROVED audit does not record monetary amounts");
});

// ── Run all tests ─────────────────────────────────────────────────────────────
setTimeout(() => {
  console.log("\n" + "=".repeat(70));
  console.log("PHASE F PAYROLL DEFECT VERIFICATION RESULTS");
  console.log("=".repeat(70));
  for (const r of results) {
    const mark = r.status === "PASS" ? "PASS" : "FAIL";
    console.log(`  [${mark}] ${r.name}`);
    if (r.error) {console.log(`         ${r.error}`);}
  }
  console.log("-".repeat(70));
  console.log(`  TOTAL: ${results.length} | PASS: ${passed} | FAIL: ${failed}`);
  console.log("=".repeat(70));
  process.exit(failed > 0 ? 1 : 0);
}, 500);
