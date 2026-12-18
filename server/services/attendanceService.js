const mongoose = require("mongoose");
const Attendance = require("../models/Attendance");
const Employee = require("../models/Employee");
const WorkingCalendar = require("../models/WorkingCalendar");
const { hasPermission } = require("../config/permissions");
const err = (status, code, message) => Object.assign(new Error(message), { status, code });

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

class AttendanceService {
  constructor({ repository = null, clock = () => new Date(), audit = async () => {} } = {}) {
    this.repository = repository;
    this.clock = clock;
    this.audit = audit;
  }

  async resolveEmployeeByUserId(userId) {
    const employee = await Employee.findOne({ userId }).lean();
    if (!employee) {throw err(404, "EMPLOYEE_NOT_FOUND", "Employee record not found.");}
    return employee;
  }

  async resolveEmployee(id) {
    const employee = await Employee.findById(id).lean();
    if (!employee) {throw err(404, "EMPLOYEE_NOT_FOUND", "Employee record not found.");}
    return employee;
  }

  async checkIn(actor) {
    const employee = await this.resolveEmployeeByUserId(actor.userId);
    const today = this.clock().toISOString().slice(0, 10);
    const now = this.clock();

    // Employee can only check in for themselves
    const existing = await Attendance.findOne({ employeeRecordId: employee._id, date: today }).lean();
    if (existing) {throw err(409, "ALREADY_CHECKED_IN", "Attendance already recorded for today.");}

    // Determine if today is a scheduled working day
    const calendar = await this.getWorkingCalendar(employee);
    const isWorking = calendar ? this.isScheduledWorkingDay(today, calendar._id) : true;

    const record = await Attendance.create({
      employeeRecordId: employee._id,
      date: today,
      workingCalendarId: calendar ? calendar._id : undefined,
      checkIn: now,
      status: isWorking ? "Present" : "Weekend",
      isManualEntry: false,
    });

    await this.audit({
      actorUserId: actor.userId,
      action: "ATTENDANCE_CHECK_IN",
      entityType: "Attendance",
      entityId: record._id,
      metadata: { employeeRecordId: employee._id, date: today, checkIn: now },
    });

    return record;
  }

  async checkOut(actor) {
    const employee = await this.resolveEmployeeByUserId(actor.userId);
    const today = this.clock().toISOString().slice(0, 10);
    const now = this.clock();

    const record = await Attendance.findOne({ employeeRecordId: employee._id, date: today }).lean();
    if (!record) {throw err(404, "NOT_FOUND", "No check-in record found for today. Check in first.");}
    if (record.checkOut) {throw err(409, "ALREADY_CHECKED_OUT", "Already checked out today.");}

    const updated = await Attendance.findByIdAndUpdate(
      record._id,
      { $set: { checkOut: now } },
      { new: true, runValidators: true }
    ).lean();

    await this.audit({
      actorUserId: actor.userId,
      action: "ATTENDANCE_CHECK_OUT",
      entityType: "Attendance",
      entityId: record._id,
      metadata: { employeeRecordId: employee._id, date: today, checkOut: now },
    });

    return updated;
  }

  async monthly(employeeRecordId, actor, { month, page = 1, limit = 50 } = {}) {
    // Authorization
    if (actor.role === "Employee") {
      const employee = await this.resolveEmployeeByUserId(actor.userId);
      if (String(employee._id) !== String(employeeRecordId)) {
        throw err(403, "FORBIDDEN", "Employees can only view their own attendance.");
      }
    } else if (actor.role === "HR" || actor.role === "Admin") {
      if (!hasPermission(actor.role, "attendance:manage")) {
        throw err(403, "FORBIDDEN", "You do not have access to attendance records.");
      }
    } else {
      throw err(403, "FORBIDDEN", "QC and Project Manager roles are not authorised for attendance access.");
    }

    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      throw err(400, "VALIDATION_ERROR", "month must be a valid YYYY-MM string.");
    }

    const [year, monthNum] = month.split("-").map(Number);
    const startDate = `${month}-01`;
    const lastDay = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
    const endDate = `${month}-${String(lastDay).padStart(2, "0")}`;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    const filter = {
      employeeRecordId,
      date: { $gte: startDate, $lte: endDate },
    };

    const [items, total] = await Promise.all([
      Attendance.find(filter).sort({ date: 1 }).skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
      Attendance.countDocuments(filter),
    ]);

    return { items, total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum), month };
  }

  async correct(id, actor, { checkIn, checkOut, status, remarks }) {
    // HR only
    if (actor.role !== "HR" && actor.role !== "Admin") {
      throw err(403, "FORBIDDEN", "Only HR can correct attendance records.");
    }
    if (!hasPermission(actor.role, "attendance:manage")) {
      throw err(403, "FORBIDDEN", "You do not have access to attendance records.");
    }

    if (!mongoose.isValidObjectId(id)) {throw err(400, "VALIDATION_ERROR", "Invalid attendance id.");}

    const record = await Attendance.findById(id).lean();
    if (!record) {throw err(404, "NOT_FOUND", "Attendance record not found.");}

    const update = {};
    if (checkIn !== undefined) {
      if (!(checkIn instanceof Date) && !ISO_TIME_PATTERN.test(checkIn)) {
        throw err(400, "VALIDATION_ERROR", "checkIn must be a valid ISO timestamp.");
      }
      update.checkIn = checkIn instanceof Date ? checkIn : new Date(checkIn);
    }
    if (checkOut !== undefined) {
      if (!(checkOut instanceof Date) && !ISO_TIME_PATTERN.test(checkOut)) {
        throw err(400, "VALIDATION_ERROR", "checkOut must be a valid ISO timestamp.");
      }
      update.checkOut = checkOut instanceof Date ? checkOut : new Date(checkOut);
    }
    if (status !== undefined) {
      if (!["Present", "Absent", "Half Day", "On Leave", "Holiday", "Weekend"].includes(status)) {
        throw err(400, "VALIDATION_ERROR", "Invalid status.");
      }
      update.status = status;
    }
    if (remarks !== undefined) {
      update.remarks = String(remarks).trim();
    }
    update.verifiedBy = actor.userId;
    update.isManualEntry = true;

    const updated = await Attendance.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true }).lean();
    if (!updated) {throw err(404, "NOT_FOUND", "Attendance record not found.");}

    await this.audit({
      actorUserId: actor.userId,
      action: "ATTENDANCE_CORRECTED",
      entityType: "Attendance",
      entityId: id,
      metadata: { employeeRecordId: record.employeeRecordId, date: record.date, changedFields: Object.keys(update) },
    });

    return updated;
  }

  async getWorkingCalendar(employee) {
    if (!employee.workingCalendarId) {return null;}
    return WorkingCalendar.findById(employee.workingCalendarId).lean();
  }

  isScheduledWorkingDay(dateStr, calendarId) {
    // Default: Mon-Fri are working days unless calendar says otherwise
    const d = new Date(`${dateStr}T00:00:00Z`);
    const day = d.getUTCDay();
    return day >= 1 && day <= 5;
  }
}

module.exports = { AttendanceService };
