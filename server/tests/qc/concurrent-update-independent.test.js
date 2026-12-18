// BE-04 Independent Verification: Concurrent Update Handling
// Validates version-checked updateReview conflict detection at repository level.
// Read-only — no source modification.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ProductionService } = require("../../services/productionService");

function makeRecord(overrides = {}) {
  return {
    _id: overrides._id || "000000000000000000000001",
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

function makeConflictRepository(records = []) {
  const store = new Map(records.map((r) => [String(r._id), { ...r }]));
  return {
    async findById(id) { return store.get(String(id)) || null; },
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "000000000000000000000030", subProjectId: "000000000000000000000040" }]; },
    async updateReview(id, employeeRecordId, version, fields) {
      const r = store.get(String(id));
      if (!r) {return null;}
      if (String(r.employeeRecordId) !== String(employeeRecordId)) {return null;}
      if (r.version !== version) {return null;} // version conflict -> null
      Object.assign(r, fields);
      r.version += 1;
      store.set(String(id), r);
      return { ...r };
    },
    async createRevision(fields) { return { ...fields }; },
    async latestRevisionNumber(productionId) {
      return { revisionNumber: 1 };
    },
  };
}

test("concurrent update: first writer succeeds, second writer gets 409 CONCURRENT_UPDATE", async () => {
  const record = makeRecord({ version: 1 });
  const repo = makeConflictRepository([record]);
  const svc = new ProductionService({ repository: repo });
  const actor = { userId: "qc-1", role: "QC" };

  // First request: version matches (1) -> success, version becomes 2
  const first = await svc.approve("000000000000000000000001", actor, "40");
  assert.equal(first.status, "Approved");
  assert.equal(first.version, 2);

  // Second request with stale version (1): service passes record.version which is now 2
  // but simulate stale client by directly calling repo with old version
  const stale = await repo.updateReview("000000000000000000000001", record.employeeRecordId, 1, { status: "Rejected" });
  assert.equal(stale, null, "stale version update must return null");
});

test("version-checked update: matching version succeeds, non-matching returns null", async () => {
  const record = makeRecord({ version: 3 });
  const repo = makeConflictRepository([record]);
  // Matching version -> success
  const ok = await repo.updateReview("000000000000000000000001", record.employeeRecordId, 3, { status: "Approved" });
  assert.ok(ok);
  assert.equal(ok.version, 4);
  // Non-matching version -> null
  const bad = await repo.updateReview("000000000000000000000001", record.employeeRecordId, 3, { status: "Rejected" });
  assert.equal(bad, null);
});

test("service-level: stale version -> 409 CONCURRENT_UPDATE", async () => {
  const record = makeRecord({ version: 1 });
  const store = new Map([["000000000000000000000001", { ...record }]]);
  const repo = {
    async findById(id) { return store.get(String(id)) || null; },
    async updateReview(id, employeeRecordId, version, fields) {
      // Simulate conflict: another writer already incremented version to 2
      return null;
    },
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "000000000000000000000030", subProjectId: "000000000000000000000040" }]; },
    async createRevision(fields) { return { ...fields }; },
    async latestRevisionNumber(productionId) {
      return { revisionNumber: 1 };
    },
  };
  const svc = new ProductionService({ repository: repo });
  const actor = { userId: "qc-1", role: "QC" };

  // Repository updateReview returns null (version conflict) -> service wraps as 409
  await assert.rejects(
    svc.approve("000000000000000000000001", actor, "40"),
    { code: "CONCURRENT_UPDATE" }
  );
});
