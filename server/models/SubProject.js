const mongoose = require("mongoose");
const { isValidDateOnly } = require("./Employee");

const subProjectSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    subProjectCode: { type: String, required: true, trim: true },
    subProjectName: { type: String, required: true, trim: true },
    unitCode: { type: String, required: true, trim: true },
    status: { type: String, required: true },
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

module.exports = mongoose.models.SubProject || mongoose.model("SubProject", subProjectSchema);
