const mongoose = require("mongoose");
const { isValidDateOnly } = require("./Employee");

const workingCalendarSchema = new mongoose.Schema(
  {
    calendarCode: { type: String, required: true, trim: true },
    calendarName: { type: String, required: true, trim: true },
    timeZone: {
      type: String,
      required: true,
      validate: {
        validator(value) {
          try {
            new Intl.DateTimeFormat("en", { timeZone: value });
            return true;
          } catch {
            return false;
          }
        },
        message: "timeZone must be a supported IANA timezone",
      },
    },
    // Configurable rules; no weekday or holiday defaults are imposed.
    workweekRules: { type: [mongoose.Schema.Types.Mixed], default: undefined },
    dateRules: { type: [mongoose.Schema.Types.Mixed], default: undefined },
    effectiveStartDate: {
      type: String,
      required: true,
      validate: [isValidDateOnly, "effectiveStartDate must be YYYY-MM-DD"],
    },
    effectiveEndDate: {
      type: String,
      validate: [isValidDateOnly, "effectiveEndDate must be YYYY-MM-DD"],
    },
    status: { type: String, required: true },
  },
  {
    timestamps: true,
    strict: true,
    collection: "workingcalendars",
    autoIndex: false,
    autoCreate: false,
  }
);

workingCalendarSchema.path("effectiveEndDate").validate(function endAfterStart(value) {
  return !value || !this.effectiveStartDate || value >= this.effectiveStartDate;
}, "effectiveEndDate cannot precede effectiveStartDate");
workingCalendarSchema.index({ calendarCode: 1 }, { unique: true, name: "calendarCode_1" });

module.exports = mongoose.models.WorkingCalendar ||
  mongoose.model("WorkingCalendar", workingCalendarSchema);
