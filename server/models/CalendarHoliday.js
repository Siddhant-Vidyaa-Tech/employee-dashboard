const mongoose = require("mongoose");
const { isValidDateOnly } = require("./Employee");

const calendarHolidaySchema = new mongoose.Schema(
  {
    workingCalendarId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WorkingCalendar",
      required: true,
    },
    date: {
      type: String,
      required: true,
      validate: [isValidDateOnly, "date must be a valid YYYY-MM-DD local date"],
    },
    label: { type: String, required: true, trim: true },
    type: { type: String, required: true },
    // Optional policy fields have no defaults and imply no holiday treatment.
    treatment: {
      isWorkingDay: Boolean,
      paid: Boolean,
      excludesProductionTarget: Boolean,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: "calendarholidays",
    autoIndex: false,
    autoCreate: false,
  }
);

calendarHolidaySchema.index(
  { workingCalendarId: 1, date: 1 },
  { unique: true, name: "workingCalendarId_1_date_1" }
);

module.exports = mongoose.models.CalendarHoliday ||
  mongoose.model("CalendarHoliday", calendarHolidaySchema);
