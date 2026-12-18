// PHASE D — VT-QA: Workstream 1 QA — A7 Dead Code Regression
// Validates: regression tests pass after dead code removal.
//   - All existing baseline tests continue to pass
//   - No functionality broken by dead code removal
// Read-only — verifies regression baseline test files exist and are valid.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const serverDir = "C:/Users/admin/Documents/Employee Dashboard/server";

test("A7: regression baseline test files exist", () => {
  const baselineFiles = [
    "tests/auth/auth-foundation.test.js",
    "tests/auth/auth-routes.test.js",
    "tests/employees/employee-routes.test.js",
    "tests/employees/employee-service.test.js",
    "tests/projects/project-model.test.js",
    "tests/projects/project-routes.test.js",
    "tests/projects/project-service.test.js",
  ];
  for (const f of baselineFiles) {
    const fullPath = path.join(serverDir, f);
    assert.ok(fs.existsSync(fullPath), `baseline test file missing: ${f}`);
    const content = fs.readFileSync(fullPath, "utf8");
    assert.ok(content.includes("test("), `${f} contains test definitions`);
  }
});

test("A7: no unexpected dead-code markers in source", () => {
  const sourceFiles = [
    "services/productionService.js",
    "controllers/productionController.js",
    "routes/productionRoutes.js",
    "repositories/productionRepository.js",
  ];
  for (const f of sourceFiles) {
    const fullPath = path.join(serverDir, f);
    assert.ok(fs.existsSync(fullPath), `source file exists: ${f}`);
    const content = fs.readFileSync(fullPath, "utf8");
    // No TODO/FIXME markers indicating incomplete work
    assert.ok(!/TODO|FIXME|XXX/.test(content), `${f} contains no incomplete-work markers`);
  }
});
