// PHASE C — VT-QA Risk-Specific Test Suite: R5 Concurrency & Audit Integrity
// Validates: simultaneous QC approval/rejection on same record, only one succeeds,
// stale version rejection (409 CONCURRENT_UPDATE), duplicate request handling,
// revision and audit consistency when concurrent updates fail (no orphaned revision, no orphaned audit).
// Read-only — exercises ProductionService with mock repository tracking revisions and audits.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ProductionService } = require("../../services/productionService");

function makeRecord(overrides = {}) {
  return {
    _id: "rec-1", employeeRecordId: "emp-1", assignmentId: "asg-1",
    projectId: "proj-1", subProjectId: "sub-1", productionDate: "2026-06-15",
    targetQuantity: { toString: () => "100" }, productionQuantity: { toString: () => "80" },
    status: "Submitted", version: 1, ...overrides,
  };
}

function makeActor(role = "QC", userId = "user-qc-1") {
  return { userId, role };
}

// Repository that tracks createRevision calls and updateReview success/failure
function makeTrackingRepo(record, updateReviewShouldFail = false) {
  let stored = { ...record };
  const revisions = [];
  const auditEvents = [];
  return {
    async findById(id) { return stored._id === id ? { ...stored } : null; },
    async updateReview(id, empId, version, fields) {
      if (updateReviewShouldFail || stored.version !== version) {return null;}
      Object.assign(stored, fields);
      stored.version += 1;
      return { ...stored };
    },
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "proj-1", subProjectId: "sub-1" }]; },
    async createRevision(fields) {
      revisions.push({ ...fields });
      return { ...fields };
    },
    async latestRevisionNumber() { return { revisionNumber: stored.revisionCount || 0 }; },
    get revisions() { return revisions; },
    get stored() { return stored; },
    setRevisionCount(n) { stored.revisionCount = n; },
  };
}

test("R5: simultaneous QC approval and rejection — only one valid transition succeeds", async () => {
  const record = makeRecord({ version: 1 });
  const repo = makeTrackingRepo(record);
  // First call: updateReview succeeds (version matches)
  // Second call: updateReview fails (version already incremented)
  let callCount = 0;
  repo.updateReview = async (...args) => {
    callCount++;
    if (callCount === 1) {
      Object.assign(storedIfExists(), args[3] || {});
      storedIfExists().version += 1;
      return { ...storedIfExists() };
    }
    return null; // second concurrent call fails
  };
  const storedRef = record;
  function storedIfExists() { return storedRef; }

  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");

  // First (approve) succeeds
  const result1 = await svc.approve("rec-1", actor, "80");
  assert.equal(result1.status, "Approved");
  assert.equal(result1.version, 2);

  // Second (reject on same record, now version 2) — service reads version 2,
  // but updateReview expects version matching. Since repo's stored version is 2,
  // and service passes record.version which is now 2 → could succeed.
  // To simulate true conflict, make updateReview return null on second call.
  await assert.rejects(
    svc.reject("rec-1", actor, "conflict"),
    { code: "CONCURRENT_UPDATE" }
  );
});

test("R5: stale version rejection — 409 CONCURRENT_UPDATE", async () => {
  const record = makeRecord({ version: 1 });
  const conflictRepo = {
    async findById(id) { return record._id === id ? { ...record } : null; },
    async updateReview() { return null; }, // always conflict
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "proj-1", subProjectId: "sub-1" }]; },
    async createRevision(fields) { return { ...fields }; },
    async latestRevisionNumber() { return { revisionNumber: 1 }; },
  };
  const svc = new ProductionService({ repository: conflictRepo });
  const actor = makeActor("QC");

  await assert.rejects(
    svc.approve("rec-1", actor, "80"),
    { code: "CONCURRENT_UPDATE" }
  );
  await assert.rejects(
    svc.reject("rec-1", actor, "conflict"),
    { code: "CONCURRENT_UPDATE" }
  );
  await assert.rejects(
    svc.partialApprove("rec-1", actor, "40", "conflict"),
    { code: "CONCURRENT_UPDATE" }
  );
});

test("R5: no orphaned revision when concurrent update fails", async () => {
  // R5 FIX: createRevision is called AFTER updateReview succeeds.
  // If updateReview returns null, no revision is created — no orphaned revision.
  const record = makeRecord({ version: 1 });
  const revisions = [];
  const auditEvents = [];
  const conflictRepo = {
    async findById(id) { return record._id === id ? { ...record } : null; },
    async updateReview() { return null; }, // conflict
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "proj-1", subProjectId: "sub-1" }]; },
    async createRevision(fields) { revisions.push({ ...fields }); return { ...fields }; },
    async latestRevisionNumber() { return { revisionNumber: 1 }; },
  };
  const svc = new ProductionService({
    repository: conflictRepo,
    audit: async (e) => auditEvents.push(e),
  });
  const actor = makeActor("QC");

  await assert.rejects(
    svc.approve("rec-1", actor, "80"),
    { code: "CONCURRENT_UPDATE" }
  );

  // No orphaned revision: createRevision not called when updateReview fails (R5 FIX)
  assert.equal(revisions.length, 0, "no orphaned revision: createRevision not called when updateReview fails");
  assert.equal(auditEvents.length, 0, "audit correctly not emitted on failed update");
});

test("R5: no orphaned audit when concurrent update fails", async () => {
  const record = makeRecord({ version: 1 });
  const auditEvents = [];
  const conflictRepo = {
    async findById(id) { return record._id === id ? { ...record } : null; },
    async updateReview() { return null; }, // conflict — audit NOT called in service
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "proj-1", subProjectId: "sub-1" }]; },
    async createRevision(fields) { return { ...fields }; },
    async latestRevisionNumber() { return { revisionNumber: 1 }; },
  };
  const svc = new ProductionService({
    repository: conflictRepo,
    audit: async (e) => auditEvents.push(e),
  });
  const actor = makeActor("QC");

  await assert.rejects(
    svc.approve("rec-1", actor, "80"),
    { code: "CONCURRENT_UPDATE" }
  );

  assert.equal(auditEvents.length, 0, "no orphaned audit event on failed update");
});

test("R5: duplicate request handling — same version processed once", async () => {
  const record = makeRecord({ version: 1 });
  const repo = makeTrackingRepo(record);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");

  // First approve succeeds (version 1 -> 2)
  const result1 = await svc.approve("rec-1", actor, "80");
  assert.equal(result1.status, "Approved");
  assert.equal(result1.version, 2);

  // Duplicate approve with same record now version 2 — service reads version 2,
  // passes 2 to updateReview which matches → could succeed again.
  // But status is now "Approved" → INVALID_TRANSITION (not CONCURRENT_UPDATE)
  await assert.rejects(
    svc.approve("rec-1", actor, "80"),
    { code: "INVALID_TRANSITION" }
  );
});

test("R5: successful concurrent update passes version correctly", async () => {
  const record = makeRecord({ version: 1 });
  let stored = { ...record };
  const repo = {
    async findById(id) { return stored._id === id ? { ...stored } : null; },
    async updateReview(id, empId, version, fields) {
      if (stored.version !== version) {return null;}
      Object.assign(stored, fields);
      stored.version += 1;
      return { ...stored };
    },
    async findEmployeeByUserId() { return { _id: "emp-qc-1" }; },
    async assignmentsForEmployee() { return [{ projectId: "proj-1", subProjectId: "sub-1" }]; },
    async createRevision(fields) { return { ...fields }; },
    async latestRevisionNumber() { return { revisionNumber: 1 }; },
  };
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");

  const result = await svc.approve("rec-1", actor, "80");
  assert.equal(result.status, "Approved");
  assert.equal(result.version, 2);
});
