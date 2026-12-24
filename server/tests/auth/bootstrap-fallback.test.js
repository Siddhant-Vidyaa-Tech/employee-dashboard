const test = require("node:test");
const assert = require("node:assert/strict");
const { bootstrapStagingAdmin } = require("../../scripts/bootstrap-staging-admin");

test("bootstrap rejects non staging execution", async () => {
  const previous = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "production";
    await assert.rejects(() => bootstrapStagingAdmin({ uri: "invalid" }), /restricted/);
  } finally {
    if (previous === undefined) {delete process.env.NODE_ENV;}
    else {process.env.NODE_ENV = previous;}
  }
});
test("bootstrap rejects invalid URI in staging before connecting", async () => {
  const previous = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "staging";
    await assert.rejects(() => bootstrapStagingAdmin({ uri: "invalid" }), /URI|uri|database/i);
    await assert.rejects(() => bootstrapStagingAdmin({ uri: "" }), /URI|uri|database/i);
  } finally {
    if (previous === undefined) {delete process.env.NODE_ENV;}
    else {process.env.NODE_ENV = previous;}
  }
});
test("staging bootstrap creates an audited admin with isolated mocks", async () => {
  const previous = process.env.NODE_ENV;
  const saved = [];
  const locks = {
    findOneAndUpdate: async (query, update) => { locks.owner = update.$set.ownerToken; },
    findOne: async () => ({ ownerToken: locks.owner }),
    deleteOne: async () => {},
  };
  const users = { listIndexes: () => ({ toArray: async () => [{ key: { emailNormalized: 1 }, unique: true }] }) };
  const instance = {
    connect: async () => {}, disconnect: async () => {},
    connection: { db: {
      listCollections: () => ({ toArray: async () => [{}] }),
      collection: name => name === "users" ? users : locks,
    } },
    startSession: async () => ({ withTransaction: async fn => fn(), endSession: async () => {} }),
  };
  try {
    process.env.NODE_ENV = "staging";
    const result = await bootstrapStagingAdmin({
      uri: "mongodb+srv://synthetic:placeholder@cluster.example.net/ems_staging",
      email: "admin@example.com", password: "synthetic test password", confirmPassword: "synthetic test password",
      mongooseInstance: instance, validatePasswordFn: () => {}, hashPasswordFn: async () => "synthetic-hash",
      userModel: { exists: async () => false, create: async ([user]) => { saved.push(user); return [{ _id: "test" }]; } },
      auditLogModel: { create: async () => {} },
    });
    assert.equal(result, true);
    assert.equal(saved[0].role, "Admin");
    assert.equal(saved[0].accountStatus, "Active");
    assert.equal(saved[0].passwordHash, "synthetic-hash");
  } finally {
    if (previous === undefined) {delete process.env.NODE_ENV;}
    else {process.env.NODE_ENV = previous;}
  }
});
