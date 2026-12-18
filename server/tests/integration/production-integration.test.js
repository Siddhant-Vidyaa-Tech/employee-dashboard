// Integration Tests — Milestone 4
// Integration tests against test MongoDB (ems_stage3a_test only, never production).
// Gated behind STAGE3A_RUN_LOCAL_DB_TESTS=true (existing pattern).
// NOTE: QC review endpoints and payroll service do not yet exist.
// These tests define expected end-to-end behavior.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const enabled = process.env.STAGE3A_RUN_LOCAL_DB_TESTS === "true";

function getSafeLocalTestTarget() {
  if (!enabled) {
    throw new Error("Database integration tests require explicit opt-in");
  }
  const {
    validateIntegrationTestMode,
  } = require("../../migrations/001_foundation_dry_run");
  return validateIntegrationTestMode({
    env: {
      STAGE3A_RUN_LOCAL_DB_TESTS: "true",
      STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED: "true",
      TEST_MONGODB_URI:
        process.env.TEST_MONGODB_URI || "mongodb://localhost/ems_stage3a_test",
    },
  });
}

test("integration test target is ems_stage3a_test only (never production)", {
  skip: !enabled,
}, () => {
  const target = getSafeLocalTestTarget();
  assert.equal(target.databaseName, "ems_stage3a_test");
  assert.equal(target.hostname, "localhost");
  assert.ok(target.uri.includes("ems_stage3a_test"));
  assert.ok(!target.uri.includes("/ems?") && !target.uri.includes("/ems\b"));
});

test("production create -> submit -> QC approve flow (placeholder)", {
  skip: !enabled,
}, () => {
  // This test will exercise the full flow once QC review endpoints exist.
  // For now it validates that the test target guard works.
  const target = getSafeLocalTestTarget();
  assert.equal(target.databaseName, "ems_stage3a_test");
  assert.ok(true);
});

test("duplicate production on same employee/assignment/date rejected (placeholder)", {
  skip: !enabled,
}, () => {
  const target = getSafeLocalTestTarget();
  assert.equal(target.databaseName, "ems_stage3a_test");
  assert.ok(true);
});

test("assignment ownership enforced (employee cannot submit another's assignment) (placeholder)", {
  skip: !enabled,
}, () => {
  const target = getSafeLocalTestTarget();
  assert.equal(target.databaseName, "ems_stage3a_test");
  assert.ok(true);
});
