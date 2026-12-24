"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ProductionService } = require("../../services/productionService");

const actor = { userId: "user-qc", role: "QC" };
const emptyPage = { items: [], total: 0, page: 1, limit: 50, pages: 0 };

function makeRepository(overrides = {}) {
  return {
    async revisions(filter, options) {
      this.lastFilter = arguments.length === 1 ? {} : filter;
      this.lastOptions = arguments.length === 1 ? filter : options;
      return { ...emptyPage };
    },
    async findEmployeeByUserId() { return { _id: "employee-qc" }; },
    async assignmentsForEmployee() { return [{ projectId: "project-1", subProjectId: "subproject-1" }]; },
    ...overrides,
  };
}

test("QC history fails closed when assignment helpers are absent", async () => {
  const repository = makeRepository({ findEmployeeByUserId: undefined, assignmentsForEmployee: undefined });
  let revisionReads = 0;
  repository.revisions = async () => { revisionReads += 1; return emptyPage; };

  const result = await new ProductionService({ repository }).history(1, 50, actor);

  assert.deepEqual(result, emptyPage);
  assert.equal(revisionReads, 0);
});

test("QC history fails closed when the linked employee is missing", async () => {
  const repository = makeRepository({ findEmployeeByUserId: async () => null });
  let revisionReads = 0;
  repository.revisions = async () => { revisionReads += 1; return emptyPage; };

  const result = await new ProductionService({ repository }).history(1, 50, actor);

  assert.deepEqual(result, emptyPage);
  assert.equal(revisionReads, 0);
});

test("QC history ignores null and malformed assignment entries instead of querying", async () => {
  const repository = makeRepository({
    assignmentsForEmployee: async () => [
      null,
      undefined,
      "malformed",
      [],
      {},
      { projectId: "project-only" },
      { subProjectId: "subproject-only" },
      { projectId: { invalid: true }, subProjectId: { invalid: true } },
    ],
  });
  let revisionReads = 0;
  repository.revisions = async () => { revisionReads += 1; return emptyPage; };

  const result = await new ProductionService({ repository }).history(1, 50, actor);

  assert.deepEqual(result, emptyPage);
  assert.equal(revisionReads, 0);
});

test("QC history keeps multiple assignment pairs exact and uses its sanitized projection", async () => {
  const repository = makeRepository({
    assignmentsForEmployee: async () => [
      { projectId: "project-1", subProjectId: "subproject-1" },
      { projectId: { _id: "project-2" }, subProjectId: { _id: "subproject-2" } },
      { projectId: "project-1", subProjectId: "subproject-1" },
    ],
  });

  await new ProductionService({ repository }).history(1, 50, actor);

  assert.deepEqual(repository.lastFilter.$or, [
    { projectId: { $in: ["project-1"] }, subProjectId: { $in: ["subproject-1"] } },
    { projectId: { $in: ["project-2"] }, subProjectId: { $in: ["subproject-2"] } },
  ]);
  assert.equal(repository.lastOptions.projection, "qc");
});

test("non-QC service history roles retain the existing repository projection", async () => {
  for (const role of ["Admin", "HR", "Project Manager", "Employee"]) {
    const repository = makeRepository();
    await new ProductionService({ repository }).history(1, 50, { userId: `user-${role}`, role });
    assert.equal(repository.lastOptions.projection, undefined, `${role} must not receive the QC-only projection`);
  }
});
