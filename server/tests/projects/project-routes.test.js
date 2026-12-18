const test = require("node:test");
const assert = require("node:assert/strict");
const router = require("../../routes/projectRoutes");

test("project and assignment routes are versioned and authentication protected", () => {
  const expected = [
    "GET /employees/me/assignments", "GET /projects/summary", "GET /projects/managers",
    "GET /projects/eligible-employees", "GET /projects/working-calendars", "GET /projects",
    "POST /projects", "GET /projects/:projectId/summary", "GET /projects/:projectId/history",
    "GET /projects/:projectId/subprojects", "POST /projects/:projectId/subprojects",
    "GET /projects/:projectId/assignments", "POST /projects/:projectId/assignments",
    "GET /projects/:projectId", "PATCH /projects/:projectId", "PATCH /projects/:projectId/status",
    "GET /subprojects/:subProjectId", "PATCH /subprojects/:subProjectId", "PATCH /subprojects/:subProjectId/status",
    "GET /assignments/:assignmentId", "PATCH /assignments/:assignmentId", "PATCH /assignments/:assignmentId/status", "POST /assignments/:assignmentId/end",
  ];
  const apiPrefix = "/api/v1";
  const actual = router.stack.filter((layer) => layer.route).map((layer) => `${Object.keys(layer.route.methods)[0].toUpperCase()} ${apiPrefix}${layer.route.path}`);
  const expectedVersioned = expected.map((item) => item.replace(/^([A-Z]+) /, `$1 ${apiPrefix}`));
  assert.deepEqual(actual, expectedVersioned);
  for (const layer of router.stack.filter((item) => item.route)) {
    assert.ok(layer.route.stack.length >= 2, `${layer.route.path} should include authentication and controller middleware`);
  }
});
