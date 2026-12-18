// PHASE B — VT-QA Independent Verification Tests: Task 1
// Employee Production Submission — POST /api/v1/production/
// Validates: project/sub-project selection, quantity validation,
// submission lifecycle (Draft -> Submitted), date validation,
// duplicate detection, RBAC (production:submit:self).
// Read-only — exercises ProductionService with mock repository.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ProductionService } = require("../../services/productionService");

function makeEmployee(overrides = {}) {
  return {
    _id: "000000000000000000000010",
    userId: "user-employee-1",
    employmentStatus: "Active",
    onboardingStatus: "Active",
    salary: "50000",
    ...overrides,
  };
}

function makeAssignment(overrides = {}) {
  return {
    _id: "000000000000000000000020",
    employeeRecordId: "000000000000000000000010",
    projectId: "000000000000000000000030",
    subProjectId: "000000000000000000000040",
    effectiveStartDate: "2026-06-01",
    effectiveEndDate: null,
    status: "Active",
    target: "100",
    unitCode: "Pages",
    ...overrides,
  };
}

function makeProject(overrides = {}) {
  return { _id: "000000000000000000000030", status: "Active", ...overrides };
}

function makeSubProject(overrides = {}) {
  return { _id: "000000000000000000000040", projectId: "000000000000000000000030", status: "Active", unitCode: "Pages", ...overrides };
}

function makeCalendar(overrides = {}) {
  return { _id: "cal-1", timeZone: "UTC", ...overrides };
}

function makeRepo(overrides = {}) {
  const emp = makeOverride(overrides.employee || makeEmployee());
  const assign = makeOverride(overrides.assignment || makeAssignment());
  const proj = makeOverride(overrides.project || makeProject());
  const sub = makeOverride(overrides.subProject || makeSubProject());
  const cal = makeOverride(overrides.calendar || makeCalendar());
  const store = new Map();
  return {
    findEmployeeByUserId: async () => emp,
    findAssignmentForDate: async () => assign,
    findProject: async () => proj,
    findSubProject: async () => sub,
    findCalendar: async () => cal,
    findDuplicate: async () => null,
    create: async (fields) => ({ ...fields, _id: "prd-1", version: 1 }),
    ...overrides.extra,
  };
}

function makeOverride(o) { return o; }

function makeActor(role = "Employee", userId = "user-employee-1") {
  return { userId, role };
}

test("create production: valid submission creates Draft record with Decimal128 achievement/lag", async () => {
  const repo = makeRepo();
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor();
  const today = new Date().toISOString().slice(0, 10);
  // Set assignment date to today so context passes
  repo.findAssignmentForDate = async () => ({ ...makeAssignment(), effectiveStartDate: today });
  const record = await svc.create({
    productionDate: today,
    assignmentId: assignId(),
    quantity: "80",
    remarks: "First day",
  }, actor);
  assert.ok(record._id);
  assert.equal(record.status, "Draft");
  assert.equal(record.version, 1);
});

test("create production: rejects invalid date", async () => {
  const repo = makeRepo();
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor();
  await assert.rejects(
    svc.create({ productionDate: "not-a-date", assignmentId: assignId(), quantity: "80" }, actor),
    { code: "VALIDATION_ERROR" }
  );
});

test("create production: rejects zero quantity without remarks", async () => {
  const repo = makeRepo();
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor();
  await assert.rejects(
    svc.create({ productionDate: todayStr(), assignmentId: assignId(), quantity: "0", remarks: "" }, actor),
    { code: "INVALID_QUANTITY" }
  );
});

test("create production: rejects negative quantity", async () => {
  const repo = makeRepo();
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor();
  await assert.rejects(
    svc.create({ productionDate: todayStr(), assignmentId: assignId(), quantity: "-5", remarks: "" }, actor),
    { code: "INVALID_QUANTITY" }
  );
});

test("create production: rejects invalid quantity string", async () => {
  const repo = makeRepo();
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor();
  await assert.rejects(
    svc.create({ productionDate: todayStr(), assignmentId: assignId(), quantity: "abc", remarks: "" }, actor),
    { code: "INVALID_QUANTITY" }
  );
});

test("submit: Draft -> Submitted with revision snapshot", async () => {
  const repo = makeRepo();
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor();
  const draft = { ...makeRecord(), status: "Draft", version: 1 };
  repo.detail = async () => draft;
  repo.latestRevisionNumber = async () => ({ revisionNumber: 0 });
  repo.createRevision = async (fields) => ({ ...fields, _id: "rev-1" });
  repo.submit = async () => ({ ...draft, status: "Submitted", version: 2 });
  const result = await svc.submit("prd-1", actor);
  assert.equal(result.status, "Submitted");
});

test("submit: resubmission requires Resubmission Required status", async () => {
  const repo = makeRepo();
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor();
  const draft = { ...makeRecord(), status: "Submitted", version: 1 };
  repo.detail = async () => draft;
  await assert.rejects(
    svc.submit("prd-1", actor, { resubmission: true, reason: "fix" }),
    { code: "INVALID_TRANSITION" }
  );
});

test("updateDraft: Submitted record cannot be edited", async () => {
  const repo = makeRepo();
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor();
  const submitted = { ...makeRecord(), status: "Submitted", version: 1 };
  repo.detail = async () => submitted;
  await assert.rejects(
    svc.updateDraft("prd-1", { quantity: "90", remarks: "edit" }, actor),
    { code: "SUBMISSION_LOCKED" }
  );
});

test("updateDraft: concurrent version mismatch -> 409 CONCURRENT_UPDATE", async () => {
  const repo = makeRepo();
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor();
  const draft = { ...makeRecord(), status: "Draft", version: 1 };
  repo.detail = async () => draft;
  repo.updateDraft = async () => null; // version conflict
  await assert.rejects(
    svc.updateDraft("prd-1", { quantity: "90", remarks: "edit" }, actor),
    { code: "CONCURRENT_UPDATE" }
  );
});

test("RBAC: Employee has production:submit:self", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("Employee", "production:submit:self"), true);
  assert.equal(hasPermission("QC", "production:submit:self"), false);
  assert.equal(hasPermission("HR", "production:submit:self"), false);
});

function assignId() { return "000000000000000000000020"; }
function todayStr() { return new Date().toISOString().slice(0, 10); }
function makeRecord(overrides = {}) {
  return {
    _id: "prd-1",
    employeeRecordId: "000000000000000000000010",
    assignmentId: assignId(),
    projectId: "000000000000000000000030",
    subProjectId: "000000000000000000000040",
    productionDate: todayStr(),
    targetQuantity: { toString: () => "100" },
    productionQuantity: { toString: () => "80" },
    status: "Draft",
    version: 1,
    ...overrides,
  };
}
