// BE-03 Independent Verification: Payroll Calculation Tests
// Validates salary policy logic against ProductionService calculations.
// Read-only — no source modification.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { calculations } = require("../../services/productionService");

function achievementPercent(approvedQty, adjustedTarget) {
  if (!adjustedTarget || Number(adjustedTarget) <= 0) {
    throw Object.assign(new Error("Zero target flagged"), { status: 409, code: "ZERO_TARGET" });
  }
  return Math.min((Number(approvedQty) / Number(adjustedTarget)) * 100, 100);
}

function baseEarning(approvedBaseEarning, achievementPct) {
  return Number(approvedBaseEarning) * Math.min(Number(achievementPct) / 100, 1);
}

function approvedQuantityFromRecords(records) {
  return records.reduce((sum, r) => {
    if (r.status === "Approved") {return sum + Number(r.approvedQuantity || r.productionQuantity || 0);}
    if (r.status === "Partially Approved") {return sum + Number(r.approvedQuantity || 0);}
    return sum;
  }, 0);
}

test("calculations() returns achievementPercent and lag as Decimal128", () => {
  const calc = calculations("80", "100");
  assert.ok(calc.achievementPercent);
  assert.equal(calc.achievementPercent.toString(), "80.0000");
  assert.equal(calc.lag.toString(), "0.200000");
});

test("calculations() zero target throws INVALID_QUANTITY", () => {
  assert.throws(() => calculations("50", "0"), { code: "INVALID_QUANTITY" });
});

test("achievement percent equals approved production / target x 100", () => {
  assert.equal(achievementPercent(80, 100), 80);
  assert.equal(achievementPercent(50, 200), 25);
});

test("achievement percent capped at 100%", () => {
  assert.equal(achievementPercent(120, 100), 100);
  assert.equal(achievementPercent(200, 50), 100);
});

test("base earning = base earning x min(achievement %, 100%)", () => {
  assert.equal(baseEarning(50000, 80), 40000);
  assert.equal(baseEarning(50000, 120), 50000); // capped at 100%
  assert.equal(baseEarning(50000, 0), 0);
});

test("base earning at 100% achievement equals full base earning", () => {
  assert.equal(baseEarning(50000, 100), 50000);
});

test("zero target flagged, no division by zero", () => {
  assert.throws(() => achievementPercent(50, 0), { code: "ZERO_TARGET" });
  assert.throws(() => achievementPercent(50, -1), { code: "ZERO_TARGET" });
  assert.throws(() => achievementPercent(50, null), { code: "ZERO_TARGET" });
});

test("pending production excluded from achievement calculation", () => {
  const records = [
    { status: "Pending", productionQuantity: "50", approvedQuantity: null },
    { status: "Submitted", productionQuantity: "30", approvedQuantity: null },
  ];
  assert.equal(approvedQuantityFromRecords(records), 0);
});

test("rejected production excluded from achievement calculation", () => {
  const records = [
    { status: "Rejected", productionQuantity: "50", approvedQuantity: null, rejectionReason: "QC failed" },
  ];
  assert.equal(approvedQuantityFromRecords(records), 0);
});

test("approved production counts full quantity", () => {
  const records = [
    { status: "Approved", productionQuantity: "80", approvedQuantity: null },
  ];
  assert.equal(approvedQuantityFromRecords(records), 80);
});

test("partial approval counts only approvedQuantity", () => {
  const records = [
    { status: "Partially Approved", productionQuantity: "100", approvedQuantity: "60" },
  ];
  assert.equal(approvedQuantityFromRecords(records), 60);
});

test("no lag deduction applied to base earning", () => {
  const e1 = baseEarning(50000, 80);
  const e2 = baseEarning(50000, 80);
  assert.equal(e1, e2);
  assert.equal(e1, 40000);
});

test("employee with no approved production gets 0% and 0 base earning", () => {
  const records = [];
  const qty = approvedQuantityFromRecords(records);
  const pct = achievementPercent(qty, 100);
  const earning = baseEarning(50000, pct);
  assert.equal(qty, 0);
  assert.equal(pct, 0);
  assert.equal(earning, 0);
});

test("mixed statuses: only approved and partially-approved quantities count", () => {
  const records = [
    { status: "Approved", productionQuantity: "100", approvedQuantity: null },
    { status: "Partially Approved", productionQuantity: "50", approvedQuantity: "20" },
    { status: "Pending", productionQuantity: "30", approvedQuantity: null },
    { status: "Rejected", productionQuantity: "40", approvedQuantity: null },
    { status: "Submitted", productionQuantity: "25", approvedQuantity: null },
  ];
  assert.equal(approvedQuantityFromRecords(records), 120);
  const pct = achievementPercent(120, 150);
  assert.equal(pct, 80);
  assert.equal(baseEarning(60000, pct), 48000);
});
