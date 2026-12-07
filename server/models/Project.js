const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema(
  {
    projectCode: { type: String, required: true, trim: true },
    projectName: { type: String, required: true, trim: true },
    clientName: { type: String, required: true, trim: true },
    // Legacy reference is read-only; do not copy, dual-write, or reconcile values here.
    projectManager: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", immutable: true },
    // Canonical manager reference for future writes.
    projectManagerId: { type: mongoose.Schema.Types.ObjectId, ref: "Employee" },
    targetType: {
      type: String,
      enum: ["Pages", "Questions", "Minutes", "Hours", "Words", "Images"],
      default: "Pages",
    },
    // Legacy/admin metadata only; not a universal employee target.
    defaultDailyTarget: { type: Number, default: 0 },
    qcRequired: { type: Boolean, default: true },
    status: { type: String, enum: ["Active", "Completed", "On Hold"], default: "Active" },
    startDate: Date,
    endDate: Date,
    description: String,
  },
  {
    timestamps: true,
    strict: true,
    collection: "projects",
    autoIndex: false,
    autoCreate: false,
  }
);

projectSchema.index({ projectCode: 1 }, { unique: true, name: "projectCode_1" });

module.exports = mongoose.models.Project || mongoose.model("Project", projectSchema);
