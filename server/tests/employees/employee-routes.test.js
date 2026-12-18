const test = require("node:test");
const assert = require("node:assert/strict");
const employeeRoutes = require("../../routes/employeeRoutes");
const hrRoutes = require("../../routes/hrRoutes");

test("employee and HR routes expose the expected profile, directory, lifecycle and document endpoints", () => {
  const routes = employeeRoutes.stack.filter((layer) => layer.route).map((layer) => `${Object.keys(layer.route.methods)[0].toUpperCase()} ${layer.route.path}`);
  assert.deepEqual(routes, [
    "GET /", "POST /", "GET /me", "PATCH /me", "POST /:employeeRecordId/documents",
    "GET /:employeeRecordId/documents/:documentId/download", "PATCH /:employeeRecordId/documents/:documentId/verification",
    "POST /:employeeRecordId/account-suspension",
    "POST /:employeeRecordId/onboarding-decision", "GET /:employeeRecordId", "PATCH /:employeeRecordId",
  ]);
  const hr = hrRoutes.stack.filter((layer) => layer.route).map((layer) => `${Object.keys(layer.route.methods)[0].toUpperCase()} ${layer.route.path}`);
  assert.deepEqual(hr, ["GET /dashboard", "GET /reports/employee-summary"]);
  assert.equal(employeeRoutes.stack[0].handle.name, "requireAuth");
});
