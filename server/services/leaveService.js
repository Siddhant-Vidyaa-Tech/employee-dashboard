const mongoose = require("mongoose");
const Leave = require("../models/Leave");
const Employee = require("../models/Employee");

function err(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

class LeaveService {
  constructor({ repository = null, clock = () => new Date() } = {}) {
    this.repository = repository;
    this.clock = clock;
  }
  async resolveEmployee(actor) {
    const employee = await Employee.findOne({ userId: actor.userId }).lean();
    if (!employee) {throw err(404, "EMPLOYEE_NOT_FOUND", "Employee record not found.");}
    return employee;
  }
  async apply(input, actor) {
    const employee = await this.resolveEmployee(actor);
    const { leaveType, startDate, endDate, dayFraction, halfDaySlot, reason } = input || {};
    if (!["Paid", "Unpaid"].includes(leaveType)) {throw err(400, "VALIDATION_ERROR", "leaveType must be 'Paid' or 'Unpaid'.");}
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {throw err(400, "VALIDATION_ERROR", "startDate must be a valid YYYY-MM-DD date.");}
    if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {throw err(400, "VALIDATION_ERROR", "endDate must be a valid YYYY-MM-DD date.");}
    if (endDate < startDate) {throw err(400, "VALIDATION_ERROR", "endDate cannot precede startDate.");}
    if (!["Full", "Half"].includes(dayFraction)) {throw err(400, "VALIDATION_ERROR", "dayFraction must be 'Full' or 'Half'.");}
    if (dayFraction === "Half" && !["First Half", "Second Half"].includes(halfDaySlot)) {throw err(400, "VALIDATION_ERROR", "halfDaySlot is required for half-day leave.");}
    if (dayFraction === "Full" && halfDaySlot) {throw err(400, "VALIDATION_ERROR", "halfDaySlot must be null for full-day leave.");}
    if (typeof reason !== "string" || !reason.trim()) {throw err(400, "VALIDATION_ERROR", "A reason is required.");}

    // ── Overlap prevention: reject if any existing active leave overlaps ──
    // Overlap definition: existing.startDate <= requested.endDate AND existing.endDate >= requested.startDate
    // Only Pending and Approved leaves are active and block new applications.
    const overlapping = await Leave.findOne({
      employeeRecordId: employee._id,
      status: { $in: ["Pending", "Approved"] },
      startDate: { $lte: endDate },
      endDate: { $gte: startDate },
    }).lean();
    if (overlapping) {throw err(409, "LEAVE_OVERLAP", "A leave record already exists for one or more of the requested dates.");}

    const dayEquivalent = dayFraction === "Full" ? "1.0" : "0.5";
    const record = await Leave.create({
      employeeRecordId: employee._id,
      leaveType,
      isPaid: leaveType === "Paid",
      startDate,
      endDate,
      dayFraction,
      halfDaySlot: dayFraction === "Half" ? halfDaySlot : null,
      dayEquivalent: mongoose.Types.Decimal128.fromString(dayEquivalent),
      reason: reason.trim(),
      status: "Pending",
    });
    return record;
  }
  async myRequests(actor, { page = 1, limit = 50 } = {}) {
    const employee = await this.resolveEmployee(actor);
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    const [items, total] = await Promise.all([
      Leave.find({ employeeRecordId: employee._id }).sort({ createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
      Leave.countDocuments({ employeeRecordId: employee._id }),
    ]);
    return { items, total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) };
  }
  async pending({ page = 1, limit = 50 } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    const [items, total] = await Promise.all([
      Leave.find({ status: "Pending" }).sort({ createdAt: 1 }).skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
      Leave.countDocuments({ status: "Pending" }),
    ]);
    return { items, total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) };
  }
  async review(leaveId, actorUserId, { status, reviewReason }) {
    if (!["Approved", "Rejected"].includes(status)) {throw err(400, "VALIDATION_ERROR", "status must be 'Approved' or 'Rejected'.");}
    const record = await Leave.findById(leaveId).lean();
    if (!record) {throw err(404, "NOT_FOUND", "Leave request not found.");}
    if (record.status !== "Pending") {throw err(409, "INVALID_TRANSITION", "Only Pending leave requests can be reviewed.");}
    if (status === "Rejected" && (!reviewReason || !reviewReason.trim())) {throw err(400, "VALIDATION_ERROR", "A rejection reason is required.");}
    const updated = await Leave.findByIdAndUpdate(
      leaveId,
      {
        $set: {
          status,
          reviewedByUserId: actorUserId,
          reviewedAt: new Date(),
          reviewReason: status === "Rejected" ? reviewReason.trim() : undefined,
        },
      },
      { new: true, runValidators: true }
    ).lean();
    return updated;
  }
}

module.exports = { LeaveService };
