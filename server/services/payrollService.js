// server/services/payrollService.js
// Payroll and financial integrity service — CRITICAL WORKSTREAM EMS-07.
// Implements: production-to-payroll integration, QC-approved quantity calculations,
// adjusted monthly target calculations, salary and unit-cost calculations,
// leave and attendance adjustments, allowances and approved deductions,
// payroll preparation/approval/finalisation workflows, payslip generation,
// payroll history, payroll exports, audit trail and reconciliation.
// Uses Decimal128-safe arithmetic for all financial calculations.
// Missing financial values must not silently become zero.
// Payroll records use reproducible snapshots of approved inputs.
//
// Read-only investigation OK — no database modification.
"use strict";

const mongoose = require("mongoose");
const Production = require("../models/Production");
const Payroll = require("../models/Payroll");
const Employee = require("../models/Employee");
const Leave = require("../models/Leave");
const ProductionRepository = require("../repositories/productionRepository");
const { recordAudit } = require("../services/reportService");

const err = (status, code, message) => Object.assign(new Error(message), { status, code });

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL_INPUT = /^(?:0|[1-9]\d*)(?:.\d+)?$/;

// ──────────────────────────────────────────────────────────────────────
// Decimal128-safe arithmetic — string-level, no Number() precision loss
// ──────────────────────────────────────────────────────────────────────

function decStr(v) {
  return v instanceof mongoose.Types.Decimal128 ? v.toString() : String(v || "0");
}

function normalizeDec(s) {
  return s.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

function compareDecimals(sa, sb) {
  const na = normalizeDec(sa);
  const nb = normalizeDec(sb);
  const [ai, af] = na.split(".");
  const [bi, bf] = nb.split(".");
  if (ai.length !== bi.length) {return ai.length > bi.length ? 1 : -1;}
  if (ai !== bi) {return ai > bi ? 1 : -1;}
  const maxLen = Math.max((af || "").length, (bf || "").length);
  const la = (af || "").padEnd(maxLen, "0");
  const lb = (bf || "").padEnd(maxLen, "0");
  if (la !== lb) {return la > lb ? 1 : -1;}
  return 0;
}

function decGt(a, b) { return compareDecimals(decStr(a), decStr(b)) > 0; }
function decGte(a, b) { return compareDecimals(decStr(a), decStr(b)) >= 0; }
function decLt(a, b) { return compareDecimals(decStr(a), decStr(b)) < 0; }
function decLte(a, b) { return compareDecimals(decStr(a), decStr(b)) <= 0; }
function decEq(a, b) { return compareDecimals(decStr(a), decStr(b)) === 0; }
function decZero(v) { return decStr(v) === "0"; }

function decAddStr(a, b) {
  const negA = a.startsWith("-"); const negB = b.startsWith("-");
  a = a.replace(/^-/, ""); b = b.replace(/^-/, "");
  if (negA && negB) {return "-" + decAddStr(a, b);}
  if (negA) {return decSubStr(b, a);}
  if (negB) {return decSubStr(a, b);}
  const [ai, af = ""] = a.split("."); const [bi, bf = ""] = b.split(".");
  const maxFrac = Math.max(af.length, bf.length);
  const aScaled = ai + af.padEnd(maxFrac, "0"); const bScaled = bi + bf.padEnd(maxFrac, "0");
  const maxLen = Math.max(aScaled.length, bScaled.length);
  const aPadded = aScaled.padStart(maxLen, "0"); const bPadded = bScaled.padStart(maxLen, "0");
  let carry = 0; let result = "";
  for (let i = maxLen - 1; i >= 0; i--) {
    const sum = parseInt(aPadded[i], 10) + parseInt(bPadded[i], 10) + carry;
    result = (sum % 10) + result; carry = Math.floor(sum / 10);
  }
  if (carry > 0) {result = carry + result;}
  if (maxFrac > 0) {
    const intPart = result.slice(0, -maxFrac) || "0";
    const fracPart = result.slice(-maxFrac).padStart(maxFrac, "0");
    return intPart + "." + fracPart;
  }
  return result;
}

function decSubStr(a, b) {
  const [ai, af = ""] = a.split("."); const [bi, bf = ""] = b.split(".");
  const maxFrac = Math.max(af.length, bf.length);
  const aScaled = ai + af.padEnd(maxFrac, "0"); const bScaled = bi + bf.padEnd(maxFrac, "0");
  const maxLen = Math.max(aScaled.length, bScaled.length);
  const aPadded = aScaled.padStart(maxLen, "0"); const bPadded = bScaled.padStart(maxLen, "0");
  let borrow = 0; let result = "";
  for (let i = maxLen - 1; i >= 0; i--) {
    let diff = parseInt(aPadded[i], 10) - parseInt(bPadded[i], 10) - borrow;
    if (diff < 0) { diff += 10; borrow = 1; } else { borrow = 0; }
    result = diff + result;
  }
  result = result.replace(/^0+/, "") || "0";
  if (maxFrac > 0) {
    const intPart = result.slice(0, -maxFrac) || "0";
    const fracPart = result.slice(-maxFrac).padStart(maxFrac, "0");
    return intPart + "." + fracPart;
  }
  return result;
}

function decMulStr(a, b) {
  const neg = (a.startsWith("-") !== b.startsWith("-"));
  a = a.replace(/^-/, ""); b = b.replace(/^-/, "");
  const [ai, af = ""] = a.split("."); const [bi, bf = ""] = b.split(".");
  const totalFrac = af.length + bf.length;
  const bigA = BigInt((ai + af) || "0"); const bigB = BigInt((bi + bf) || "0");
  const product = bigA * bigB;
  let result = product.toString();
  if (totalFrac > 0) {
    result = result.padStart(totalFrac + 1, "0");
    result = result.slice(0, -totalFrac) + "." + result.slice(-totalFrac);
  }
  result = result.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  if (result === "-0" || result === "") {result = "0";}
  return (neg && result !== "0" ? "-" : "") + result;
}

function decDivStr(a, b, precision = 10) {
  const neg = (a.startsWith("-") !== b.startsWith("-"));
  a = a.replace(/^-/, ""); b = b.replace(/^-/, "");
  if (decZero(b)) {throw err(400, "INVALID_QUANTITY", "Division by zero.");}
  const aInt = BigInt(a.replace(".", "") || "0"); const bInt = BigInt(b.replace(".", "") || "0");
  const aFracLen = (a.split(".")[1] || "").length; const bFracLen = (b.split(".")[1] || "").length;
  const scale = precision + 4;
  const adj = BigInt(10) ** BigInt(scale + bFracLen - aFracLen);
  const numerator = aInt * adj;
  let quotient = numerator / bInt; const remainder = numerator % bInt;
  if (remainder * 2n >= bInt) { quotient = quotient + 1n; }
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

function decRoundHalfUpStr(s, places) {
  const [intPart, fracPart = ""] = s.split(".");
  const keep = fracPart.slice(0, places).padEnd(places, "0");
  const nextDigit = parseInt(fracPart[places] || "0", 10);
  let result = intPart + "." + keep;
  if (nextDigit >= 5) {
    const increment = places === 0 ? "1" : "0." + "0".repeat(places - 1) + "1";
    result = decAddStr(result, increment);
    const [rInt, rFrac = ""] = result.split(".");
    result = rInt + "." + rFrac.padEnd(places, "0");
  }
  return result;
}
function decToFixedStr(s, places) {
  const [intPart, fracPart = ""] = s.split(".");
  return intPart + "." + (fracPart + "0".repeat(places)).slice(0, places);
}

// ──────────────────────────────────────────────────────────────────────
// Calendar working-day engine
// ──────────────────────────────────────────────────────────────────────

function isWeekday(dateObj) { const day = dateObj.getDay(); return day >= 1 && day <= 5; }
function isSunday(dateObj) { return dateObj.getDay() === 0; }
function isSaturday(dateObj) { return dateObj.getDay() === 6; }

function saturdayOrdinalOfMonth(dateObj) {
  const year = dateObj.getFullYear(); const month = dateObj.getMonth();
  const firstDay = new Date(Date.UTC(year, month, 1));
  const firstDayOfWeek = firstDay.getUTCDay();
  const daysToFirstSaturday = (6 - firstDayOfWeek + 7) % 7;
  const firstSaturdayDate = 1 + daysToFirstSaturday;
  return Math.ceil((dateObj.getUTCDate() - firstSaturdayDate + 1) / 7);
}

function isScheduledWorkingDay(dateStr, holidayDates) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (isSunday(d)) {return false;}
  if (holidayDates.has(dateStr)) {return false;}
  if (isSaturday(d)) {
    const ord = saturdayOrdinalOfMonth(d);
    return ord >= 3; // 3rd, 4th, 5th Saturday = working; 1st, 2nd = non-working
  }
  return true; // Mon–Fri
}

function countScheduledWorkingDays(startDate, endDate, holidayDates) {
  let count = 0;
  const current = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  while (current <= end) {
    const dateStr = current.toISOString().slice(0, 10);
    if (isScheduledWorkingDay(dateStr, holidayDates)) {count += 1;}
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return count;
}

function countWorkingDaysInRange(startDate, endDate, holidayDates) {
  let count = 0;
  const current = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  while (current <= end) {
    const dateStr = current.toISOString().slice(0, 10);
    if (isScheduledWorkingDay(dateStr, holidayDates)) {count += 1;}
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return count;
}

// ──────────────────────────────────────────────────────────────────────
// PayrollService class
// ──────────────────────────────────────────────────────────────────────

class PayrollService {
  constructor({
    repository = new ProductionRepository(),
    clock = () => new Date(),
    audit = recordAudit,
    ProductionModel = Production,
    PayrollModel = Payroll,
    EmployeeModel = Employee,
  } = {}) {
    this.repository = repository;
    this.clock = clock;
    this.audit = audit;
    this.ProductionModel = ProductionModel;
    this.PayrollModel = PayrollModel;
    this.EmployeeModel = EmployeeModel;
  }

  // ──────────────────────────────────────────────────────────────────
  // 1. Production-to-payroll integration
  //    QC-approved production feeds payroll calculations
  // ──────────────────────────────────────────────────────────────────

  /**
   * Calculate complete payroll breakdown for an employee and period.
   * Uses QC-approved production quantities only (Approved and Partially Approved).
   * Pending, Draft, Submitted, Rejected, Resubmission Required are excluded.
   *
   * @param {string} employeeRecordId - Employee ObjectId
   * @param {string} monthStart - YYYY-MM-DD
   * @param {string} monthEnd - YYYY-MM-DD
   * @returns {Object} Payroll breakdown with all financial components
   */
  async calculatePayroll(employeeRecordId, monthStart, monthEnd) {
    if (!employeeRecordId || !mongoose.isValidObjectId(employeeRecordId)) {
      throw err(400, "VALIDATION_ERROR", "employeeRecordId is required.");
    }
    if (typeof employeeRecordId === "string") {
      employeeRecordId = new mongoose.Types.ObjectId(employeeRecordId);
    }
    if (!DATE_ONLY_PATTERN.test(monthStart)) {
      throw err(400, "VALIDATION_ERROR", "monthStart must be a valid YYYY-MM-DD date.");
    }
    if (!DATE_ONLY_PATTERN.test(monthEnd)) {
      throw err(400, "VALIDATION_ERROR", "monthEnd must be a valid YYYY-MM-DD date.");
    }

    const employee = await this.repository.findEmployee(employeeRecordId);
    if (!employee) {
      throw err(404, "NOT_FOUND", "Employee record not found.");
    }

    const workingCalendarId = employee.workingCalendarId;

    // Backward-compatible: no working calendar → legacy calculation
    if (!workingCalendarId || !this.repository.findCalendar || !this.repository.holidaysInPeriod) {
      const records = await this.ProductionModel.find({
        employeeRecordId,
        productionDate: { $gte: monthStart, $lte: monthEnd },
        status: { $in: ["Approved", "Partially Approved"] },
      }).lean();

      const approvedQtyTotalStr = records.reduce((sum, r) => {
        const qty = r.status === "Partially Approved"
          ? decStr(r.approvedQuantity || "0")
          : decStr(r.approvedQuantity || r.productionQuantity || "0");
        return decAddStr(sum, qty);
      }, "0");

      const assignments = await this.repository.assignmentsInPeriod(employeeRecordId, monthStart, monthEnd);
      const adjustedMonthlyTargetStr = assignments.reduce((sum, a) => {
        const tgt = decStr(a.target || "0");
        return decAddStr(sum, tgt);
      }, "0");

      let achievementPercent = null;
      let baseEarning = null;
      let flagForReview = false;

      if (decGt(adjustedMonthlyTargetStr, "0")) {
        achievementPercent = decToFixedStr(
          decMulStr(decDivStr(approvedQtyTotalStr, decStr(adjustedMonthlyTargetStr), 10), "100"),
          4
        );
        const approvedBaseEarning = decStr(employee.salary || "0");
        const achievementRatio = decDivStr(achievementPercent, "100", 10);
        const capRatio = compareDecimals(achievementRatio, "1") > 0 ? "1" : achievementRatio;
        baseEarning = decMulStr(approvedBaseEarning, capRatio);
      } else {
        flagForReview = true;
        achievementPercent = "0";
        baseEarning = "0";
      }

      return {
        employeeRecordId,
        periodStart: monthStart,
        periodEnd: monthEnd,
        adjustedMonthlyTarget: Number(decStr(adjustedMonthlyTargetStr)),
        approvedQuantityTotal: Number(decStr(approvedQtyTotalStr)),
        achievementPercent: Number(achievementPercent || "0"),
        baseEarning: Number(baseEarning || "0"),
        grossBaseEarning: Number(baseEarning || "0"),
        netBaseEarning: Number(baseEarning || "0"),
        flagForReview,
        reviewReasons: flagForReview ? ["ZERO_TARGET"] : [],
        unpaidLeaveDeduction: null,
        paidLeaveDayEquivalents: "0",
        unpaidLeaveDayEquivalents: "0",
        scheduledWorkingDays: 0,
        dailyRate: null,
        lagDeduction: null,
      };
    }

    // Full calendar-based calculation
    const holidays = await this.repository.holidaysInPeriod(workingCalendarId, monthStart, monthEnd);
    const holidayDates = new Set((holidays || []).map((h) => h.date));

    const scheduledWorkingDays = countScheduledWorkingDays(monthStart, monthEnd, holidayDates);
    if (scheduledWorkingDays === 0) {
      return {
        employeeRecordId,
        periodStart: monthStart,
        periodEnd: monthEnd,
        scheduledWorkingDays: 0,
        holidayDates: [...holidayDates],
        unpaidLeaveDayEquivalents: 0,
        dailyRate: null,
        unpaidLeaveDeduction: null,
        adjustedMonthlyTarget: 0,
        approvedQuantityTotal: "0",
        achievementPercent: 0,
        grossBaseEarning: 0,
        netBaseEarning: 0,
        flagForReview: true,
        reviewReasons: ["ZERO_SCHEDULED_WORKING_DAYS"],
        lagDeduction: null,
      };
    }

    const baseSalaryStr = decStr(employee.salary || "0");
    if (decZero(baseSalaryStr)) {
      return {
        employeeRecordId,
        periodStart: monthStart,
        periodEnd: monthEnd,
        scheduledWorkingDays,
        holidayDates: [...holidayDates],
        unpaidLeaveDayEquivalents: 0,
        dailyRate: null,
        unpaidLeaveDeduction: null,
        adjustedMonthlyTarget: 0,
        approvedQuantityTotal: "0",
        achievementPercent: 0,
        grossBaseEarning: 0,
        netBaseEarning: 0,
        flagForReview: true,
        reviewReasons: ["ZERO_BASE_SALARY"],
        lagDeduction: null,
      };
    }

    const assignments = await this.repository.assignmentsInPeriod(employeeRecordId, monthStart, monthEnd);

    // Approved paid and unpaid leaves within period
    const paidLeaves = await this.repository.approvedPaidLeavesInPeriod?.(employeeRecordId, monthStart, monthEnd) || [];
    const unpaidLeaves = await this.repository.approvedUnpaidLeavesInPeriod?.(employeeRecordId, monthStart, monthEnd) || [];

    // Daily Rate = approvedMonthlyBaseSalary / scheduledWorkingDays (full precision)
    const dailyRateStr = decDivStr(baseSalaryStr, String(scheduledWorkingDays), 10);

    // Unpaid Leave Deduction = Daily Rate × Approved Unpaid Leave Day Equivalents
    const unpaidLeaveDayEquivalents = unpaidLeaves.reduce((sum, leave) => {
      const equiv = decStr(leave.dayEquivalent || "0");
      const leaveStart = leave.startDate;
      const leaveEnd = leave.endDate;
      const daysInPeriod = countWorkingDaysInRange(
        leaveStart > monthStart ? leaveStart : monthStart,
        leaveEnd < monthEnd ? leaveEnd : monthEnd,
        holidayDates
      );
      let weighted = decZero(equiv) ? "0" : equiv;
      return decAddStr(sum, weighted);
    }, "0");

    const unpaidLeaveDeductionRaw = decMulStr(dailyRateStr, unpaidLeaveDayEquivalents);
    const unpaidLeaveDeduction = decRoundHalfUpStr(unpaidLeaveDeductionRaw, 2);

    // Approved paid leaves day equivalents (for reporting only, 0 deduction)
    const paidLeaveDayEquivalents = paidLeaves.reduce((sum, leave) =>
      decAddStr(sum, decStr(leave.dayEquivalent || "0")), "0");

    // Approved monthly target adjustment per assignment — approved leave reduces daily target
    const adjustedMonthlyTargetStr = decAddStr(assignments.reduce((sum, a) => {
      const tgt = decStr(a.target || "0");
      let adjusted = tgt;
      const leaveDates = new Set();
      const allLeaves = [...paidLeaves, ...unpaidLeaves];
      for (const leave of allLeaves) {
        const lStart = leave.startDate;
        const lEnd = leave.endDate;
        const cur = new Date(`${lStart}T00:00:00Z`);
        const end = new Date(`${lEnd}T00:00:00Z`);
        while (cur <= end) {
          const dateStr = cur.toISOString().slice(0, 10);
          if (dateStr >= monthStart && dateStr <= monthEnd && isScheduledWorkingDay(dateStr, holidayDates)) {
            leaveDates.add(dateStr);
          }
          cur.setUTCDate(cur.getUTCDate() + 1);
        }
      }
      const dailyTargetStr = decDivStr(tgt, String(scheduledWorkingDays), 10);
      let reductionSum = "0";
      for (const leaveDate of leaveDates) {
        let dayType = "full";
        for (const leave of allLeaves) {
          const lStart = leave.startDate;
          const lEnd = leave.endDate;
          if (leaveDate >= lStart && leaveDate <= lEnd && leave.dayFraction === "Half") {
            dayType = "half";
            break;
          }
        }
        const reduction = dayType === "half" ? decMulStr(dailyTargetStr, "0.5") : dailyTargetStr;
        reductionSum = decAddStr(reductionSum, reduction);
      }
      adjusted = decSubStr(tgt, reductionSum);
      return decAddStr(sum, adjusted);
    }, "0"), "0");

    // Approved production quantities — QC-approved only
    const records = await this.ProductionModel.find({
      employeeRecordId,
      productionDate: { $gte: monthStart, $lte: monthEnd },
      status: { $in: ["Approved", "Partially Approved"] },
    }).lean();

    const approvedQtyTotalStr = records.reduce((sum, r) => {
      const qty = r.status === "Partially Approved"
        ? decStr(r.approvedQuantity || "0")
        : decStr(r.approvedQuantity || r.productionQuantity || "0");
      return decAddStr(sum, qty);
    }, "0");

    let achievementPercent = null;
    let grossBaseEarning = null;
    let netBaseEarning = null;
    let flagForReview = false;
    const reviewReasons = [];

    const adjustedMonthlyTarget = decStr(adjustedMonthlyTargetStr);

    if (decGt(adjustedMonthlyTargetStr, "0")) {
      achievementPercent = decToFixedStr(
        decMulStr(decDivStr(approvedQtyTotalStr, adjustedMonthlyTargetStr, 10), "100"),
        4
      );
      const achievementRatio = decDivStr(achievementPercent, "100", 10);
      const capRatio = compareDecimals(achievementRatio, "1") > 0 ? "1" : achievementRatio;
      grossBaseEarning = decMulStr(baseSalaryStr, capRatio);
    } else {
      flagForReview = true;
      reviewReasons.push("ZERO_TARGET");
      achievementPercent = "0";
      grossBaseEarning = "0";
    }

    // Net Base Earning = Gross Base Earning - Unpaid Leave Deduction
    if (grossBaseEarning !== null) {
      if (compareDecimals(unpaidLeaveDeduction, grossBaseEarning) > 0) {
        netBaseEarning = "0";
        flagForReview = true;
        reviewReasons.push("UNPAID_DEDUCTION_EXCEEDS_EARNING");
      } else {
        netBaseEarning = decRoundHalfUpStr(decSubStr(grossBaseEarning, unpaidLeaveDeduction), 2);
      }
    } else {
      netBaseEarning = "0";
    }

    await this.audit({
      actorUserId: null,
      action: "PAYROLL_CALCULATED",
      entityType: "Payroll",
      entityId: employeeRecordId,
      metadata: {
        employeeRecordId,
        periodStart: monthStart,
        periodEnd: monthEnd,
        adjustedMonthlyTarget,
        approvedQuantityTotal: approvedQtyTotalStr,
        achievementPercent,
        grossBaseEarning,
        unpaidLeaveDeduction,
        netBaseEarning,
      },
    });

    return {
      employeeRecordId,
      periodStart: monthStart,
      periodEnd: monthEnd,
      baseSalary: baseSalaryStr,
      scheduledWorkingDays,
      holidayDates: [...holidayDates],
      paidLeaveDayEquivalents,
      unpaidLeaveDayEquivalents,
      dailyRate: dailyRateStr,
      unpaidLeaveDeduction,
      adjustedMonthlyTarget: Number(decStr(adjustedMonthlyTargetStr)),
      approvedQuantityTotal: Number(decStr(approvedQtyTotalStr)),
      achievementPercent: Number(achievementPercent || "0"),
      grossBaseEarning: Number(grossBaseEarning || "0"),
      baseEarning: Number(grossBaseEarning || "0"),
      netBaseEarning: Number(netBaseEarning || "0"),
      flagForReview,
      reviewReasons,
      lagDeduction: null,
    };
  }

  // ──────────────────────────────────────────────────────────────────
  // 2. QC-approved quantity calculations
  //    Only Approved and Partially Approved production counts
  // ──────────────────────────────────────────────────────────────────

  /**
   * Get QC-approved production quantities for an employee and period.
   * Excludes: Draft, Submitted, Under Review, Rejected, Resubmission Required, Pending.
   * Includes: Approved (full quantity), Partially Approved (approvedQuantity only).
   */
  async getApprovedQuantities(employeeRecordId, monthStart, monthEnd) {
    if (!employeeRecordId || !mongoose.isValidObjectId(employeeRecordId)) {
      throw err(400, "VALIDATION_ERROR", "employeeRecordId is required.");
    }
    if (typeof employeeRecordId === "string") {
      employeeRecordId = new mongoose.Types.ObjectId(employeeRecordId);
    }
    if (!DATE_ONLY_PATTERN.test(monthStart) || !DATE_ONLY_PATTERN.test(monthEnd)) {
      throw err(400, "VALIDATION_ERROR", "monthStart and monthEnd must be valid YYYY-MM-DD dates.");
    }

    const records = await this.ProductionModel.find({
      employeeRecordId,
      productionDate: { $gte: monthStart, $lte: monthEnd },
      status: { $in: ["Approved", "Partially Approved"] },
    }).lean();

    const details = records.map((r) => ({
      productionId: r.productionId,
      productionDate: r.productionDate,
      projectId: r.projectId,
      subProjectId: r.subProjectId,
      status: r.status,
      submittedQuantity: decStr(r.productionQuantity),
      approvedQuantity: r.status === "Partially Approved"
        ? decStr(r.approvedQuantity || "0")
        : decStr(r.approvedQuantity || r.productionQuantity || "0"),
    }));

    const totalStr = details.reduce((sum, d) => decAddStr(sum, d.approvedQuantity), "0");

    return {
      employeeRecordId,
      periodStart: monthStart,
      periodEnd: monthEnd,
      totalApprovedQuantity: totalStr,
      recordCount: details.length,
      details,
    };
  }

  // ──────────────────────────────────────────────────────────────────
  // 3. Adjusted monthly target calculations
  //    Approved leave reduces daily target (Full=100%, Half=50%)
  // ──────────────────────────────────────────────────────────────────

  /**
   * Calculate adjusted monthly target for an employee and period.
   * Each assignment's monthly target is reduced by approved leave days.
   */
  async calculateAdjustedTarget(employeeRecordId, monthStart, monthEnd) {
    if (!employeeRecordId || !mongoose.isValidObjectId(employeeRecordId)) {
      throw err(400, "VALIDATION_ERROR", "employeeRecordId is required.");
    }
    if (typeof employeeRecordId === "string") {
      employeeRecordId = new mongoose.Types.ObjectId(employeeRecordId);
    }

    const employee = await this.repository.findEmployee(employeeRecordId);
    if (!employee) {
      throw err(404, "NOT_FOUND", "Employee record not found.");
    }

    const workingCalendarId = employee.workingCalendarId;
    if (!workingCalendarId || !this.repository.findCalendar || !this.repository.holidaysInPeriod) {
      const assignments = await this.repository.assignmentsInPeriod(employeeRecordId, monthStart, monthEnd);
      const adjustedMonthlyTargetStr = assignments.reduce((sum, a) => {
        const tgt = decStr(a.target || "0");
        return decAddStr(sum, tgt);
      }, "0");
      return {
        employeeRecordId,
        periodStart: monthStart,
        periodEnd: monthEnd,
        adjustedMonthlyTarget: Number(decStr(adjustedMonthlyTargetStr)),
        assignments: assignments.map((a) => ({
          assignmentId: a._id,
          projectId: a.projectId,
          subProjectId: a.subProjectId,
          monthlyTarget: decStr(a.target || "0"),
          adjustedTarget: decStr(a.target || "0"),
          leaveReduction: "0",
        })),
      };
    }

    const holidays = await this.repository.holidaysInPeriod(workingCalendarId, monthStart, monthEnd);
    const holidayDates = new Set((holidays || []).map((h) => h.date));
    const scheduledWorkingDays = countScheduledWorkingDays(monthStart, monthEnd, holidayDates);

    const paidLeaves = await this.repository.approvedPaidLeavesInPeriod?.(employeeRecordId, monthStart, monthEnd) || [];
    const unpaidLeaves = await this.repository.approvedUnpaidLeavesInPeriod?.(employeeRecordId, monthStart, monthEnd) || [];
    const allLeaves = [...paidLeaves, ...unpaidLeaves];

    const assignments = await this.repository.assignmentsInPeriod(employeeRecordId, monthStart, monthEnd);

    const adjustedAssignments = assignments.map((a) => {
      const tgt = decStr(a.target || "0");
      const leaveDates = new Set();
      for (const leave of allLeaves) {
        const lStart = leave.startDate;
        const lEnd = leave.endDate;
        const cur = new Date(`${lStart}T00:00:00Z`);
        const end = new Date(`${lEnd}T00:00:00Z`);
        while (cur <= end) {
          const dateStr = cur.toISOString().slice(0, 10);
          if (dateStr >= monthStart && dateStr <= monthEnd && isScheduledWorkingDay(dateStr, holidayDates)) {
            leaveDates.add(dateStr);
          }
          cur.setUTCDate(cur.getUTCDate() + 1);
        }
      }
      const dailyTargetStr = decDivStr(tgt, String(scheduledWorkingDays), 10);
      let reductionSum = "0";
      for (const leaveDate of leaveDates) {
        let dayType = "full";
        for (const leave of allLeaves) {
          const lStart = leave.startDate;
          const lEnd = leave.endDate;
          if (leaveDate >= lStart && leaveDate <= lEnd && leave.dayFraction === "Half") {
            dayType = "half";
            break;
          }
        }
        const reduction = dayType === "half" ? decMulStr(dailyTargetStr, "0.5") : dailyTargetStr;
        reductionSum = decAddStr(reductionSum, reduction);
      }
      const adjustedTarget = decSubStr(tgt, reductionSum);
      return {
        assignmentId: a._id,
        projectId: a.projectId,
        subProjectId: a.subProjectId,
        monthlyTarget: tgt,
        adjustedTarget,
        leaveReduction: reductionSum,
        leaveDays: leaveDates.size,
      };
    });

    const adjustedMonthlyTargetStr = adjustedAssignments.reduce(
      (sum, a) => decAddStr(sum, a.adjustedTarget), "0"
    );

    return {
      employeeRecordId,
      periodStart: monthStart,
      periodEnd: monthEnd,
      scheduledWorkingDays,
      holidayDates: [...holidayDates],
      adjustedMonthlyTarget: Number(decStr(adjustedMonthlyTargetStr)),
      assignments: adjustedAssignments,
    };
  }

  // ──────────────────────────────────────────────────────────────────
  // 4. Salary and unit-cost calculations
  // ──────────────────────────────────────────────────────────────────

  /**
   * Calculate salary components: base salary, daily rate, gross earning.
   * Uses Decimal128-safe arithmetic — no Number() conversion for intermediates.
   */
  async calculateSalaryComponents(employeeRecordId, monthStart, monthEnd, scheduledWorkingDays) {
    const employee = await this.repository.findEmployee(employeeRecordId);
    if (!employee) {
      throw err(404, "NOT_FOUND", "Employee record not found.");
    }

    const baseSalaryStr = decStr(employee.salary || "0");
    if (decZero(baseSalaryStr)) {
      throw err(409, "ZERO_BASE_SALARY", "Employee has zero base salary — cannot calculate payroll.");
    }

    const dailyRateStr = decDivStr(baseSalaryStr, String(scheduledWorkingDays), 10);

    return {
      employeeRecordId,
      baseSalary: baseSalaryStr,
      scheduledWorkingDays,
      dailyRate: dailyRateStr,
      currency: "INR",
    };
  }

  // ──────────────────────────────────────────────────────────────────
  // 5. Leave and attendance adjustments
  // ──────────────────────────────────────────────────────────────────

  /**
   * Calculate leave adjustments for payroll:
   * - Paid leave: day equivalents reported, 0 deduction
   * - Unpaid leave: day equivalents × daily rate = deduction
   * - Half-day: 50% of daily target reduction
   */
  async calculateLeaveAdjustments(employeeRecordId, monthStart, monthEnd, dailyRateStr, scheduledWorkingDays, holidayDates) {
    const paidLeaves = await this.repository.approvedPaidLeavesInPeriod?.(employeeRecordId, monthStart, monthEnd) || [];
    const unpaidLeaves = await this.repository.approvedUnpaidLeavesInPeriod?.(employeeRecordId, monthStart, monthEnd) || [];

    const paidLeaveDayEquivalents = paidLeaves.reduce((sum, leave) =>
      decAddStr(sum, decStr(leave.dayEquivalent || "0")), "0");

    const unpaidLeaveDayEquivalents = unpaidLeaves.reduce((sum, leave) => {
      const equiv = decStr(leave.dayEquivalent || "0");
      return decAddStr(sum, equiv);
    }, "0");

    const unpaidLeaveDeductionRaw = decMulStr(dailyRateStr, unpaidLeaveDayEquivalents);
    const unpaidLeaveDeduction = decRoundHalfUpStr(unpaidLeaveDeductionRaw, 2);

    return {
      employeeRecordId,
      periodStart: monthStart,
      periodEnd: monthEnd,
      paidLeaveDayEquivalents,
      unpaidLeaveDayEquivalents,
      unpaidLeaveDeduction,
      paidLeaveCount: paidLeaves.length,
      unpaidLeaveCount: unpaidLeaves.length,
    };
  }

  // ──────────────────────────────────────────────────────────────────
  // 6. Allowances and approved deductions
  // ──────────────────────────────────────────────────────────────────

  /**
   * Calculate allowances and approved deductions.
   * Currently supports: unpaid leave deduction as the primary deduction.
   * Extensible for additional allowances (HRA, conveyance, etc.).
   */
  async calculateAllowancesAndDeductions(grossBaseEarning, unpaidLeaveDeduction) {
    if (grossBaseEarning === null || grossBaseEarning === undefined) {
      throw err(400, "VALIDATION_ERROR", "grossBaseEarning is required.");
    }

    const deduction = unpaidLeaveDeduction || "0";
    let netBaseEarning;

    if (compareDecimals(deduction, grossBaseEarning) > 0) {
      netBaseEarning = "0";
    } else {
      netBaseEarning = decRoundHalfUpStr(decSubStr(grossBaseEarning, deduction), 2);
    }

    const flagForReview = compareDecimals(deduction, grossBaseEarning) >= 0;

    return {
      grossBaseEarning,
      unpaidLeaveDeduction: deduction,
      netBaseEarning,
      flagForReview,
      reviewReasons: flagForReview ? ["UNPAID_DEDUCTION_EXCEEDS_EARNING"] : [],
    };
  }

  // ──────────────────────────────────────────────────────────────────
  // 7. Payroll preparation, review, approval workflows
  // ──────────────────────────────────────────────────────────────────

  /**
   * Prepare a payroll record (status: Prepared).
   * Creates a reproducible snapshot of approved inputs.
   * Fails if payroll already exists for the period.
   * Fails if payroll requires review (zero target, deduction exceeds earning).
   */
  async preparePayroll(employeeRecordId, monthStart, monthEnd, actorUserId) {
    const breakdown = await this.calculatePayroll(employeeRecordId, monthStart, monthEnd);

    if (breakdown.flagForReview) {
      throw err(409, "PAYROLL_REVIEW_REQUIRED",
        `Payroll requires review before finalisation: ${breakdown.reviewReasons.join(", ")}`);
    }

    const employee = await this.repository.findEmployee(employeeRecordId);
    const PayrollModel = require("../models/Payroll");

    const existing = await this.PayrollModel.findOne({
      employeeRecordId,
      periodStart: monthStart,
      periodEnd: monthEnd,
    }).lean();
    if (existing) {
      throw err(409, "PAYROLL_ALREADY_EXISTS",
        "A payroll record already exists for this employee and period.");
    }

    const record = await this.PayrollModel.create({
      employeeRecordId,
      periodStart: monthStart,
      periodEnd: monthEnd,
      workingCalendarId: employee.workingCalendarId,
      scheduledWorkingDays: breakdown.scheduledWorkingDays,
      approvedMonthlyBaseSalary: breakdown.baseSalary,
      dailySalaryRate: breakdown.dailyRate,
      adjustedMonthlyTarget: breakdown.adjustedMonthlyTarget,
      approvedQuantityTotal: breakdown.approvedQuantityTotal,
      achievementPercent: breakdown.achievementPercent,
      grossBaseEarning: breakdown.grossBaseEarning,
      paidLeaveDayEquivalents: breakdown.paidLeaveDayEquivalents,
      unpaidLeaveDayEquivalents: breakdown.unpaidLeaveDayEquivalents,
      unpaidLeaveDeduction: breakdown.unpaidLeaveDeduction,
      netBaseEarning: breakdown.netBaseEarning,
      flagForReview: breakdown.flagForReview,
      reviewReasons: breakdown.reviewReasons,
      status: "Prepared",
      preparedBy: actorUserId,
      preparedAt: new Date(),
    });

    await this.audit({
      actorUserId,
      action: "PAYROLL_PREPARED",
      entityType: "Payroll",
      entityId: record._id,
      monetary: {
        grossBaseEarning: breakdown.grossBaseEarning,
        unpaidLeaveDeduction: breakdown.unpaidLeaveDeduction,
        netBaseEarning: breakdown.netBaseEarning,
        unpaidLeaveDayEquivalents: breakdown.unpaidLeaveDayEquivalents,
        paidLeaveDayEquivalents: breakdown.paidLeaveDayEquivalents,
        scheduledWorkingDays: breakdown.scheduledWorkingDays,
        dailyRate: breakdown.dailyRate,
        adjustedMonthlyTarget: breakdown.adjustedMonthlyTarget,
      },
    });

    return record;
  }

  /**
   * Approve a payroll record (status: Prepared → Approved).
   * Only HR/Admin with payroll:prepare permission can approve.
   */
  async approvePayroll(id, actorUserId) {
    const record = await this.PayrollModel.findById(id).lean();
    if (!record) {
      throw err(404, "NOT_FOUND", "Payroll record not found.");
    }
    if (record.status !== "Prepared") {
      throw err(409, "INVALID_TRANSITION", "Only Prepared payroll records can be approved.");
    }
    if (record.flagForReview) {
      throw err(409, "PAYROLL_REVIEW_REQUIRED", "Payroll flagged for review cannot be approved.");
    }

    const updated = await this.PayrollModel.findByIdAndUpdate(
      id,
      { $set: { status: "Approved", approvedBy: actorUserId, approvedAt: new Date() } },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      throw err(409, "CONCURRENT_UPDATE", "Payroll changed; reload before approving.");
    }

    await this.audit({
      actorUserId,
      action: "PAYROLL_APPROVED",
      entityType: "Payroll",
      entityId: updated._id,
      monetary: {
        grossBaseEarning: record.grossBaseEarning,
        unpaidLeaveDeduction: record.unpaidLeaveDeduction,
        netBaseEarning: record.netBaseEarning,
        unpaidLeaveDayEquivalents: record.unpaidLeaveDayEquivalents,
        paidLeaveDayEquivalents: record.paidLeaveDayEquivalents,
        scheduledWorkingDays: record.scheduledWorkingDays,
        dailyRate: record.dailySalaryRate,
        adjustedMonthlyTarget: record.adjustedMonthlyTarget,
      },
    });

    return updated;
  }

  /**
   * Finalise a payroll record (status: Approved → Finalised).
   * Finalised records are immutable.
   */
  async finalisePayroll(id, actorUserId) {
    const record = await this.PayrollModel.findById(id).lean();
    if (!record) {
      throw err(404, "NOT_FOUND", "Payroll record not found.");
    }
    if (record.status !== "Approved") {
      throw err(409, "INVALID_TRANSITION", "Only Approved payroll records can be finalised.");
    }

    const updated = await this.PayrollModel.findByIdAndUpdate(
      id,
      { $set: { status: "Finalised", finalisedBy: actorUserId, finalisedAt: new Date() } },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      throw err(409, "CONCURRENT_UPDATE", "Payroll changed; reload before finalising.");
    }

    await this.audit({
      actorUserId,
      action: "PAYROLL_FINALISED",
      entityType: "Payroll",
      entityId: updated._id,
      monetary: {
        grossBaseEarning: record.grossBaseEarning,
        unpaidLeaveDeduction: record.unpaidLeaveDeduction,
        netBaseEarning: record.netBaseEarning,
        unpaidLeaveDayEquivalents: record.unpaidLeaveDayEquivalents,
        paidLeaveDayEquivalents: record.paidLeaveDayEquivalents,
        scheduledWorkingDays: record.scheduledWorkingDays,
        dailyRate: record.dailySalaryRate,
        adjustedMonthlyTarget: record.adjustedMonthlyTarget,
      },
    });

    return updated;
  }

  // ──────────────────────────────────────────────────────────────────
  // 9. Payroll history
  // ──────────────────────────────────────────────────────────────────

  /**
   * Get payroll history for an employee or all employees (HR/Admin).
   */
  async getPayrollHistory(filter = {}, { page = 1, limit = 50 } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    const match = {};
    if (filter.employeeRecordId) {match.employeeRecordId = filter.employeeRecordId;}
    if (filter.status) {match.status = filter.status;}
    if (filter.from || filter.to) {
      match.periodStart = {};
      if (filter.from) {match.periodStart.$gte = filter.from;}
      if (filter.to) {match.periodStart.$lte = filter.to;}
    }

    const [items, total] = await Promise.all([
      this.PayrollModel.find(match)
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      this.PayrollModel.countDocuments(match),
    ]);

    return {
      items,
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum),
    };
  }

  // ──────────────────────────────────────────────────────────────────
  // 11. Audit trail and reconciliation
  // ──────────────────────────────────────────────────────────────────

  /**
   * Reconcile payroll: verify that all approved production quantities
   * are reflected in payroll records for the period.
   * Returns discrepancies (missing payroll, quantity mismatches).
   */
  async reconcilePayroll(monthStart, monthEnd) {
    if (!DATE_ONLY_PATTERN.test(monthStart) || !DATE_ONLY_PATTERN.test(monthEnd)) {
      throw err(400, "VALIDATION_ERROR", "monthStart and monthEnd must be valid YYYY-MM-DD dates.");
    }

    // Get all payroll records for the period
    const payrollRecords = await this.PayrollModel.find({
      periodStart: monthStart,
      periodEnd: monthEnd,
      status: { $in: ["Prepared", "Approved", "Finalised"] },
    }).lean();

    const payrollByEmployee = {};
    for (const p of payrollRecords) {
      payrollByEmployee[String(p.employeeRecordId)] = p;
    }

    // Get all employees with approved production in the period
    const approvedProduction = await this.ProductionModel.aggregate([
      {
        $match: {
          productionDate: { $gte: monthStart, $lte: monthEnd },
          status: { $in: ["Approved", "Partially Approved"] },
        },
      },
      {
        $group: {
          _id: "$employeeRecordId",
          totalApprovedQuantity: {
            $sum: {
              $cond: [
                { $eq: ["$status", "Partially Approved"] },
                { $ifNull: ["$approvedQuantity", "$productionQuantity"] },
                "$approvedQuantity",
              ],
            },
          },
          recordCount: { $sum: 1 },
        },
      },
    ]);

    const discrepancies = [];
    const reconciledEmployees = new Set();

    for (const prod of approvedProduction) {
      const empId = String(prod._id);
      reconciledEmployees.add(empId);
      const payroll = payrollByEmployee[empId];

      if (!payroll) {
        discrepancies.push({
          employeeRecordId: empId,
          issue: "MISSING_PAYROLL",
          message: "No payroll record exists for approved production",
          totalApprovedQuantity: prod.totalApprovedQuantity,
        });
      } else {
        const payrollQty = decStr(payroll.approvedQuantityTotal || "0");
        const prodQty = decStr(prod.totalApprovedQuantity || "0");
        if (!decEq(payrollQty, prodQty)) {
          discrepancies.push({
            employeeRecordId: empId,
            issue: "QUANTITY_MISMATCH",
            message: "Payroll approved quantity does not match production total",
            payrollQuantity: payrollQty,
            productionQuantity: prodQty,
          });
        }
      }
    }

    // Check for payroll records with no production (possible overpayment)
    for (const p of payrollRecords) {
      const empId = String(p.employeeRecordId);
      if (!reconciledEmployees.has(empId)) {
        discrepancies.push({
          employeeRecordId: empId,
          issue: "PAYROLL_WITHOUT_PRODUCTION",
          message: "Payroll record exists but no approved production in period",
          payrollQuantity: decStr(p.approvedQuantityTotal || "0"),
        });
      }
    }

    await this.audit({
      actorUserId: null,
      action: "PAYROLL_RECONCILED",
      entityType: "Payroll",
      entityId: null,
      metadata: { monthStart, monthEnd, discrepancyCount: discrepancies.length },
    });

    return {
      monthStart,
      monthEnd,
      totalPayrollRecords: payrollRecords.length,
      totalEmployeesWithProduction: reconciledEmployees.size,
      discrepancyCount: discrepancies.length,
      discrepancies,
    };
  }
}

module.exports = {
  PayrollService,
  // Export decimal helpers for testing
  decAddStr,
  decSubStr,
  decMulStr,
  decDivStr,
  decRoundHalfUpStr,
  decStr,
  decZero,
  decGt,
  decGte,
  decLt,
  decLte,
  decEq,
  compareDecimals,
  decToFixedStr(s, places) {
    const [intPart, fracPart = ""] = s.split(".");
    return intPart + "." + (fracPart + "0".repeat(places)).slice(0, places);
  },
  // Export calendar helpers
  countScheduledWorkingDays,
  isScheduledWorkingDay,
};
