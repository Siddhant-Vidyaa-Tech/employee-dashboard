const test = require("node:test");
const assert = require("node:assert/strict");
const {
  assertSafePlan,
  buildDryRunPlan,
  validateTestMongoUri,
  validateMetadataMode,
  assertReadOnlyMetadataPrivileges,
  assertTestWritePrivileges,
  validateIntegrationTestMode,
  classifyMetadata,
} = require("../../migrations/001_foundation_dry_run");
const Employee = require("../../models/Employee");

test("dry-run plan is deterministic and report-only", () => {
  const first = buildDryRunPlan();
  const second = buildDryRunPlan();
  assert.deepEqual(first, second);
  assert.equal(first.liveDatabaseAccess, false);
  assert.equal(first.writesPerformed, false);
  assert.ok(first.operations.length > 0);
  assert.ok(first.operations.every((operation) => operation.mode === "report-only"));
  assert.ok(first.indexConstraints.some((item) => item.collection === "employees" && item.indexName === "email_1"));
  assert.ok(first.operations.some((item) => item.operation === "preserve-historical-email_1-review-only"));
});

test("dry-run rejects destructive operations", () => {
  for (const forbidden of ["dropIndex", "dropCollection", "renameCollection", "replaceIndex", "modifyIndex", "destructiveMigration"]) {
    assert.throws(
      () => assertSafePlan({ operations: [{ mode: "report-only", action: forbidden }] }),
      /Unsafe migration operation rejected/
    );
  }
});

test("dry-run rejects operations that could write", () => {
  assert.throws(
    () => assertSafePlan({ operations: [{ operation: "createIndex", mode: "execute" }] }),
    /Only report-only/
  );
});

test("test database guard requires a local explicitly named disposable database", () => {
  assert.throws(() => validateTestMongoUri(undefined), /TEST_MONGODB_URI is required/);
  assert.throws(() => validateTestMongoUri("mongodb://localhost/ems"), /protected ems/);
  assert.throws(() => validateTestMongoUri("mongodb://localhost/other"), /must be ems_stage3a_test/);
  assert.throws(() => validateTestMongoUri("mongodb://atlas.example/ems_stage3a_test"), /local replica set/);
  assert.deepEqual(
    validateTestMongoUri("mongodb://localhost/ems_stage3a_test"),
    { databaseName: "ems_stage3a_test", hostname: "localhost" }
  );
});

test("read-only metadata mode requires explicit opt-in and a test-only account", () => {
  const uri = "mongodb://test-user:do-not-print@localhost/ems_stage3a_test";
  assert.throws(() => validateMetadataMode({
    env: { TEST_MONGODB_URI: uri, STAGE3A_TEST_READ_ONLY_ACCOUNT_CONFIRMED: "true" },
    args: ["--metadata-readonly"],
  }), /explicit opt-in/);
  assert.throws(() => validateMetadataMode({
    env: { TEST_MONGODB_URI: uri, STAGE3A_ENABLE_METADATA_READONLY: "true" },
    args: ["--metadata-readonly"],
  }), /read-only account/);
  assert.deepEqual(validateMetadataMode({
    env: {
      TEST_MONGODB_URI: uri,
      STAGE3A_ENABLE_METADATA_READONLY: "true",
      STAGE3A_TEST_READ_ONLY_ACCOUNT_CONFIRMED: "true",
    },
    args: ["--metadata-readonly"],
  }), { uri, databaseName: "ems_stage3a_test", hostname: "localhost" });
});

test("metadata mode requires explicit approval for isolated non-local hosts", () => {
  const uri = "mongodb://test.invalid/ems_stage3a_test";
  const env = {
    TEST_MONGODB_URI: uri,
    STAGE3A_ENABLE_METADATA_READONLY: "true",
    STAGE3A_TEST_READ_ONLY_ACCOUNT_CONFIRMED: "true",
  };
  assert.throws(() => validateMetadataMode({ env, args: ["--metadata-readonly"] }), /isolated-host approval/);
  assert.equal(validateMetadataMode({
    env: {
      ...env,
      STAGE3A_APPROVED_ISOLATED_METADATA_ENV: "true",
      STAGE3A_APPROVED_ISOLATED_METADATA_HOST: "test.invalid",
    },
    args: ["--metadata-readonly"],
  }).hostname, "test.invalid");
});

test("metadata account privileges are restricted to collection and index metadata", () => {
  const safeStatus = {
    authInfo: {
      authenticatedUsers: [{ user: "audit-only", db: "admin" }],
      authenticatedUserPrivileges: [{
        resource: { db: "ems_stage3a_test", collection: "" },
        actions: ["listCollections", "listIndexes"],
      }],
    },
  };
  assert.equal(assertReadOnlyMetadataPrivileges(safeStatus, "ems_stage3a_test"), true);
  assert.throws(() => assertReadOnlyMetadataPrivileges({
    authInfo: {
      ...safeStatus.authInfo,
      authenticatedUserPrivileges: [{
        resource: { db: "ems_stage3a_test", collection: "" },
        actions: ["listCollections", "listIndexes", "insert"],
      }],
    },
  }, "ems_stage3a_test"), /beyond collection\/index metadata/);
  assert.throws(() => assertReadOnlyMetadataPrivileges({
    authInfo: {
      ...safeStatus.authInfo,
      authenticatedUserPrivileges: [{
        resource: { db: "admin", collection: "" },
        actions: ["listCollections", "listIndexes"],
      }],
    },
  }, "ems_stage3a_test"), /outside the isolated/);
});

test("read-only metadata comparison classifies matching, missing and conflicting indexes", () => {
  const report = classifyMetadata("ems_stage3a_test", [{
    name: "employees",
    type: "collection",
    indexes: [
      { key: { _id: 1 }, name: "_id_", v: 2 },
      { key: { email: 1 }, name: "email_1", unique: true, v: 2 },
    ],
  }], [Employee]);
  assert.ok(report.existingIndexes.some((item) => item.name === "email_1"));
  assert.ok(report.missingIndexes.some((item) => item.proposed.name === "userId_objectId_unique"));

  const conflicting = classifyMetadata("ems_stage3a_test", [{
    name: "employees",
    type: "collection",
    indexes: [{ key: { email: 1 }, name: "email_1", unique: true, sparse: true, v: 2 }],
  }], [Employee]);
  assert.ok(conflicting.conflictingIndexes.some((item) => item.proposed.name === "email_1"));
});

test("write-enabled integration mode requires a local test database and account acknowledgment", () => {
  assert.throws(() => validateIntegrationTestMode({ env: {} }), /explicit opt-in/);
  assert.throws(() => validateIntegrationTestMode({ env: {
    STAGE3A_RUN_LOCAL_DB_TESTS: "true",
    TEST_MONGODB_URI: "mongodb://localhost/ems_stage3a_test",
  } }), /test-only account/);
  assert.throws(() => validateIntegrationTestMode({ env: {
    STAGE3A_RUN_LOCAL_DB_TESTS: "true",
    STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED: "true",
    TEST_MONGODB_URI: "mongodb://localhost/ems",
  } }), /protected ems/);
  assert.deepEqual(validateIntegrationTestMode({ env: {
    STAGE3A_RUN_LOCAL_DB_TESTS: "true",
    STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED: "true",
    TEST_MONGODB_URI: "mongodb://test-writer:secret@localhost/ems_stage3a_test",
  } }), {
    uri: "mongodb://test-writer:secret@localhost/ems_stage3a_test",
    databaseName: "ems_stage3a_test",
    hostname: "localhost",
  });
});

test("integration account privileges are confined to the disposable database", () => {
  const status = {
    authInfo: {
      authenticatedUsers: [{ user: "stage3a-writer", db: "admin" }],
      authenticatedUserPrivileges: [{
        resource: { db: "ems_stage3a_test", collection: "" },
        actions: ["listCollections", "listIndexes", "insert", "remove", "createIndex"],
      }],
    },
  };
  assert.equal(assertTestWritePrivileges(status, "ems_stage3a_test"), true);
  assert.throws(() => assertTestWritePrivileges({
    authInfo: {
      ...status.authInfo,
      authenticatedUserPrivileges: [{
        resource: { db: "admin", collection: "" },
        actions: ["listCollections", "listIndexes", "insert", "remove", "createIndex"],
      }],
    },
  }, "ems_stage3a_test"), /outside the disposable/);
});
