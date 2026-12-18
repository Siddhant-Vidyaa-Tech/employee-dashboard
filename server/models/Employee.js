const mongoose = require("mongoose");
const validator = require("validator");

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ACCESS_ROLES = ["Admin", "HR", "Project Manager", "QC", "Employee"];

function isValidDateOnly(value) {
  if (typeof value !== "string" || !DATE_ONLY_PATTERN.test(value)) {return false;}
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function joiningDateOnly(value) {
  if (!(value instanceof Date) || Number.isNaN(value.valueOf())) {return null;}
  // joiningDate is an existing BSON Date (an instant); compare its UTC calendar day
  // with the date-only employmentEndDate without assuming a business timezone.
  return value.toISOString().slice(0, 10);
}

const employeeSchema = new mongoose.Schema(
  {
    // Existing business identifier, not a MongoDB reference. Preserve its meaning.
    employeeId: { type: String, required: true, trim: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },

    // Work email remains distinct from User.emailNormalized and retains email_1.
    email: {
      type: String,
      required: true,
      validate: {
        validator: (value) => typeof value === "string" && validator.isEmail(value),
        message: "Employee.email must be a valid work email",
      },
    },
    phone: String,

    // HR profile fields. Login identity remains in User.emailNormalized; this
    // field is the employee's unique work email required by the existing index.
    fatherName: { type: String, trim: true, maxlength: 120 },
    motherName: { type: String, trim: true, maxlength: 120 },
    dateOfBirth: {
      type: String,
      validate: [isValidDateOnly, "dateOfBirth must be a valid YYYY-MM-DD date"],
    },
    address: {
      line1: { type: String, trim: true, maxlength: 200 },
      line2: { type: String, trim: true, maxlength: 200 },
      city: { type: String, trim: true, maxlength: 100 },
      state: { type: String, trim: true, maxlength: 100 },
      postalCode: { type: String, trim: true, maxlength: 20 },
      country: { type: String, trim: true, maxlength: 100 },
    },
    qualifications: [{ type: String, trim: true, maxlength: 160 }],
    subjectExpertise: [{ type: String, trim: true, maxlength: 120 }],
    profilePhotoStorageKey: { type: String, select: false, maxlength: 500 },
    documents: [{
      category: { type: String, required: true, trim: true, maxlength: 80 },
      storageKey: { type: String, required: true, select: false, maxlength: 500 },
      originalName: { type: String, required: true, trim: true, maxlength: 180 },
      mimeType: { type: String, required: true, enum: ["application/pdf", "image/jpeg", "image/png"] },
      sizeBytes: { type: Number, required: true, min: 1, max: 10485760 },
      uploadedAt: { type: Date, required: true, default: Date.now },
      verificationStatus: { type: String, enum: ["Pending", "Verified", "Rejected"], default: "Pending" },
      verifiedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      verifiedAt: Date,
      rejectionReason: { type: String, trim: true, maxlength: 500 },
      reviewHistory: [{
        verificationStatus: { type: String, required: true, enum: ["Verified", "Rejected"] },
        reviewedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        reviewedAt: { type: Date, required: true },
        reason: { type: String, trim: true, maxlength: 500 },
      }],
    }],
    onboardingHistory: [{
      status: { type: String, enum: ["Draft", "Pending verification", "Approved", "Onboarding", "Active", "Suspended", "Terminated", "Rejected"], required: true },
      actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
      occurredAt: { type: Date, required: true, default: Date.now },
      reason: { type: String, trim: true, maxlength: 500 },
    }],
    onboardingStatus: {
      type: String,
      enum: ["Draft", "Pending verification", "Approved", "Onboarding", "Active", "Suspended", "Terminated", "Rejected"],
      default: "Draft",
    },

    // Legacy fields retained for compatibility; no new workflow should write these.
    password: { type: String, select: false, immutable: true },
    role: {
      type: String,
      enum: ["Admin", "HR", "Project Manager", "QC", "Employee"],
      immutable: true,
    },
    salary: { type: Number, immutable: true },
    status: { type: String, enum: ["Active", "Inactive", "Resigned"], immutable: true },

    // Canonical optional link. The partial unique index applies only to BSON ObjectIds.
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    employmentStatus: String,
    verificationStatus: String,
    joiningDate: Date,
    // Date-only YYYY-MM-DD. Requiredness for formally-ended status awaits approved values.
    employmentEndDate: {
      type: String,
      validate: [isValidDateOnly, "employmentEndDate must be a valid YYYY-MM-DD date"],
    },
    department: String,
    designation: String,
    // Legacy reference is read-only; do not copy, dual-write, or reconcile values here.
    reportingManager: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", immutable: true },
    // Canonical manager reference for future writes.
    reportingManagerId: { type: mongoose.Schema.Types.ObjectId, ref: "Employee" },
    workingCalendarId: { type: mongoose.Schema.Types.ObjectId, ref: "WorkingCalendar" },
    employmentType: {
      type: String,
      enum: ["Permanent", "Contract", "Intern", "Freelancer"],
    },
    // Intended account role used only for the pending invitation. Once linked,
    // User.role is the canonical access-control value.
    invitationRole: { type: String, enum: ACCESS_ROLES, default: "Employee" },
  },
  {
    timestamps: true,
    strict: true,
    collection: "employees",
    autoIndex: false,
    autoCreate: false,
  }
);

employeeSchema.path("employmentEndDate").validate(function validateEmploymentDates(endDate) {
  if (!endDate || !this.joiningDate) {return true;}
  const startDate = joiningDateOnly(this.joiningDate);
  return startDate !== null && endDate >= startDate;
}, "employmentEndDate cannot precede joiningDate");

// Preserve the existing model-level unique constraints. No automatic index creation.
employeeSchema.index({ employeeId: 1 }, { unique: true, name: "employeeId_1" });
employeeSchema.index({ email: 1 }, { unique: true, name: "email_1" });
employeeSchema.index(
  { userId: 1 },
  {
    unique: true,
    name: "userId_objectId_unique",
    partialFilterExpression: { userId: { $type: "objectId" } },
  }
);

module.exports = mongoose.models.Employee || mongoose.model("Employee", employeeSchema);
module.exports.isValidDateOnly = isValidDateOnly;
