const mongoose = require("mongoose");
const AuditLog = require("../models/AuditLog");
const Production = require("../models/Production");
const Attendance = require("../models/Attendance");
const Leave = require("../models/Leave");
const Payroll = require("../models/Payroll");
const Project = require("../models/Project");

const err = (status, code, message) => Object.assign(new Error(message), { status, code });

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function validateDateRange(from, to) {
  if (from && !DATE_ONLY_PATTERN.test(from)) {throw err(400, "VALIDATION_ERROR", "from must be a valid YYYY-MM-DD date.");}
  if (to && !DATE_ONLY_PATTERN.test(to)) {throw err(400, "VALIDATION_ERROR", "to must be a valid YYYY-MM-DD date.");}
  if (from && to && from > to) {throw err(400, "VALIDATION_ERROR", "from cannot be after to.");}
}

function pagination(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 50));
  return { page, limit };
}

async function recordAudit({ actorUserId, action, entityType, entityId }) {
  return AuditLog.create({
    actorType: "User",
    actorUserId,
    action,
    entityType,
    entityId: entityId || new mongoose.Types.ObjectId(),
    occurredAt: new Date(),
    outcome: "SUCCESS",
    redactedChangeMetadata: { contextCode: action },
  });
}

function employeeSummary(doc) {
  if (!doc) {return null;}
  return {
    id: doc._id,
    employeeId: doc.employeeId,
    name: `${doc.firstName} ${doc.lastName}`,
  };
}

function projectSummary(doc) {
  if (!doc) {return null;}
  return { id: doc._id, projectCode: doc.projectCode, projectName: doc.projectName };
}

function subProjectSummary(doc) {
  if (!doc) {return null;}
  return { id: doc._id, subProjectCode: doc.subProjectCode, subProjectName: doc.subProjectName };
}

class ReportService {
  constructor({ clock = () => new Date(), audit = recordAudit } = {}) {
    this.clock = clock;
    this.audit = audit;
  }

  async qcReport(actor, query) {
    if (actor.role !== "QC" && actor.role !== "HR") {
      throw err(403, "FORBIDDEN", "Only QC and HR roles can access QC reports.");
    }
    validateDateRange(query.from, query.to);

    const { page, limit } = pagination(query);

    const match = {};
    if (query.from || query.to) {
      match.productionDate = {};
      if (query.from) {match.productionDate.$gte = query.from;}
      if (query.to) {match.productionDate.$lte = query.to;}
    }
    if (query.status) {match.status = query.status;}
    if (query.projectId) {match.projectId = query.projectId;}
    if (query.subProjectId) {match.subProjectId = query.subProjectId;}

    const pipeline = [
      { $match: match },
      {
        $lookup: {
          from: "projects",
          localField: "projectId",
          foreignField: "_id",
          as: "projectDoc",
        },
      },
      {
        $lookup: {
          from: "subprojects",
          localField: "subProjectId",
          foreignField: "_id",
          as: "subProjectDoc",
        },
      },
      {
        $lookup: {
          from: "employees",
          localField: "employeeRecordId",
          foreignField: "_id",
          as: "employeeDoc",
        },
      },
    ];

    const [itemsRaw, totalCount] = await Promise.all([
      Production.aggregate([...pipeline, { $skip: (page - 1) * limit }, { $limit: limit }]).exec(),
      Production.countDocuments(match),
    ]);

    await this.audit({
      actorUserId: actor.userId,
      action: "REPORT_QC_ACCESS",
      entityType: "Report",
    });

    const items = itemsRaw.map((r) => ({
      id: r._id,
      productionId: r.productionId,
      productionDate: r.productionDate,
      status: r.status,
      productionQuantity: r.productionQuantity,
      approvedQuantity: r.approvedQuantity,
      achievementPercent: r.achievementPercent,
      project: projectSummary(r.projectDoc?.[0]),
      subProject: subProjectSummary(r.subProjectDoc?.[0]),
      employee: employeeSummary(r.employeeDoc?.[0]),
    }));

    const byStatus = {};
    for (const r of itemsRaw) {
      byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    }

    return {
      page,
      limit,
      total: totalCount,
      pages: Math.ceil(totalCount / limit),
      summary: { totalRecords: totalCount, byStatus },
      items,
    };
  }

  async projectReport(actor, query) {
    if (actor.role !== "Project Manager" && actor.role !== "Admin") {
      throw err(403, "FORBIDDEN", "Only Project Managers can access project-scoped reports.");
    }
    validateDateRange(query.from, query.to);

    const { page, limit } = pagination(query);

    const projectFilter =
      actor.role === "Admin"
        ? {}
        : { $or: [{ projectManagerUserId: actor.userId }, { createdByUserId: actor.userId }] };

    const projects = await Project.find(projectFilter)
      .select("_id projectCode projectName status")
      .lean();
    const projectIds = projects.map((p) => p._id);

    const match = { projectId: { $in: projectIds } };
    if (query.from || query.to) {
      match.productionDate = {};
      if (query.from) {match.productionDate.$gte = query.from;}
      if (query.to) {match.productionDate.$lte = query.to;}
    }
    if (query.status) {match.status = query.status;}
    if (query.subProjectId) {match.subProjectId = query.subProjectId;}

    const pipeline = [
      { $match: match },
      {
        $lookup: {
          from: "subprojects",
          localField: "subProjectId",
          foreignField: "_id",
          as: "subProjectDoc",
        },
      },
      {
        $lookup: {
          from: "employees",
          localField: "employeeRecordId",
          foreignField: "_id",
          as: "employeeDoc",
        },
      },
    ];

    const [itemsRaw, totalCount] = await Promise.all([
      Production.aggregate([...pipeline, { $skip: (page - 1) * limit }, { $limit: limit }]).exec(),
      Production.countDocuments(match),
    ]);

    await this.audit({
      actorUserId: actor.userId,
      action: "REPORT_PROJECT_ACCESS",
      entityType: "Report",
    });

    const projectMap = {};
    for (const p of projects) {
      projectMap[String(p._id)] = {
        id: p._id,
        projectCode: p.projectCode,
        projectName: p.projectName,
        subProjects: {},
      };
    }

    for (const r of itemsRaw) {
      const pid = String(r.projectId);
      const proj = projectMap[pid];
      if (!proj) {continue;}
      const subKey = String(r.subProjectId);
      if (!proj.subProjects[subKey]) {
        proj.subProjects[subKey] = subProjectSummary(r.subProjectDoc?.[0]) || {
          id: null,
          subProjectCode: null,
          subProjectName: null,
        };
        proj.subProjects[subKey].records = [];
      }
      proj.subProjects[subKey].records.push({
        id: r._id,
        productionId: r.productionId,
        productionDate: r.productionDate,
        status: r.status,
        productionQuantity: r.productionQuantity,
        approvedQuantity: r.approvedQuantity,
        achievementPercent: r.achievementPercent,
        employee: employeeSummary(r.employeeDoc?.[0]),
      });
    }

    const byProject = Object.values(projectMap).map((p) => ({
      id: p.id,
      projectCode: p.projectCode,
      projectName: p.projectName,
      subProjects: Object.values(p.subProjects),
    }));

    const byStatus = {};
    for (const r of itemsRaw) {
      byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    }

    return {
      page,
      limit,
      total: totalCount,
      pages: Math.ceil(totalCount / limit),
      summary: { totalRecords: totalCount, byStatus },
      byProject,
    };
  }

  async attendanceReport(actor, query) {
    if (actor.role !== "HR" && actor.role !== "Admin") {
      throw err(403, "FORBIDDEN", "Only HR can access attendance reports.");
    }
    validateDateRange(query.from, query.to);

    const { page, limit } = pagination(query);

    const match = {};
    if (query.from || query.to) {
      match.date = {};
      if (query.from) {match.date.$gte = query.from;}
      if (query.to) {match.date.$lte = query.to;}
    }
    if (query.status) {match.status = query.status;}
    if (query.employeeRecordId) {match.employeeRecordId = query.employeeRecordId;}

    const pipeline = [
      { $match: match },
      {
        $lookup: {
          from: "employees",
          localField: "employeeRecordId",
          foreignField: "_id",
          as: "employeeDoc",
        },
      },
    ];

    const [itemsRaw, totalCount] = await Promise.all([
      Attendance.aggregate([...pipeline, { $skip: (page - 1) * limit }, { $limit: limit }]).exec(),
      Attendance.countDocuments(match),
    ]);

    await this.audit({
      actorUserId: actor.userId,
      action: "REPORT_ATTENDANCE_ACCESS",
      entityType: "Report",
    });

    const items = itemsRaw.map((r) => ({
      id: r._id,
      employeeRecordId: r.employeeRecordId,
      date: r.date,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      status: r.status,
      remarks: r.remarks,
      employee: employeeSummary(r.employeeDoc?.[0]),
    }));

    const byStatus = {};
    for (const r of itemsRaw) {
      byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    }

    return {
      page,
      limit,
      total: totalCount,
      pages: Math.ceil(totalCount / limit),
      summary: { totalRecords: totalCount, byStatus },
      items,
    };
  }

  async leaveReport(actor, query) {
    if (actor.role !== "HR" && actor.role !== "Admin") {
      throw err(403, "FORBIDDEN", "Only HR can access leave reports.");
    }
    validateDateRange(query.from, query.to);

    const { page, limit } = pagination(query);

    const match = {};
    if (query.from || query.to) {
      match.startDate = {};
      if (query.from) {match.startDate.$gte = query.from;}
      if (query.to) {match.startDate.$lte = query.to;}
    }
    if (query.status) {match.status = query.status;}
    if (query.leaveType) {match.leaveType = query.leaveType;}
    if (query.employeeRecordId) {match.employeeRecordId = query.employeeRecordId;}

    const pipeline = [
      { $match: match },
      {
        $lookup: {
          from: "employees",
          localField: "employeeRecordId",
          foreignField: "_id",
          as: "employeeDoc",
        },
      },
    ];

    const [itemsRaw, totalCount] = await Promise.all([
      Leave.aggregate([...pipeline, { $skip: (page - 1) * limit }, { $limit: limit }]).exec(),
      Leave.countDocuments(match),
    ]);

    await this.audit({
      actorUserId: actor.userId,
      action: "REPORT_LEAVE_ACCESS",
      entityType: "Report",
    });

    const items = itemsRaw.map((r) => ({
      id: r._id,
      employeeRecordId: r.employeeRecordId,
      leaveType: r.leaveType,
      isPaid: r.isPaid,
      startDate: r.startDate,
      endDate: r.endDate,
      dayFraction: r.dayFraction,
      halfDaySlot: r.halfDaySlot,
      dayEquivalent: r.dayEquivalent,
      reason: r.reason,
      status: r.status,
      employee: employeeSummary(r.employeeDoc?.[0]),
    }));

    const byStatus = {};
    const byLeaveType = {};
    for (const r of itemsRaw) {
      byStatus[r.status] = (byStatus[r.status] || 0) + 1;
      byLeaveType[r.leaveType] = (byLeaveType[r.leaveType] || 0) + 1;
    }

    return {
      page,
      limit,
      total: totalCount,
      pages: Math.ceil(totalCount / limit),
      summary: { totalRecords: totalCount, byStatus, byLeaveType },
      items,
    };
  }

  async payrollReport(actor, query) {
    if (actor.role !== "HR" && actor.role !== "Admin") {
      throw err(403, "FORBIDDEN", "Only HR can access payroll reports.");
    }
    validateDateRange(query.from, query.to);

    const { page, limit } = pagination(query);

    const match = {};
    if (query.from || query.to) {
      match.periodStart = {};
      if (query.from) {match.periodStart.$gte = query.from;}
      if (query.to) {match.periodStart.$lte = query.to;}
    }
    if (query.status) {match.status = query.status;}
    if (query.employeeRecordId) {match.employeeRecordId = query.employeeRecordId;}

    const pipeline = [
      { $match: match },
      {
        $lookup: {
          from: "employees",
          localField: "employeeRecordId",
          foreignField: "_id",
          as: "employeeDoc",
        },
      },
    ];

    const [itemsRaw, totalCount] = await Promise.all([
      Payroll.aggregate([...pipeline, { $skip: (page - 1) * limit }, { $limit: limit }]).exec(),
      Payroll.countDocuments(match),
    ]);

    await this.audit({
      actorUserId: actor.userId,
      action: "REPORT_PAYROLL_ACCESS",
      entityType: "Report",
    });

    const items = itemsRaw.map((r) => ({
      id: r._id,
      employeeRecordId: r.employeeRecordId,
      periodStart: r.periodStart,
      periodEnd: r.periodEnd,
      status: r.status,
      approvedMonthlyBaseSalary: r.approvedMonthlyBaseSalary,
      dailySalaryRate: r.dailySalaryRate,
      adjustedMonthlyTarget: r.adjustedMonthlyTarget,
      approvedQuantityTotal: r.approvedQuantityTotal,
      achievementPercent: r.achievementPercent,
      grossBaseEarning: r.grossBaseEarning,
      paidLeaveDayEquivalents: r.paidLeaveDayEquivalents,
      unpaidLeaveDayEquivalents: r.unpaidLeaveDayEquivalents,
      unpaidLeaveDeduction: r.unpaidLeaveDeduction,
      netBaseEarning: r.netBaseEarning,
      flagForReview: r.flagForReview,
      preparedBy: r.preparedBy,
      approvedBy: r.approvedBy,
      employee: employeeSummary(r.employeeDoc?.[0]),
    }));

    const byStatus = {};
    for (const r of itemsRaw) {
      byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    }

    return {
      page,
      limit,
      total: totalCount,
      pages: Math.ceil(totalCount / limit),
      summary: { totalRecords: totalCount, byStatus },
      items,
    };
  }

  async payrollExportCsv(actor, query) {
    if (actor.role !== "HR" && actor.role !== "Admin") {
      throw err(403, "FORBIDDEN", "Only HR and Admin can export payroll data.");
    }
    validateDateRange(query.from, query.to);

    const match = {};
    if (query.from || query.to) {
      match.periodStart = {};
      if (query.from) {
        match.periodStart.$gte = query.from;
      }
      if (query.to) {
        match.periodStart.$lte = query.to;
      }
    }
    if (query.status) {
      match.status = query.status;
    }
    if (query.employeeRecordId) {
      match.employeeRecordId = query.employeeRecordId;
    }

    const pipeline = [
      { $match: match },
      {
        $lookup: {
          from: "employees",
          localField: "employeeRecordId",
          foreignField: "_id",
          as: "employeeDoc",
        },
      },
    ];

    const itemsRaw = await Payroll.aggregate(pipeline).exec();

    await this.audit({
      actorUserId: actor.userId,
      action: "REPORT_PAYROLL_EXPORT",
      entityType: "Report",
    });

    const lines = [
      "Employee ID,Employee Name,Period Start,Period End,Status,Base Salary,Gross Earning,Net Earning",
    ];
    for (const r of itemsRaw) {
      const emp = r.employeeDoc?.[0];
      const baseSalary = Number(r.approvedMonthlyBaseSalary || 0);
      const grossEarning = Number(r.grossBaseEarning || 0);
      const netEarning = Number(r.netBaseEarning || 0);
      lines.push(
        `${r.employeeRecordId},${emp ? emp.name : "Unknown"},${r.periodStart},${r.periodEnd},${r.status},${baseSalary},${grossEarning},${netEarning}`
      );
    }

    const today = new Date().toISOString().slice(0, 10);
    return {
      csv: lines.join("\n"),
      filename: `payroll_export_${today}.csv`,
    };
  }
}

module.exports = { ReportService, recordAudit };
