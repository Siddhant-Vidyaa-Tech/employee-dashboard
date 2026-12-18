const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema(
  {
    // Human-readable business ID; MongoDB _id remains the internal reference.
    projectId: { type: String, trim: true, immutable: true },
    projectCode: { type: String, required: true, trim: true },
    projectName: { type: String, required: true, trim: true },
    clientName: { type: String, required: true, trim: true },
    projectDescription: { type: String, trim: true, maxlength: 4000 },
    // Canonical ownership is tied to login identities, not Employee records.
    projectManagerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", immutable: true },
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
    status: { type: String, enum: ["Draft", "Active", "On Hold", "Completed", "Cancelled", "Archived"], default: "Draft" },
    startDate: Date,
    expectedCompletionDate: Date,
    actualCompletionDate: Date,
    // Appended with targeted $push operations to retain project lifecycle history.
    history: [{
      action: { type: String, required: true, enum: ["PROJECT_CREATED", "PROJECT_UPDATED", "MANAGER_ASSIGNED", "STATUS_CHANGED", "PROJECT_ARCHIVED", "SUBPROJECT_CREATED", "SUBPROJECT_UPDATED", "SUBPROJECT_ARCHIVED", "ASSIGNMENT_CREATED", "TARGET_CHANGED", "ASSIGNMENT_ENDED"] },
      actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
      occurredAt: { type: Date, required: true },
      previousStatus: String,
      nextStatus: String,
    }],
    // Legacy completion date retained for compatibility; new writes use actualCompletionDate.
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
projectSchema.index({ projectId: 1 }, { unique: true, name: "projectId_1", partialFilterExpression: { projectId: { $type: "string" } } });
projectSchema.index({ projectManagerUserId: 1, status: 1, updatedAt: -1 }, { name: "projectManagerUserId_1_status_1_updatedAt_-1" });
projectSchema.index({ status: 1, expectedCompletionDate: 1 }, { name: "status_1_expectedCompletionDate_1" });

projectSchema.path("expectedCompletionDate").validate(function expectedAfterStart(value) {
  return !value || !this.startDate || value >= this.startDate;
}, "expectedCompletionDate cannot precede startDate");
projectSchema.path("actualCompletionDate").validate(function actualAfterStart(value) {
  return !value || !this.startDate || value >= this.startDate;
}, "actualCompletionDate cannot precede startDate");

module.exports = mongoose.models.Project || mongoose.model("Project", projectSchema);
