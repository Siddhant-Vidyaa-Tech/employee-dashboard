// server/migrations/002_staging_auth_indexes.js
// VT-Database — Staging Authentication Index Migration (PREPARATION ONLY)
// EMS Repo: C:/Users/admin/Documents/Employee Dashboard
// Branch: ems-cloudflare-deployment
//
// Creates the authentication-critical indexes required on the staging database
// `ems_staging` before VT-QA review and Director approval for execution.
//
// CONSTRAINTS:
//   - Idempotent: safe to re-run, skips indexes that already exist
//   - Targets ONLY `ems_staging` — explicitly refuses `ems` (production)
//     and `ems_stage3a_test` (test)
//   - Inspects existing index definitions before creating
//   - Checks for duplicate/invalid existing records that would violate uniqueness
//   - Verifies uniqueness requirements and partial-index conditions
//   - No direct production database changes — read-only inspection +
//     staged index creation only on `ems_staging`
//   - NOT executed yet: requires VT-QA review + Director approval
//
// Indexes created (all on `ems_staging`):
//   sessions.tokenHash                  unique          — required before login (authIndexGuard.js:29-31)
//   invitations.tokenHash               unique          — required for invitations (authIndexGuard.js:33-35)
//   invitations.emailNormalized         unique partial  — one-open-invitation-per-email
//                                                      (partialFilter: { acceptedAt: null, revokedAt: null })
//                                                      — required (authIndexGuard.js:36-39)
//   passwordresets.tokenHash            unique          — required for password reset (authIndexGuard.js:42-44)
//   users.emailNormalized               unique          — required for login (userIndexGuard.js:51-53)
//
// USAGE (not yet authorized for execution):
//   NODE_ENV=staging MONGODB_URI=<staging-uri> node server/migrations/002_staging_auth_indexes.js --report-only
//   (Then VT-QA review + Director approval before any --create-indexes execution)

"use strict";

const mongoose = require("mongoose");

// ============================================================================
// Configuration — staging database only
// ============================================================================

const STAGING_DATABASE = "ems_staging";
const PRODUCTION_DATABASE = "ems";
const TEST_DATABASE = "ems_stage3a_test";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const ATLAS_HOST_SUFFIX = ".mongodb.net";
const ATLAS_ACCOUNT = "ems_staging_app_v2";

const FORBIDDEN_OPERATION = /dropIndex|dropCollection|renameCollection|replaceIndex|modifyIndex|destructiveMigration/i;

const PLANNED_INDEXES = [
  {
    collection: "sessions",
    keys: { tokenHash: 1 },
    options: { unique: true, name: "tokenHash_1" },
    purpose: "Required before login (authIndexGuard.js:29-31)",
  },
  {
    collection: "invitations",
    keys: { tokenHash: 1 },
    options: { unique: true, name: "tokenHash_1" },
    purpose: "Required for invitations (authIndexGuard.js:33-35)",
  },
  {
    collection: "invitations",
    keys: { emailNormalized: 1 },
    options: {
      unique: true,
      name: "one_open_invitation_per_email",
      partialFilterExpression: { acceptedAt: null, revokedAt: null },
    },
    purpose: "One-open-invitation-per-email (authIndexGuard.js:36-39)",
  },
  {
    collection: "passwordresets",
    keys: { tokenHash: 1 },
    options: { unique: true, name: "tokenHash_1" },
    purpose: "Required for password reset (authIndexGuard.js:42-44)",
  },
  {
    collection: "users",
    keys: { emailNormalized: 1 },
    options: { unique: true, name: "emailNormalized_1" },
    purpose: "Required for login (userIndexGuard.js:51-53)",
  },
];

// ============================================================================
// URI validation — staging only
// ============================================================================

function parseMongoUri(uri) {
  if (typeof uri !== "string" || uri.trim() === "") {
    throw new Error("MONGODB_URI is required");
  }
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error("MONGODB_URI is invalid");
  }
  if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol)) {
    throw new Error("MONGODB_URI must use a MongoDB scheme");
  }
  const databaseName = decodeURIComponent(parsed.pathname.split("/").filter(Boolean)[0] || "");
  if (databaseName === PRODUCTION_DATABASE) {
    throw new Error("Refusing to connect to the protected production database `ems`");
  }
  if (databaseName === TEST_DATABASE) {
    throw new Error("Test database `ems_stage3a_test` is not a valid target for staging migration");
  }
  if (databaseName !== STAGING_DATABASE) {
    throw new Error(`Staging migration targets only \`${STAGING_DATABASE}\`, not \`${databaseName}\``);
  }
  return { parsed, databaseName, hostname: parsed.hostname };
}

function validateStagingMongoUri(uri) {
  const target = parseMongoUri(uri);

  // Reject localhost explicitly (defense in depth)
  if (LOCAL_HOSTS.has(target.hostname)) {
    throw new Error("Localhost is not a valid target for the staging migration");
  }

  // Must use MongoDB Atlas SRV scheme
  if (target.parsed.protocol !== "mongodb+srv:") {
    throw new Error("Staging migration requires a MongoDB Atlas SRV connection (mongodb+srv://)");
  }

  // Hostname must be a MongoDB Atlas cluster
  if (!target.hostname.endsWith(ATLAS_HOST_SUFFIX)) {
    throw new Error("Staging migration targets only MongoDB Atlas clusters (*.mongodb.net)");
  }

  // Validate Atlas account from URI auth segment — never log the username or password
  if (target.parsed.username !== ATLAS_ACCOUNT) {
    throw new Error("Unauthorized Atlas account for staging migration");
  }

  return { databaseName: target.databaseName, hostname: target.hostname };
}

function assertSafePlan(plan) {
  const operations = plan?.operations;
  if (!Array.isArray(operations)) {
    throw new TypeError("Plan operations must be an array");
  }
  for (const operation of operations) {
    const serialized = JSON.stringify(operation);
    if (FORBIDDEN_OPERATION.test(serialized)) {
      throw new Error("Unsafe migration operation rejected");
    }
    if (operation?.mode !== "report-only" && operation?.mode !== "create-index") {
      throw new Error("Only report-only or create-index migration operations are allowed");
    }
  }
  return plan;
}

// ============================================================================
// Index name / comparison helpers
// ============================================================================

function indexName(keys, options) {
  if (options.name) {
    return options.name;
  }
  return Object.entries(keys).map(([key, direction]) => `${key}_${direction}`).join("_");
}

function stable(value) {
  if (Array.isArray(value)) {
    return value.map(stable);
  }
  if (!value || typeof value !== "object") {
    return value;
  }
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
}

function comparableIndex(index) {
  // Accept both MongoDB shape ({ key, name, ...options }) and planned shape
  // ({ keys, options: { ... } }). Normalize to { keys, name, options }.
  const key = index.key !== undefined ? index.key : index.keys;
  const { name, ns, v, background, buildUUID, ready, ...options } = index;
  return { keys: stable(key), name, options: stable(options) };
}

function sameIndex(left, right) {
  return JSON.stringify(comparableIndex(left)) === JSON.stringify(comparableIndex(right));
}

// ============================================================================
// Duplicate-data checks (pre-create uniqueness validation)
// ============================================================================

async function checkDuplicateData(db, collection, keys, rawOptions) {
  // Build $group _id using $field references to avoid inclusion-style expression error (code 17390)
  // Using { _id: { field: 1 } } triggers MongoDB error 17390; must use { _id: { field: "$field" } }
  const groupId = {};
  for (const field of Object.keys(keys)) {
    groupId[field] = `$${field}`;
  }

  // For partial indexes, add a $match stage for the partial filter
  let pipeline = [
    { $group: { _id: groupId, count: { $sum: 1 }, ids: { $push: "$_id" } } },
    { $match: { count: { $gt: 1 } } },
  ];

  const partialFilter = rawOptions.partialFilterExpression;
  if (partialFilter) {
    const matchStage = { $match: {} };
    for (const [pfField, pfValue] of Object.entries(partialFilter)) {
      matchStage.$match[pfField] = pfValue;
    }
    pipeline.unshift(matchStage);
  }

  const duplicates = await db.collection(collection).aggregate(pipeline).toArray();
  return {
    collection,
    indexName: rawOptions.name || indexName(keys, rawOptions),
    duplicateCount: duplicates.length,
    duplicates: duplicates.slice(0, 10).map((d) => ({ id: d._id, count: d.count })),
    blocking: duplicates.length > 0,
  };
}

// ============================================================================
// Index inspection and classification
// ============================================================================

async function inspectExistingIndexes(db) {
  const collectionInfos = await db.listCollections({}, { nameOnly: true }).toArray();
  const existingIndexes = [];
  for (const info of collectionInfos) {
    if (info.type !== "collection") {
      continue;
    }
    const indexes = await db.collection(info.name).listIndexes().toArray();
    existingIndexes.push(...indexes.map((index) => ({ collection: info.name, ...index })));
  }
  return existingIndexes;
}

function normalizePlannedIndex(planned) {
  return {
    collection: planned.collection,
    key: planned.keys,
    ...planned.options, // unique, name, partialFilterExpression
  };
}

function classifyIndexes(existingIndexes, plannedIndexes) {
  const missingIndexes = [];
  const conflictingIndexes = [];
  const existingMatching = [];

  for (const planned of plannedIndexes) {
    const normalized = normalizePlannedIndex(planned);
    const candidates = existingIndexes.filter((index) => index.collection === planned.collection);
    const exact = candidates.find((existing) => sameIndex(existing, normalized));
    if (exact) {
      existingMatching.push({ collection: planned.collection, proposed: planned, existing: exact });
      continue;
    }
    const conflict = candidates.find((existing) =>
      existing.name === planned.options.name ||
      JSON.stringify(stable(existing.key)) === JSON.stringify(stable(planned.keys))
    );
    if (conflict) {
      conflictingIndexes.push({ collection: planned.collection, proposed: planned, existing: conflict });
    } else {
      missingIndexes.push({ collection: planned.collection, proposed: planned });
    }
  }

  return { missingIndexes, conflictingIndexes, existingMatching };
}

// ============================================================================
// Index creation (idempotent)
// ============================================================================

async function createMissingIndexes(db, missingIndexes, dryRun = false) {
  const results = [];

  for (const { collection, proposed } of missingIndexes) {
    const { keys, options } = proposed;
    const createOptions = { ...options };
    delete createOptions.name; // name is handled separately in createIndex options

    if (dryRun) {
      results.push({
        collection,
        operation: "create-index",
        indexName: options.name,
        keys,
        options,
        dryRun: true,
        created: false,
        message: "Would create index (report-only mode)",
      });
      continue;
    }

    try {
      await db.collection(collection).createIndex(keys, options);
      results.push({
        collection,
        operation: "create-index",
        indexName: options.name,
        keys,
        options,
        dryRun: false,
        created: true,
        message: "Index created",
      });
    } catch (error) {
      results.push({
        collection,
        operation: "create-index",
        indexName: options.name,
        keys,
        options,
        dryRun: false,
        created: false,
        error: error.message,
      });
    }
  }

  return results;
}

// ============================================================================
// Rollback / recovery procedure documentation
// ============================================================================

const ROLLBACK_PROCEDURE =
  "ROLLBACK / RECOVERY PROCEDURE (documented only — not executed by this script)\n" +
  "===============================================================================\n" +
  "If a created index causes issues on " +
  STAGING_DATABASE +
  ", it can be removed with:\n" +
  "\n" +
  "  db.<collection>.dropIndex(\"<indexName>\")\n" +
  "\n" +
  "Affected indexes:\n" +
  "  - sessions.tokenHash_1\n" +
  "  - invitations.tokenHash_1\n" +
  "  - invitations.one_open_invitation_per_email\n" +
  "  - passwordresets.tokenHash_1\n" +
  "  - users.emailNormalized_1\n" +
  "\n" +
  "Rollback precedence:\n" +
  "  1. Application traffic to " +
  STAGING_DATABASE +
  " should be paused before dropping\n" +
  "     authentication indexes, to avoid login/invitation/reset failures.\n" +
  "  2. Drop indexes one at a time, verifying application behavior after each.\n" +
  "  3. Re-create using this migration script (--create-indexes) after issues are resolved.\n" +
  "\n" +
  "Production safety:\n" +
  "  - This migration targets only " +
  STAGING_DATABASE +
  ". Production database " +
  PRODUCTION_DATABASE +
  " and test database " +
  TEST_DATABASE +
  " are explicitly refused.\n" +
  "  - autoIndex: false remains set on all models; no automatic index\n" +
  "    creation is enabled by this migration.\n";

// ============================================================================
// Main
// ============================================================================

async function main({ dryRun = false, env = process.env, args = process.argv.slice(2) } = {}) {
  const isReportOnly = dryRun || args.includes("--report-only");
  const isCreateIndexes = args.includes("--create-indexes");

  if (isCreateIndexes && isReportOnly) {
    throw new Error("Cannot specify both --report-only and --create-indexes");
  }

  // Default to report-only unless explicitly opted into creation
  const executeMode = isCreateIndexes ? "create-indexes" : "report-only";

  const target = validateStagingMongoUri(env.MONGODB_URI);
  const uri = env.MONGODB_URI;

  const report = {
    mode: executeMode,
    database: target.databaseName,
    hostname: target.hostname,
    writesPerformed: false,
    timestamp: new Date().toISOString(),
    plan: {
      totalCollections: [...new Set(PLANNED_INDEXES.map((i) => i.collection))].length,
      totalDeclaredIndexes: PLANNED_INDEXES.length,
    },
    duplicateCheck: null,
    indexComparison: null,
    migrationResults: [],
    errors: [],
    rollbackProcedure: ROLLBACK_PROCEDURE,
  };

  let connection;
  try {
    connection = await mongoose.createConnection(uri, {
      dbName: target.databaseName,
      autoIndex: false,
      autoCreate: false,
    }).asPromise();

    const db = connection.db;

    // Step 1: Inspect existing indexes
    const existingIndexes = await inspectExistingIndexes(db);

    // Step 2: Classify declared vs actual
    report.indexComparison = classifyIndexes(existingIndexes, PLANNED_INDEXES);

    // Step 3: Duplicate-data checks for all unique indexes (pre-create)
    const duplicateReports = [];
    for (const planned of PLANNED_INDEXES) {
      if (!planned.options.unique) continue; // only check unique indexes
      const dup = await checkDuplicateData(db, planned.collection, planned.keys, planned.options);
      duplicateReports.push(dup);
    }
    report.duplicateCheck = duplicateReports;

    const hasBlockingDuplicates = duplicateReports.some((d) => d.blocking);
    if (hasBlockingDuplicates && executeMode === "create-indexes") {
      report.errors.push(
        "Duplicate data detected for unique indexes. Resolve duplicates before creating indexes."
      );
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      process.exitCode = 1;
      return;
    }

    // Step 4: Create missing indexes (if not report-only)
    if (executeMode === "create-indexes") {
      report.migrationResults = await createMissingIndexes(
        db,
        report.indexComparison.missingIndexes,
        false
      );
      report.writesPerformed = report.migrationResults.some((r) => r.created);
    } else {
      // Report-only: report what would be created
      report.migrationResults = await createMissingIndexes(
        db,
        report.indexComparison.missingIndexes,
        true
      );
    }

    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } catch (error) {
    report.errors.push({
      name: error?.name || "Error",
      code: error?.code,
      message: "Migration failed; raw error details were suppressed.",
    });
    process.stderr.write(`${JSON.stringify(report, null, 2)}\n`);
    process.exitCode = 1;
  } finally {
    if (connection) {
      await connection.close();
    }
  }
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(
      `${JSON.stringify({
        name: error?.name || "Error",
        code: error?.code,
        message: "Migration failed; raw error details were suppressed.",
      })}\n`
    );
    process.exitCode = 1;
  });
}

module.exports = {
  STAGING_DATABASE,
  PRODUCTION_DATABASE,
  TEST_DATABASE,
  PLANNED_INDEXES,
  parseMongoUri,
  validateStagingMongoUri,
  assertSafePlan,
  indexName,
  stable,
  comparableIndex,
  sameIndex,
  checkDuplicateData,
  inspectExistingIndexes,
  classifyIndexes,
  createMissingIndexes,
  normalizePlannedIndex,
  FORBIDDEN_OPERATION,
  ROLLBACK_PROCEDURE,
};
