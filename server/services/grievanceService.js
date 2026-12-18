const mongoose = require("mongoose");
const Grievance = require("../models/Grievance");
const Employee = require("../models/Employee");
const { hasPermission } = require("../config/permissions");
const err = (status, code, message) => Object.assign(new Error(message), { status, code });

const VALID_STATUSES = ["Pending", "Assigned", "In Progress", "Resolved", "Rejected"];

class GrievanceService {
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

  async submit(input, actor) {
    // Employee can only submit their own grievance
    const employee = await this.resolveEmployeeByUserId(actor.userId);
    const { subject, description } = input || {};

    if (typeof subject !== "string" || !subject.trim()) {throw err(400, "VALIDATION_ERROR", "Subject is required.");}
    if (subject.trim().length > 200) {throw err(400, "VALIDATION_ERROR", "Subject must not exceed 200 characters.");}
    if (typeof description !== "string" || !description.trim()) {throw err(400, "VALIDATION_ERROR", "Description is required.");}
    if (description.trim().length > 5000) {throw err(400, "VALIDATION_ERROR", "Description must not exceed 5000 characters.");}

    const record = await Grievance.create({
      employeeRecordId: employee._id,
      subject: subject.trim(),
      description: description.trim(),
      status: "Pending",
    });

    await this.audit({
      actorUserId: actor.userId,
      action: "GRIEVANCE_SUBMITTED",
      entityType: "Grievance",
      entityId: record._id,
      metadata: { employeeRecordId: employee._id, subject: record.subject },
    });

    return record;
  }

  async list(employeeRecordId, actor, { page = 1, limit = 50, status } = {}) {
    // Authorization
    if (actor.role === "Employee") {
      const employee = await this.resolveEmployeeByUserId(actor.userId);
      if (String(employee._id) !== String(employeeRecordId)) {
        throw err(403, "FORBIDDEN", "Employees can only view their own grievances.");
      }
    } else if (actor.role === "HR" || actor.role === "Admin") {
      if (!hasPermission(actor.role, "grievances:manage")) {
        throw err(403, "FORBIDDEN", "You do not have access to grievance records.");
      }
    } else {
      throw err(403, "FORBIDDEN", "QC and Project Manager roles are not authorised for grievance access.");
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    const filter = {};
    if (employeeRecordId) {filter.employeeRecordId = employeeRecordId;}
    if (status) {
      if (!VALID_STATUSES.includes(status)) {throw err(400, "VALIDATION_ERROR", "Invalid status filter.");}
      filter.status = status;
    }

    const [items, total] = await Promise.all([
      Grievance.find(filter).sort({ createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
      Grievance.countDocuments(filter),
    ]);

    return { items, total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) };
  }

  async update(id, actor, { status, assignedTo, resolution }) {
    // HR only
    if (actor.role !== "HR" && actor.role !== "Admin") {
      throw err(403, "FORBIDDEN", "Only HR can update grievance records.");
    }
    if (!hasPermission(actor.role, "grievances:manage")) {
      throw err(403, "FORBIDDEN", "You do not have access to grievance records.");
    }

    if (!mongoose.isValidObjectId(id)) {throw err(400, "VALIDATION_ERROR", "Invalid grievance id.");}

    const record = await Grievance.findById(id).lean();
    if (!record) {throw err(404, "NOT_FOUND", "Grievance record not found.");}

    const update = {};
    const changedFields = [];

    if (status !== undefined) {
      if (!VALID_STATUSES.includes(status)) {throw err(400, "VALIDATION_ERROR", "Invalid status.");}
      update.status = status;
      changedFields.push("status");
    }
    if (assignedTo !== undefined) {
      if (assignedTo !== null && !mongoose.isValidObjectId(assignedTo)) {
        throw err(400, "VALIDATION_ERROR", "Invalid assignedTo id.");
      }
      update.assignedTo = assignedTo;
      changedFields.push("assignedTo");
    }
    if (resolution !== undefined) {
      update.resolution = String(resolution).trim();
      changedFields.push("resolution");
    }

    if (update.resolution && !update.resolutionDate) {
      update.resolutionDate = new Date();
      changedFields.push("resolutionDate");
    }

    if (changedFields.length === 0) {throw err(400, "VALIDATION_ERROR", "At least one field must be updated.");}

    const updated = await Grievance.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true }).lean();
    if (!updated) {throw err(404, "NOT_FOUND", "Grievance record not found.");}

    await this.audit({
      actorUserId: actor.userId,
      action: "GRIEVANCE_UPDATED",
      entityType: "Grievance",
      entityId: id,
      metadata: { employeeRecordId: record.employeeRecordId, changedFields },
    });

    return updated;
  }

  async resolve(id, actor, { resolution }) {
    // HR only
    if (actor.role !== "HR" && actor.role !== "Admin") {
      throw err(403, "FORBIDDEN", "Only HR can resolve grievance records.");
    }
    if (!hasPermission(actor.role, "grievances:manage")) {
      throw err(403, "FORBIDDEN", "You do not have access to grievance records.");
    }

    if (!mongoose.isValidObjectId(id)) {throw err(400, "VALIDATION_ERROR", "Invalid grievance id.");}
    if (typeof resolution !== "string" || !resolution.trim()) {throw err(400, "VALIDATION_ERROR", "A resolution is required.");}

    const record = await Grievance.findById(id).lean();
    if (!record) {throw err(404, "NOT_FOUND", "Grievance record not found.");}

    const updated = await Grievance.findByIdAndUpdate(
      id,
      {
        $set: {
          status: "Resolved",
          resolution: resolution.trim(),
          resolutionDate: new Date(),
        },
      },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {throw err(404, "NOT_FOUND", "Grievance record not found.");}

    await this.audit({
      actorUserId: actor.userId,
      action: "GRIEVANCE_RESOLVED",
      entityType: "Grievance",
      entityId: id,
      metadata: { employeeRecordId: record.employeeRecordId, resolution: resolution.trim() },
    });

    return updated;
  }
}

module.exports = { GrievanceService };
