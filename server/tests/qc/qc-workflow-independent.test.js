// BE-02 Independent Verification: QC Workflow Tests
// Exercises ProductionService.approve / reject / partialApprove with mock repository.
// Validates: status transitions, quantity validation, reason requirements,
// RBAC permission config, concurrent update conflict detection.
// Read-only — no source modification.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ProductionService } = require("../../services/productionService");

function makeRecord(overrides = {}) {
  return {
    _id: overrides._id || "000000000000000000000001",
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

function makeRepository(records = []) {
  const store = new Map(records.map((r) => [String(r._id), { ...r }]));
  let updateReviewCalls = 0;
  return {
    async findById(id) {
      return store.get(String(id)) || null;
    },
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "000000000000000000000030", subProjectId: "000000000000000000000040" }]; },
    async updateReview(id, employeeRecordId, version, fields) {
      updateReviewCalls++;
      const r = store.get(String(id));
      if (!r) {return null;}
      if (String(r.employeeRecordId) !== String(employeeRecordId)) {return null;}
      if (r.version !== version) {return null;}
      Object.assign(r, fields);
      r.version += 1;
      store.set(String(id), r);
      return { ...r };
    },
    async createRevision(fields) {
      return { ...fields, _id: "rev-" + fields.revisionNumber };
    },
    async latestRevisionNumber(productionId) {
      const revs = [...store.values()].filter(
        (r) => String(r.productionRecordId || r._id) === String(productionId)
      );
      if (revs.length === 0) {return null;}
      return { revisionNumber: revs.length };
    },
    get calls() { return updateReviewCalls; },
  };
}

function makeActor(role, userId = "user-" + role) {
  return { userId, role };
}

test("QC approve: Submitted -> Approved, approvedQuantity set, version incremented", async () => {
  const repo = makeRepository([makeRecord()]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  const result = await svc.approve("000000000000000000000001", actor, "80");
  assert.equal(result.status, "Approved");
  assert.equal(result.approvedQuantity.toString(), "80");
  assert.equal(result.version, 2);
  assert.equal(repo.calls, 1);
});

test("QC reject: Submitted -> Rejected, approvedQuantity cleared, reason required", async () => {
  const repo = makeRepository([makeRecord()]);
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

test("QC partialApprove: Submitted -> Partially Approved, 0 < qty < submitted, reason required", async () => {
  const repo = makeRepository([makeRecord()]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  // qty <= 0 rejected
  await assert.rejects(
    svc.partialApprove("000000000000000000000001", actor, "0", "reason"),
    { code: "INVALID_QUANTITY" }
  );
  // qty >= submitted rejected
  await assert.rejects(
    svc.partialApprove("000000000000000000000001", actor, "80", "reason"),
    { code: "INVALID_QUANTITY" }
  );
  // missing reason rejected
  await assert.rejects(
    svc.partialApprove("000000000000000000000001", actor, "40", ""),
    { code: "VALIDATION_ERROR" }
  );
  const result = await svc.partialApprove(
    "000000000000000000000001", actor, "40", "partial review"
  );
  assert.equal(result.status, "Partially Approved");
  assert.equal(result.approvedQuantity.toString(), "40");
  assert.equal(result.version, 2);
});

test("QC approve: approvedQuantity cannot exceed submittedQuantity", async () => {
  const repo = makeRepository([makeRecord({ productionQuantity: { toString: () => "50" } })]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.approve("000000000000000000000001", actor, "90"),
    { code: "INVALID_QUANTITY" }
  );
});

test("QC approve: invalid status transition (Draft -> Approved) rejected", async () => {
  const repo = makeRepository([makeRecord({ status: "Draft" })]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.approve("000000000000000000000001", actor, "40"),
    { code: "INVALID_TRANSITION" }
  );
});

test("QC reject: invalid status transition (Approved -> Rejected) rejected", async () => {
  const repo = makeRepository([makeRecord({ status: "Approved" })]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.reject("000000000000000000000001", actor, "late reject"),
    { code: "INVALID_TRANSITION" }
  );
});

test("QC: record not found returns 404", async () => {
  const repo = makeRepository([]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(
    svc.approve("nonexistent", actor, "40"),
    { status: 404, code: "NOT_FOUND" }
  );
});

test("QC concurrent update: version mismatch -> 409 CONCURRENT_UPDATE", async () => {
  const record = makeRecord({ version: 1 });
  // Repository where updateReview always returns null (simulates version conflict)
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
});

test("QC concurrent update: matching version -> success, version incremented", async () => {
  const record = makeRecord({ version: 1 });
  const repo = makeRepository([record]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  const result = await svc.approve("000000000000000000000001", actor, "40");
  assert.equal(result.status, "Approved");
  assert.equal(result.version, 2);
});

test("QC RBAC: QC has production:review:assigned permission", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("QC", "production:review:assigned"), true);
  assert.equal(hasPermission("Employee", "production:review:assigned"), false);
  assert.equal(hasPermission("HR", "production:review:assigned"), false);
  assert.equal(hasPermission("Project Manager", "production:review:assigned"), false);
});

test("QC approve creates revision snapshot before state change", async () => {
  const repo = makeRepository([makeRecord()]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  const revisions = [];
  repo.createRevision = async (fields) => { revisions.push(fields); return fields; };
  await svc.approve("000000000000000000000001", actor, "80");
  assert.equal(revisions.length, 1);
  assert.equal(revisions[0].revisionNumber, 2); // latestRevisionNumber returns revs.length (1), +1 = 2
  assert.equal(revisions[0].submissionStatus, "Submitted");
  assert.equal(revisions[0].revisionReason, "QC approval");
});

test("QC audit: PRODUCTION_APPROVED / PRODUCTION_REJECTED / PRODUCTION_PARTIALLY_APPROVED", async () => {
  const repo = makeRepository([makeRecord()]);
  const audits = [];
  const svc = new ProductionService({ repository: repo, audit: async (e) => audits.push(e) });
  const actor = makeActor("QC");
  await svc.approve("000000000000000000000001", actor, "80");
  assert.equal(audits[0].action, "PRODUCTION_APPROVED");

  const repo2 = makeRepository([makeRecord()]);
  const audits2 = [];
  const svc2 = new ProductionService({ repository: repo2, audit: async (e) => audits2.push(e) });
  await svc2.reject("000000000000000000000001", makeActor("QC"), "bad");
  assert.equal(audits2[0].action, "PRODUCTION_REJECTED");

  const repo3 = makeRepository([makeRecord()]);
  const audits3 = [];
  const svc3 = new ProductionService({ repository: repo3, audit: async (e) => audits3.push(e) });
  await svc3.partialApprove("000000000000000000000001", makeActor("QC"), "40", "partial");
  assert.equal(audits3[0].action, "PRODUCTION_PARTIALLY_APPROVED");
});
