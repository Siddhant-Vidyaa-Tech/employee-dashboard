// PHASE D — VT-QA: Workstream 1 QA — A5 Queue Default Status
// Validates: queue() default status and all relevant production statuses.
//   - Every relevant production status tested
//   - Explicit filter combinations tested
//   - Default queue shows only QC-eligible records (status "Submitted")
// Read-only — exercises ProductionService.queue().
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ProductionService } = require("../../services/productionService");

function makeRecord(overrides = {}) {
  return {
    _id: "rec-1",
    employeeRecordId: "emp-1",
    assignmentId: "asg-1",
    projectId: "proj-1",
    subProjectId: "sub-1",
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

function makeQueueRepo(records = []) {
  const store = records.map((r) => ({ ...r }));
  return {
    async page({ status }, page, limit) {
      const items = store.filter((r) => r.status === status);
      const total = items.length;
      const pageNum = Number(page === undefined || page === "" ? 1 : page);
      const limitNum = Number(limit === undefined || limit === "" ? 50 : limit);
      const paged = items.slice((pageNum - 1) * limitNum, pageNum * limitNum);
      return {
        items: paged, total, page: pageNum, limit: limitNum,
        pages: Math.ceil(total / limitNum),
      };
    },
  };
}

const QC_STATUSES = ["Submitted", "Resubmission Required", "Under Review"];

test("A5: queue() default status is 'Submitted'", async () => {
  const repo = makeQueueRepo([
    makeRecord({ _id: "rec-1", status: "Submitted" }),
    makeRecord({ _id: "rec-2", status: "Under Review" }),
    makeRecord({ _id: "rec-3", status: "Approved" }),
  ]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  const result = await svc.queue(undefined, 1, 50);
  // Default filterStatus is undefined → defaults to "Submitted"
  assert.equal(result.total, 1);
  assert.equal(result.items[0].status, "Submitted");
});

test("A5: every QC-relevant production status tested", async () => {
  for (const status of QC_STATUSES) {
    const repo = makeQueueRepo([makeRecord({ _id: `rec-${status}`, status })]);
    const svc = new ProductionService({ repository: repo });
    const actor = makeActor("QC");
    const result = await svc.queue(status, 1, 50);
    assert.equal(result.total, 1, `status ${status} should return 1 record`);
    assert.equal(result.items[0].status, status);
  }
});

test("A5: queue() rejects invalid status filter", async () => {
  const repo = makeQueueRepo([]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  // QC_REVIEW_STATUSES enforces: Submitted, Resubmission Required, Under Review only
  await assert.rejects(
    svc.queue("Draft", 1, 50),
    { code: "VALIDATION_ERROR" }
  );
  await assert.rejects(
    svc.queue("Approved", 1, 50),
    { code: "VALIDATION_ERROR" }
  );
  await assert.rejects(
    svc.queue("Pending", 1, 50),
    { code: "VALIDATION_ERROR" }
  );
});

test("A5: explicit filter combinations — Submitted + Resubmission Required", async () => {
  const repo = makeQueueRepo([
    makeRecord({ _id: "rec-1", status: "Submitted" }),
    makeRecord({ _id: "rec-2", status: "Resubmission Required" }),
    makeRecord({ _id: "rec-3", status: "Approved" }),
  ]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  const submitted = await svc.queue("Submitted", 1, 50);
  assert.equal(submitted.total, 1);
  const resub = await svc.queue("Resubmission Required", 1, 50);
  assert.equal(resub.total, 1);
  const underReview = await svc.queue("Under Review", 1, 50);
  assert.equal(underReview.total, 0);
});

test("A5: queue() returns empty for status with no records", async () => {
  const repo = makeQueueRepo([makeRecord({ _id: "rec-1", status: "Submitted" })]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  const result = await svc.queue("Resubmission Required", 1, 50);
  assert.equal(result.total, 0);
  assert.equal(result.items.length, 0);
});

test("A5: queue() pagination", async () => {
  const revs = Array.from({ length: 25 }, (_, i) => makeRecord({ _id: `rec-${i}`, status: "Submitted" }));
  const repo = makeQueueRepo(revs);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  const page1 = await svc.queue("Submitted", 1, 10);
  assert.equal(page1.items.length, 10);
  assert.equal(page1.total, 25);
  assert.equal(page1.pages, 3);
  const page3 = await svc.queue("Submitted", 3, 10);
  assert.equal(page3.items.length, 5);
});

test("A5: queue() invalid page/limit rejected", async () => {
  const repo = makeQueueRepo([]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(svc.queue("Submitted", 0, 50), { code: "VALIDATION_ERROR" });
  await assert.rejects(svc.queue("Submitted", 1, 101), { code: "VALIDATION_ERROR" });
});

test("A5: default queue shows only QC-eligible records (Submitted)", async () => {
  const repo = makeQueueRepo([
    makeRecord({ _id: "rec-1", status: "Submitted" }),
    makeRecord({ _id: "rec-2", status: "Submitted" }),
    makeRecord({ _id: "rec-3", status: "Draft" }),
    makeRecord({ _id: "rec-4", status: "Approved" }),
  ]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  // Default (no filter) → "Submitted"
  const result = await svc.queue(undefined, 1, 50);
  assert.equal(result.total, 2);
  assert.ok(result.items.every((r) => r.status === "Submitted"));
});

test("A5: RBAC — queue route requires production:review:assigned (QC only)", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("QC", "production:review:assigned"), true);
  assert.equal(hasPermission("Employee", "production:review:assigned"), false);
  assert.equal(hasPermission("HR", "production:review:assigned"), false);
  assert.equal(hasPermission("Project Manager", "production:review:assigned"), false);
});
