const mongoose = require("mongoose");
const { isValidDateOnly } = require("./Employee");

const DECIMAL_INPUT = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;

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

const employeeAssignmentSchema = new mongoose.Schema(
  {
    // Human-readable business identifier, separate from MongoDB _id.
    assignmentId: { type: String, trim: true, immutable: true },
    employeeRecordId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    subProjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SubProject",
      required: true,
    },
    workingCalendarId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WorkingCalendar",
      required: true,
    },
    effectiveStartDate: {
      type: String,
      required: true,
      validate: [isValidDateOnly, "effectiveStartDate must be YYYY-MM-DD"],
    },
    effectiveEndDate: {
      type: String,
      validate: [isValidDateOnly, "effectiveEndDate must be YYYY-MM-DD"],
    },
    target: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      set: toDecimal128,
      immutable: true,
      validate: {
        validator(value) {
          return value instanceof mongoose.Types.Decimal128 && DECIMAL_INPUT.test(value.toString());
        },
        message: "target must be a finite nonnegative Decimal128 value",
      },
    },
    unitCode: { type: String, required: true, trim: true },
    status: { type: String, required: true, enum: ["Scheduled", "Active", "Paused", "Completed", "Cancelled", "Inactive"] },
    assignedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    endedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    endReason: { type: String, trim: true, maxlength: 500 },
    supersedesAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "EmployeeAssignment" },
  },
  {
    timestamps: true,
    strict: true,
    collection: "employeeassignments",
    autoIndex: false,
    autoCreate: false,
    toJSON: {
      transform(_doc, ret) {
        if (ret.target != null && typeof ret.target.toString === "function") {
          ret.target = ret.target.toString();
        }
        return ret;
      },
    },
  }
);

employeeAssignmentSchema.path("effectiveEndDate").validate(function endAfterStart(value) {
  return !value || !this.effectiveStartDate || value >= this.effectiveStartDate;
}, "effectiveEndDate cannot precede effectiveStartDate");

employeeAssignmentSchema.index(
  { employeeRecordId: 1, effectiveStartDate: 1, effectiveEndDate: 1 },
  { name: "employeeRecordId_1_effectiveDates" }
);
employeeAssignmentSchema.index({ assignmentId: 1 }, { unique: true, name: "assignmentId_1", partialFilterExpression: { assignmentId: { $type: "string" } } });
employeeAssignmentSchema.index({ projectId: 1, subProjectId: 1, status: 1, effectiveStartDate: 1 }, { name: "projectId_1_subProjectId_1_status_1_start_1" });
employeeAssignmentSchema.index({ employeeRecordId: 1, subProjectId: 1, effectiveStartDate: 1, effectiveEndDate: 1, status: 1 }, { name: "employee_subproject_period_status" });
employeeAssignmentSchema.index(
  { projectId: 1, subProjectId: 1, effectiveStartDate: 1 },
  { name: "projectId_1_subProjectId_1_effectiveStartDate_1" }
);

module.exports = mongoose.models.EmployeeAssignment ||
  mongoose.model("EmployeeAssignment", employeeAssignmentSchema);
module.exports.toDecimal128 = toDecimal128;
module.exports.DECIMAL_INPUT = DECIMAL_INPUT;
