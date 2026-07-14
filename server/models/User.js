const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    employeeId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
      sparse: true,
    },

    password: {
      type: String,
      required: true,
    },

    role: {
      type: String,
      enum: ["Admin", "HR", "Project Manager", "QC", "Employee"],
      default: "Employee",
    },

    status: {
      type: String,
      enum: [
        "Pending Registration",
        "Pending Verification",
        "Active",
        "On Leave",
        "Suspended",
        "Resigned",
        "Terminated"
      ],
      default: "Pending Registration",
    },

    lastLogin: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("User", userSchema);