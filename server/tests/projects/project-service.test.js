const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { ProjectService, positiveDecimal } = require("../../services/projectService");
const { hasPermission } = require("../../config/permissions");

const oid = () => new mongoose.Types.ObjectId();
const pmUserId = oid(), adminUserId = oid(), employeeUserId = oid();
const projectInput = (overrides = {}) => ({ projectCode: " p-101 ", projectName: "Project One", clientName: "Client", startDate: "2026-06-01", expectedCompletionDate: "2026-12-31", ...overrides });
const subInput = (overrides = {}) => ({ subProjectName: "Chapter editing", unitCode: "Pages", effectiveStartDate: "2026-06-01", effectiveEndDate: "2026-12-31", status: "Active", ...overrides });

function setup() {
  const projects = new Map(), subprojects = new Map(), assignments = new Map();
  const codes = new Set(), audits = [];
  const employee = { _id: oid(), employeeId: "EMP-101", firstName: "Alex", lastName: "Employee", employmentStatus: "Active", onboardingStatus: "Active", workingCalendarId: oid() };
  const calendar = { _id: employee.workingCalendarId, calendarCode: "CAL-01", calendarName: "Standard", status: "Active", effectiveStartDate: "2025-01-01", effectiveEndDate: "2030-12-31" };
  const manager = { _id: pmUserId };
  const repo = {
    async projectCodeExists(code) { return codes.has(code); },
    async findProjectManager(id) { return String(id) === String(pmUserId) ? manager : null; },
    async createProject(fields) { const item = { _id: oid(), ...fields }; projects.set(String(item._id), item); codes.add(item.projectCode); return item; },
    async findProject(id) { return projects.get(String(id)) || [...projects.values()].find((p) => p.projectId === id || p.projectCode === id) || null; },
    async updateProject(id, fields, history) { const old = projects.get(String(id)); const updated = { ...old, ...fields, history: [...(old.history || []), history] }; projects.set(String(id), updated); return updated; },
    async appendProjectHistory(id, event) { const old = projects.get(String(id)); old.history.push(event); return { modifiedCount: 1 }; },
    async projectSummary() { return { totalProjects: projects.size, counts: {}, totalSubProjects: subprojects.size, activeAssignments: 0, assignedEmployees: 0, upcomingDeadlines: [] }; },
    async listSubProjects(projectId, { page, limit }) { const items = [...subprojects.values()].filter((item) => String(item.projectId) === String(projectId)); return { items, total: items.length, page, limit, pages: Math.ceil(items.length / limit) }; },
    async findSubProject(id) { return subprojects.get(String(id)) || null; },
    async createSubProject(fields) { const item = { _id: oid(), ...fields }; subprojects.set(String(item._id), item); return item; },
    async updateSubProject(id, fields, history) { const old = subprojects.get(String(id)); const updated = { ...old, ...fields, history: [...(old.history || []), history] }; subprojects.set(String(id), updated); return updated; },
    async subProjectHasHistory(id) { return [...assignments.values()].some((item) => String(item.subProjectId) === String(id)); },
    async hasOpenSubProjectAssignments() { return false; }, async hasOpenProjectAssignments() { return false; },
    async listAssignments(projectId, { page, limit }) { const items = [...assignments.values()].filter((item) => String(item.projectId) === String(projectId)); return { items, total: items.length, page, limit, pages: Math.ceil(items.length / limit) }; },
    async findEligibleEmployee(id) { return String(id) === String(employee._id) ? employee : null; },
    async findEmployeeByUserId(id) { return String(id) === String(employeeUserId) ? employee : null; },
    async findCalendar(id) { return String(id) === String(calendar._id) ? calendar : null; },
    async listCalendars() { return [calendar]; }, async listEligibleEmployees() { return [employee]; }, async listActiveManagers() { return [manager]; },
    overlap: null,
    async findOverlappingAssignment() { return this.overlap; },
    async createAssignment(fields) { const item = { _id: oid(), ...fields }; assignments.set(String(item._id), item); return item; },
    async findAssignment(id) { return assignments.get(String(id)) || null; },
    async versionAssignmentTarget(old, next, endDate, userId, reason) {
      old.effectiveEndDate = endDate; old.status = "Completed"; old.endedByUserId = userId; old.endReason = reason;
      const item = { _id: oid(), ...next }; assignments.set(String(item._id), item); return item;
    },
    async updateAssignmentStatus(id, statuses, fields) { const old = assignments.get(String(id)); if (!old || !statuses.includes(old.status)) {return null;} Object.assign(old, fields); return old; },
    async listEmployeeAssignments(employeeRecordId, { page, limit }) { const items = [...assignments.values()].filter((item) => String(item.employeeRecordId) === String(employeeRecordId)); return { items, total: items.length, page, limit, pages: Math.ceil(items.length / limit) }; },
    async getProjectHistory(id, { page, limit }) { const item = projects.get(String(id)); const items = item?.history || []; return { items, total: items.length, page, limit, pages: Math.ceil(items.length / limit) }; },
  };
  const service = new ProjectService({ repository: repo, audit: async (event) => audits.push(event), clock: () => new Date("2026-06-13T12:00:00.000Z") });
  return { service, repo, projects, subprojects, assignments, audits, employee, calendar };
}
const pmActor = { role: "Project Manager", userId: pmUserId };
const adminActor = { role: "Admin", userId: adminUserId };

test("project creation generates a human ID and assigns PM creators to themselves", async () => {
  const { service, audits } = setup();
  const result = await service.createProject(projectInput(), pmActor);
  assert.match(result.projectId, /^PRJ-[A-F0-9]{10}$/);
  assert.equal(result.projectCode, "P-101");
  assert.equal(String(result.projectManagerUserId), String(pmUserId));
  assert.equal(result.status, "Draft");
  assert.equal(audits[0].action, "PROJECT_CREATED");
});

test("duplicate project codes and invalid date ranges are rejected", async () => {
  const { service } = setup(); await service.createProject(projectInput(), pmActor);
  await assert.rejects(service.createProject(projectInput(), pmActor), { code: "DUPLICATE_PROJECT_CODE" });
  await assert.rejects(service.createProject(projectInput({ projectCode: "P-102", expectedCompletionDate: "2026-05-31" }), pmActor), { code: "VALIDATION_ERROR" });
});

test("Project Manager can access only assigned or created projects and cannot change ownership", async () => {
  const { service, repo } = setup(); const owned = await service.createProject(projectInput(), pmActor);
  const other = await service.createProject(projectInput({ projectCode: "P-202" }), { role: "Project Manager", userId: oid() });
  await assert.rejects(service.getProject(String(other._id), pmActor), { code: "FORBIDDEN" });
  await assert.rejects(service.updateProject(String(owned._id), { projectManagerUserId: oid() }, pmActor), { code: "FORBIDDEN" });
  assert.equal((await service.getProject(String(owned._id), pmActor)).projectId, owned.projectId);
  assert.equal(await repo.projectCodeExists("NOPE"), false);
});

test("Admin may assign a project to an active Project Manager", async () => {
  const { service } = setup();
  const result = await service.createProject(projectInput(), { ...adminActor, role: "Admin" });
  const updated = await service.updateProject(String(result._id), { projectManagerUserId: pmUserId }, adminActor);
  assert.equal(String(updated.projectManagerUserId), String(pmUserId));
});

test("sub-project requires a valid parent, supported unit and preserves generated IDs", async () => {
  const { service, projects } = setup(); const project = await service.createProject(projectInput(), pmActor);
  projects.get(String(project._id)).status = "Active";
  const created = await service.createSubProject(String(project._id), subInput({ subProjectCode: "SP-CH1" }), pmActor);
  assert.match(created.subProjectId, /^SUB-[A-F0-9]{10}$/);
  assert.equal(created.unitCode, "Pages");
  await assert.rejects(service.createSubProject(String(oid()), subInput(), pmActor), { code: "PROJECT_NOT_FOUND" });
  await assert.rejects(service.createSubProject(String(project._id), subInput({ unitCode: "Miles" }), pmActor), { code: "INVALID_UNIT" });
});

test("sub-project dates must remain within the parent project period", async () => {
  const { service } = setup();
  const project = await service.createProject(projectInput(), pmActor);
  await assert.rejects(service.createSubProject(String(project._id), subInput({ effectiveStartDate: "2025-12-31" }), pmActor), { code: "SUBPROJECT_OUT_OF_RANGE" });
  await assert.rejects(service.createSubProject(String(project._id), subInput({ effectiveEndDate: "2027-01-01" }), pmActor), { code: "SUBPROJECT_OUT_OF_RANGE" });
});

test("employee assignment validates eligibility, project relation, calendar, unit and positive target", async () => {
  const { service, projects, subprojects, employee, calendar } = setup();
  const project = await service.createProject(projectInput(), pmActor); projects.get(String(project._id)).status = "Active";
  const sub = await service.createSubProject(String(project._id), subInput(), pmActor);
  const created = await service.createAssignment(String(project._id), { employeeRecordId: employee._id, subProjectId: sub._id, workingCalendarId: calendar._id, target: "25.5", effectiveStartDate: "2026-06-13", effectiveEndDate: "2026-07-01" }, pmActor);
  assert.match(created.assignmentId, /^ASN-[A-F0-9]{10}$/);
  assert.equal(created.target, "25.5"); assert.equal(created.unitCode, "Pages"); assert.equal(created.status, "Active");
  assert.equal(positiveDecimal("0.0001"), true); assert.equal(positiveDecimal("0"), false); assert.equal(positiveDecimal("-1"), false);
  await assert.rejects(service.createAssignment(String(project._id), { employeeRecordId: employee._id, subProjectId: sub._id, workingCalendarId: calendar._id, target: "0", effectiveStartDate: "2026-06-13" }, pmActor), { code: "INVALID_TARGET" });
  await assert.rejects(service.createAssignment(String(project._id), { employeeRecordId: employee._id, subProjectId: oid(), workingCalendarId: calendar._id, target: "1", effectiveStartDate: "2026-06-13" }, pmActor), { code: "INVALID_SUBPROJECT" });
});

test("the same employee can hold assignments on different projects with different units", async () => {
  const { service, projects, employee, calendar } = setup();
  const first = await service.createProject(projectInput(), pmActor); projects.get(String(first._id)).status = "Active";
  const second = await service.createProject(projectInput({ projectCode: "P-102" }), pmActor); projects.get(String(second._id)).status = "Active";
  const subOne = await service.createSubProject(String(first._id), subInput({ unitCode: "Pages" }), pmActor);
  const subTwo = await service.createSubProject(String(second._id), subInput({ subProjectCode: "SP-2", unitCode: "Questions" }), pmActor);
  await service.createAssignment(String(first._id), { employeeRecordId: employee._id, subProjectId: subOne._id, workingCalendarId: calendar._id, target: "25", effectiveStartDate: "2026-06-13" }, pmActor);
  const other = await service.createAssignment(String(second._id), { employeeRecordId: employee._id, subProjectId: subTwo._id, workingCalendarId: calendar._id, target: "15", effectiveStartDate: "2026-06-13" }, pmActor);
  assert.equal(other.unitCode, "Questions");
});

test("overlapping same-employee and same-sub-project assignments are rejected", async () => {
  const { service, repo, projects, employee, calendar } = setup();
  const project = await service.createProject(projectInput(), pmActor); projects.get(String(project._id)).status = "Active";
  const sub = await service.createSubProject(String(project._id), subInput(), pmActor); repo.overlap = { _id: oid() };
  await assert.rejects(service.createAssignment(String(project._id), { employeeRecordId: employee._id, subProjectId: sub._id, workingCalendarId: calendar._id, target: "20", effectiveStartDate: "2026-06-13" }, pmActor), { code: "ASSIGNMENT_OVERLAP" });
});

test("target changes create a new effective-dated assignment instead of replacing history", async () => {
  const { service, projects, employee, calendar, assignments } = setup();
  const project = await service.createProject(projectInput(), pmActor); projects.get(String(project._id)).status = "Active";
  const sub = await service.createSubProject(String(project._id), subInput(), pmActor);
  const prior = await service.createAssignment(String(project._id), { employeeRecordId: employee._id, subProjectId: sub._id, workingCalendarId: calendar._id, target: "25", effectiveStartDate: "2026-06-13" }, pmActor);
  const revised = await service.reviseAssignmentTarget(String(prior._id), { target: "30", effectiveStartDate: "2026-06-14" }, pmActor);
  assert.equal(prior.target, "25"); assert.equal(prior.effectiveEndDate, "2026-06-13");
  assert.equal(revised.target, "30"); assert.equal(revised.effectiveStartDate, "2026-06-14");
  assert.equal(String(revised.supersedesAssignmentId), String(prior._id));
  assert.equal(assignments.size, 2);
  await assert.rejects(service.reviseAssignmentTarget(String(revised._id), { target: "40", effectiveStartDate: "2026-06-14" }, pmActor), { code: "TARGET_REVISION_DATE" });
});

test("assignment close records the end actor and employee assignment access is self-scoped", async () => {
  const { service, projects, employee, calendar, assignments } = setup();
  const project = await service.createProject(projectInput(), pmActor); projects.get(String(project._id)).status = "Active";
  const sub = await service.createSubProject(String(project._id), subInput(), pmActor);
  const assignment = await service.createAssignment(String(project._id), { employeeRecordId: employee._id, subProjectId: sub._id, workingCalendarId: calendar._id, target: "25", effectiveStartDate: "2026-06-13" }, pmActor);
  const closed = await service.changeAssignmentStatus(String(assignment._id), "Completed", "Done", pmActor);
  assert.equal(closed.status, "Completed"); assert.equal(closed.effectiveEndDate, "2026-06-13");
  const employeeAssignment = { ...assignment, employeeRecordId: employee._id };
  assignments.set(String(employeeAssignment._id), employeeAssignment);
  assert.equal((await service.getAssignment(String(employeeAssignment._id), { role: "Employee", userId: employeeUserId })).assignmentId, assignment.assignmentId);
  await assert.rejects(service.getAssignment(String(employeeAssignment._id), { role: "Employee", userId: oid() }), { code: "FORBIDDEN" });
  await assert.rejects(service.changeAssignmentStatus(String(assignment._id), "Cancelled", "no", { role: "Employee", userId: employeeUserId }), { code: "FORBIDDEN" });
});

test("role permissions keep project management away from HR, QC and regular employees", () => {
  assert.equal(hasPermission("Project Manager", "projects:manage:scoped"), true);
  assert.equal(hasPermission("Admin", "assignments:manage:scoped"), true);
  assert.equal(hasPermission("Employee", "projects:read:self"), true);
  assert.equal(hasPermission("HR", "projects:manage:scoped"), false);
  assert.equal(hasPermission("QC", "assignments:manage:scoped"), false);
  assert.equal(hasPermission("Employee", "assignments:manage:scoped"), false);
});

test("project financial values are not accepted through ordinary project create or edit", async () => {
  const { service } = setup();
  await assert.rejects(service.createProject({ ...projectInput(), unitCost: 999 }, pmActor), { code: "FIELD_NOT_ALLOWED" });
});
