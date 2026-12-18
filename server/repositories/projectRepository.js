const mongoose = require("mongoose");
const Project = require("../models/Project");
const SubProject = require("../models/SubProject");
const Employee = require("../models/Employee");
const EmployeeAssignment = require("../models/EmployeeAssignment");
const User = require("../models/User");
const WorkingCalendar = require("../models/WorkingCalendar");
const Production = require("../models/Production");

function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function projectScope(actor) {
  return actor.role === "Admin"
    ? {}
    : { $or: [{ projectManagerUserId: actor.userId }, { createdByUserId: actor.userId }] };
}
function mergeScope(scope, extra) { return Object.keys(scope).length ? { $and: [scope, extra] } : extra; }

class ProjectRepository {
  async listProjects({ actor, page, limit, search, status, sortBy, sortOrder }) {
    const filter = projectScope(actor);
    const clauses = [];
    if (Object.keys(filter).length) {clauses.push(filter);}
    if (status) {clauses.push({ status });}
    if (search) {
      const rx = new RegExp(escapeRegex(search), "i");
      clauses.push({ $or: [{ projectId: rx }, { projectCode: rx }, { projectName: rx }, { clientName: rx }] });
    }
    const query = clauses.length > 1 ? { $and: clauses } : clauses[0] || {};
    const allowed = new Set(["projectId", "projectCode", "projectName", "clientName", "status", "startDate", "expectedCompletionDate", "updatedAt"]);
    const key = allowed.has(sortBy) ? sortBy : "updatedAt";
    const direction = sortOrder === "asc" ? 1 : -1;
    const [items, total] = await Promise.all([
      Project.find(query).sort({ [key]: direction, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      Project.countDocuments(query),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }
  findProject(id) {
    if (mongoose.isValidObjectId(id)) {return Project.findById(id).lean();}
    return Project.findOne({ $or: [{ projectId: id }, { projectCode: id }] }).lean();
  }
  projectCodeExists(projectCode, excludingId) {
    const query = { projectCode: { $regex: `^${escapeRegex(projectCode)}$`, $options: "i" } };
    if (excludingId) {query._id = { $ne: excludingId };}
    return Project.exists(query);
  }
  findProjectManager(userId) { return User.findOne({ _id: userId, role: "Project Manager", accountStatus: "Active" }).select("_id").lean(); }
  listActiveManagers() { return User.find({ role: "Project Manager", accountStatus: "Active" }).select("_id name").sort({ name: 1 }).lean(); }
  listEligibleEmployees() { return Employee.find({ employmentStatus: "Active", onboardingStatus: "Active" }).select("_id employeeId firstName lastName department designation workingCalendarId").sort({ firstName: 1, lastName: 1 }).lean(); }
  createProject(fields) { return Project.create(fields); }
  updateProject(id, fields, history) {
    return Project.findByIdAndUpdate(id, { $set: fields, $push: { history } }, { new: true, runValidators: true }).lean();
  }
  appendProjectHistory(id, history) { return Project.updateOne({ _id: id }, { $push: { history } }); }
  async projectSummary(actor, today) {
    const scope = projectScope(actor);
    const projects = await Project.find(scope).select("_id status expectedCompletionDate projectId projectCode projectName").lean();
    const ids = projects.map((item) => item._id);
    const activeAssignments = ids.length ? await EmployeeAssignment.countDocuments({ projectId: { $in: ids }, status: "Active" }) : 0;
    const assignedEmployees = ids.length ? await EmployeeAssignment.distinct("employeeRecordId", { projectId: { $in: ids }, status: { $in: ["Active", "Scheduled"] } }) : [];
    const subProjectCount = ids.length ? await SubProject.countDocuments({ projectId: { $in: ids } }) : 0;
    const upcoming = projects.filter((item) => item.expectedCompletionDate && item.expectedCompletionDate >= new Date(`${today}T00:00:00.000Z`) && ["Active", "On Hold"].includes(item.status))
      .sort((a, b) => a.expectedCompletionDate - b.expectedCompletionDate).slice(0, 5);
    const counts = Object.fromEntries(["Draft", "Active", "On Hold", "Completed", "Cancelled", "Archived"].map((state) => [state, projects.filter((item) => item.status === state).length]));
    return { totalProjects: projects.length, counts, totalSubProjects: subProjectCount, activeAssignments, assignedEmployees: assignedEmployees.length, upcomingDeadlines: upcoming };
  }
  async listSubProjects(projectId, { page, limit, search, status }) {
    const filter = { projectId };
    if (status) {filter.status = status;}
    if (search) { const rx = new RegExp(escapeRegex(search), "i"); filter.$or = [{ subProjectId: rx }, { subProjectCode: rx }, { subProjectName: rx }, { subjectCategory: rx }]; }
    const [items, total] = await Promise.all([
      SubProject.find(filter).sort({ subProjectName: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      SubProject.countDocuments(filter),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }
  findSubProject(id) { return SubProject.findById(id).lean(); }
  createSubProject(fields) { return SubProject.create(fields); }
  updateSubProject(id, fields, history) {
    return SubProject.findByIdAndUpdate(id, { $set: fields, $push: { history } }, { new: true, runValidators: true }).lean();
  }
  subProjectHasHistory(id, projectId) {
    return Promise.all([
      EmployeeAssignment.exists({ subProjectId: id }),
      // Legacy Production records contain project but not sub-project references.
      // Conservatively preserve units once any production exists for the parent.
      Production.exists({ project: projectId }),
    ]).then(([assignment, production]) => Boolean(assignment || production));
  }
  hasSubProjectAssignments(id) { return EmployeeAssignment.exists({ subProjectId: id }); }
  hasOpenSubProjectAssignments(id) { return EmployeeAssignment.exists({ subProjectId: id, status: { $in: ["Scheduled", "Active", "Paused"] } }); }
  hasOpenProjectAssignments(id) { return EmployeeAssignment.exists({ projectId: id, status: { $in: ["Scheduled", "Active", "Paused"] } }); }
  listCalendars() { return WorkingCalendar.find({ status: "Active" }).select("calendarCode calendarName timeZone effectiveStartDate effectiveEndDate").sort({ calendarName: 1 }).lean(); }
  findCalendar(id) { return WorkingCalendar.findById(id).lean(); }
  findEligibleEmployee(id) {
    return Employee.findOne({ _id: id, employmentStatus: "Active", onboardingStatus: "Active" }).select("_id employeeId firstName lastName workingCalendarId").lean();
  }
  findEmployeeByUserId(userId) { return Employee.findOne({ userId }).select("_id").lean(); }
  findAssignment(id) { return EmployeeAssignment.findById(id).lean(); }
  listAssignments(projectId, { employeeRecordId, subProjectId, page, limit }) {
    const filter = { projectId };
    if (employeeRecordId) {filter.employeeRecordId = employeeRecordId;}
    if (subProjectId) {filter.subProjectId = subProjectId;}
    return this.assignmentPage(filter, page, limit);
  }
  listEmployeeAssignments(employeeRecordId, { page, limit }) {
    return this.assignmentPage({ employeeRecordId }, page, limit);
  }
  async assignmentPage(filter, page, limit) {
    const [items, total] = await Promise.all([
      EmployeeAssignment.find(filter).sort({ effectiveStartDate: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit)
        .populate("projectId", "projectId projectCode projectName status")
        .populate("subProjectId", "subProjectId subProjectCode subProjectName unitCode status")
        .populate("employeeRecordId", "employeeId firstName lastName")
        .populate("workingCalendarId", "calendarCode calendarName").lean(),
      EmployeeAssignment.countDocuments(filter),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }
  findOverlappingAssignment({ employeeRecordId, subProjectId, startDate, endDate, excludingId }) {
    const filter = {
      employeeRecordId, subProjectId,
      effectiveStartDate: { $lte: endDate || "9999-12-31" },
      $or: [{ effectiveEndDate: { $gte: startDate } }, { effectiveEndDate: { $exists: false } }, { effectiveEndDate: null }],
      status: { $nin: ["Cancelled", "Inactive"] },
    };
    if (excludingId) {filter._id = { $ne: excludingId };}
    return EmployeeAssignment.findOne(filter).select("_id assignmentId effectiveStartDate effectiveEndDate status").lean();
  }
  createAssignment(fields) { return EmployeeAssignment.create(fields); }
  async versionAssignmentTarget(oldAssignment, newAssignment, endDate, actorUserId, reason) {
    const session = await mongoose.startSession();
    let created;
    try {
      await session.withTransaction(async () => {
        const closed = await EmployeeAssignment.updateOne(
          { _id: oldAssignment._id, target: oldAssignment.target, $or: [{ effectiveEndDate: null }, { effectiveEndDate: { $exists: false } }, { effectiveEndDate: { $gte: newAssignment.effectiveStartDate } }] },
          { $set: { effectiveEndDate: endDate, status: "Completed", endedByUserId: actorUserId, endReason: reason } },
          { session, runValidators: true }
        );
        if (closed.modifiedCount !== 1) { const error = new Error("Assignment changed during target revision."); error.status = 409; error.code = "ASSIGNMENT_CONFLICT"; throw error; }
        [created] = await EmployeeAssignment.create([newAssignment], { session });
      });
      return created.toObject();
    } finally { await session.endSession(); }
  }
  async endAssignment(id, fields) {
    return EmployeeAssignment.findOneAndUpdate(
      { _id: id, status: { $in: ["Active", "Scheduled", "Paused"] } },
      { $set: fields }, { new: true, runValidators: true }
    ).lean();
  }
  updateAssignmentStatus(id, currentStatuses, fields) {
    return EmployeeAssignment.findOneAndUpdate(
      { _id: id, status: { $in: currentStatuses } },
      { $set: fields }, { new: true, runValidators: true }
    ).lean();
  }
  getProjectHistory(projectId, { page, limit }) {
    return Project.findById(projectId).select("history").lean().then((project) => {
      const history = [...(project?.history || [])].sort((a, b) => b.occurredAt - a.occurredAt);
      return { items: history.slice((page - 1) * limit, page * limit), total: history.length, page, limit, pages: Math.ceil(history.length / limit) };
    });
  }
}

module.exports = { ProjectRepository, projectScope, escapeRegex };
