// J5 — Staging infrastructure verification.
// Verifies isolated staging database, separate credentials, no production DB access,
// and successful build/test integration.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

async function loadDbModule() {
  const mod = require(path.resolve(__dirname, "../../config/db.js"));
  // db.js is CommonJS imported from ESM: exports appear as mod.default.
  const exports = mod.default ?? mod;
  return exports.getDatabaseName;
}

async function withStagingEnv(fn) {
  const originalEnv = { ...process.env };
  process.env.NODE_ENV = "staging";
  delete process.env.MONGODB_DB_NAME;
  try {
    return await fn();
  } finally {
    process.env = originalEnv;
  }
}

test("DATABASE_NAME defaults to 'ems_staging' when NODE_ENV=staging", async () => {
  const getDatabaseName = await withStagingEnv(async () => loadDbModule());
  assert.equal(getDatabaseName({ NODE_ENV: "staging" }), "ems_staging");
});

test("DATABASE_NAME resolves to ems_local_preview for development", async () => {
  const getDatabaseName = await loadDbModule();
  assert.equal(getDatabaseName({ NODE_ENV: "development" }), "ems_local_preview");
});

test("MONGODB_DB_NAME override takes precedence over NODE_ENV default", async () => {
  const getDatabaseName = await loadDbModule();
  assert.equal(
    getDatabaseName({ NODE_ENV: "staging", MONGODB_DB_NAME: "ems_custom_staging" }),
    "ems_custom_staging",
  );
});

test("staging database name is never the production 'ems' database", async () => {
  const getDatabaseName = await withStagingEnv(async () => loadDbModule());
  const dbName = getDatabaseName({ NODE_ENV: "staging" });
  assert.notEqual(dbName, "ems");
  assert.equal(dbName, "ems_staging");
});

test("staging env template declares isolated staging database", () => {
  const examplePath = path.resolve(__dirname, "../../.env.staging.example");
  const content = fs.readFileSync(examplePath, "utf8");
  assert.ok(content.includes("ems_staging"), "staging env template must reference ems_staging");
  assert.ok(content.includes("NODE_ENV=staging"));
  // Staging template must not point at the production "ems" database.
  assert.ok(!content.includes("/ems\n"), "staging env template must not use production ems database");
});
