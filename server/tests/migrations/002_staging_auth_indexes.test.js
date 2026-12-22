// server/tests/migrations/002_staging_auth_indexes.test.js
// VT-Database — Staging Authentication Index Migration Tests (PREPARATION ONLY)
// EMS Repo: C:/Users/admin/Documents/Employee Dashboard
// Branch: ems-cloudflare-deployment
//
// Tests for server/migrations/002_staging_auth_indexes.js
// These tests verify the migration logic (idempotency, duplicate detection,
// index classification, staging-only targeting) without executing against
// any production database.
//
// CONSTRAINTS:
//   - No production database access
//   - No real credential disclosure
//   - Tests use mock database connections
//   - Migration itself is NOT executed here

const test = require("node:test");
const assert = require("node:assert/strict");

// Load the migration module
const migration = require("../../migrations/002_staging_auth_indexes");

// ============================================================================
// Helper: mock database collection
// ============================================================================

function makeCollection(indexes = []) {
  return {
    name: "test_collection",
    async listIndexes() {
      return indexes;
    },
    async createIndex() {
      return { created: true };
    },
    async aggregate() {
      return [];
    },
  };
}

function makeDb(indexesByCollection = {}) {
  const collections = new Map();
  for (const [name, indexes] of Object.entries(indexesByCollection)) {
    collections.set(name, makeCollection(indexes));
  }
  return {
    async listCollections(_, { nameOnly } = {}) {
      return [...collections.keys()].map((name) => ({ name, type: "collection" }));
    },
    collection(name) {
      return collections.get(name) || makeCollection();
    },
  };
}

// ============================================================================
// Test: stable() — canonical comparison
// ============================================================================

test("stable() canonicalizes object keys (arrays preserved in order)", () => {
  const { stable } = migration;
  assert.deepStrictEqual(stable([3, 1, 2]), [3, 1, 2]);
  assert.deepStrictEqual(stable({ b: 2, a: 1 }), { a: 1, b: 2 });
  assert.deepStrictEqual(stable("hello"), "hello");
  assert.deepStrictEqual(stable(42), 42);
});

// ============================================================================
// Test: comparableIndex() — strips volatile fields
// ============================================================================

test("comparableIndex() normalizes volatile index fields", () => {
  const { comparableIndex } = migration;
  const idx1 = { key: { tokenHash: 1 }, name: "tokenHash_1", ns: "test.sessions", v: 2 };
  const idx2 = { key: { tokenHash: 1 }, name: "tokenHash_1", ns: "test.sessions", v: 3 };
  assert.deepStrictEqual(comparableIndex(idx1), comparableIndex(idx2));
});

// ============================================================================
// Test: sameIndex() — detects identical indexes
// ============================================================================

test("sameIndex() returns true for identical indexes", () => {
  const { sameIndex } = migration;
  const a = { key: { emailNormalized: 1 }, name: "emailNormalized_1" };
  const b = { key: { emailNormalized: 1 }, name: "emailNormalized_1" };
  assert.strictEqual(sameIndex(a, b), true);
});

test("sameIndex() returns false for different keys", () => {
  const { sameIndex } = migration;
  const a = { key: { tokenHash: 1 } };
  const b = { key: { emailNormalized: 1 } };
  assert.strictEqual(sameIndex(a, b), false);
});

// ============================================================================
// Test: classifyIndexes() — separates missing, conflicting, existing
// ============================================================================

test("classifyIndexes() identifies missing indexes", () => {
  const { classifyIndexes } = migration;
  const existing = [];
  const planned = [
    { collection: "users", keys: { emailNormalized: 1 }, options: { unique: true, name: "emailNormalized_1" } },
  ];
  const result = classifyIndexes(existing, planned);
  assert.strictEqual(result.missingIndexes.length, 1);
  assert.strictEqual(result.conflictingIndexes.length, 0);
  assert.strictEqual(result.existingMatching.length, 0);
});

test("classifyIndexes() identifies existing matching indexes", () => {
  const { classifyIndexes } = migration;
  const existing = [
    { collection: "users", key: { emailNormalized: 1 }, name: "emailNormalized_1", unique: true },
  ];
  const planned = [
    { collection: "users", keys: { emailNormalized: 1 }, options: { unique: true, name: "emailNormalized_1" } },
  ];
  const result = classifyIndexes(existing, planned);
  assert.strictEqual(result.existingMatching.length, 1);
  assert.strictEqual(result.missingIndexes.length, 0);
});

test("classifyIndexes() identifies conflicting indexes", () => {
  const { classifyIndexes } = migration;
  const existing = [
    { collection: "users", key: { emailNormalized: 1 }, name: "email_1", unique: true },
  ];
  const planned = [
    { collection: "users", keys: { emailNormalized: 1 }, options: { unique: true, name: "emailNormalized_1" } },
  ];
  const result = classifyIndexes(existing, planned);
  assert.strictEqual(result.conflictingIndexes.length, 1);
  assert.strictEqual(result.missingIndexes.length, 0);
});

// ============================================================================
// Test: checkDuplicateData() — detects duplicates that violate uniqueness
// ============================================================================

test("checkDuplicateData() returns blocking=true when duplicates exist", async () => {
  const { checkDuplicateData } = migration;
  const db = {
    collection: () => ({
      aggregate() {
        return {
          async toArray() {
            return [{ _id: { emailNormalized: "a@test.com" }, count: 2, ids: ["id1", "id2"] }];
          },
        };
      },
    }),
  };
  const result = await checkDuplicateData(db, "users", { emailNormalized: 1 }, { unique: true, name: "emailNormalized_1" });
  assert.strictEqual(result.blocking, true);
  assert.strictEqual(result.duplicateCount, 1);
});

test("checkDuplicateData() returns blocking=false when no duplicates exist", async () => {
  const { checkDuplicateData } = migration;
  const db = {
    collection: () => ({
      aggregate() {
        return {
          async toArray() {
            return [];
          },
        };
      },
    }),
  };
  const result = await checkDuplicateData(db, "users", { emailNormalized: 1 }, { unique: true, name: "emailNormalized_1" });
  assert.strictEqual(result.blocking, false);
  assert.strictEqual(result.duplicateCount, 0);
});

test("checkDuplicateData() applies partial filter expression", async () => {
  const { checkDuplicateData } = migration;
  let receivedPipeline = null;
  const db = {
    collection: () => ({
      aggregate(pipeline) {
        receivedPipeline = pipeline;
        return {
          async toArray() {
            return [];
          },
        };
      },
    }),
  };
  await checkDuplicateData(db, "invitations", { emailNormalized: 1 }, {
    unique: true,
    name: "one_open_invitation_per_email",
    partialFilterExpression: { acceptedAt: null, revokedAt: null },
  });
  assert.ok(receivedPipeline.length > 0);
  // First stage should be $match for partial filter
  assert.strictEqual(receivedPipeline[0].$match.acceptedAt, null);
  assert.strictEqual(receivedPipeline[0].$match.revokedAt, null);
});

// ============================================================================
// Test: createMissingIndexes() — idempotent, dry-run support
// ============================================================================

test("createMissingIndexes() dry-run does not create", async () => {
  const { createMissingIndexes } = migration;
  const db = {
    collection: () => ({
      async createIndex() {
        throw new Error("should not be called in dry-run");
      },
    }),
  };
  const results = await createMissingIndexes(db, [
    { collection: "users", proposed: { keys: { emailNormalized: 1 }, options: { unique: true, name: "emailNormalized_1" } } },
  ], true);
  assert.strictEqual(results.length, 1);
  assert.strictEqual(results[0].dryRun, true);
  assert.strictEqual(results[0].created, false);
});

test("createMissingIndexes() create mode calls createIndex", async () => {
  const { createMissingIndexes } = migration;
  let called = false;
  const db = {
    collection: () => ({
      async createIndex() {
        called = true;
      },
    }),
  };
  const results = await createMissingIndexes(db, [
    { collection: "users", proposed: { keys: { emailNormalized: 1 }, options: { unique: true, name: "emailNormalized_1" } } },
  ], false);
  assert.strictEqual(called, true);
  assert.strictEqual(results[0].created, true);
});

// ============================================================================
// Test: FORBIDDEN_OPERATION — blocks destructive operations
// ============================================================================

test("FORBIDDEN_OPERATION blocks dropIndex", () => {
  const { FORBIDDEN_OPERATION } = migration;
  assert.strictEqual(FORBIDDEN_OPERATION.test("dropIndex"), true);
  assert.strictEqual(FORBIDDEN_OPERATION.test("dropCollection"), true);
  assert.strictEqual(FORBIDDEN_OPERATION.test("renameCollection"), true);
  assert.strictEqual(FORBIDDEN_OPERATION.test("replaceIndex"), true);
  assert.strictEqual(FORBIDDEN_OPERATION.test("modifyIndex"), true);
  assert.strictEqual(FORBIDDEN_OPERATION.test("destructiveMigration"), true);
  assert.strictEqual(FORBIDDEN_OPERATION.test("createIndex"), false);
  assert.strictEqual(FORBIDDEN_OPERATION.test("listIndexes"), false);
});

// ============================================================================
// Test: PLANNED_INDEXES — expected index set
// ============================================================================

test("PLANNED_INDEXES contains 5 indexes across 5 collections", () => {
  const { PLANNED_INDEXES } = migration;
  assert.strictEqual(PLANNED_INDEXES.length, 5);
  const collections = [...new Set(PLANNED_INDEXES.map((i) => i.collection))];
  assert.deepStrictEqual(collections.sort(), ["invitations", "passwordresets", "sessions", "users"].sort());
  // invitations has 2 indexes
  const invCount = PLANNED_INDEXES.filter((i) => i.collection === "invitations").length;
  assert.strictEqual(invCount, 2);
});

test("PLANNED_INDEXES unique indexes are correct", () => {
  const { PLANNED_INDEXES } = migration;
  const uniqueIndexes = PLANNED_INDEXES.filter((i) => i.options.unique);
  assert.strictEqual(uniqueIndexes.length, 5);
});

test("PLANNED_INDEXES partial index has correct filter", () => {
  const { PLANNED_INDEXES } = migration;
  const partial = PLANNED_INDEXES.find((i) => i.options.partialFilterExpression);
  assert.ok(partial);
  assert.strictEqual(partial.collection, "invitations");
  assert.deepStrictEqual(partial.options.partialFilterExpression, { acceptedAt: null, revokedAt: null });
});

// ============================================================================
// Test: validateStagingMongoUri — rejects production, test, localhost, and unapproved hosts
// ============================================================================

test("validateStagingMongoUri rejects production database", () => {
  const { validateStagingMongoUri } = migration;
  assert.throws(() => validateStagingMongoUri("mongodb+srv://ems_staging_app_v2:***@cluster0.mongodb.net/ems?authSource=ems"), /protected production database/);
});

test("validateStagingMongoUri rejects test database", () => {
  const { validateStagingMongoUri } = migration;
  assert.throws(() => validateStagingMongoUri("mongodb+srv://ems_staging_app_v2:***@cluster0.mongodb.net/ems_stage3a_test?authSource=ems_stage3a_test"), /Test database/);
});

test("validateStagingMongoUri rejects localhost", () => {
  const { validateStagingMongoUri } = migration;
  assert.throws(() => validateStagingMongoUri("mongodb+srv://ems_staging_app_v2:***@localhost:27017/ems_staging?authSource=ems_staging"), /Localhost/);
});

test("validateStagingMongoUri rejects non-SRV scheme", () => {
  const { validateStagingMongoUri } = migration;
  assert.throws(() => validateStagingMongoUri("mongodb://ems_staging_app_v2:***@cluster0.mongodb.net/ems_staging?authSource=ems_staging"), /requires a MongoDB Atlas SRV connection/);
});

test("validateStagingMongoUri rejects non-Atlas host", () => {
  const { validateStagingMongoUri } = migration;
  assert.throws(() => validateStagingMongoUri("mongodb+srv://ems_staging_app_v2:***@db.example.com/ems_staging?authSource=ems_staging"), /targets only MongoDB Atlas clusters/);
});

test("validateStagingMongoUri rejects wrong Atlas account", () => {
  const { validateStagingMongoUri } = migration;
  assert.throws(() => validateStagingMongoUri("mongodb+srv://wrong_account:***@cluster0.mongodb.net/ems_staging?authSource=ems_staging"), /Unauthorized Atlas account/);
});

test("validateStagingMongoUri accepts valid Atlas SRV staging URI", () => {
  const { validateStagingMongoUri } = migration;
  const result = validateStagingMongoUri("mongodb+srv://ems_staging_app_v2:***@cluster0.abcde.mongodb.net/ems_staging?authSource=ems_staging&retryWrites=true&w=majority");
  assert.strictEqual(result.databaseName, "ems_staging");
  assert.ok(result.hostname.endsWith(".mongodb.net"));
});

// ============================================================================
// Test: indexName() — generates canonical names
// ============================================================================

test("indexName() uses explicit name from options", () => {
  const { indexName } = migration;
  assert.strictEqual(indexName({ emailNormalized: 1 }, { name: "custom_name" }), "custom_name");
});

test("indexName() generates name from keys", () => {
  const { indexName } = migration;
  assert.strictEqual(indexName({ tokenHash: 1 }, {}), "tokenHash_1");
  assert.strictEqual(indexName({ emailNormalized: 1 }, {}), "emailNormalized_1");
});
