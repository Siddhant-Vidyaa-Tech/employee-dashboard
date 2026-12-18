// PHASE J5 — VT-QA Automated Tests: Staging Database Isolation
// Proves environment-to-database mapping with fail-closed behavior.
// Read-only — no source modification. No production DB modifications.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const fs = require("fs");

// Set a valid NODE_ENV before requiring the module (module load is fail-closed)
process.env.NODE_ENV = process.env.NODE_ENV || "development";

const DB_MODULE_PATH = path.resolve(__dirname, "../../config/db");
const mod = require(DB_MODULE_PATH);

// ── Test: Development resolves only to ems_local_preview ──
test("getDatabaseName — development → ems_local_preview", () => {
  assert.equal(mod.getDatabaseName({ NODE_ENV: "development" }), "ems_local_preview");
});

test("getDatabaseName — test → ems_stage3a_test", () => {
  assert.equal(mod.getDatabaseName({ NODE_ENV: "test" }), "ems_stage3a_test");
});

test("getDatabaseName — staging → ems_staging", () => {
  assert.equal(mod.getDatabaseName({ NODE_ENV: "staging" }), "ems_staging");
});

test("getDatabaseName — production → ems", () => {
  assert.equal(mod.getDatabaseName({ NODE_ENV: "production" }), "ems");
});

// ── Test: Unknown or missing environment fails closed (throws) ──
test("getDatabaseName — missing NODE_ENV throws", () => {
  assert.throws(() => mod.getDatabaseName({}), /NODE_ENV is required/);
});

test("getDatabaseName — unknown NODE_ENV throws", () => {
  assert.throws(() => mod.getDatabaseName({ NODE_ENV: "staging-prod" }), /Unknown NODE_ENV/);
});

test("getDatabaseName — empty string NODE_ENV throws", () => {
  assert.throws(() => mod.getDatabaseName({ NODE_ENV: "" }), /NODE_ENV is required/);
});

// ── Test: No silent fallback to "ems" ──
test("getDatabaseName — no fallback to ems for any environment", () => {
  assert.notEqual(mod.getDatabaseName({ NODE_ENV: "development" }), "ems");
  assert.notEqual(mod.getDatabaseName({ NODE_ENV: "test" }), "ems");
  assert.notEqual(mod.getDatabaseName({ NODE_ENV: "staging" }), "ems");
});

// ── Test: ENV_DB_MAP has correct mappings ──
test("ENV_DB_MAP — correct mappings", () => {
  assert.equal(mod.ENV_DB_MAP.development, "ems_local_preview");
  assert.equal(mod.ENV_DB_MAP.test, "ems_stage3a_test");
  assert.equal(mod.ENV_DB_MAP.staging, "ems_staging");
  assert.equal(mod.ENV_DB_MAP.production, "ems");
});

// ── Test: Production Atlas rejected for staging/test ──
test("isProductionAtlasUri — mongodb.net detected", () => {
  assert.equal(mod.isProductionAtlasUri("mongodb://user:***@cluster0.abc123.mongodb.net/ems"), true);
  assert.equal(mod.isProductionAtlasUri("mongodb+srv://cluster0.abc123.mongodb.net/ems"), true);
  assert.equal(mod.isProductionAtlasUri("mongodb://localhost:27017/ems_staging"), false);
  assert.equal(mod.isProductionAtlasUri("mongodb://127.0.0.1:27017/ems_stage3a_test"), false);
  assert.equal(mod.isProductionAtlasUri(""), false);
});

// ── Test: connectDB rejects staging/test targeting production "ems" database ──
test("connectDB — staging + production 'ems' database rejected", async () => {
  let err = null;
  try {
    await mod.connectDB({
      env: {
        NODE_ENV: "staging",
        MONGODB_URI: "mongodb://user:***@cluster0.abc123.mongodb.net/ems",
        MONGODB_DB_NAME: "ems",
      },
      logger: { error: () => {}, info: () => {} },
    });
  } catch (e) {
    err = e;
  }
  assert.ok(err, "Should throw when staging targets production 'ems' database");
  assert.equal(err.code, "PRODUCTION_DB_FORBIDDEN");
});

test("connectDB — test + production 'ems' database rejected", async () => {
  let err = null;
  try {
    await mod.connectDB({
      env: {
        NODE_ENV: "test",
        MONGODB_URI: "mongodb://user:***@cluster0.abc123.mongodb.net/ems",
        MONGODB_DB_NAME: "ems",
      },
      logger: { error: () => {}, info: () => {} },
    });
  } catch (e) {
    err = e;
  }
  assert.ok(err, "Should throw when test targets production 'ems' database");
  assert.equal(err.code, "PRODUCTION_DB_FORBIDDEN");
});

// ── Test: connectDB allows staging + staging database on MongoDB Atlas ──
test("connectDB — staging + ems_staging on mongodb.net Atlas allowed", async () => {
  let err = null;
  let connected = false;
  try {
    await mod.connectDB({
      env: {
        NODE_ENV: "staging",
        MONGODB_URI: "mongodb://user:***@cluster-staging.abc123.mongodb.net/ems_staging",
      },
      mongooseClient: {
        connect: async () => { connected = true; return { connection: {} }; },
      },
      logger: { error: () => {}, info: () => {} },
    });
  } catch (e) {
    err = e;
  }
  // Should NOT throw a validation error — may fail on actual connection
  // but not on the production database guard
  assert.ok(connected, "Should attempt to connect (no validation error thrown)");
  if (err) {
    assert.notEqual(err.code, "PRODUCTION_DB_FORBIDDEN", "Staging should be allowed to connect to ems_staging on Atlas");
    assert.notEqual(err.code, "PRODUCTION_ATLAS_FORBIDDEN", "Old error code should not be used");
  }
});

// ── Test: connectDB allows production + production "ems" database ──
test("connectDB — production + ems database on mongodb.net Atlas allowed", async () => {
  let err = null;
  let connected = false;
  try {
    await mod.connectDB({
      env: {
        NODE_ENV: "production",
        MONGODB_URI: "mongodb://user:***@cluster0.abc123.mongodb.net/ems",
      },
      mongooseClient: {
        connect: async () => { connected = true; return { connection: {} }; },
      },
      logger: { error: () => {}, info: () => {} },
    });
  } catch (e) {
    err = e;
  }
  // Should NOT throw a validation error — may fail on actual connection
  // but not on the production database guard
  assert.ok(connected, "Should attempt to connect (no validation error thrown)");
  if (err) {
    assert.notEqual(err.code, "PRODUCTION_DB_FORBIDDEN", "Production should be allowed to connect to ems database");
  }
});

// ── Test: connectDB rejects missing NODE_ENV ──
test("connectDB — missing NODE_ENV throws", async () => {
  let err = null;
  try {
    await mod({
      env: {},
      logger: { error: () => {}, info: () => {} },
    });
  } catch (e) {
    err = e;
  }
  assert.ok(err, "Should throw when NODE_ENV is missing");
  assert.equal(err.code, "MISSING_NODENV");
});

// ── Test: connectDB rejects unknown NODE_ENV ──
test("connectDB — unknown NODE_ENV throws", async () => {
  let err = null;
  try {
    await mod({
      env: { NODE_ENV: "staging-prod" },
      logger: { error: () => {}, info: () => {} },
    });
  } catch (e) {
    err = e;
  }
  assert.ok(err, "Should throw when NODE_ENV is unknown");
  assert.equal(err.code, "UNKNOWN_ENVIRONMENT");
});

// ── Test: connectDB rejects missing MONGODB_URI ──
test("connectDB — missing MONGODB_URI throws", async () => {
  let err = null;
  try {
    await mod({
      env: { NODE_ENV: "development" },
      logger: { error: () => {}, info: () => {} },
    });
  } catch (e) {
    err = e;
  }
  assert.ok(err, "Should throw when MONGODB_URI is missing");
  assert.equal(err.code, "MONGODB_URI_MISSING");
});

// ── Test Group 2: Custom database override ──
test("MONGODB_DB_NAME override — staging with custom staging DB", () => {
  assert.equal(
    mod.getDatabaseName({ NODE_ENV: "staging", MONGODB_DB_NAME: "ems_custom_staging" }),
    "ems_custom_staging"
  );
});

test("MONGODB_DB_NAME override — production can use ems", () => {
  assert.equal(
    mod.getDatabaseName({ NODE_ENV: "production", MONGODB_DB_NAME: "ems" }),
    "ems"
  );
});

test("MONGODB_DB_NAME override — development with custom dev DB", () => {
  assert.equal(
    mod.getDatabaseName({ NODE_ENV: "development", MONGODB_DB_NAME: "ems_custom_dev" }),
    "ems_custom_dev"
  );
});

// ── Test Group 3: Rejection of unsafe database overrides ──
test("Unsafe override — staging cannot use production 'ems' database", () => {
  assert.throws(
    () => mod.getDatabaseName({ NODE_ENV: "staging", MONGODB_DB_NAME: "ems" }),
    /reserved for production only/
  );
});

test("Unsafe override — test cannot use production 'ems' database", () => {
  assert.throws(
    () => mod.getDatabaseName({ NODE_ENV: "test", MONGODB_DB_NAME: "ems" }),
    /reserved for production only/
  );
});

test("Unsafe override — development cannot use production 'ems' database", () => {
  assert.throws(
    () => mod.getDatabaseName({ NODE_ENV: "development", MONGODB_DB_NAME: "ems" }),
    /reserved for production only/
  );
});

// ── Test Group 6: Staging env template ──
test("Staging env template declares isolated staging database", () => {
  const examplePath = path.resolve(__dirname, "../../.env.staging.example");
  assert.ok(fs.existsSync(examplePath), ".env.staging.example must exist");
  const content = fs.readFileSync(examplePath, "utf8");
  assert.ok(content.includes("ems_staging"), "staging env template must reference ems_staging");
  assert.ok(content.includes("NODE_ENV=staging"), "staging env template must set NODE_ENV=staging");
  // Staging template must not set MONGODB_DB_NAME=ems (production)
  const lines = content.split("\n");
  const hasProdDbRef = lines.some(
    (line) => line.includes("MONGODB_DB_NAME=ems") && !line.includes("ems_staging")
  );
  assert.equal(hasProdDbRef, false, "staging env template must not set MONGODB_DB_NAME=ems (production)");
});

test("Staging template does not reference production ems database path", () => {
  const examplePath = path.resolve(__dirname, "../../.env.staging.example");
  const content = fs.readFileSync(examplePath, "utf8");
  assert.ok(content.includes("ems_staging"), "template must reference ems_staging database");
  const hasProdDbPath = content.match(/\/ems["'\s]/);
  assert.equal(hasProdDbPath, null, "template must not reference production ems database path");
});
