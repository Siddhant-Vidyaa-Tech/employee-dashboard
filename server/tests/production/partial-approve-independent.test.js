// PHASE B — VT-QA Independent Verification Tests: Task 4
// Partial Approval — POST /api/v1/production/:id/partial-approve
// Validates: 0 < qty < submitted, reason required,
// status -> Partially Approved, approvedQuantity set only.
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
    approvedQuantity: null,
    status: "Submitted",
    version: 1,
    ...overrides,
  };
}

function makeRepo(records = [], extra = {}) {
  const store = new Map(records.map((r) => [String(r._id), { ...r }]));
  return {
    async findById(id) { return store.get(String(id)) || null; },
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "000000000000000000000030", subProjectId: "000000000000000000000040" }]; },
    async updateReview(id, employeeRecordId, version, fields) {
      const r = store.get(String(id));
      if (!r) {return null;}
      if (String(r.employeeRecordId) !== String(employeeRecordId)) {return null;}
      if (r.version !== version) {return null;}
      Object.assign(r, fields);
      r.version += 1;
      store.set(String(id), r);
      return { ...r };
    },
    async createRevision(fields) { return { ...fields }; },
    async latestRevisionNumber() { return { revisionNumber: 1 }; },
    ...extra,
  };
}

function makeActor(role = "QC", userId = "user-qc-1") {
  return { userId, role };
}

test("partialApprove: Submitted -> Partially Approved, 0 < qty < submitted", async () => {
  const repo = makeRepo([makeRecord()]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  const result = await svc.partialApprove("000000000000000000000001", actor, "40", "partial review");
  assert.equal(result.status, "Partially Approved");
  assert.equal(result.approvedQuantity.toString(), "40");
  assert.equal(result.version, 2);
});

test("partialApprove: qty <= 0 rejected", async () => {
  const repo = makeRepo([makeRecord()]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.partialApprove("000000000000000000000001", actor, "0", "reason"),
    { code: "INVALID_QUANTITY" }
  );
  await assert.rejects(
    svc.partialApprove("000000000000000000000001", actor, "-10", "reason"),
    { code: "INVALID_QUANTITY" }
  );
});

test("partialApprove: qty >= submitted rejected", async () => {
  const repo = makeRepo([makeRecord({ productionQuantity: { toString: () => "80" } })]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.partialApprove("000000000000000000000001", actor, "80", "reason"),
    { code: "INVALID_QUANTITY" }
  );
  await assert.rejects(
    svc.partialApprove("000000000000000000000001", actor, "90", "reason"),
    { code: "INVALID_QUANTITY" }
  );
});

test("partialApprove: missing reason rejected", async () => {
  const repo = makeRepo([makeRecord()]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.partialApprove("000000000000000000000001", actor, "40", ""),
    { code: "VALIDATION_ERROR" }
  );
});

test("partialApprove: invalid status transition (Draft -> Partial)", async () => {
  const repo = makeRepo([makeRecord({ status: "Draft" })]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.partialApprove("000000000000000000000001", actor, "40", "reason"),
    { code: "INVALID_TRANSITION" }
  );
});

test("partialApprove: concurrent version mismatch -> 409 CONCURRENT_UPDATE", async () => {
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

test("partialApprove creates revision snapshot", async () => {
  const repo = makeRepo([makeRecord()]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  const revisions = [];
  repo.createRevision = async (fields) => { revisions.push(fields); return fields; };
  await svc.partialApprove("000000000000000000000001", actor, "40", "reason");
  assert.equal(revisions.length, 1);
  assert.equal(revisions[0].revisionReason, "reason");
});
