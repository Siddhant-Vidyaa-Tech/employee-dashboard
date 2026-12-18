// PHASE B — VT-QA Independent Verification Tests: Task 5
// Production Revision History — GET /api/v1/production/history
// Validates: revision listing from ProductionRevision with pagination.
// Read-only — exercises ProductionService.history with mock repository.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ProductionService } = require("../../services/productionService");

function makeRevision(overrides = {}) {
  return {
    _id: "rev-1",
    productionRecordId: "prd-1",
    revisionNumber: 1,
    employeeRecordId: "emp-1",
    assignmentId: "asg-1",
    projectId: "proj-1",
    subProjectId: "sub-1",
    productionDate: "2026-06-15",
    targetQuantity: { toString: () => "100" },
    targetRevisionId: "asg-1",
    submittedQuantity: { toString: () => "80" },
    unitCode: "Pages",
    employeeRemarks: "",
    submissionStatus: "Submitted",
    submittedByUserId: "user-1",
    submittedAt: new Date("2026-06-15T09:00:00Z"),
    revisionReason: "Initial submission",
    ...overrides,
  };
}

function makeRepo(revisions = [], extra = {}) {
  return {
    async revisions(arg1, arg2) {
      let filter = {};
      let options = {};
      if (arguments.length === 2) {
        filter = arg1 || {};
        options = arg2;
      } else {
        options = arg1 || {};
      }
      const items = [...revisions].sort((a, b) => b.revisionNumber - a.revisionNumber);
      const total = items.length;
      const pageNum = Number(options.page === undefined || options.page === "" ? 1 : options.page);
      const limitNum = Number(options.limit === undefined || options.limit === "" ? 50 : options.limit);
      const paged = items.slice((pageNum - 1) * limitNum, pageNum * limitNum);
      return {
        items: paged, total, page: pageNum, limit: limitNum,
        pages: Math.ceil(total / limitNum),
      };
    },
    ...extra,
  };
}

test("history: returns paginated revision list sorted by revisionNumber desc", async () => {
  const revs = [
    makeRevision({ revisionNumber: 3, revisionReason: "QC approval" }),
    makeRevision({ revisionNumber: 2, revisionReason: "Correction resubmission" }),
    makeRevision({ revisionNumber: 1, revisionReason: "Initial submission" }),
  ];
  const repo = makeRepo(revs);
  const svc = new ProductionService({ repository: repo });
  const result = await svc.history(1, 50);
  assert.equal(result.total, 3);
  assert.equal(result.items.length, 3);
  assert.equal(result.items[0].revisionNumber, 3);
  assert.equal(result.items[1].revisionNumber, 2);
  assert.equal(result.items[2].revisionNumber, 1);
});

test("history: pagination respects page and limit", async () => {
  const revs = Array.from({ length: 25 }, (_, i) => makeRevision({ revisionNumber: i + 1 }));
  const repo = makeRepo(revs);
  const svc = new ProductionService({ repository: repo });
  const page1 = await svc.history(1, 10);
  assert.equal(page1.items.length, 10);
  assert.equal(page1.total, 25);
  assert.equal(page1.pages, 3);
  assert.equal(page1.items[0].revisionNumber, 25);
  const page3 = await svc.history(3, 10);
  assert.equal(page3.items.length, 5);
});

test("history: invalid page/limit rejected", async () => {
  const repo = makeRepo([]);
  const svc = new ProductionService({ repository: repo });
  await assert.rejects(svc.history(0, 50), { code: "VALIDATION_ERROR" });
  await assert.rejects(svc.history(1, 101), { code: "VALIDATION_ERROR" });
});

test("history: empty repository returns zero items", async () => {
  const repo = makeRepo([]);
  const svc = new ProductionService({ repository: repo });
  const result = await svc.history(1, 50);
  assert.equal(result.total, 0);
  assert.equal(result.items.length, 0);
});

test("history: RBAC — QC has production:review:assigned", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("QC", "production:review:assigned"), true);
});
