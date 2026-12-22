// server/tests/scripts/bootstrap-staging-admin.test.js
// Staging bootstrap security tests — no source modification, no production changes.
// Tests inject mock Mongoose models where MongoDB interaction is required.
// No real database connection is made; no credentials are logged or exposed.

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

// ── Mock helpers ──────────────────────────────────────────────────────────

function buildMockMongoose({ shouldFailConnect = false } = {}) {
  const collections = new Map();
  let connectCalled = false;
  let connectUri = null;
  let connectOptions = null;
  let disconnectCalled = false;
  let lockToken = null;

  return {
    connectCalled: () => connectCalled,
    connectUri: () => connectUri,
    connectDbName: () => connectOptions && connectOptions.dbName,
    disconnectCalled: () => disconnectCalled,
    async connect(uri, options) {
      connectCalled = true;
      connectUri = uri;
      connectOptions = options;
      if (shouldFailConnect) throw new Error("MongoDB connection failed");
    },
    connection: {
      db: {
        collections,
        listCollections(filter) {
          const name = filter && filter.name;
          return { toArray: async () => (collections.has(name) ? [{ name }] : []) };
        },
        async createCollection(name) { collections.set(name, {}); },
        collection(name) {
          if (!collections.has(name)) collections.set(name, {});
          const col = collections.get(name);
          col.indexes = col.indexes || [];
          return {
            listIndexes() { return { toArray: async () => col.indexes }; },
            async createIndex(keys, opts) {
              col.indexes.push({ key: keys, ...opts });
            },
            async findOneAndUpdate(filter, update, options) {
              if (name === "_ems_bootstrap_locks" && update?.$set?.ownerToken) {
                lockToken = update.$set.ownerToken;
                return { _id: filter._id, ...update.$set };
              }
              return null;
            },
            async findOne(filter) {
              if (name === "_ems_bootstrap_locks" && filter?._id && lockToken) {
                return { _id: filter._id, ownerToken: lockToken };
              }
              return null;
            },
            async deleteOne() { return { deletedCount: 1 }; },
          };
        },
      },
    },
    async startSession() {
      return {
        async withTransaction(fn) { await fn(); },
        async endSession() {},
      };
    },
    async disconnect() { disconnectCalled = true; },
  };
}

function buildMockUserModel({ existingAdminOrHR = null, existingEmail = null, shouldFail = false } = {}) {
  return {
    async exists(filter) {
      if (shouldFail) throw new Error("User.exists failed");
      if (filter && filter.$or && filter.accountStatus === "Active") {
        return existingAdminOrHR;
      }
      if (filter && filter.emailNormalized) {
        return existingEmail;
      }
      return null;
    },
    async create(docs, { session } = {}) {
      if (shouldFail) throw new Error("User.create failed");
      return docs.map(d => ({ ...d, _id: crypto.randomBytes(8).toString("hex") }));
    },
  };
}

function buildMockAuditLogModel({ shouldFail = false } = {}) {
  return {
    async create(docs, { session } = {}) {
      if (shouldFail) throw new Error("AuditLog.create failed");
      return docs;
    },
    async findOne() { return null; },
  };
}

// ── Test group: Database isolation ────────────────────────────────────────

test("rejects production database (ems)", async () => {
  const { validateBootstrapUri } = await import("../../scripts/bootstrap-staging-admin.js");
  assert.throws(
    () => validateBootstrapUri("mongodb+srv://example.net/ems?retryWrites=true&w=majority"),
    /cannot target the production ems database/
  );
});

test("rejects test database (ems_stage3b_test)", async () => {
  const { validateBootstrapUri } = await import("../../scripts/bootstrap-staging-admin.js");
  assert.throws(
    () => validateBootstrapUri("mongodb+srv://example.net/ems_stage3b_test?retryWrites=true"),
    /cannot target the test ems_stage3b_test database/
  );
});

test("accepts only ems_staging database", async () => {
  const { validateBootstrapUri } = await import("../../scripts/bootstrap-staging-admin.js");
  assert.doesNotThrow(
    () => validateBootstrapUri("mongodb+srv://example.net/ems_staging?retryWrites=true&w=majority")
  );
});

test("rejects unrecognized database name", async () => {
  const { validateBootstrapUri } = await import("../../scripts/bootstrap-staging-admin.js");
  assert.throws(
    () => validateBootstrapUri("mongodb+srv://example.net/other_db?retryWrites=true"),
    /restricted to the isolated ems_staging database/
  );
});

test("rejects missing or empty URI", async () => {
  const { validateBootstrapUri } = await import("../../scripts/bootstrap-staging-admin.js");
  assert.throws(() => validateBootstrapUri(""), /EMS_BOOTSTRAP_MONGODB_URI is required/);
  assert.throws(() => validateBootstrapUri(undefined), /EMS_BOOTSTRAP_MONGODB_URI is required/);
  assert.throws(() => validateBootstrapUri("   "), /EMS_BOOTSTRAP_MONGODB_URI is required/);
});

test("rejects invalid URI format", async () => {
  const { validateBootstrapUri } = await import("../../scripts/bootstrap-staging-admin.js");
  assert.throws(() => validateBootstrapUri("not-a-uri"), /Bootstrap connection URI is invalid/);
});

// ── Test group: NODE_ENV guard ────────────────────────────────────────────

test("rejects non-staging NODE_ENV (development)", async () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";
  try {
    const { bootstrapStagingAdmin } = await import("../../scripts/bootstrap-staging-admin.js");
    await assert.rejects(
      () => bootstrapStagingAdmin({
        uri: "mongodb+srv://example.net/ems_staging?retryWrites=true",
        email: "admin@example.com",
        displayName: "Admin",
        password: "CorrectHorseBatteryStaple",
        confirmPassword: "CorrectHorseBatteryStaple",
        mongooseInstance: buildMockMongoose(),
        userModel: buildMockUserModel(),
        auditLogModel: buildMockAuditLogModel(),
      }),
      /restricted to NODE_ENV=staging/
    );
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("rejects non-staging NODE_ENV (production)", async () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const { bootstrapStagingAdmin } = await import("../../scripts/bootstrap-staging-admin.js");
    await assert.rejects(
      () => bootstrapStagingAdmin({
        uri: "mongodb+srv://example.net/ems_staging?retryWrites=true",
        email: "admin@example.com",
        displayName: "Admin",
        password: "CorrectHorseBatteryStaple",
        confirmPassword: "CorrectHorseBatteryStaple",
        mongooseInstance: buildMockMongoose(),
        userModel: buildMockUserModel(),
        auditLogModel: buildMockAuditLogModel(),
      }),
      /restricted to NODE_ENV=staging/
    );
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("rejects non-staging NODE_ENV (test)", async () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "test";
  try {
    const { bootstrapStagingAdmin } = await import("../../scripts/bootstrap-staging-admin.js");
    await assert.rejects(
      () => bootstrapStagingAdmin({
        uri: "mongodb+srv://example.net/ems_staging?retryWrites=true",
        email: "admin@example.com",
        displayName: "Admin",
        password: "CorrectHorseBatteryStaple",
        confirmPassword: "CorrectHorseBatteryStaple",
        mongooseInstance: buildMockMongoose(),
        userModel: buildMockUserModel(),
        auditLogModel: buildMockAuditLogModel(),
      }),
      /restricted to NODE_ENV=staging/
    );
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

// ── Test group: Duplicate prevention ──────────────────────────────────────

test("refuses if active Admin exists (duplicate prevention)", async () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "staging";
  try {
    const { bootstrapStagingAdmin } = await import("../../scripts/bootstrap-staging-admin.js");
    await assert.rejects(
      () => bootstrapStagingAdmin({
        uri: "mongodb+srv://example.net/ems_staging?retryWrites=true",
        email: "admin@example.com",
        displayName: "Admin",
        password: "CorrectHorseBatteryStaple",
        confirmPassword: "CorrectHorseBatteryStaple",
        mongooseInstance: buildMockMongoose(),
        userModel: buildMockUserModel({ existingAdminOrHR: {} }),
        auditLogModel: buildMockAuditLogModel(),
      }),
      /one-time only/
    );
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("refuses if active HR exists (duplicate prevention)", async () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "staging";
  try {
    const { bootstrapStagingAdmin } = await import("../../scripts/bootstrap-staging-admin.js");
    await assert.rejects(
      () => bootstrapStagingAdmin({
        uri: "mongodb+srv://example.net/ems_staging?retryWrites=true",
        email: "hr@example.com",
        displayName: "HR",
        password: "CorrectHorseBatteryStaple",
        confirmPassword: "CorrectHorseBatteryStaple",
        mongooseInstance: buildMockMongoose(),
        userModel: buildMockUserModel({ existingAdminOrHR: {} }),
        auditLogModel: buildMockAuditLogModel(),
      }),
      /one-time only/
    );
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("refuses if email already exists", async () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "staging";
  try {
    const { bootstrapStagingAdmin } = await import("../../scripts/bootstrap-staging-admin.js");
    await assert.rejects(
      () => bootstrapStagingAdmin({
        uri: "mongodb+srv://example.net/ems_staging?retryWrites=true",
        email: "existing@example.com",
        displayName: "Admin",
        password: "CorrectHorseBatteryStaple",
        confirmPassword: "CorrectHorseBatteryStaple",
        mongooseInstance: buildMockMongoose(),
        userModel: buildMockUserModel({ existingEmail: {} }),
        auditLogModel: buildMockAuditLogModel(),
      }),
      /already exists/
    );
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

// ── Test group: Failure recovery ──────────────────────────────────────────

test("rejects invalid email", async () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "staging";
  try {
    const { bootstrapStagingAdmin } = await import("../../scripts/bootstrap-staging-admin.js");
    await assert.rejects(
      () => bootstrapStagingAdmin({
        uri: "mongodb+srv://example.net/ems_staging?retryWrites=true",
        email: "not-an-email",
        displayName: "Admin",
        password: "CorrectHorseBatteryStaple",
        confirmPassword: "CorrectHorseBatteryStaple",
        mongooseInstance: buildMockMongoose(),
        userModel: buildMockUserModel(),
        auditLogModel: buildMockAuditLogModel(),
      }),
      /valid administrator email/
    );
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("rejects password mismatch", async () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "staging";
  try {
    const { bootstrapStagingAdmin } = await import("../../scripts/bootstrap-staging-admin.js");
    await assert.rejects(
      () => bootstrapStagingAdmin({
        uri: "mongodb+srv://example.net/ems_staging?retryWrites=true",
        email: "admin@example.com",
        displayName: "Admin",
        password: "CorrectHorseBatteryStaple",
        confirmPassword: "DifferentPassword",
        mongooseInstance: buildMockMongoose(),
        userModel: buildMockUserModel(),
        auditLogModel: buildMockAuditLogModel(),
      }),
      /Password confirmation does not match/
    );
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("rejects weak password (too short)", async () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "staging";
  try {
    const { bootstrapStagingAdmin } = await import("../../scripts/bootstrap-staging-admin.js");
    await assert.rejects(
      () => bootstrapStagingAdmin({
        uri: "mongodb+srv://example.net/ems_staging?retryWrites=true",
        email: "admin@example.com",
        displayName: "Admin",
        password: "short",
        confirmPassword: "short",
        mongooseInstance: buildMockMongoose(),
        userModel: buildMockUserModel(),
        auditLogModel: buildMockAuditLogModel(),
      }),
      /at least 15 characters/
    );
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("rejects weak password (too long in UTF-8 bytes)", async () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "staging";
  try {
    const { bootstrapStagingAdmin } = await import("../../scripts/bootstrap-staging-admin.js");
    await assert.rejects(
      () => bootstrapStagingAdmin({
        uri: "mongodb+srv://example.net/ems_staging?retryWrites=true",
        email: "admin@example.com",
        displayName: "Admin",
        password: "a".repeat(80),
        confirmPassword: "a".repeat(80),
        mongooseInstance: buildMockMongoose(),
        userModel: buildMockUserModel(),
        auditLogModel: buildMockAuditLogModel(),
      }),
      /no more than 72 UTF-8 bytes/
    );
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("rejects non-string password", async () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "staging";
  try {
    const { bootstrapStagingAdmin } = await import("../../scripts/bootstrap-staging-admin.js");
    await assert.rejects(
      () => bootstrapStagingAdmin({
        uri: "mongodb+srv://example.net/ems_staging?retryWrites=true",
        email: "admin@example.com",
        displayName: "Admin",
        password: 12345,
        confirmPassword: 12345,
        mongooseInstance: buildMockMongoose(),
        userModel: buildMockUserModel(),
        auditLogModel: buildMockAuditLogModel(),
      }),
      /Password must be text/
    );
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

// ── Test group: Successful bootstrap + audit log ──────────────────────────

test("successful bootstrap creates user and audit log entry", async () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "staging";
  try {
    const createdUsers = [];
    const createdAuditLogs = [];
    const userModel = {
      async exists() { return null; },
      async create(docs) { createdUsers.push(...docs); return docs.map(d => ({ ...d, _id: crypto.randomBytes(8).toString("hex") })); },
    };
    const auditLogModel = {
      async create(docs) { createdAuditLogs.push(...docs); return docs; },
    };
    const mongooseInstance = buildMockMongoose();

    const { bootstrapStagingAdmin } = await import("../../scripts/bootstrap-staging-admin.js");
    const result = await bootstrapStagingAdmin({
      uri: "mongodb+srv://example.net/ems_staging?retryWrites=true",
      email: "admin@example.com",
      displayName: "Bootstrap Admin",
      password: "CorrectHorseBatteryStaple",
      confirmPassword: "CorrectHorseBatteryStaple",
      mongooseInstance,
      userModel,
      auditLogModel,
    });

    assert.strictEqual(result, true);
    assert.strictEqual(createdUsers.length, 1);
    assert.strictEqual(createdUsers[0].emailNormalized, "admin@example.com");
    assert.strictEqual(createdUsers[0].role, "Admin");
    assert.strictEqual(createdUsers[0].accountStatus, "Active");
    assert.ok(createdUsers[0].passwordHash);
    assert.notStrictEqual(createdUsers[0].passwordHash, "CorrectHorseBatteryStaple");

    assert.strictEqual(createdAuditLogs.length, 1);
    assert.strictEqual(createdAuditLogs[0].actorType, "System");
    assert.strictEqual(createdAuditLogs[0].action, "INITIAL_ADMIN_CREATED");
    assert.strictEqual(createdAuditLogs[0].entityType, "User");
    assert.strictEqual(createdAuditLogs[0].outcome, "SUCCESS");
    assert.strictEqual(createdAuditLogs[0].redactedChangeMetadata.contextCode, "STAGING_BOOTSTRAP");

    assert.strictEqual(mongooseInstance.disconnectCalled(), true);
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test("successful bootstrap connects to ems_staging database only", async () => {
  const originalEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "staging";
  try {
    const userModel = {
      async exists() { return null; },
      async create(docs) { return docs.map(d => ({ ...d, _id: crypto.randomBytes(8).toString("hex") })); },
    };
    const auditLogModel = { async create(docs) { return docs; } };
    const mongooseInstance = buildMockMongoose();

    const { bootstrapStagingAdmin } = await import("../../scripts/bootstrap-staging-admin.js");
    await bootstrapStagingAdmin({
      uri: "mongodb+srv://example.net/ems_staging?retryWrites=true&w=majority",
      email: "admin@example.com",
      displayName: "Admin",
      password: "CorrectHorseBatteryStaple",
      confirmPassword: "CorrectHorseBatteryStaple",
      mongooseInstance,
      userModel,
      auditLogModel,
    });

    assert.strictEqual(mongooseInstance.connectDbName(), "ems_staging");
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});
