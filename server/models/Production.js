const mongoose = require("mongoose");

const productionSchema = new mongoose.Schema({
  productionId: { type: String, required: true, immutable: true, trim: true },
  employeeRecordId: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true, immutable: true },
  assignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "EmployeeAssignment", required: true, immutable: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, immutable: true },
  subProjectId: { type: mongoose.Schema.Types.ObjectId, ref: "SubProject", required: true, immutable: true },
  targetRevisionId: { type: mongoose.Schema.Types.ObjectId, ref: "EmployeeAssignment", required: true, immutable: true },
  productionDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  targetQuantity: { type: mongoose.Schema.Types.Decimal128, required: true, immutable: true },
  productionQuantity: { type: mongoose.Schema.Types.Decimal128, required: true, min: 0 },
  approvedQuantity: { type: mongoose.Schema.Types.Decimal128, default: null },
  unitCode: { type: String, required: true, immutable: true },
  employeeRemarks: { type: String, trim: true, maxlength: 2000 },
  status: { type: String, enum: ["Draft", "Submitted", "Under Review", "Approved", "Partially Approved", "Rejected", "Resubmission Required"], default: "Draft", required: true },
  submittedAt: Date,
  version: { type: Number, default: 1, min: 1 },
  achievementPercent: mongoose.Schema.Types.Decimal128,
  lag: mongoose.Schema.Types.Decimal128,
  submittedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true, strict: true, collection: "productions", autoIndex: false, autoCreate: false });

productionSchema.index({ employeeRecordId: 1, assignmentId: 1, productionDate: 1 }, { unique: true, name: "employee_assignment_workdate_unique" });
productionSchema.index({ status: 1, productionDate: 1, submittedAt: 1 }, { name: "qc_queue_status_date" });
productionSchema.index({ projectId: 1, subProjectId: 1, productionDate: 1 }, { name: "project_subproject_workdate" });
module.exports = mongoose.models.Production || mongoose.model("Production", productionSchema);
