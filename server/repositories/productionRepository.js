const mongoose = require("mongoose");
const Production = require("../models/Production");
const Employee = require("../models/Employee");
const EmployeeAssignment = require("../models/EmployeeAssignment");
const WorkingCalendar = require("../models/WorkingCalendar");
const CalendarHoliday = require("../models/CalendarHoliday");
const Leave = require("../models/Leave");

class ProductionRepository {
  findEmployeeByUserId(userId) { return Employee.findOne({ userId }).lean(); }
  findEmployee(id) { return Employee.findById(id).lean(); }
  findAssignmentForDate(id, date) { return EmployeeAssignment.findOne({ _id: id, effectiveStartDate: { $lte: date }, $or: [{ effectiveEndDate: { $gte: date } }, { effectiveEndDate: null }, { effectiveEndDate: { $exists: false } }], status: { $in: ["Active", "Scheduled"] } }).populate("projectId", "status projectCode projectName").populate("subProjectId", "status unitCode projectId subProjectName").lean(); }
  findCalendar(id) { return WorkingCalendar.findById(id).lean(); }
  findProject(id) { const Project=require("../models/Project"); return Project.findById(id).lean(); }
  findSubProject(id) { const SubProject=require("../models/SubProject"); return SubProject.findById(id).lean(); }
  findOwned(id, employeeRecordId, session) { const opts = session ? { session } : {}; return Production.findOne({ _id: id, employeeRecordId }).session(session || null).lean(); }
  findDuplicate(employeeRecordId, assignmentId, productionDate, session) { const opts = session ? { session } : {}; return Production.findOne({ employeeRecordId, assignmentId, productionDate }).session(session || null).lean(); }
  create(fields, session) { const opts = session ? { session } : {}; return Production.create(fields, opts); }
  updateReview(id, employeeRecordId, version, fields, session) { const opts = { new: true, runValidators: true }; if (session) {opts.session = session;} return Production.findOneAndUpdate({ _id: id, employeeRecordId, version }, { $set: fields, $inc: { version: 1 } }, opts).lean(); }
  submit(id, employeeRecordId, version, submittedByUserId, submittedAt, session) { const opts = { new: true, runValidators: true }; if (session) {opts.session = session;} return Production.findOneAndUpdate({ _id: id, employeeRecordId, status: { $in: ["Draft", "Resubmission Required"] }, version }, { $set: { status: "Submitted", submittedByUserId, submittedAt }, $inc: { version: 1 } }, opts).lean(); }
  createRevision(fields, session) { const Revision=require("../models/ProductionRevision"); const opts = session ? { session } : {}; return Revision.create(fields, opts); }
  findById(id, session) { const opts = session ? { session } : {}; return Production.findById(id).session(session || null).lean(); }
  latestRevisionNumber(productionId, session) { const Revision=require("../models/ProductionRevision"); const opts = session ? { session } : {}; return Revision.findOne({productionId}).session(session || null).sort({revisionNumber:-1}).select("revisionNumber").lean(); }
  listForEmployee(employeeRecordId, { page = 1, limit = 50 } = {}) { return this.page({ employeeRecordId }, page, limit); }
  historyForAssignment(employeeRecordId, assignmentId) { return Production.find({ employeeRecordId, assignmentId }).sort({ productionDate: -1 }).lean(); }
  page(filter, page, limit) { return Promise.all([Production.find(filter).sort({ productionDate: -1 }).skip((page - 1) * limit).limit(limit).lean(), Production.countDocuments(filter)]).then(([items, total]) => ({ items, total, page, limit, pages: Math.ceil(total / limit) })); }
  async assignmentsForEmployee(employeeRecordId, date) { return EmployeeAssignment.find({ employeeRecordId, effectiveStartDate: { $lte: date }, $or: [{ effectiveEndDate: { $gte: date } }, { effectiveEndDate: null }, { effectiveEndDate: { $exists: false } }], status: { $in: ["Active", "Scheduled"] } }).populate("projectId", "projectCode projectName").populate("subProjectId", "subProjectCode subProjectName unitCode").lean(); }
  async detail(id, employeeRecordId) { if (!mongoose.isValidObjectId(id)) {return null;} return Production.findOne({ _id: id, employeeRecordId }).lean(); }
  async assignmentsInPeriod(employeeRecordId, startDate, endDate) { return EmployeeAssignment.find({ employeeRecordId, effectiveStartDate: { $lte: endDate }, $or: [{ effectiveEndDate: { $gte: startDate } }, { effectiveEndDate: null }, { effectiveEndDate: { $exists: false } }], status: { $in: ["Active", "Scheduled"] } }).lean(); }
  async revisions(arg1, arg2) {
    const Revision = require("../models/ProductionRevision");
    let filter = {};
    let options = {};
    if (arguments.length === 2) {
      filter = arg1 || {};
      options = arg2 || {};
    } else {
      options = arg1 || {};
      filter = { ...options };
      delete filter.page;
      delete filter.limit;
      delete filter.projection;
    }
    const { page = 1, limit = 50, projection } = options;
    const query = Revision.find(filter);
    if (projection === "qc") {
      query.select("_id productionRecordId revisionNumber productionDate submissionStatus submittedQuantity unitCode submittedAt updatedAt");
    }
    return Promise.all([
      query.sort({ revisionNumber: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Revision.countDocuments(filter),
    ]).then(([items, total]) => ({ items, total, page, limit, pages: Math.ceil(total / limit) }));
  }
  async holidaysInPeriod(calendarId, startDate, endDate) {
    return CalendarHoliday.find({ workingCalendarId: calendarId, date: { $gte: startDate, $lte: endDate } }).lean();
  }
  async approvedUnpaidLeavesInPeriod(employeeRecordId, startDate, endDate) {
    return Leave.find({ employeeRecordId, status: "Approved", leaveType: "Unpaid", startDate: { $lte: endDate }, endDate: { $gte: startDate } }).lean();
  }
  async approvedPaidLeavesInPeriod(employeeRecordId, startDate, endDate) {
    return Leave.find({ employeeRecordId, status: "Approved", leaveType: "Paid", startDate: { $lte: endDate }, endDate: { $gte: startDate } }).lean();
  }
  async leavesInPeriod(employeeRecordId, startDate, endDate) {
    return Leave.find({ employeeRecordId, status: { $in: ["Approved", "Pending"] }, startDate: { $lte: endDate }, endDate: { $gte: startDate } }).lean();
  }
}
module.exports = { ProductionRepository };
