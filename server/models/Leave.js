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

const leaveSchema = new mongoose.Schema(
  {
    employeeRecordId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      index: true,
    },
    leaveType: {
      type: String,
      required: true,
      enum: ["Paid", "Unpaid", "Sick", "Casual", "Maternity", "Paternity"],
    },
    isPaid: {
      type: Boolean,
      required: true,
    },
    startDate: {
      type: String,
      required: true,
      validate: [
        (value) => typeof value === "string" && DATE_ONLY_PATTERN.test(value),
        "startDate must be a valid YYYY-MM-DD date",
      ],
    },
    endDate: {
      type: String,
      required: true,
      validate: [
        (value) => typeof value === "string" && DATE_ONLY_PATTERN.test(value),
        "endDate must be a valid YYYY-MM-DD date",
      ],
    },
    dayFraction: {
      type: String,
      required: true,
      enum: ["Full", "Half"],
      default: "Full",
    },
    halfDaySlot: {
      type: String,
      enum: ["First Half", "Second Half"],
      default: null,
    },
    dayEquivalent: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      set: toDecimal128,
      validate: {
        validator(value) {
          return value instanceof mongoose.Types.Decimal128;
        },
        message: "dayEquivalent must be a Decimal128 value",
      },
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    status: {
      type: String,
      required: true,
      enum: ["Pending", "Approved", "Rejected", "Cancelled"],
      default: "Pending",
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    approvedAt: {
      type: Date,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    workingCalendarId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WorkingCalendar",
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: "leave",
    autoIndex: false,
    autoCreate: false,
  },
);

leaveSchema.index(
  { employeeRecordId: 1, startDate: 1, endDate: 1 },
  { name: "employee_record_leave_period" },
);
leaveSchema.index({ status: 1 }, { name: "leave_status" });

leaveSchema.path("endDate").validate(function endAfterStart(value) {
  return !value || !this.startDate || value >= this.startDate;
}, "endDate cannot precede startDate");

leaveSchema.path("halfDaySlot").validate(function halfDaySlotValidation(value) {
  if (this.dayFraction === "Half" && !value) {
    return false;
  }
  if (this.dayFraction === "Full" && value) {
    return false;
  }
  return true;
}, "halfDaySlot is required when dayFraction is Half, and must be null when dayFraction is Full");

module.exports = mongoose.models.Leave || mongoose.model("Leave", leaveSchema);
