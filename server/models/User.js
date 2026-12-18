const mongoose = require("mongoose");
const validator = require("validator");

const ROLES = ["Admin", "HR", "Project Manager", "QC", "Employee"];

function normalizeEmail(value) {
  if (typeof value !== "string") {return value;}
  return value.trim().toLowerCase();
}

const userSchema = new mongoose.Schema(
  {
    // Legacy/transitional fields. They remain declared so targeted document
    // updates cannot silently discard them. No new authentication flow writes them.
    // Legacy business identifier only; index status is intentionally unresolved
    // until read-only live metadata review and separately approved migration.
    employeeId: { type: String, trim: true, immutable: true },
    name: { type: String, trim: true },
    email: { type: String, immutable: true },
    password: { type: String, select: false, immutable: true },
    status: {
      type: String,
      enum: [
        "Pending Registration",
        "Pending Verification",
        "Active",
        "On Leave",
        "Suspended",
        "Resigned",
        "Terminated",
      ],
      immutable: true,
    },
    lastLogin: Date,

    emailNormalized: {
      type: String,
      required: true,
      set: normalizeEmail,
      validate: {
        validator: (value) => typeof value === "string" && validator.isEmail(value),
        message: "emailNormalized must be a valid normalized email address",
      },
    },
    passwordHash: { type: String, select: false },
    role: { type: String, enum: ROLES, required: true },
    // Status values and transitions are intentionally not enumerated until approved.
    accountStatus: { type: String },
  },
  {
    timestamps: true,
    strict: true,
    collection: "users",
    autoIndex: false,
    autoCreate: false,
  }
);

// The previous source declared employeeId required+unique. No employeeId index is
// declared here until the actual database index is inspected read-only and reconciled.
userSchema.index({ emailNormalized: 1 }, { unique: true, name: "emailNormalized_1" });

module.exports = mongoose.models.User || mongoose.model("User", userSchema);
module.exports.normalizeEmail = normalizeEmail;
module.exports.ROLES = ROLES;
