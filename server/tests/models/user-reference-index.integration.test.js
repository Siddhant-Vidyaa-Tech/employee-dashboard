const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const {
  assertTestWritePrivileges,
  validateIntegrationTestMode,
} = require("../../migrations/001_foundation_dry_run");

const enabled = process.env.STAGE3A_RUN_LOCAL_DB_TESTS === "true";

// Before enabling, use only a freshly provisioned disposable local replica set,
// database ems_stage3a_test, and a test-only account scoped to that database.
// Acknowledgment plus effective-privilege validation is required before test writes.

function getSafeLocalTestTarget() {
  return validateIntegrationTestMode();
}

async function assertScopedTestAccount(connection, databaseName) {
  const status = await connection.db.command({ connectionStatus: 1, showPrivileges: true });
  assertTestWritePrivileges(status, databaseName);
}

test("Employee.userId partial unique index permits missing/null and rejects duplicate ObjectIds", {
  skip: enabled ? false : "requires explicit local disposable replica-set opt-in",
}, async (t) => {
  const { uri, databaseName } = getSafeLocalTestTarget();
  const connection = await mongoose.createConnection(uri, {
    dbName: databaseName,
    autoIndex: false,
    autoCreate: false,
  }).asPromise();
  const collectionName = "stage3a_employee_userid_index_test";
  const collection = connection.collection(collectionName);
  const runId = randomUUID();

  try {
    await assertScopedTestAccount(connection, databaseName);
    await collection.createIndex(
      { userId: 1 },
      {
        unique: true,
        name: "userId_objectId_unique",
        partialFilterExpression: { userId: { $type: "objectId" } },
      }
    );

    await collection.insertMany([
      { runId, label: "missing-a" },
      { runId, label: "missing-b" },
      { runId, label: "null-a", userId: null },
      { runId, label: "null-b", userId: null },
    ]);
    assert.equal(await collection.countDocuments({ runId }), 4);

    const userId = new mongoose.Types.ObjectId();
    await collection.insertOne({ runId, label: "objectid-a", userId });
    await assert.rejects(
      collection.insertOne({ runId, label: "objectid-duplicate", userId }),
      (error) => error?.code === 11000
    );
  } finally {
    await collection.deleteMany({ runId });
    await connection.close();
  }
});

test("employees.email_1 unique behavior is compatible in the disposable test database", {
  skip: enabled ? false : "requires explicit local disposable replica-set opt-in",
}, async () => {
  const { uri, databaseName } = getSafeLocalTestTarget();
  const connection = await mongoose.createConnection(uri, {
    dbName: databaseName,
    autoIndex: false,
    autoCreate: false,
  }).asPromise();
  const collection = connection.collection("stage3a_employee_email_index_test");
  const runId = randomUUID();
  try {
    await assertScopedTestAccount(connection, databaseName);
    await collection.createIndex({ email: 1 }, { unique: true, name: "email_1" });
    await collection.insertOne({ runId, email: "employee.one@example.test" });
    await assert.rejects(
      collection.insertOne({ runId, email: "employee.one@example.test" }),
      (error) => error?.code === 11000
    );
  } finally {
    await collection.deleteMany({ runId });
    await connection.close();
  }
});

module.exports = { getSafeLocalTestTarget };
