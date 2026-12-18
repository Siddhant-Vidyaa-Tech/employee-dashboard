const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Project = require("../../models/Project");
const SubProject = require("../../models/SubProject");
const EmployeeAssignment = require("../../models/EmployeeAssignment");

test("project models use explicit collections and disable automatic index creation", () => {
  for (const [model, collection] of [[Project, "projects"], [SubProject, "subprojects"], [EmployeeAssignment, "employeeassignments"]]) {
    assert.equal(model.collection.collectionName, collection);
    assert.equal(model.schema.options.autoIndex, false);
    assert.equal(model.schema.options.autoCreate, false);
  }
});

test("assignment references and Decimal128 target use canonical fields", async () => {
  const schema = EmployeeAssignment.schema;
  assert.equal(schema.path("employeeRecordId").options.ref, "Employee");
  assert.equal(schema.path("projectId").options.ref, "Project");
  assert.equal(schema.path("subProjectId").options.ref, "SubProject");
  assert.equal(schema.path("workingCalendarId").options.ref, "WorkingCalendar");
  assert.equal(schema.path("target").instance, "Decimal128");
  const doc = new EmployeeAssignment({ employeeRecordId: new mongoose.Types.ObjectId(), projectId: new mongoose.Types.ObjectId(), subProjectId: new mongoose.Types.ObjectId(), workingCalendarId: new mongoose.Types.ObjectId(), effectiveStartDate: "2026-01-01", target: "12.5", unitCode: "Pages", status: "Active" });
  assert.equal(doc.target.toString(), "12.5");
  await assert.doesNotReject(doc.validate());
});

test("sub-project unit is required and status vocabulary is constrained", async () => {
  const unit = SubProject.schema.path("unitCode");
  assert.equal(unit.isRequired, true);
  const doc = new SubProject({ projectId: new mongoose.Types.ObjectId(), subProjectCode: "SP-1", subProjectName: "Sub", unitCode: "Pages", status: "NotAStatus", effectiveStartDate: "2026-01-01" });
  await assert.rejects(doc.validate(), (error) => Boolean(error.errors.status));
});
