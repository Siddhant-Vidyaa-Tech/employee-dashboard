const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const User = require("../../models/User");
const Employee = require("../../models/Employee");
const Project = require("../../models/Project");
const SubProject = require("../../models/SubProject");
const EmployeeAssignment = require("../../models/EmployeeAssignment");
const WorkingCalendar = require("../../models/WorkingCalendar");
const CalendarHoliday = require("../../models/CalendarHoliday");
const AuditLog = require("../../models/AuditLog");

test("User canonical email trims and lowercases without changing legacy email", () => {
  const user = new User({
    emailNormalized: "  PERSON@EXAMPLE.COM ",
    email: "Legacy.Case@Example.com",
    role: "Employee",
  });
  assert.equal(user.emailNormalized, "person@example.com");
  assert.equal(user.email, "Legacy.Case@Example.com");
  assert.equal(User.schema.path("employeeId").instance, "String");
  assert.equal(User.schema.path("password").instance, "String");
  assert.equal(User.schema.path("employeeId").options.immutable, true);
  assert.equal(User.schema.path("email").options.immutable, true);
  assert.equal(User.schema.indexes().some(([keys]) => keys.employeeId === 1), false);
});

test("User rejects invalid normalized email and unsupported role", async () => {
  const user = new User({ emailNormalized: "nope", role: "Root" });
  await assert.rejects(user.validate());
});

test("Employee preserves legacy fields and uses explicit ObjectId references", () => {
  for (const field of ["employeeId", "email", "password", "role", "salary", "status", "reportingManager"]) {
    assert.ok(Employee.schema.path(field), `expected legacy field ${field}`);
  }
  assert.equal(Employee.schema.path("userId").instance, "ObjectId");
  assert.equal(Employee.schema.path("userId").options.ref, "User");
  assert.equal(Employee.schema.path("reportingManagerId").options.ref, "Employee");
  assert.equal(Employee.schema.path("workingCalendarId").options.ref, "WorkingCalendar");
  assert.equal(Employee.schema.path("reportingManager").options.immutable, true);
  assert.equal(Project.schema.path("projectManager").options.immutable, true);
});

function employeeWithDates(joiningDate, employmentEndDate) {
  return new Employee({
    employeeId: "EMP-DATE-TEST",
    firstName: "Test",
    lastName: "Person",
    email: "test.person@example.com",
    joiningDate: new Date(joiningDate),
    ...(employmentEndDate === undefined ? {} : { employmentEndDate }),
  });
}

test("Employee employment end date compares against the UTC calendar day of joiningDate", async () => {
  await employeeWithDates("2026-04-10T00:00:00.000Z", "2026-04-10").validate();
  await assert.rejects(employeeWithDates("2026-04-10T00:00:00.000Z", "2026-04-09").validate());
  await employeeWithDates("2026-04-10T00:00:00.000Z", "2026-04-11").validate();

  // Boundary instants and offset input are normalized by JavaScript Date to UTC.
  await assert.rejects(employeeWithDates("2026-05-01T00:00:00.000Z", "2026-04-30").validate());
  await employeeWithDates("2026-05-01T00:00:00.000Z", "2026-05-01").validate();
  await employeeWithDates("2026-05-01T00:30:00+02:00", "2026-04-30").validate();
  await employeeWithDates("2026-05-01T00:30:00+02:00", "2026-05-01").validate();

  await employeeWithDates("2024-02-29T12:00:00.000Z", "2024-02-29").validate();
  await assert.rejects(employeeWithDates("2024-02-28T12:00:00.000Z", "2025-02-29").validate());
  await assert.rejects(employeeWithDates("2024-02-28T12:00:00.000Z", "2026-13-01").validate());
  await employeeWithDates("2026-04-10T00:00:00.000Z").validate();
});

test("Employee email remains required, valid, and backed by the unchanged unique index definition", async () => {
  const missing = new Employee({ employeeId: "EMP-TEST-2", firstName: "Test", lastName: "Person" });
  await assert.rejects(missing.validate());
  const emailIndex = Employee.schema.indexes().find(([keys]) => keys.email === 1);
  assert.ok(emailIndex);
  assert.equal(emailIndex[1].unique, true);
  assert.equal(emailIndex[1].name, "email_1");
});

test("Employee userId unique index is partial on BSON ObjectId only", () => {
  const index = Employee.schema.indexes().find(([keys]) => keys.userId === 1);
  assert.ok(index);
  assert.equal(index[1].unique, true);
  assert.deepEqual(index[1].partialFilterExpression, { userId: { $type: "objectId" } });
});

test("assignment references use distinct ObjectId field names and targets", () => {
  const expected = {
    employeeRecordId: "Employee",
    projectId: "Project",
    subProjectId: "SubProject",
    workingCalendarId: "WorkingCalendar",
  };
  for (const [field, ref] of Object.entries(expected)) {
    const path = EmployeeAssignment.schema.path(field);
    assert.equal(path.instance, "ObjectId");
    assert.equal(path.options.ref, ref);
  }
  assert.equal(Employee.schema.path("employeeId").instance, "String");
});

test("assignment target accepts nonnegative decimal strings and serializes as a string", async () => {
  const assignment = new EmployeeAssignment({ target: "12.50", unitCode: "UNIT" });
  assert.ok(assignment.target instanceof mongoose.Types.Decimal128);
  assert.equal(assignment.target.toString(), "12.50");
  assert.equal(assignment.toJSON().target, "12.50");
  await assert.rejects(new EmployeeAssignment({ target: -1 }).validate());
  await assert.rejects(new EmployeeAssignment({ target: "-0.1" }).validate());
  await assert.rejects(new EmployeeAssignment({ target: "1e2" }).validate());
});

test("SubProject, calendar and holiday use explicit collection/reference/date fields", () => {
  assert.equal(SubProject.schema.options.collection, "subprojects");
  assert.equal(SubProject.schema.path("projectId").options.ref, "Project");
  assert.ok(SubProject.schema.path("unitCode"));
  assert.equal(WorkingCalendar.schema.options.collection, "workingcalendars");
  assert.equal(CalendarHoliday.schema.path("workingCalendarId").options.ref, "WorkingCalendar");
  assert.equal(CalendarHoliday.schema.options.collection, "calendarholidays");
});

test("AuditLog schema rejects secret-bearing metadata keys and defines no TTL index", async () => {
  const record = new AuditLog({
    actorType: "System",
    action: "foundation.check",
    entityType: "Employee",
    entityId: new mongoose.Types.ObjectId(),
    outcome: "success",
    redactedChangeMetadata: { changedFieldNames: ["email"] },
  });
  await assert.rejects(record.validate());
  const unknownMetadata = new AuditLog({
    actorType: "System",
    action: "foundation.check",
    entityType: "Employee",
    entityId: new mongoose.Types.ObjectId(),
    outcome: "success",
    redactedChangeMetadata: { privateNotes: "unrestricted value" },
  });
  await assert.rejects(unknownMetadata.validate());
  const tooManyFields = new AuditLog({
    actorType: "System",
    action: "foundation.check",
    entityType: "Employee",
    entityId: new mongoose.Types.ObjectId(),
    outcome: "success",
    redactedChangeMetadata: { changedFieldNames: Array(26).fill("status") },
  });
  await assert.rejects(tooManyFields.validate());
  assert.equal(AuditLog.schema.indexes().some(([, options]) => options.expireAfterSeconds != null), false);
});

test("explicit collections are configured for the foundation models", () => {
  assert.equal(User.schema.options.collection, "users");
  assert.equal(Employee.schema.options.collection, "employees");
  assert.equal(Project.schema.options.collection, "projects");
  assert.equal(EmployeeAssignment.schema.options.collection, "employeeassignments");
});
