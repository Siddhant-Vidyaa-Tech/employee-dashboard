const mongoose = require("mongoose");
const { isValidDateOnly } = require("./Employee");

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const attendanceSchema = new mongoose.Schema(
  {
    employeeRecordId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      validate: [
        (value) => typeof value === "string" && DATE_ONLY_PATTERN.test(value),
        "date must be a valid YYYY-MM-DD date",
      ],
    },
    checkIn: {
      type: Date,
    },
    checkOut: {
      type: Date,
    },
    status: {
      type: String,
      required: true,
      enum: ["Present", "Absent", "Half Day", "On Leave", "Holiday", "Weekend"],
    },
    workingCalendarId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WorkingCalendar",
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    isManualEntry: {
      type: Boolean,
      default: false,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: "attendance",
    autoIndex: false,
    autoCreate: false,
  },
);

attendanceSchema.index(
  { employeeRecordId: 1, date: 1 },
  { unique: true, name: "employee_record_date_unique" },
);

module.exports = mongoose.models.Attendance || mongoose.model("Attendance", attendanceSchema);
