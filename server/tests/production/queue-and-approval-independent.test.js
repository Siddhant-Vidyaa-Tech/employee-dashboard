// PHASE B — VT-QA Independent Verification Tests: Task 2-3
// QC Queue Visibility + Approval/Rejection
// Validates: GET /api/v1/production/queue with RBAC,
// POST /approve, /reject with status transitions.
// Read-only — exercises ProductionService with mock repository.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ProductionService } = require("../../services/productionService");

function makeRecord(overrides = {}) {
  return {
    _id: "000000000000000000000001",
    productionId: "PRD-AAAAA",
    employeeRecordId: "000000000000000000000010",
    assignmentId: "000000000000000000000020",
    projectId: "000000000000000000000030",
    subProjectId: "000000000000000000000040",
    targetRevisionId: "000000000000000000000020",
    productionDate: "2026-06-15",
    targetQuantity: { toString: () => "100" },
    productionQuantity: { toString: () => "80" },
    approvedQuantity: null,
    unitCode: "Pages",
    employeeRemarks: "",
    status: "Submitted",
    submittedAt: new Date("2026-06-15T09:00:00Z"),
    submittedByUserId: "000000000000000000000050",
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
    async latestRevisionNumber(productionId) {
      return { revisionNumber: 1 };
    },
    async page({ status }, page, limit) {
      const items = [...store.values()].filter((r) => r.status === status);
      return { items, total: items.length, page, limit, pages: Math.ceil(items.length / limit) };
    },
    ...extra,
  };
}

function makeActor(role = "QC", userId = "user-qc-1") {
  return { userId, role };
}

test("queue: QC can view pending production records", async () => {
  const repo = makeRepo([
    makeRecord({ _id: "000000000000000000000001", status: "Submitted" }),
    makeRecord({ _id: "000000000000000000000002", status: "Submitted" }),
  ]);
  const svc = new ProductionService({ repository: repo });
  const result = await svc.queue("Submitted", 1, 50);
  assert.equal(result.total, 2);
  assert.equal(result.items.length, 2);
});

test("queue: RBAC — QC has production:review:assigned, Employee does not", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("QC", "production:review:assigned"), true);
  assert.equal(hasPermission("Employee", "production:review:assigned"), false);
  assert.equal(hasPermission("HR", "production:review:assigned"), false);
  assert.equal(hasPermission("Project Manager", "production:review:assigned"), false);
});

test("queue: page validation rejects invalid page/limit", async () => {
  const repo = makeRepo([]);
  const svc = new ProductionService({ repository: repo });
  await assert.rejects(svc.queue("Submitted", 0, 50), { code: "VALIDATION_ERROR" });
  await assert.rejects(svc.queue("Submitted", 1, 101), { code: "VALIDATION_ERROR" });
});

test("approve: Submitted -> Approved, approvedQuantity set, version incremented", async () => {
  const repo = makeRepo([makeRecord()]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  const result = await svc.approve("000000000000000000000001", actor, "80");
  assert.equal(result.status, "Approved");
  assert.equal(result.approvedQuantity.toString(), "80");
  assert.equal(result.version, 2);
});

test("approve: rejects quantity exceeding submitted", async () => {
  const repo = makeRepo([makeRecord({ productionQuantity: { toString: () => "50" } })]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.approve("000000000000000000000001", actor, "90"),
    { code: "INVALID_QUANTITY" }
  );
});

test("approve: rejects invalid status transition (Draft -> Approved)", async () => {
  const repo = makeRepo([makeRecord({ status: "Draft" })]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.approve("000000000000000000000001", actor, "40"),
    { code: "INVALID_TRANSITION" }
  );
});

test("reject: Submitted -> Rejected, approvedQuantity cleared, reason required", async () => {
  const repo = makeRepo([makeRecord()]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.reject("000000000000000000000001", actor, ""),
    { code: "VALIDATION_ERROR" }
  );
  const result = await svc.reject("000000000000000000000001", actor, "QC failed review");
  assert.equal(result.status, "Rejected");
  assert.equal(result.approvedQuantity, null);
  assert.equal(result.version, 2);
});

test("reject: rejects invalid status transition (Approved -> Rejected)", async () => {
  const repo = makeRepo([makeRecord({ status: "Approved" })]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.reject("000000000000000000000001", actor, "late"),
    { code: "INVALID_TRANSITION" }
  );
});

test("approve/reject: record not found -> 404 NOT_FOUND", async () => {
  const repo = makeRepo([]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.approve("nonexistent", actor, "40"),
    { status: 404, code: "NOT_FOUND" }
  );
  await assert.rejects(
    svc.reject("nonexistent", actor, "reason"),
    { status: 404, code: "NOT_FOUND" }
  );
});

test("approve/reject: concurrent version mismatch -> 409 CONCURRENT_UPDATE", async () => {
  const record = makeRecord({ version: 1 });
  const conflictRepo = {
    async findById(id) { return { ...record }; },
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "000000000000000000000030", subProjectId: "000000000000000000000040" }]; },
    async updateReview() { return null; }, // version conflict -> null
    async createRevision(fields) { return { ...fields }; },
    async latestRevisionNumber() { return { revisionNumber: 1 }; },
  };
  const svc = new ProductionService({ repository: conflictRepo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.approve("000000000000000000000001", actor, "40"),
    { code: "CONCURRENT_UPDATE" }
  );
  await assert.rejects(
    svc.reject("000000000000000000000001", actor, "conflict"),
    { code: "CONCURRENT_UPDATE" }
  );
});

test("approve creates revision snapshot before state change", async () => {
  const repo = makeRepo([makeRecord()]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  const revisions = [];
  repo.createRevision = async (fields) => { revisions.push(fields); return fields; };
  await svc.approve("000000000000000000000001", actor, "80");
  assert.equal(revisions.length, 1);
  assert.equal(revisions[0].revisionNumber, 2);
  assert.equal(revisions[0].submissionStatus, "Submitted");
  assert.equal(revisions[0].revisionReason, "QC approval");
});
