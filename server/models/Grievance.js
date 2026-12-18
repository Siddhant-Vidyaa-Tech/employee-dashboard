const mongoose = require("mongoose");

const grievanceSchema = new mongoose.Schema(
  {
    employeeRecordId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    status: {
      type: String,
      required: true,
      enum: ["Pending", "Assigned", "In Progress", "Resolved", "Rejected"],
      default: "Pending",
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    resolution: {
      type: String,
      trim: true,
      maxlength: 5000,
    },
    resolutionDate: {
      type: Date,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: "grievances",
    autoIndex: false,
    autoCreate: false,
  },
);

grievanceSchema.index({ employeeRecordId: 1 }, { name: "grievance_employee_record" });
grievanceSchema.index({ status: 1 }, { name: "grievance_status" });

module.exports = mongoose.models.Grievance || mongoose.model("Grievance", grievanceSchema);
