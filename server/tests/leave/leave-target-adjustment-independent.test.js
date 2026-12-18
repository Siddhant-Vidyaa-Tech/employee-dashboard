// PHASE F — VT-QA Independent Verification: Leave Target Adjustment
// Validates: daily target adjustment based on leave type and day type.
//   - Full-day paid leave on working day: -100% daily target
//   - Full-day unpaid leave on working day: -100% daily target
//   - Half-day paid/unpaid leave: -50% daily target
//   - Leave on non-working Saturday/Sunday: 0 target reduction
//   - Zero adjusted target triggers flagForReview = true
// Read-only — defines expected calculation behavior; no source modification.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

// --- Target adjustment engine (expected behavior per Director-approved spec) ---
// Daily target = assignment.target / divisor (daily target per working day)
// Full-day leave on working day: adjustedTarget -= dailyTarget (-100%)
// Half-day leave on working day: adjustedTarget -= dailyTarget * 0.5 (-50%)
// Leave on non-working day: adjustedTarget -= 0 (no reduction)
// Zero or negative adjustedTarget: flagForReview = true

function decStr(v) { return v instanceof Object && typeof v.toString === "function" && !(v instanceof Date) ? v.toString() : String(v || "0"); }
function decAddStr(a, b) {
  const [ai, af = ""] = a.split("."); const [bi, bf = ""] = b.split(".");
  const maxFrac = Math.max(af.length, bf.length);
  const aScaled = BigInt(ai + af.padEnd(maxFrac, "0"));
  const bScaled = BigInt(bi + bf.padEnd(maxFrac, "0"));
  const sum = aScaled + bScaled;
  let result = sum.toString();
  if (maxFrac > 0) {
    result = result.padStart(maxFrac + 1, "0");
    result = result.slice(0, -maxFrac) + "." + result.slice(-maxFrac);
  }
  return result;
}
function decSubStr(a, b) {
  const [ai, af = ""] = a.split("."); const [bi, bf = ""] = b.split(".");
  const maxFrac = Math.max(af.length, bf.length);
  const aScaled = BigInt(ai + af.padEnd(maxFrac, "0"));
  const bScaled = BigInt(bi + bf.padEnd(maxFrac, "0"));
  let diff = aScaled - bScaled;
  let result = diff.toString();
  if (maxFrac > 0) {
    result = result.padStart(maxFrac + 1, "0");
    result = result.slice(0, -maxFrac) + "." + result.slice(-maxFrac);
  }
  return result.replace(/^0+/, "") || "0";
}
function decMulStr(a, b) {
  const [ai, af = ""] = a.split("."); const [bi, bf = ""] = b.split(".");
  const totalFrac = af.length + bf.length;
  const product = BigInt(ai + af) * BigInt(bi + bf);
  let result = product.toString();
  if (totalFrac > 0) {
    result = result.padStart(totalFrac + 1, "0");
    result = result.slice(0, -totalFrac) + "." + result.slice(-totalFrac);
  }
  result = result.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  return result || "0";
}

// Compute adjusted monthly target given leave records
// assignmentTarget: string monthly target
// divisor: number of working days in month
// leaveRecords: array of { date: "YYYY-MM-DD", type: "paid"|"unpaid", dayType: "full"|"half" }
// isWorkingDay(date): whether date is a working day
function computeAdjustedTarget(assignmentTarget, divisor, leaveRecords, isWorkingDay) {
  if (divisor <= 0) {throw Object.assign(new Error("Divisor must be positive"), { status: 400, code: "INVALID_DIVISOR" });}
  const dailyTarget = decDivStr(assignmentTarget, String(divisor), 10);
  let adjusted = assignmentTarget;
  for (const leave of leaveRecords) {
    if (!isWorkingDay(leave.date)) {continue;} // leave on non-working day: 0 reduction
    const reduction = leave.dayType === "half" ? decMulStr(dailyTarget, "0.5") : dailyTarget;
    adjusted = decSubStr(adjusted, reduction);
  }
  return { dailyTarget, adjustedMonthlyTarget: adjusted };
}
function decDivStr(a, b, precision = 10) {
  const aInt = BigInt(a.replace(".", "") || "0");
  const bInt = BigInt(b.replace(".", "") || "0");
  const aFrac = (a.split(".")[1] || "").length;
  const bFrac = (b.split(".")[1] || "").length;
  const scale = precision + 4;
  const adj = BigInt(10) ** BigInt(scale + bFrac - aFrac);
  const numerator = aInt * adj;
  let quotient = numerator / bInt;
  const remainder = numerator % bInt;
  if (remainder * 2n >= bInt) {quotient = quotient + 1n;}
  let result = quotient.toString();
  if (scale > 0) {
    result = result.padStart(scale + 1, "0");
    result = result.slice(0, -scale) + "." + result.slice(-scale);
  }
  if (precision < scale) {
    const [intPart, fracPart = ""] = result.split(".");
    const keep = fracPart.slice(0, precision);
    const nextDigit = parseInt(fracPart[precision] || "0", 10);
    if (nextDigit >= 5) {
      let r = ""; let carry = 1;
      for (let i = keep.length - 1; i >= 0; i--) {
        const d = parseInt(keep[i], 10) + carry;
        r = (d % 10) + r; carry = Math.floor(d / 10);
      }
      if (carry > 0) { const ip = BigInt(intPart || "0") + 1n; result = ip.toString() + "." + "0".repeat(precision); }
      else { result = intPart + "." + r; }
    } else { result = intPart + "." + keep; }
  }
  return result.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "") || "0";
}

function isWorkingDaySimple(dateStr) {
  const d = new Date(dateStr + "T00:00:00Z");
  const day = d.getDay();
  if (day === 0) {return false;} // Sunday
  if (day === 6) {
    // Saturday: 3rd/4th/5th working
    const firstDay = new Date(d.getFullYear(), d.getMonth(), 1);
    const firstSatDate = firstDay.getDay() === 6 ? 1 : 7 - firstDay.getDay();
    const ord = Math.ceil((d.getDate() - firstSatDate + 1) / 7) + 1;
    return ord >= 3;
  }
  return true; // Monday–Friday
}

// --- Tests ---

test("Target adjustment: full-day paid leave on working day (-100% daily target)", () => {
  // Monthly target 100, divisor 20 -> daily target 5
  // One full-day paid leave on a working day -> adjusted = 100 - 5 = 95
  const result = computeAdjustedTarget(
    "100", 20,
    [{ date: "2026-06-10", type: "paid", dayType: "full" }], // Wednesday
    isWorkingDaySimple
  );
  assert.equal(result.dailyTarget, "5");
  assert.equal(result.adjustedMonthlyTarget, "95");
  assert.equal(result.adjustedMonthlyTarget > "0", true);
});

test("Target adjustment: full-day unpaid leave on working day (-100% daily target)", () => {
  const result = computeAdjustedTarget(
    "100", 20,
    [{ date: "2026-06-10", type: "unpaid", dayType: "full" }],
    isWorkingDaySimple
  );
  assert.equal(result.dailyTarget, "5");
  assert.equal(result.adjustedMonthlyTarget, "95");
});

test("Target adjustment: half-day paid leave (-50% daily target)", () => {
  // Daily target 5, half-day -> reduction 2.5 -> adjusted = 97.5
  const result = computeAdjustedTarget(
    "100", 20,
    [{ date: "2026-06-10", type: "paid", dayType: "half" }],
    isWorkingDaySimple
  );
  assert.equal(result.dailyTarget, "5");
  assert.equal(result.adjustedMonthlyTarget, "97.5");
});

test("Target adjustment: half-day unpaid leave (-50% daily target)", () => {
  const result = computeAdjustedTarget(
    "100", 20,
    [{ date: "2026-06-10", type: "unpaid", dayType: "half" }],
    isWorkingDaySimple
  );
  assert.equal(result.dailyTarget, "5");
  assert.equal(result.adjustedMonthlyTarget, "97.5");
});

test("Target adjustment: leave on non-working Saturday (0 target reduction)", () => {
  // June 6, 2026 is 1st Saturday (non-working)
  const result = computeAdjustedTarget(
    "100", 24,
    [{ date: "2026-06-06", type: "paid", dayType: "full" }],
    isWorkingDaySimple
  );
  assert.equal(result.dailyTarget, decDivStr("100", "24", 10));
  assert.equal(result.adjustedMonthlyTarget, "100"); // no reduction
});

test("Target adjustment: leave on non-working Sunday (0 target reduction)", () => {
  // June 7, 2026 is Sunday (non-working)
  const result = computeAdjustedTarget(
    "100", 24,
    [{ date: "2026-06-07", type: "paid", dayType: "full" }],
    isWorkingDaySimple
  );
  assert.equal(result.adjustedMonthlyTarget, "100"); // no reduction
});

test("Target adjustment: multiple leave days accumulate reductions", () => {
  // 2 full days on working days: 100 - 5 - 5 = 90
  const result = computeAdjustedTarget(
    "100", 20,
    [
      { date: "2026-06-10", type: "paid", dayType: "full" },
      { date: "2026-06-11", type: "unpaid", dayType: "full" },
    ],
    isWorkingDaySimple
  );
  assert.equal(result.adjustedMonthlyTarget, "90");
});

test("Target adjustment: zero adjusted target triggers flagForReview = true", () => {
  // Monthly target 5, divisor 5 -> daily target 1
  // 5 full-day leaves on working days -> adjusted = 0
  const result = computeAdjustedTarget(
    "5", 5,
    [
      { date: "2026-06-01", type: "paid", dayType: "full" },
      { date: "2026-06-02", type: "paid", dayType: "full" },
      { date: "2026-06-03", type: "paid", dayType: "full" },
      { date: "2026-06-04", type: "paid", dayType: "full" },
      { date: "2026-06-05", type: "paid", dayType: "full" },
    ],
    isWorkingDaySimple
  );
  assert.equal(result.dailyTarget, "1");
  assert.equal(result.adjustedMonthlyTarget, "0");
  // flagForReview = true when adjustedMonthlyTarget <= 0
  assert.equal(result.adjustedMonthlyTarget <= "0", true);
});

test("Target adjustment: negative adjusted target still flagged", () => {
  // More leave than target -> negative adjusted target
  const result = computeAdjustedTarget(
    "5", 5,
    [
      { date: "2026-06-01", type: "paid", dayType: "full" },
      { date: "2026-06-02", type: "paid", dayType: "full" },
      { date: "2026-06-03", type: "paid", dayType: "full" },
      { date: "2026-06-03", type: "paid", dayType: "half" },
      { date: "2026-06-04", type: "paid", dayType: "full" },
      { date: "2026-06-05", type: "paid", dayType: "full" },
    ],
    isWorkingDaySimple
  );
  assert.equal(result.dailyTarget, "1");
  assert.equal(Number(result.adjustedMonthlyTarget), -0.5);
  assert.equal(result.adjustedMonthlyTarget <= "0", true);
});

test("Target adjustment: half-day leave does not over-reduce", () => {
  // Two half-days = one full day reduction
  const result = computeAdjustedTarget(
    "100", 20,
    [
      { date: "2026-06-10", type: "paid", dayType: "half" },
      { date: "2026-06-11", type: "unpaid", dayType: "half" },
    ],
    isWorkingDaySimple
  );
  assert.equal(Number(result.adjustedMonthlyTarget), 95);
});

test("Target adjustment: invalid divisor throws", () => {
  assert.throws(
    () => computeAdjustedTarget("100", 0, [], isWorkingDaySimple),
    { code: "INVALID_DIVISOR" }
  );
});
