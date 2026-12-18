const mongoose = require("mongoose");
const { isValidDateOnly } = require("./Employee");

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL_INPUT = /^(?:0|[1-9]\d*)(?:.\d+)?$/;

function toDecimal128(value) {
  if (value instanceof mongoose.Types.Decimal128) {
    const text = value.toString();
    if (!DECIMAL_INPUT.test(text)) {throw new Error("target must be a finite nonnegative decimal");}
    return value;
  }
  if (typeof value !== "string" || !DECIMAL_INPUT.test(value)) {
    throw new Error("target must be a nonnegative base-10 decimal string");
  }
  return mongoose.Types.Decimal128.fromString(value);
}

const payrollSchema = new mongoose.Schema(
  {
    employeeRecordId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    periodStart: {
      type: String,
      required: true,
      validate: [
        (value) => typeof value === "string" && DATE_ONLY_PATTERN.test(value),
        "periodStart must be a valid YYYY-MM-DD date",
      ],
    },
    periodEnd: {
      type: String,
      required: true,
      validate: [
        (value) => typeof value === "string" && DATE_ONLY_PATTERN.test(value),
        "periodEnd must be a valid YYYY-MM-DD date",
      ],
    },
    workingCalendarId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WorkingCalendar",
    },
    scheduledWorkingDays: {
      type: Number,
      min: 0,
    },
    approvedMonthlyBaseSalary: {
      type: mongoose.Schema.Types.Decimal128,
      set: toDecimal128,
    },
    dailySalaryRate: {
      type: mongoose.Schema.Types.Decimal128,
      set: toDecimal128,
    },
    adjustedMonthlyTarget: {
      type: mongoose.Schema.Types.Decimal128,
      set: toDecimal128,
    },
    approvedQuantityTotal: {
      type: mongoose.Schema.Types.Decimal128,
      set: toDecimal128,
    },
    achievementPercent: {
      type: mongoose.Schema.Types.Decimal128,
      set: toDecimal128,
    },
    grossBaseEarning: {
      type: mongoose.Schema.Types.Decimal128,
      set: toDecimal128,
    },
    paidLeaveDayEquivalents: {
      type: mongoose.Schema.Types.Decimal128,
      set: toDecimal128,
      default: mongoose.Types.Decimal128.fromString("0"),
    },
    unpaidLeaveDayEquivalents: {
      type: mongoose.Schema.Types.Decimal128,
      set: toDecimal128,
      default: mongoose.Types.Decimal128.fromString("0"),
    },
    unpaidLeaveDeduction: {
      type: mongoose.Schema.Types.Decimal128,
      set: toDecimal128,
      default: mongoose.Types.Decimal128.fromString("0"),
    },
    netBaseEarning: {
      type: mongoose.Schema.Types.Decimal128,
      set: toDecimal128,
    },
    flagForReview: {
      type: Boolean,
      default: false,
    },
    reviewReasons: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      required: true,
      enum: ["Draft", "Prepared", "Approved", "Finalised"],
      default: "Draft",
    },
    preparedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    approvedAt: {
      type: Date,
    },
    auditLogId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuditLog",
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: "payroll",
    autoIndex: false,
    autoCreate: false,
  },
);

payrollSchema.index(
  { employeeRecordId: 1, periodStart: 1, periodEnd: 1 },
  { unique: true, name: "employee_record_payroll_period_unique" },
);

payrollSchema.path("periodEnd").validate(function endAfterStart(value) {
  return !value || !this.periodStart || value >= this.periodStart;
}, "periodEnd cannot precede periodStart");

payrollSchema.path("unpaidLeaveDayEquivalents").validate(function validateUnpaidLeave(value) {
  if (value == null) {return true;}
  const val = value instanceof mongoose.Types.Decimal128 ? value.toString() : String(value);
  return val >= "0";
}, "unpaidLeaveDayEquivalents cannot be negative");

payrollSchema.path("unpaidLeaveDeduction").validate(function validateUnpaidLeaveDeduction(value) {
  if (value == null) {return true;}
  const val = value instanceof mongoose.Types.Decimal128 ? value.toString() : String(value);
  return val >= "0";
}, "unpaidLeaveDeduction cannot be negative");

payrollSchema.path("paidLeaveDayEquivalents").validate(function validatePaidLeave(value) {
  if (value == null) {return true;}
  const val = value instanceof mongoose.Types.Decimal128 ? value.toString() : String(value);
  return val >= "0";
}, "paidLeaveDayEquivalents cannot be negative");

module.exports = mongoose.models.Payroll || mongoose.model("Payroll", payrollSchema);

// ── Immutability enforcement: Approved and Finalised payroll records cannot be modified ──
// Application-layer + model-layer defense in depth.
payrollSchema.pre("save", function (next) {
  if (this.isNew) {return next();}
  if (this.isModified("status") && ["Approved", "Finalised"].includes(this.get("status"))) {
    // Allow the Approved/Finalised transition itself, but lock everything after.
    return next();
  }
  const currentStatus = this.get("status");
  if (currentStatus === "Approved" || currentStatus === "Finalised") {
    return next(new Error("PAYROLL_IMMUTABLE: Approved or Finalised payroll records cannot be modified."));
  }
  next();
});

payrollSchema.pre("findOneAndUpdate", function (next) {
  const update = this.getUpdate();
  const setOps = update && (update.$set || update);
  if (setOps && ["Approved", "Finalised"].includes(setOps.status)) {return next();} // allow Approve/Finalise transition
  next();
});
