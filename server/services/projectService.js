const crypto = require("node:crypto");
const mongoose = require("mongoose");
const AuditLog = require("../models/AuditLog");
const { ProjectRepository } = require("../repositories/projectRepository");
const Project = require("../models/Project");
const SubProject = require("../models/SubProject");
const EmployeeAssignment = require("../models/EmployeeAssignment");
const { isValidDateOnly } = require("../models/Employee");

const PROJECT_STATUSES = ["Draft", "Active", "On Hold", "Completed", "Cancelled", "Archived"];
const SUBPROJECT_STATUSES = ["Draft", "Active", "On Hold", "Completed", "Archived"];
const ASSIGNMENT_STATUSES = ["Scheduled", "Active", "Paused", "Completed", "Cancelled"];
const UNITS = ["Pages", "Questions", "Words", "Videos", "Lessons", "Screens", "Hours", "Units"];
const PROJECT_TRANSITIONS = {
  Draft: ["Active", "Cancelled"], Active: ["On Hold", "Completed", "Cancelled"],
  "On Hold": ["Active", "Completed", "Cancelled"], Completed: ["Archived"],
  Cancelled: ["Archived"], Archived: [],
};
const SUBPROJECT_TRANSITIONS = {
  Draft: ["Active", "On Hold"], Active: ["On Hold", "Completed"],
  "On Hold": ["Active", "Completed"], Completed: ["Archived"], Archived: [],
};
const ASSIGNMENT_TRANSITIONS = {
  Scheduled: ["Active", "Paused", "Cancelled"], Active: ["Paused", "Completed", "Cancelled"],
  Paused: ["Active", "Completed", "Cancelled"], Completed: [], Cancelled: [],
};

function fail(status, code, message) { const error = new Error(message); error.status = status; error.code = code; return error; }
function businessId(prefix) { return `${prefix}-${crypto.randomBytes(5).toString("hex").toUpperCase()}`; }
function text(value, field, max = 200, required = false) {
  if (typeof value !== "string") { if (required) {throw fail(400, "VALIDATION_ERROR", `${field} is required.`);} return undefined; }
  const result = value.trim();
  if ((required && !result) || result.length > max) {throw fail(400, "VALIDATION_ERROR", `${field} is invalid.`);}
  return result;
}
function date(value, field, required = false) {
  if ((value === undefined || value === null || value === "") && !required) {return undefined;}
  if (!isValidDateOnly(value)) {throw fail(400, "VALIDATION_ERROR", `${field} must be a valid YYYY-MM-DD date.`);}
  return new Date(`${value}T00:00:00.000Z`);
}
function dateString(value, field, required = false) {
  if ((value === undefined || value === null || value === "") && !required) {return undefined;}
  if (!isValidDateOnly(value)) {throw fail(400, "VALIDATION_ERROR", `${field} must be a valid YYYY-MM-DD date.`);}
  return value;
}
function utcToday(clock) { return clock().toISOString().slice(0, 10); }
function positiveDecimal(value) {
  if (typeof value !== "string" || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value) || !/[1-9]/.test(value)) {return false;}
  try { mongoose.Types.Decimal128.fromString(value); return true; } catch { return false; }
}
function actorOwns(project, actor) {
  if (actor.role === "Admin") {return true;}
  return String(project.projectManagerUserId || "") === String(actor.userId)
    || String(project.createdByUserId || "") === String(actor.userId);
}
function toDateApi(value) { return value instanceof Date ? value.toISOString().slice(0, 10) : value; }

async function writeAudit({ actorUserId, action, entityType, entityId, contextCode, session }) {
  const payload = {
    actorType: "User", actorUserId, action, entityType, entityId,
    occurredAt: new Date(), outcome: "SUCCESS",
    redactedChangeMetadata: { contextCode },
  };
  return AuditLog.create(session ? [payload] : payload, session ? { session } : undefined);
}

class ProjectService {
  constructor({ repository = new ProjectRepository(), audit = writeAudit, clock = () => new Date() } = {}) {
    this.repository = repository; this.audit = audit; this.clock = clock;
  }
  history(actorUserId, action, previousStatus, nextStatus) {
    return { action, actorUserId, occurredAt: this.clock(), ...(previousStatus ? { previousStatus } : {}), ...(nextStatus ? { nextStatus } : {}) };
  }
  async listProjects(query, actor) {
    const page = Number(query.page === undefined || query.page === "" ? 1 : query.page);
    const limit = Number(query.limit === undefined || query.limit === "" ? 20 : query.limit);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {throw fail(400, "VALIDATION_ERROR", "Page or page size is invalid.");}
    if (query.status && !PROJECT_STATUSES.includes(query.status)) {throw fail(400, "VALIDATION_ERROR", "Project status is invalid.");}
    const data = await this.repository.listProjects({
      actor, page, limit, search: typeof query.search === "string" ? query.search.trim().slice(0, 100) : "",
      status: query.status || "", sortBy: query.sortBy || "updatedAt", sortOrder: query.sortOrder || "desc",
    });
    return { ...data, items: data.items.map((item) => ({ ...item, startDate: toDateApi(item.startDate), expectedCompletionDate: toDateApi(item.expectedCompletionDate), actualCompletionDate: toDateApi(item.actualCompletionDate) })) };
  }
  async getProject(id, actor) {
    const project = await this.repository.findProject(id);
    if (!project) {throw fail(404, "PROJECT_NOT_FOUND", "Project was not found.");}
    if (!actorOwns(project, actor)) {throw fail(403, "FORBIDDEN", "You do not have access to this project.");}
    return { ...project, startDate: toDateApi(project.startDate), expectedCompletionDate: toDateApi(project.expectedCompletionDate), actualCompletionDate: toDateApi(project.actualCompletionDate) };
  }
  async createProject(input, actor) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {throw fail(400, "VALIDATION_ERROR", "Project details are required.");}
    const allowed = new Set(["projectCode", "projectName", "clientName", "projectDescription", "startDate", "expectedCompletionDate", "projectManagerUserId"]);
    if (Object.keys(input).some((key) => !allowed.has(key))) {throw fail(400, "FIELD_NOT_ALLOWED", "One or more project fields are not editable.");}
    const projectCode = text(input.projectCode, "projectCode", 40, true).toUpperCase();
    const fields = {
      projectId: businessId("PRJ"), projectCode,
      projectName: text(input.projectName, "projectName", 180, true),
      clientName: text(input.clientName, "clientName", 180, true),
      projectDescription: text(input.projectDescription, "projectDescription", 4000) || "",
      startDate: date(input.startDate, "startDate", true),
      expectedCompletionDate: date(input.expectedCompletionDate, "expectedCompletionDate", true),
      status: "Draft", createdByUserId: actor.userId,
    };
    if (fields.expectedCompletionDate < fields.startDate) {throw fail(400, "VALIDATION_ERROR", "Expected completion cannot precede the project start date.");}
    if (this.repository.projectCodeExists && await this.repository.projectCodeExists(projectCode)) {throw fail(409, "DUPLICATE_PROJECT_CODE", "A project already uses this code.");}
    if (actor.role === "Project Manager") {
      if (input.projectManagerUserId && String(input.projectManagerUserId) !== String(actor.userId)) {throw fail(403, "FORBIDDEN", "Project Managers cannot assign project ownership to another account.");}
      fields.projectManagerUserId = actor.userId;
    } else if (input.projectManagerUserId) {
      if (!mongoose.isValidObjectId(input.projectManagerUserId)) {throw fail(400, "VALIDATION_ERROR", "Project Manager account reference is invalid.");}
      const manager = await this.repository.findProjectManager(input.projectManagerUserId);
      if (!manager) {throw fail(400, "INVALID_PROJECT_MANAGER", "Select an active Project Manager account.");}
      fields.projectManagerUserId = manager._id;
    }
    const project = await this.repository.createProject({ ...fields, history: [this.history(actor.userId, "PROJECT_CREATED", null, "Draft")] });
    await this.audit({ actorUserId: actor.userId, action: "PROJECT_CREATED", entityType: "Project", entityId: project._id, contextCode: "PROJECT_CREATED" });
    return project;
  }
  async updateProject(id, input, actor) {
    const current = await this.getProject(id, actor);
    const allowed = new Set(["projectName", "clientName", "projectDescription", "startDate", "expectedCompletionDate", "actualCompletionDate", "projectManagerUserId"]);
    if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some((key) => !allowed.has(key))) {throw fail(400, "FIELD_NOT_ALLOWED", "One or more project fields are not editable.");}
    if (actor.role !== "Admin" && Object.hasOwn(input, "projectManagerUserId")) {throw fail(403, "FORBIDDEN", "Only Admin can assign a Project Manager.");}
    const fields = {};
    for (const key of ["projectName", "clientName", "projectDescription"]) {if (input[key] !== undefined) {fields[key] = text(input[key], key, key === "projectDescription" ? 4000 : 180, key !== "projectDescription");}}
    for (const key of ["startDate", "expectedCompletionDate", "actualCompletionDate"]) {if (input[key] !== undefined) {fields[key] = date(input[key], key, key !== "actualCompletionDate");}}
    if (input.projectManagerUserId !== undefined) {
      if (input.projectManagerUserId === null || input.projectManagerUserId === "") {fields.projectManagerUserId = null;}
      else {
        if (!mongoose.isValidObjectId(input.projectManagerUserId)) {throw fail(400, "VALIDATION_ERROR", "Project Manager account reference is invalid.");}
        const manager = await this.repository.findProjectManager(input.projectManagerUserId);
        if (!manager) {throw fail(400, "INVALID_PROJECT_MANAGER", "Select an active Project Manager account.");}
        fields.projectManagerUserId = manager._id;
      }
    }
    const start = fields.startDate || new Date(`${current.startDate}T00:00:00.000Z`);
    const expected = fields.expectedCompletionDate || new Date(`${current.expectedCompletionDate}T00:00:00.000Z`);
    if (expected < start) {throw fail(400, "VALIDATION_ERROR", "Expected completion cannot precede the project start date.");}
    if (fields.actualCompletionDate && fields.actualCompletionDate < start) {throw fail(400, "VALIDATION_ERROR", "Actual completion cannot precede the project start date.");}
    if (!Object.keys(fields).length) {throw fail(400, "VALIDATION_ERROR", "Provide at least one project field to update.");}
    const action = Object.hasOwn(fields, "projectManagerUserId") ? "MANAGER_ASSIGNED" : "PROJECT_UPDATED";
    const updated = await this.repository.updateProject(current._id, fields, this.history(actor.userId, action));
    await this.audit({ actorUserId: actor.userId, action: "PROJECT_UPDATED", entityType: "Project", entityId: current._id, contextCode: action });
    return updated;
  }
  async setProjectStatus(id, status, actor) {
    if (!PROJECT_STATUSES.includes(status)) {throw fail(400, "VALIDATION_ERROR", "Project status is invalid.");}
    const current = await this.getProject(id, actor);
    if (!PROJECT_TRANSITIONS[current.status]?.includes(status)) {throw fail(409, "INVALID_TRANSITION", `Project cannot change from ${current.status} to ${status}.`);}
    if (["Completed", "Cancelled", "Archived"].includes(status) && await this.repository.hasOpenProjectAssignments?.(current._id)) {throw fail(409, "OPEN_ASSIGNMENTS", "End or cancel scheduled, active and paused assignments before changing the project to this status.");}
    const fields = { status };
    if (status === "Completed") {fields.actualCompletionDate = this.clock();}
    const updated = await this.repository.updateProject(current._id, fields, this.history(actor.userId, status === "Archived" ? "PROJECT_ARCHIVED" : "STATUS_CHANGED", current.status, status));
    await this.audit({ actorUserId: actor.userId, action: "PROJECT_STATUS_CHANGED", entityType: "Project", entityId: current._id, contextCode: `STATUS_${status.toUpperCase().replaceAll(" ", "_")}` });
    return updated;
  }
  async summary(actor) { return this.repository.projectSummary(actor, utcToday(this.clock)); }
  async projectSummary(id, actor) {
    const project = await this.getProject(id, actor);
    const [subprojects, assignments] = await Promise.all([
      this.repository.listSubProjects(project._id, { page: 1, limit: 1, search: "", status: "" }),
      this.repository.listAssignments(project._id, { page: 1, limit: 1 }),
    ]);
    return { project, subProjectCount: subprojects.total, assignmentCount: assignments.total };
  }
  async projectHistory(id, query, actor) {
    const project = await this.getProject(id, actor);
    const page = Number(query.page || 1), limit = Number(query.limit || 50);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {throw fail(400, "VALIDATION_ERROR", "Page or page size is invalid.");}
    return this.repository.getProjectHistory(project._id, { page, limit });
  }
  async listSubProjects(projectId, query, actor) {
    const project = await this.getProject(projectId, actor);
    const page = Number(query.page || 1), limit = Number(query.limit || 20);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {throw fail(400, "VALIDATION_ERROR", "Page or page size is invalid.");}
    if (query.status && !SUBPROJECT_STATUSES.includes(query.status)) {throw fail(400, "VALIDATION_ERROR", "Sub-project status is invalid.");}
    return this.repository.listSubProjects(project._id, { page, limit, search: text(query.search, "search", 100) || "", status: query.status || "" });
  }
  async getSubProject(id, actor) {
    if (!mongoose.isValidObjectId(id)) {throw fail(400, "INVALID_SUBPROJECT_ID", "Sub-project was not found.");}
    const subProject = await this.repository.findSubProject(id);
    if (!subProject) {throw fail(404, "SUBPROJECT_NOT_FOUND", "Sub-project was not found.");}
    const project = await this.getProject(String(subProject.projectId), actor);
    return { subProject, project };
  }
  async createSubProject(projectId, input, actor) {
    const project = await this.getProject(projectId, actor);
    if (!input || typeof input !== "object" || Array.isArray(input)) {throw fail(400, "VALIDATION_ERROR", "Sub-project details are required.");}
    const allowed = new Set(["subProjectCode", "subProjectName", "description", "subjectCategory", "unitCode", "effectiveStartDate", "effectiveEndDate", "status"]);
    if (Object.keys(input).some((key) => !allowed.has(key))) {throw fail(400, "FIELD_NOT_ALLOWED", "One or more sub-project fields are not editable.");}
    if (!["Active", "Draft"].includes(project.status)) {throw fail(409, "PROJECT_NOT_ASSIGNABLE", "Sub-projects can be created only for a draft or active project.");}
    if (!UNITS.includes(input.unitCode)) {throw fail(400, "INVALID_UNIT", "Select a supported unit of measurement.");}
    const start = dateString(input.effectiveStartDate, "effectiveStartDate", true);
    const end = dateString(input.effectiveEndDate, "effectiveEndDate");
    if (end && end < start) {throw fail(400, "VALIDATION_ERROR", "Sub-project end date cannot precede its start date.");}
    const projectStart = dateString(project.startDate, "project.startDate", true);
    const projectEnd = dateString(project.expectedCompletionDate, "project.expectedCompletionDate", true);
    if (start < projectStart || start > projectEnd || (end && end > projectEnd)) {throw fail(400, "SUBPROJECT_OUT_OF_RANGE", "Sub-project dates must fall within the project period.");}
    const code = (text(input.subProjectCode, "subProjectCode", 40) || businessId("SP")).toUpperCase();
    const status = input.status || "Draft";
    if (!SUBPROJECT_STATUSES.includes(status)) {throw fail(400, "VALIDATION_ERROR", "Sub-project status is invalid.");}
    const now = this.clock();
    const created = await this.repository.createSubProject({
      subProjectId: businessId("SUB"), projectId: project._id, subProjectCode: code,
      subProjectName: text(input.subProjectName, "subProjectName", 180, true),
      description: text(input.description, "description", 4000) || "",
      subjectCategory: text(input.subjectCategory, "subjectCategory", 160) || "",
      unitCode: input.unitCode, effectiveStartDate: start, effectiveEndDate: end, status,
      history: [{ action: "SUBPROJECT_CREATED", actorUserId: actor.userId, occurredAt: now, nextStatus: status }],
    });
    await this.repository.appendProjectHistory(project._id, this.history(actor.userId, "SUBPROJECT_CREATED"));
    await this.audit({ actorUserId: actor.userId, action: "SUBPROJECT_CREATED", entityType: "SubProject", entityId: created._id, contextCode: "SUBPROJECT_CREATED" });
    return created;
  }
  async updateSubProject(id, input, actor) {
    const { subProject, project } = await this.getSubProject(id, actor);
    const allowed = new Set(["subProjectName", "description", "subjectCategory", "unitCode", "effectiveStartDate", "effectiveEndDate"]);
    if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some((key) => !allowed.has(key))) {throw fail(400, "FIELD_NOT_ALLOWED", "One or more sub-project fields are not editable here.");}
    const fields = {};
    if (input.subProjectName !== undefined) {fields.subProjectName = text(input.subProjectName, "subProjectName", 180, true);}
    if (input.description !== undefined) {fields.description = text(input.description, "description", 4000) || "";}
    if (input.subjectCategory !== undefined) {fields.subjectCategory = text(input.subjectCategory, "subjectCategory", 160) || "";}
    if (input.unitCode !== undefined) {
      if (!UNITS.includes(input.unitCode)) {throw fail(400, "INVALID_UNIT", "Select a supported unit of measurement.");}
      if (input.unitCode !== subProject.unitCode && await this.repository.subProjectHasHistory(subProject._id, project._id)) {throw fail(409, "UNIT_IN_USE", "The unit cannot change after assignment history or parent-project production exists.");}
      fields.unitCode = input.unitCode;
    }
    if (input.effectiveStartDate !== undefined) {fields.effectiveStartDate = dateString(input.effectiveStartDate, "effectiveStartDate", true);}
    if (input.effectiveEndDate !== undefined) {fields.effectiveEndDate = dateString(input.effectiveEndDate, "effectiveEndDate");}
    const start = fields.effectiveStartDate || subProject.effectiveStartDate;
    const end = fields.effectiveEndDate === undefined ? subProject.effectiveEndDate : fields.effectiveEndDate;
    if (end && end < start) {throw fail(400, "VALIDATION_ERROR", "Sub-project end date cannot precede its start date.");}
    const projectStart = dateString(project.startDate, "project.startDate", true);
    const projectEnd = dateString(project.expectedCompletionDate, "project.expectedCompletionDate", true);
    if (start < projectStart || start > projectEnd || (end && end > projectEnd)) {throw fail(400, "SUBPROJECT_OUT_OF_RANGE", "Sub-project dates must fall within the project period.");}
    if ((fields.effectiveStartDate !== undefined || fields.effectiveEndDate !== undefined) && await this.repository.hasSubProjectAssignments?.(subProject._id)) {throw fail(409, "SUBPROJECT_DATES_IN_USE", "Sub-project dates cannot change after assignment history exists.");}
    if (!Object.keys(fields).length) {throw fail(400, "VALIDATION_ERROR", "Provide at least one sub-project field to update.");}
    const history = { action: "SUBPROJECT_UPDATED", actorUserId: actor.userId, occurredAt: this.clock() };
    const updated = await this.repository.updateSubProject(subProject._id, fields, history);
    await this.repository.appendProjectHistory(project._id, this.history(actor.userId, "SUBPROJECT_UPDATED"));
    await this.audit({ actorUserId: actor.userId, action: "SUBPROJECT_UPDATED", entityType: "SubProject", entityId: subProject._id, contextCode: "SUBPROJECT_UPDATED" });
    return updated;
  }
  async setSubProjectStatus(id, status, actor) {
    if (!SUBPROJECT_STATUSES.includes(status)) {throw fail(400, "VALIDATION_ERROR", "Sub-project status is invalid.");}
    const { subProject, project } = await this.getSubProject(id, actor);
    if (!SUBPROJECT_TRANSITIONS[subProject.status]?.includes(status)) {throw fail(409, "INVALID_TRANSITION", `Sub-project cannot change from ${subProject.status} to ${status}.`);}
    if (["Completed", "Archived"].includes(status) && await this.repository.hasOpenSubProjectAssignments?.(subProject._id)) {throw fail(409, "OPEN_ASSIGNMENTS", "End or cancel open assignments before completing or archiving this sub-project.");}
    const action = status === "Archived" ? "SUBPROJECT_ARCHIVED" : "STATUS_CHANGED";
    const updated = await this.repository.updateSubProject(subProject._id, { status }, { action, actorUserId: actor.userId, occurredAt: this.clock(), previousStatus: subProject.status, nextStatus: status });
    await this.repository.appendProjectHistory(project._id, this.history(actor.userId, status === "Archived" ? "SUBPROJECT_ARCHIVED" : "SUBPROJECT_UPDATED", subProject.status, status));
    await this.audit({ actorUserId: actor.userId, action: `SUBPROJECT_${status.toUpperCase().replaceAll(" ", "_")}`, entityType: "SubProject", entityId: subProject._id, contextCode: action });
    return updated;
  }
  async listAssignments(projectId, query, actor) {
    const project = await this.getProject(projectId, actor);
    const page = Number(query.page || 1), limit = Number(query.limit || 50);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {throw fail(400, "VALIDATION_ERROR", "Page or page size is invalid.");}
    const subProjectId = query.subProjectId;
    if (subProjectId && !mongoose.isValidObjectId(subProjectId)) {throw fail(400, "VALIDATION_ERROR", "Sub-project reference is invalid.");}
    const filters = { page, limit };
    const result = await this.repository.listAssignments(project._id, { ...filters, ...(subProjectId ? { subProjectId } : {}) });
    return { ...result, items: result.items.map((item) => ({ ...item, target: item.target?.toString?.() || item.target })) };
  }
  async createAssignment(projectId, input, actor) {
    const project = await this.getProject(projectId, actor);
    if (!input || typeof input !== "object" || Array.isArray(input)) {throw fail(400, "VALIDATION_ERROR", "Assignment details are required.");}
    const allowed = new Set(["employeeRecordId", "subProjectId", "workingCalendarId", "target", "effectiveStartDate", "effectiveEndDate"]);
    if (Object.keys(input).some((key) => !allowed.has(key))) {throw fail(400, "FIELD_NOT_ALLOWED", "One or more assignment fields are not editable.");}
    for (const key of ["employeeRecordId", "subProjectId"]) {if (!mongoose.isValidObjectId(input[key])) {throw fail(400, "VALIDATION_ERROR", `${key} reference is invalid.`);}}
    if (input.workingCalendarId && !mongoose.isValidObjectId(input.workingCalendarId)) {throw fail(400, "VALIDATION_ERROR", "Working calendar reference is invalid.");}
    const start = dateString(input.effectiveStartDate, "effectiveStartDate", true);
    const end = dateString(input.effectiveEndDate, "effectiveEndDate");
    if (start < utcToday(this.clock)) {throw fail(400, "INVALID_ASSIGNMENT_DATE", "New assignments cannot start in the past.");}
    if (end && end < start) {throw fail(400, "VALIDATION_ERROR", "Assignment end date cannot precede its start date.");}
    if (!positiveDecimal(input.target)) {throw fail(400, "INVALID_TARGET", "Daily target must be a positive decimal string.");}
    const eligible = await this.repository.findEligibleEmployee(input.employeeRecordId);
    if (!eligible) {throw fail(409, "EMPLOYEE_NOT_ELIGIBLE", "Only employees with active and approved employment can be assigned.");}
    const subProject = await this.repository.findSubProject(input.subProjectId);
    if (!subProject || String(subProject.projectId) !== String(project._id)) {throw fail(400, "INVALID_SUBPROJECT", "Sub-project must belong to the selected project.");}
    if (!(["Active", "Draft"].includes(project.status)) || !(["Active", "Draft"].includes(subProject.status))) {throw fail(409, "PROJECT_NOT_ASSIGNABLE", "Project and sub-project must be active or eligible for a future scheduled assignment.");}
    if (subProject.unitCode !== input.unitCode && input.unitCode !== undefined) {throw fail(400, "UNIT_MISMATCH", "Assignment unit must match the sub-project's canonical unit.");}
    if (project.status === "Draft" && start <= utcToday(this.clock)) {throw fail(409, "PROJECT_NOT_ASSIGNABLE", "Draft projects only accept future scheduled assignments.");}
    if (subProject.status === "Draft" && start <= utcToday(this.clock)) {throw fail(409, "PROJECT_NOT_ASSIGNABLE", "Draft sub-projects only accept future scheduled assignments.");}
    const calendarId = input.workingCalendarId || eligible.workingCalendarId;
    if (!calendarId) {throw fail(409, "WORKING_CALENDAR_REQUIRED", "Choose an active working calendar before assigning this employee.");}
    const calendar = await this.repository.findCalendar(calendarId);
    if (!calendar || calendar.status !== "Active" || calendar.effectiveStartDate > start || (calendar.effectiveEndDate && calendar.effectiveEndDate < (end || start))) {throw fail(400, "INVALID_WORKING_CALENDAR", "Working calendar must be active for the full assignment period.");}
    if (subProject.effectiveStartDate > start || (subProject.effectiveEndDate && subProject.effectiveEndDate < (end || start))) {throw fail(400, "SUBPROJECT_OUT_OF_RANGE", "Assignment dates must fall within the sub-project period.");}
    const overlap = await this.repository.findOverlappingAssignment({ employeeRecordId: eligible._id, subProjectId: subProject._id, startDate: start, endDate: end });
    if (overlap) {throw fail(409, "ASSIGNMENT_OVERLAP", "This employee already has an overlapping assignment to this sub-project.");}
    const now = this.clock();
    const assignment = await this.repository.createAssignment({
      assignmentId: businessId("ASN"), employeeRecordId: eligible._id, projectId: project._id, subProjectId: subProject._id,
      workingCalendarId: calendar._id, target: input.target, unitCode: subProject.unitCode,
      effectiveStartDate: start, ...(end ? { effectiveEndDate: end } : {}),
      status: start > utcToday(this.clock) ? "Scheduled" : "Active", assignedByUserId: actor.userId,
    });
    await this.repository.appendProjectHistory(project._id, this.history(actor.userId, "ASSIGNMENT_CREATED"));
    await this.audit({ actorUserId: actor.userId, action: "EMPLOYEE_ASSIGNED", entityType: "EmployeeAssignment", entityId: assignment._id, contextCode: "ASSIGNMENT_CREATED" });
    return assignment;
  }
  async getAssignment(id, actor) {
    if (!mongoose.isValidObjectId(id)) {throw fail(400, "INVALID_ASSIGNMENT_ID", "Assignment was not found.");}
    const assignment = await this.repository.findAssignment(id);
    if (!assignment) {throw fail(404, "ASSIGNMENT_NOT_FOUND", "Assignment was not found.");}
    if (actor.role === "Employee") {
      const employee = await this.repository.findEmployeeByUserId(actor.userId);
      if (!employee || String(assignment.employeeRecordId) !== String(employee._id)) {throw fail(403, "FORBIDDEN", "You cannot access another employee's assignment.");}
    } else {
      await this.getProject(String(assignment.projectId), actor);
    }
    return assignment;
  }
  async reviseAssignmentTarget(id, input, actor) {
    const old = await this.getAssignment(id, actor);
    if (actor.role === "Employee") {throw fail(403, "FORBIDDEN", "Employees cannot change targets.");}
    const start = dateString(input?.effectiveStartDate, "effectiveStartDate", true);
    if (!positiveDecimal(input?.target)) {throw fail(400, "INVALID_TARGET", "Daily target must be a positive decimal string.");}
    if (start <= old.effectiveStartDate) {throw fail(409, "TARGET_REVISION_DATE", "A revised target must start after the current version's start date.");}
    if (old.effectiveEndDate && start > old.effectiveEndDate) {throw fail(400, "TARGET_REVISION_DATE", "Target revision date falls after the assignment period.");}
    if (["Completed", "Cancelled", "Inactive"].includes(old.status)) {throw fail(409, "ASSIGNMENT_CLOSED", "A closed assignment target cannot be revised.");}
    const previousEnd = new Date(`${start}T00:00:00.000Z`);
    previousEnd.setUTCDate(previousEnd.getUTCDate() - 1);
    const endDate = previousEnd.toISOString().slice(0, 10);
    const overlap = await this.repository.findOverlappingAssignment({
      employeeRecordId: old.employeeRecordId, subProjectId: old.subProjectId,
      startDate: start, endDate: old.effectiveEndDate, excludingId: old._id,
    });
    if (overlap) {throw fail(409, "ASSIGNMENT_OVERLAP", "The revised assignment would overlap another employee assignment.");}
    const revised = await this.repository.versionAssignmentTarget(old, {
      assignmentId: businessId("ASN"), employeeRecordId: old.employeeRecordId, projectId: old.projectId,
      subProjectId: old.subProjectId, workingCalendarId: old.workingCalendarId, target: input.target,
      unitCode: old.unitCode, effectiveStartDate: start, ...(old.effectiveEndDate ? { effectiveEndDate: old.effectiveEndDate } : {}),
      status: start > utcToday(this.clock) ? "Scheduled" : "Active", assignedByUserId: actor.userId,
      supersedesAssignmentId: old._id,
    }, endDate, actor.userId, "Target revised");
    await this.repository.appendProjectHistory(old.projectId, this.history(actor.userId, "TARGET_CHANGED"));
    await this.audit({ actorUserId: actor.userId, action: "ASSIGNMENT_TARGET_CHANGED", entityType: "EmployeeAssignment", entityId: revised._id, contextCode: "TARGET_VERSION_CREATED" });
    return revised;
  }
  async changeAssignmentStatus(id, status, reason, actor) {
    const assignment = await this.getAssignment(id, actor);
    if (actor.role === "Employee") {throw fail(403, "FORBIDDEN", "Employees cannot change assignments.");}
    if (!ASSIGNMENT_STATUSES.includes(status) || !ASSIGNMENT_TRANSITIONS[assignment.status]?.includes(status)) {throw fail(409, "INVALID_TRANSITION", "Assignment status transition is not allowed.");}
    if (["Active", "Completed"].includes(status) && utcToday(this.clock) < assignment.effectiveStartDate) {throw fail(409, "ASSIGNMENT_NOT_STARTED", "A scheduled assignment cannot be activated or completed before its start date.");}
    if (status === "Cancelled" && !text(reason, "reason", 500, true)) {throw fail(400, "VALIDATION_ERROR", "A reason is required to cancel an assignment.");}
    const fields = { status, ...(reason ? { endReason: text(reason, "reason", 500) } : {}) };
    if (["Completed", "Cancelled"].includes(status)) {
      fields.endedByUserId = actor.userId;
      if (status === "Completed") {fields.effectiveEndDate = assignment.effectiveEndDate && assignment.effectiveEndDate < utcToday(this.clock) ? assignment.effectiveEndDate : utcToday(this.clock);}
      if (status === "Cancelled" && assignment.effectiveStartDate <= utcToday(this.clock)) {fields.effectiveEndDate = assignment.effectiveEndDate && assignment.effectiveEndDate < utcToday(this.clock) ? assignment.effectiveEndDate : utcToday(this.clock);}
    }
    const updated = await this.repository.updateAssignmentStatus(assignment._id, [assignment.status], fields);
    if (!updated) {throw fail(409, "ASSIGNMENT_CONFLICT", "Assignment changed before this request could be saved.");}
    await this.repository.appendProjectHistory(assignment.projectId, this.history(actor.userId, "ASSIGNMENT_ENDED"));
    await this.audit({ actorUserId: actor.userId, action: "ASSIGNMENT_STATUS_CHANGED", entityType: "EmployeeAssignment", entityId: assignment._id, contextCode: `ASSIGNMENT_${status.toUpperCase()}` });
    return updated;
  }
  async myAssignments(query, actor) {
    if (actor.role !== "Employee") {throw fail(403, "FORBIDDEN", "This endpoint is for employees only.");}
    const employee = await this.repository.findEmployeeByUserId(actor.userId);
    if (!employee) {throw fail(404, "EMPLOYEE_NOT_FOUND", "No employee record is linked to this account.");}
    const page = Number(query.page || 1), limit = Number(query.limit || 50);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {throw fail(400, "VALIDATION_ERROR", "Page or page size is invalid.");}
    const result = await this.repository.listEmployeeAssignments(employee._id, { page, limit });
    return { ...result, items: result.items.map((item) => ({ ...item, target: item.target?.toString?.() || item.target })) };
  }
  async calendars(actor) {
    if (!["Admin", "Project Manager"].includes(actor.role)) {throw fail(403, "FORBIDDEN", "You do not have access to working calendars.");}
    return this.repository.listCalendars();
  }
  async eligibleEmployees(actor) {
    if (!["Admin", "Project Manager"].includes(actor.role)) {throw fail(403, "FORBIDDEN", "You do not have access to assignable employee records.");}
    return this.repository.listEligibleEmployees();
  }
  async managers(actor) {
    if (actor.role !== "Admin") {throw fail(403, "FORBIDDEN", "Only Admin can assign Project Managers to projects.");}
    return this.repository.listActiveManagers ? this.repository.listActiveManagers() : [];
  }
}

module.exports = {
  ProjectService, PROJECT_STATUSES, SUBPROJECT_STATUSES, ASSIGNMENT_STATUSES, UNITS,
  PROJECT_TRANSITIONS, SUBPROJECT_TRANSITIONS, ASSIGNMENT_TRANSITIONS, positiveDecimal, actorOwns, businessId,
};
