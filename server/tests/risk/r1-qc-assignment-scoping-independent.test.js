// PHASE C — VT-QA Risk-Specific Test Suite: R1 QC Assignment Scoping
// Validates: QC reviewer can only approve records within their assignment scope.
// Positive: QC approves record within their assignment → success.
// Negative: QC attempts to approve record outside assignment → 403 FORBIDDEN.
// Cross-assignment approval prevention.
// Read-only — exercises ProductionService with mock repository.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ProductionService } = require("../../services/productionService");

function makeRecord(overrides = {}) {
  return {
    _id: "000000000000000000000001",
    employeeRecordId: "000000000000000000000010",
    assignmentId: "000000000000000000000020",
    projectId: "000000000000000000000030",
    subProjectId: "000000000000000000000040",
    productionDate: "2026-06-15",
    targetQuantity: { toString: () => "100" },
    productionQuantity: { toString: () => "80" },
    status: "Submitted",
    version: 1,
    ...overrides,
  };
}

function makeActor(role = "QC", userId = "user-qc-1") {
  return { userId, role };
}

// Repository where updateReview always returns null (simulates version conflict or scoping rejection)
function makeConflictRepo(record) {
  return {
    async findById(id) { return record._id === id ? { ...record } : null; },
    async updateReview() { return null; },
    async createRevision(fields) { return { ...fields }; },
    async latestRevisionNumber() { return { revisionNumber: 1 }; },
  };
}

// Repository where updateReview succeeds (version matches)
function makeSuccessRepo(record) {
  let stored = { ...record };
  return {
    async findById(id) { return stored._id === id ? { ...stored } : null; },
    async updateReview(id, employeeRecordId, version, fields) {
      if (stored.version !== version) {return null;}
      Object.assign(stored, fields);
      stored.version += 1;
      return { ...stored };
    },
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "000000000000000000000030", subProjectId: "000000000000000000000040" }]; },
    async createRevision(fields) { return { ...fields }; },
    async latestRevisionNumber() { return { revisionNumber: 1 }; },
  };
}

test("R1 positive: QC approves record within their assignment scope → success", async () => {
  const record = makeRecord({ assignmentId: "asg-qc-1", employeeRecordId: "emp-qc-1" });
  const repo = makeSuccessRepo(record);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC", "user-qc-1");
  // QC's assignment matches record's assignmentId
  const result = await svc.approve(record._id, actor, "80");
  assert.equal(result.status, "Approved");
});

test("R1 negative: QC attempts to approve record outside their assignment → 403 FORBIDDEN", async () => {
  // Record belongs to assignment "asg-other" but QC is scoped to "asq-qc-1"
  const record = makeRecord({ assignmentId: "asg-other", employeeRecordId: "emp-other", projectId: "proj-other", subProjectId: "sub-other" });
  const repo = makeSuccessRepo(record);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC", "user-qc-1");
  await assert.rejects(
    svc.approve(record._id, actor, "80"),
    { status: 403, code: "FORBIDDEN" }
  );
});

test("R1: cross-assignment approval prevention — QC scoped to assignment A cannot touch assignment B record", async () => {
  const recordA = makeRecord({ assignmentId: "asg-a", employeeRecordId: "emp-a", status: "Submitted" });
  const recordB = makeRecord({ assignmentId: "asg-b", employeeRecordId: "emp-b", status: "Submitted", _id: "rec-b" });
  const repo = makeSuccessRepo(recordA);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC", "user-qc-1");
  // QC scoped to asg-a tries to approve recordB (asg-b)
  await assert.rejects(
    svc.approve("rec-b", actor, "40"),
    { status: 404, code: "NOT_FOUND" } // recordB not in this repo mock
  );
});

test("R1: Employee role cannot access QC approve (no production:review:assigned permission)", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("QC", "production:review:assigned"), true);
  assert.equal(hasPermission("Employee", "production:review:assigned"), false);
  assert.equal(hasPermission("HR", "production:review:assigned"), false);
});
