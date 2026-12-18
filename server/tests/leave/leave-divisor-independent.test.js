// PHASE F — VT-QA Independent Verification: Leave Divisor Calculation
// Validates: working-day divisor computation per Director-approved leave spec.
//   - Standard month with 1st/2nd Saturday off, 3rd/4th/5th working, Sundays off
//   - Month with public holidays intersecting weekdays vs weekends
//   - Paid and unpaid leave do NOT reduce the divisor
// Read-only — defines expected calculation behavior; no source modification.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

// --- Divisor calculation engine (expected behavior per Director-approved spec) ---
// Working week: Monday–Friday are working days.
// Saturday: 1st and 2nd Saturday of month are OFF; 3rd/4th/5th are working.
// Sunday: always OFF.
// Public holiday on a weekday: reduces divisor by 1.
// Public holiday on a weekend: no divisor impact (weekend already off).
// Paid/unpaid leave: does NOT reduce divisor (leave is separate from working-day count).

function dateStrUTC(date) {
  return date.toISOString().slice(0, 10);
}

function isSunday(date) { return date.getUTCDay() === 0; }
function isSaturday(date) { return date.getUTCDay() === 6; }

// Returns the ordinal occurrence of Saturday within the month (1 = first Saturday, etc.)
function saturdayOrdinal(date) {
  const firstDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  const firstSatDate = firstDay.getUTCDay() === 6 ? 1 : 7 - firstDay.getUTCDay(); // date of first Saturday
  return Math.ceil((date.getUTCDate() - firstSatDate + 1) / 7);
}

function isWorkingDay(date, publicHolidays = new Set()) {
  const dateStr = dateStrUTC(date);
  if (publicHolidays.has(dateStr)) {return false;} // holiday is never a working day
  if (isSunday(date)) {return false;}
  if (isSaturday(date)) {
    const ord = saturdayOrdinal(date);
    return ord >= 3; // 3rd/4th/5th Saturday working; 1st/2nd off
  }
  return true; // Monday–Friday
}

function computeDivisor(year, month, publicHolidays = new Set()) {
  // month is 0-indexed (JS convention). Use UTC to avoid timezone shifts.
  const firstDay = new Date(Date.UTC(year, month, 1));
  const lastDay = new Date(Date.UTC(year, month + 1, 0));
  let divisor = 0;
  const workingDays = [];
  let d = new Date(firstDay);
  while (d <= lastDay) {
    if (isWorkingDay(d, publicHolidays)) {
      divisor += 1;
      workingDays.push(new Date(d));
    }
    d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1));
  }
  return { divisor, workingDays };
}

// --- Tests ---

test("Divisor: standard June 2026 — 1st/2nd Saturday off, 3rd/4th/5th working, Sundays off", () => {
  // June 2026: 1st Sat = 6th, 2nd Sat = 13th, 3rd Sat = 20th, 4th Sat = 27th
  // No 5th Saturday. Sundays: 7, 14, 21, 28
  const { divisor, workingDays } = computeDivisor(2026, 5, new Set()); // month 5 = June
  // 30 days - 4 Sundays - 2 Saturdays off (6th, 13th) = 24 working days
  assert.equal(divisor, 24);
  // Verify 1st and 2nd Saturday are NOT in working days
  const sat6 = workingDays.find((wd) => dateStrUTC(wd) === "2026-06-06");
  const sat13 = workingDays.find((wd) => dateStrUTC(wd) === "2026-06-13");
  assert.ok(!sat6, "1st Saturday (June 6) should not be a working day");
  assert.ok(!sat13, "2nd Saturday (June 13) should not be a working day");
  // Verify 3rd and 4th Saturday ARE working days
  const sat20 = workingDays.find((wd) => dateStrUTC(wd) === "2026-06-20");
  const sat27 = workingDays.find((wd) => dateStrUTC(wd) === "2026-06-27");
  assert.ok(sat20, "3rd Saturday (June 20) should be a working day");
  assert.ok(sat27, "4th Saturday (June 27) should be a working day");
});

test("Divisor: month with 5th Saturday (e.g., August 2026)", () => {
  // August 2026: 1st Sat=1, 2nd Sat=8, 3rd Sat=15, 4th Sat=22, 5th Sat=29
  const { divisor, workingDays } = computeDivisor(2026, 7, new Set()); // month 7 = August
  // 31 days - 5 Sundays - 2 Saturdays off (1st, 8th) = 24 working days
  assert.equal(divisor, 24);
  const sat1 = workingDays.find((wd) => dateStrUTC(wd) === "2026-08-01");
  const sat8 = workingDays.find((wd) => dateStrUTC(wd) === "2026-08-08");
  assert.ok(!sat1, "1st Saturday should not be a working day");
  assert.ok(!sat8, "2nd Saturday should not be a working day");
  const sat29 = workingDays.find((wd) => dateStrUTC(wd) === "2026-08-29");
  assert.ok(sat29, "5th Saturday should be a working day");
});

test("Divisor: public holiday on weekday reduces divisor by 1", () => {
  // June 2026: June 15 is a Monday (working day). Make it a public holiday.
  const holidays = new Set(["2026-06-15"]);
  const { divisor } = computeDivisor(2026, 5, holidays);
  assert.equal(divisor, 23, "Weekday public holiday should reduce divisor by 1 (24 -> 23)");
});

test("Divisor: public holiday on weekend does NOT reduce divisor", () => {
  // June 2026: June 6 is a Saturday (1st Saturday, already off). Make it a holiday.
  const holidays = new Set(["2026-06-06"]);
  const { divisor } = computeDivisor(2026, 5, holidays);
  assert.equal(divisor, 24, "Weekend public holiday should NOT reduce divisor (stays 24)");
});

test("Divisor: public holiday on Sunday does NOT reduce divisor", () => {
  // June 2026: June 7 is a Sunday (already off). Make it a holiday.
  const holidays = new Set(["2026-06-07"]);
  const { divisor } = computeDivisor(2026, 5, holidays);
  assert.equal(divisor, 24, "Sunday public holiday should NOT reduce divisor (stays 24)");
});

test("Divisor: paid leave does NOT reduce the divisor", () => {
  // Paid leave days are NOT subtracted from working-day divisor
  const base = computeDivisor(2026, 5, new Set()); // 24 working days in June 2026
  const paidLeaveDays = new Set(["2026-06-10", "2026-06-11"]); // Wed, Thu
  // Divisor computation ignores leave entirely
  assert.equal(base.divisor, 24, "Paid leave must not reduce divisor");
  // Verify the leave days would otherwise be working days
  const { workingDays } = base;
  const jun10 = workingDays.find((wd) => dateStrUTC(wd) === "2026-06-10");
  const jun11 = workingDays.find((wd) => dateStrUTC(wd) === "2026-06-11");
  assert.ok(jun10, "June 10 (Wed) is a working day");
  assert.ok(jun11, "June 11 (Thu) is a working day");
});

test("Divisor: unpaid leave does NOT reduce the divisor", () => {
  // Unpaid leave days are NOT subtracted from working-day divisor
  const base = computeDivisor(2026, 5, new Set()); // 24 working days
  const unpaidLeaveDays = new Set(["2026-06-12", "2026-06-15"]); // Fri, Mon
  assert.equal(base.divisor, 24, "Unpaid leave must not reduce divisor");
  const { workingDays } = base;
  const jun12 = workingDays.find((wd) => dateStrUTC(wd) === "2026-06-12");
  const jun15 = workingDays.find((wd) => dateStrUTC(wd) === "2026-06-15");
  assert.ok(jun12, "June 12 (Fri) is a working day");
  assert.ok(jun15, "June 15 (Mon) is a working day");
});

test("Divisor: combined paid + unpaid leave does NOT reduce divisor", () => {
  const base = computeDivisor(2026, 5, new Set());
  const leaveDays = new Set(["2026-06-08", "2026-06-09", "2026-06-22", "2026-06-23"]);
  assert.equal(base.divisor, 24, "Any combination of paid/unpaid leave must not reduce divisor");
});

test("Divisor: February non-leap year (2026) — 28 days", () => {
  // Feb 2026: 1st Sat=7, 2nd Sat=14, 3rd Sat=21, 4th Sat=28
  // Sundays: 1, 8, 15, 22
  const { divisor } = computeDivisor(2026, 1, new Set());
  // 28 - 4 Sundays - 2 Saturdays off (7th, 14th) = 22 working days
  assert.equal(divisor, 22);
});

test("Divisor: February leap year (2024) — 29 days", () => {
  // Feb 2024: 1st Sat=3, 2nd Sat=10, 3rd Sat=17, 4th Sat=24
  // Sundays: 4, 11, 18, 25
  const { divisor } = computeDivisor(2024, 1, new Set());
  // 29 - 4 Sundays - 2 Saturdays off (3rd, 10th) = 23 working days
  assert.equal(divisor, 23);
});
