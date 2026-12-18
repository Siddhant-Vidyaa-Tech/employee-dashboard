const mongoose = require("mongoose");
const { isValidDateOnly } = require("./Employee");

const subProjectSchema = new mongoose.Schema(
  {
    // Human-readable ID distinct from MongoDB _id.
    subProjectId: { type: String, trim: true, immutable: true },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    subProjectCode: { type: String, required: true, trim: true },
    subProjectName: { type: String, required: true, trim: true },
    description: { type: String, trim: true, maxlength: 4000 },
    subjectCategory: { type: String, trim: true, maxlength: 160 },
    unitCode: { type: String, required: true, trim: true },
    status: { type: String, required: true, enum: ["Draft", "Active", "On Hold", "Completed", "Archived"] },
    history: [{
      action: { type: String, required: true, enum: ["SUBPROJECT_CREATED", "SUBPROJECT_UPDATED", "STATUS_CHANGED", "SUBPROJECT_ARCHIVED"] },
      actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
      occurredAt: { type: Date, required: true },
      previousStatus: String,
      nextStatus: String,
    }],
    effectiveStartDate: {
      type: String,
      required: true,
      validate: [isValidDateOnly, "effectiveStartDate must be YYYY-MM-DD"],
    },
    effectiveEndDate: {
      type: String,
      validate: [isValidDateOnly, "effectiveEndDate must be YYYY-MM-DD"],
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: "subprojects",
    autoIndex: false,
    autoCreate: false,
  }
);

subProjectSchema.path("effectiveEndDate").validate(function endAfterStart(value) {
  return !value || !this.effectiveStartDate || value >= this.effectiveStartDate;
}, "effectiveEndDate cannot precede effectiveStartDate");

subProjectSchema.index(
  { projectId: 1, subProjectCode: 1 },
  { unique: true, name: "projectId_1_subProjectCode_1" }
);
subProjectSchema.index({ subProjectId: 1 }, { unique: true, name: "subProjectId_1", partialFilterExpression: { subProjectId: { $type: "string" } } });
subProjectSchema.index({ projectId: 1, status: 1, effectiveStartDate: 1 }, { name: "projectId_1_status_1_effectiveStartDate_1" });

module.exports = mongoose.models.SubProject || mongoose.model("SubProject", subProjectSchema);
