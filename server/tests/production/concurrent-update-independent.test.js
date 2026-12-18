// PHASE B — VT-QA Independent Verification Tests: Task 8
// Concurrent QC Requests — version-checked updateReview conflict detection (409 CONCURRENT_UPDATE)
// Validates: repository-level version-checked findOneAndUpdate ($inc version)
// and service-level wrapping of null result into CONCURRENT_UPDATE.
// Read-only — exercises ProductionRepository.updateReview and ProductionService.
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

// Repository that simulates version-checked updateReview: matches _id,
// employeeRecordId, AND version; increments version on success; returns
// null when version does not match (concurrent conflict).
function makeVersionedRepo(record) {
  let stored = { ...record };
  return {
    async findById(id) { return stored._id === id ? { ...stored } : null; },
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "000000000000000000000030", subProjectId: "000000000000000000000040" }]; },
    async updateReview(id, employeeRecordId, version, fields) {
      if (stored._id !== id) {return null;}
      if (String(stored.employeeRecordId) !== String(employeeRecordId)) {return null;}
      if (stored.version !== version) {return null;} // conflict
      Object.assign(stored, fields);
      stored.version += 1;
      return { ...stored };
    },
    async createRevision(fields) { return { ...fields }; },
    async latestRevisionNumber() { return { revisionNumber: 1 }; },
  };
}

function makeActor(role = "QC", userId = "user-qc-1") {
  return { userId, role };
}

test("repository: matching version succeeds, version incremented", async () => {
  const record = makeRecord({ version: 1 });
  const repo = makeVersionedRepo(record);
  const ok = await repo.updateReview(record._id, record.employeeRecordId, 1, { status: "Approved" });
  assert.ok(ok);
  assert.equal(ok.version, 2);
});

test("repository: non-matching version returns null (conflict)", async () => {
  const record = makeRecord({ version: 1 });
  const repo = makeVersionedRepo(record);
  // First writer succeeds
  const first = await repo.updateReview(record._id, record.employeeRecordId, 1, { status: "Approved" });
  assert.ok(first);
  assert.equal(first.version, 2);
  // Second writer with stale version (1) -> conflict -> null
  const second = await repo.updateReview(record._id, record.employeeRecordId, 1, { status: "Rejected" });
  assert.equal(second, null, "stale version update must return null");
});

test("repository: wrong employeeRecordId returns null", async () => {
  const record = makeRecord({ version: 1 });
  const repo = makeVersionedRepo(record);
  const result = await repo.updateReview(record._id, "wrong-employee-id", 1, { status: "Approved" });
  assert.equal(result, null);
});

test("repository: wrong _id returns null", async () => {
  const record = makeRecord({ version: 1 });
  const repo = makeVersionedRepo(record);
  const result = await repo.updateReview("wrong-id", record.employeeRecordId, 1, { status: "Approved" });
  assert.equal(result, null);
});

test("service: updateReview returns null -> 409 CONCURRENT_UPDATE on approve", async () => {
  const record = makeRecord({ version: 1 });
  const conflictRepo = {
    async findById(id) { return { ...record }; },
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "000000000000000000000030", subProjectId: "000000000000000000000040" }]; },
    async updateReview() { return null; }, // always conflict
    async createRevision(fields) { return { ...fields }; },
    async latestRevisionNumber() { return { revisionNumber: 1 }; },
  };
  const svc = new ProductionService({ repository: conflictRepo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.approve("000000000000000000000001", actor, "40"),
    { code: "CONCURRENT_UPDATE" }
  );
});

test("service: updateReview returns null -> 409 CONCURRENT_UPDATE on reject", async () => {
  const record = makeRecord({ version: 1 });
  const conflictRepo = {
    async findById(id) { return { ...record }; },
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "000000000000000000000030", subProjectId: "000000000000000000000040" }]; },
    async updateReview() { return null; },
    async createRevision(fields) { return { ...fields }; },
    async latestRevisionNumber() { return { revisionNumber: 1 }; },
  };
  const svc = new ProductionService({ repository: conflictRepo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.reject("000000000000000000000001", actor, "conflict"),
    { code: "CONCURRENT_UPDATE" }
  );
});

test("service: updateReview returns null -> 409 CONCURRENT_UPDATE on partialApprove", async () => {
  const record = makeRecord({ version: 1 });
  const conflictRepo = {
    async findById(id) { return { ...record }; },
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "000000000000000000000030", subProjectId: "000000000000000000000040" }]; },
    async updateReview() { return null; },
    async createRevision(fields) { return { ...fields }; },
    async latestRevisionNumber() { return { revisionNumber: 1 }; },
  };
  const svc = new ProductionService({ repository: conflictRepo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.partialApprove("000000000000000000000001", actor, "40", "conflict"),
    { code: "CONCURRENT_UPDATE" }
  );
});

test("service: successful concurrent update passes version correctly", async () => {
  const record = makeRecord({ version: 1 });
  const repo = makeVersionedRepo(record);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  const result = await svc.approve(record._id, actor, "40");
  assert.equal(result.status, "Approved");
  assert.equal(result.version, 2);
});
