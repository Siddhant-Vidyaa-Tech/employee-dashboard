const mongoose = require("mongoose");

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const STORAGE_KEY_PATTERN = /^[A-Za-z0-9_.\-/]+$/;

const payslipSchema = new mongoose.Schema(
  {
    employeeRecordId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    payrollId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payroll",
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
    // Private storage key for the generated PDF (never a public URL)
    storageKey: {
      type: String,
      required: true,
      trim: true,
      validate: [
        (value) => typeof value === "string" && STORAGE_KEY_PATTERN.test(value),
        "storageKey must be a safe storage key path",
      ],
    },
    mimeType: {
      type: String,
      required: true,
      enum: ["application/pdf"],
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
      max: 52428800, // 50 MB cap for payslip PDFs
    },
    // Monetary snapshot for audit (from the source Payroll record)
    netBaseEarning: {
      type: mongoose.Schema.Types.Decimal128,
    },
    grossBaseEarning: {
      type: mongoose.Schema.Types.Decimal128,
    },
    unpaidLeaveDeduction: {
      type: mongoose.Schema.Types.Decimal128,
    },
    generatedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    generatedByRole: {
      type: String,
      enum: ["Admin", "HR", "Employee", "Project Manager", "QC"],
      required: true,
    },
    // Download audit trail
    downloadCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastDownloadedAt: { type: Date },
    lastDownloadedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    status: {
      type: String,
      required: true,
      enum: ["Generated", "Revoked"],
      default: "Generated",
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: "payslips",
    autoIndex: false,
    autoCreate: false,
  },
);

payslipSchema.index({ employeeRecordId: 1, periodStart: 1, periodEnd: 1 }, { unique: true, name: "payslip_employee_period_unique" });
payslipSchema.index({ payrollId: 1 }, { name: "payslip_payrollId_1" });

payslipSchema.path("periodEnd").validate(function endAfterStart(value) {
  return !value || !this.periodStart || value >= this.periodStart;
}, "periodEnd cannot precede periodStart");

module.exports = mongoose.models.Payslip || mongoose.model("Payslip", payslipSchema);
