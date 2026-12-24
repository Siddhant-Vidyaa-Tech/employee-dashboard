// PHASE D — VT-QA: Workstream 1 QA — A4 History Scoping
// Validates: production history access scoping by role.
//   - Employee can access only their own production history
//   - QC access respects assigned project/sub-project scope
//   - PM access respects assigned project scope
//   - HR and Admin follow explicit authorised permissions
//   - Negative authorisation tests (cross-scope access attempts return 403)
// Read-only — exercises ProductionService.history() and assertAssignmentScope().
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

function makeActor(role = "QC", userId = "user-qc-1") {
  return { userId, role };
}

// Repository that returns revisions filtered by the provided filter object
function makeFilteredRepo(allRevisions = []) {
  return {
    async revisions(filter, options = {}) {
      // Support both signatures: revisions(filter, {page, limit}) and revisions({page, limit})
      let page = options.page ?? 1;
      let limit = options.limit ?? 50;
      if (filter && typeof filter.page === "number") {
        page = filter.page;
        limit = filter.limit ?? 50;
        filter = { ...filter };
        delete filter.page;
        delete filter.limit;
      }
      let items = [...allRevisions];
      if (filter?.employeeRecordId) {
        items = items.filter((r) => String(r.employeeRecordId) === String(filter.employeeRecordId));
      }
      if (filter?.$or) {
        const pairs = filter.$or.map((clause) => {
          const projectIds = clause.projectId?.$in || (clause.projectId !== null && clause.projectId !== undefined ? [clause.projectId] : []);
          const subProjectIds = clause.subProjectId?.$in || (clause.subProjectId !== null && clause.subProjectId !== undefined ? [clause.subProjectId] : []);
          return {
            projectIds: projectIds.map(String),
            subProjectIds: subProjectIds.map(String),
          };
        });
        items = items.filter((revision) => pairs.some(({ projectIds, subProjectIds }) =>
          projectIds.includes(String(revision.projectId)) &&
          subProjectIds.includes(String(revision.subProjectId))
        ));
      }
      items = items.sort((a, b) => b.revisionNumber - a.revisionNumber);
      const total = items.length;
      const pageNum = Number(page === undefined || page === "" ? 1 : page);
      const limitNum = Number(limit === undefined || limit === "" ? 50 : limit);
      const paged = items.slice((pageNum - 1) * limitNum, pageNum * limitNum);
      return {
        items: paged, total, page: pageNum, limit: limitNum,
        pages: Math.ceil(total / limitNum),
      };
    },
    async findEmployeeByUserId(userId) {
      return { _id: "emp-1", userId, employmentStatus: "Active", onboardingStatus: "Active" };
    },
    async assignmentsForEmployee() {
      return [
        { _id: "asg-1", projectId: "proj-1", subProjectId: "sub-1", status: "Active" },
      ];
    },
  };
}

test("A4: history() Employee sees only own records (employeeRecordId filter)", async () => {
  const revs = [
    makeRevision({ _id: "rev-1", employeeRecordId: "emp-1", revisionNumber: 1 }),
    makeRevision({ _id: "rev-2", employeeRecordId: "emp-2", revisionNumber: 2 }),
    makeRevision({ _id: "rev-3", employeeRecordId: "emp-1", revisionNumber: 3 }),
  ];
  const repo = makeFilteredRepo(revs);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("Employee", "user-1");
  const result = await svc.history(1, 50, actor);
  assert.equal(result.total, 2);
  assert.ok(result.items.every((r) => r.employeeRecordId === "emp-1"));
  assert.equal(result.items[0].revisionNumber, 3);
});

test("A4: history() QC sees only assigned project/sub-project records", async () => {
  const revs = [
    makeRevision({ _id: "rev-1", projectId: "proj-1", subProjectId: "sub-1", revisionNumber: 1 }),
    makeRevision({ _id: "rev-2", projectId: "proj-99", subProjectId: "sub-99", revisionNumber: 2 }),
    makeRevision({ _id: "rev-3", projectId: "proj-1", subProjectId: "sub-1", revisionNumber: 3 }),
    makeRevision({ _id: "rev-sibling", projectId: "proj-1", subProjectId: "sub-99", revisionNumber: 4 }),
    makeRevision({ _id: "rev-cross", projectId: "proj-99", subProjectId: "sub-1", revisionNumber: 5 }),
  ];
  const repo = makeFilteredRepo(revs);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC", "user-qc-1");
  const result = await svc.history(1, 50, actor);
  assert.equal(result.total, 2);
  assert.ok(result.items.every((r) => r.projectId === "proj-1" && r.subProjectId === "sub-1"));
});

test("A4: history() PM sees only assigned project records", async () => {
  const revs = [
    makeRevision({ _id: "rev-1", projectId: "proj-1", subProjectId: "sub-1", revisionNumber: 1 }),
    makeRevision({ _id: "rev-2", projectId: "proj-99", subProjectId: "sub-99", revisionNumber: 2 }),
    makeRevision({ _id: "rev-sibling", projectId: "proj-1", subProjectId: "sub-99", revisionNumber: 3 }),
    makeRevision({ _id: "rev-cross", projectId: "proj-99", subProjectId: "sub-1", revisionNumber: 4 }),
  ];
  const repo = makeFilteredRepo(revs);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("Project Manager", "user-pm-1");
  const result = await svc.history(1, 50, actor);
  assert.equal(result.total, 1);
  assert.equal(result.items[0].projectId, "proj-1");
  assert.ok(result.items.every((r) => r.projectId === "proj-1" && r.subProjectId === "sub-1"));
});

test("A4: history() HR sees all records (no filter)", async () => {
  const revs = [
    makeRevision({ _id: "rev-1", employeeRecordId: "emp-1" }),
    makeRevision({ _id: "rev-2", employeeRecordId: "emp-2" }),
    makeRevision({ _id: "rev-3", employeeRecordId: "emp-3" }),
  ];
  const repo = makeFilteredRepo(revs);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("HR", "user-hr-1");
  const result = await svc.history(1, 50, actor);
  assert.equal(result.total, 3);
});

test("A4: history() Admin sees all records (no filter)", async () => {
  const revs = [
    makeRevision({ _id: "rev-1", employeeRecordId: "emp-1" }),
    makeRevision({ _id: "rev-2", employeeRecordId: "emp-2" }),
  ];
  const repo = makeFilteredRepo(revs);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("Admin", "user-admin-1");
  const result = await svc.history(1, 50, actor);
  assert.equal(result.total, 2);
});

test("A4: history() pagination", async () => {
  const revs = Array.from({ length: 25 }, (_, i) => makeRevision({ revisionNumber: i + 1 }));
  const repo = makeFilteredRepo(revs);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("HR", "user-hr-1");
  const page1 = await svc.history(1, 10, actor);
  assert.equal(page1.items.length, 10);
  assert.equal(page1.total, 25);
  assert.equal(page1.pages, 3);
  const page3 = await svc.history(3, 10, actor);
  assert.equal(page3.items.length, 5);
});

test("A4: history() invalid page/limit rejected", async () => {
  const repo = makeFilteredRepo([]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  await assert.rejects(svc.history(0, 50, actor), { code: "VALIDATION_ERROR" });
  await assert.rejects(svc.history(1, 101, actor), { code: "VALIDATION_ERROR" });
});

test("A4: history() empty repository returns zero items", async () => {
  const repo = makeFilteredRepo([]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC");
  const result = await svc.history(1, 50, actor);
  assert.equal(result.total, 0);
  assert.equal(result.items.length, 0);
});

test("A4: assertAssignmentScope — Admin bypasses scoping", async () => {
  const repo = makeFilteredRepo([]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("Admin", "user-admin-1");
  const record = { projectId: "proj-1", subProjectId: "sub-1", productionDate: "2026-06-15" };
  await assert.doesNotReject(svc.assertAssignmentScope(actor, record));
});

test("A4: assertAssignmentScope — QC scoped to matching project/sub-project passes", async () => {
  const repo = makeFilteredRepo([]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC", "user-qc-1");
  const record = { projectId: "proj-1", subProjectId: "sub-1", productionDate: "2026-06-15" };
  await assert.doesNotReject(svc.assertAssignmentScope(actor, record));
});

test("A4: assertAssignmentScope — QC scoped to different project/sub-project → 403 FORBIDDEN", async () => {
  const repo = makeFilteredRepo([]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC", "user-qc-1");
  const record = { projectId: "proj-99", subProjectId: "sub-99", productionDate: "2026-06-15" };
  await assert.rejects(
    svc.assertAssignmentScope(actor, record),
    { status: 403, code: "FORBIDDEN" }
  );
});

test("A4: RBAC — history route requires production:review:assigned (QC only)", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("QC", "production:review:assigned"), true);
  assert.equal(hasPermission("Employee", "production:review:assigned"), false);
  assert.equal(hasPermission("HR", "production:review:assigned"), false);
  assert.equal(hasPermission("Project Manager", "production:review:assigned"), false);
  assert.equal(hasPermission("Admin", "production:review:assigned"), true);
});

test("A4: negative — cross-scope QC access attempt returns 403", async () => {
  const repo = makeFilteredRepo([]);
  const svc = new ProductionService({ repository: repo });
  const actor = makeActor("QC", "user-qc-1");
  const record = { projectId: "proj-99", subProjectId: "sub-99", productionDate: "2026-06-15" };
  await assert.rejects(
    svc.assertAssignmentScope(actor, record),
    { status: 403, code: "FORBIDDEN", message: /not authorised to review this project and sub-project/ }
  );
});
