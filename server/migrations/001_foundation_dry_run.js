const mongoose = require("mongoose");
const models = [
  require("../models/User"),
  require("../models/Employee"),
  require("../models/Project"),
  require("../models/SubProject"),
  require("../models/EmployeeAssignment"),
  require("../models/WorkingCalendar"),
  require("../models/CalendarHoliday"),
  require("../models/AuditLog"),
];

const FORBIDDEN_OPERATION = /dropIndex|dropCollection|renameCollection|replaceIndex|modifyIndex|destructiveMigration/i;
const REQUIRED_TEST_DATABASE = "ems_stage3a_test";
const METADATA_READ_ACTIONS = new Set(["listCollections", "listIndexes"]);
const INTEGRATION_WRITE_ACTIONS = new Set([
  "listCollections",
  "listIndexes",
  "find",
  "insert",
  "remove",
  "createIndex",
  "createCollection",
]);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function parseMongoUri(uri) {
  if (typeof uri !== "string" || uri.trim() === "") {
    throw new Error("TEST_MONGODB_URI is required");
  }
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error("TEST_MONGODB_URI is invalid");
  }
  if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol)) {
    throw new Error("TEST_MONGODB_URI must use a MongoDB scheme");
  }
  const databaseName = decodeURIComponent(parsed.pathname.split("/").filter(Boolean)[0] || "");
  if (databaseName === "ems") {throw new Error("Refusing to connect to the protected ems database");}
  if (databaseName !== REQUIRED_TEST_DATABASE) {
    throw new Error(`Test database must be ${REQUIRED_TEST_DATABASE}`);
  }
  return { parsed, databaseName, hostname: parsed.hostname };
}

function validateTestMongoUri(uri) {
  const target = parseMongoUri(uri);
  if (!LOCAL_HOSTS.has(target.hostname)) {
    throw new Error("Only a disposable local replica set is allowed by this test");
  }
  return { databaseName: target.databaseName, hostname: target.hostname };
}

function validateMetadataMode({ env = process.env, args = process.argv.slice(2) } = {}) {
  if (!args.includes("--metadata-readonly") || env.STAGE3A_ENABLE_METADATA_READONLY !== "true") {
    throw new Error("Metadata comparison requires the CLI flag and explicit opt-in");
  }
  if (env.STAGE3A_TEST_READ_ONLY_ACCOUNT_CONFIRMED !== "true") {
    throw new Error("A separately provisioned test-only read-only account must be confirmed");
  }
  // The connection preflight also checks effective privileges: only database-scoped
  // listCollections and listIndexes actions are accepted for this metadata-only mode.
  const target = parseMongoUri(env.TEST_MONGODB_URI);
  if (!LOCAL_HOSTS.has(target.hostname)) {
    const approvedHost = env.STAGE3A_APPROVED_ISOLATED_METADATA_HOST;
    if (
      env.STAGE3A_APPROVED_ISOLATED_METADATA_ENV !== "true" ||
      !approvedHost ||
      approvedHost.toLowerCase() !== target.hostname.toLowerCase()
    ) {
      throw new Error("Non-local metadata access requires explicit isolated-host approval");
    }
  }
  return {
    uri: env.TEST_MONGODB_URI,
    databaseName: target.databaseName,
    hostname: target.hostname,
  };
}

function assertReadOnlyMetadataPrivileges(authInfo, databaseName) {
  const info = authInfo?.authInfo || authInfo;
  const users = info?.authenticatedUsers || [];
  const privileges = info?.authenticatedUserPrivileges || [];
  if (users.length === 0 || privileges.length === 0) {
    throw new Error("Metadata comparison requires an authenticated read-only account");
  }

  const granted = new Set();
  for (const privilege of privileges) {
    const resource = privilege?.resource || {};
    if (resource.anyResource || resource.cluster || resource.db !== databaseName) {
      throw new Error("Test account has privileges outside the isolated test database");
    }
    if (resource.collection) {
      throw new Error("Test account must have database-scoped metadata privileges only");
    }
    for (const action of privilege.actions || []) {
      if (!METADATA_READ_ACTIONS.has(action)) {
        throw new Error("Test account has privileges beyond collection/index metadata reads");
      }
      granted.add(action);
    }
  }
  for (const action of METADATA_READ_ACTIONS) {
    if (!granted.has(action)) {throw new Error("Test account is missing required metadata read privileges");}
  }
  return true;
}

function assertTestWritePrivileges(authInfo, databaseName) {
  const info = authInfo?.authInfo || authInfo;
  const users = info?.authenticatedUsers || [];
  const privileges = info?.authenticatedUserPrivileges || [];
  if (users.length === 0 || privileges.length === 0) {
    throw new Error("Database integration requires an authenticated test-only account");
  }
  const granted = new Set();
  for (const privilege of privileges) {
    const resource = privilege?.resource || {};
    if (resource.anyResource || resource.cluster || resource.db !== databaseName) {
      throw new Error("Integration test account has access outside the disposable database");
    }
    for (const action of privilege.actions || []) {
      if (!INTEGRATION_WRITE_ACTIONS.has(action)) {
        throw new Error("Integration test account has privileges beyond its isolated test workload");
      }
      granted.add(action);
    }
  }
  for (const action of ["listCollections", "listIndexes", "insert", "remove", "createIndex"]) {
    if (!granted.has(action)) {throw new Error("Integration test account is missing a required test privilege");}
  }
  return true;
}

function validateIntegrationTestMode({ env = process.env } = {}) {
  if (env.STAGE3A_RUN_LOCAL_DB_TESTS !== "true") {
    throw new Error("Database integration tests require explicit opt-in");
  }
  if (env.STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED !== "true") {
    throw new Error("A separately provisioned test-only account scoped to the disposable database must be confirmed");
  }
  const target = validateTestMongoUri(env.TEST_MONGODB_URI);
  return { uri: env.TEST_MONGODB_URI, ...target };
}

function assertSafePlan(plan) {
  const operations = plan?.operations;
  if (!Array.isArray(operations)) {throw new TypeError("Plan operations must be an array");}
  for (const operation of operations) {
    const serialized = JSON.stringify(operation);
    if (FORBIDDEN_OPERATION.test(serialized)) {throw new Error("Unsafe migration operation rejected");}
    if (operation?.mode !== "report-only") {throw new Error("Only report-only migration operations are allowed");}
  }
  return plan;
}

function stable(value) {
  if (Array.isArray(value)) {return value.map(stable);}
  if (!value || typeof value !== "object") {return value;}
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
}

function indexName(keys, options) {
  if (options.name) {return options.name;}
  return Object.entries(keys).map(([key, direction]) => `${key}_${direction}`).join("_");
}

function comparableIndex(index) {
  const { key, name, ns, v, background, buildUUID, ready, ...options } = index;
  return { keys: stable(key), name, options: stable(options) };
}

function sameIndex(left, right) {
  return JSON.stringify(comparableIndex(left)) === JSON.stringify(comparableIndex(right));
}

function buildStaticReport(modelList = models) {
  const collectionNames = modelList.map((model) => model.collection.collectionName);
  const duplicateCollections = collectionNames.filter((name, index) => collectionNames.indexOf(name) !== index);
  const plannedIndexes = modelList.flatMap((model) =>
    model.schema.indexes().map(([keys, options]) => ({
      collection: model.collection.collectionName,
      keys,
      options: { ...options, name: indexName(keys, options) },
      status: "proposed-only",
    }))
  );

  const indexConflicts = [];
  for (let i = 0; i < plannedIndexes.length; i += 1) {
    for (let j = i + 1; j < plannedIndexes.length; j += 1) {
      const left = plannedIndexes[i];
      const right = plannedIndexes[j];
      if (left.collection !== right.collection) {continue;}
      if (left.options.name === right.options.name && !sameIndex(left, right)) {
        indexConflicts.push({ left, right, reason: "duplicate index name with different definitions" });
      } else if (JSON.stringify(stable(left.keys)) === JSON.stringify(stable(right.keys)) && !sameIndex(left, right)) {
        indexConflicts.push({ left, right, reason: "same key pattern with different options" });
      }
    }
  }

  const report = {
    mode: "static-report",
    databaseAccess: false,
    liveDatabaseAccess: false,
    writesPerformed: false,
    plannedCollections: [...new Set(collectionNames)],
    plannedIndexes,
    operations: [
      ...[...new Set(collectionNames)].map((collection) => ({
        collection,
        operation: "review-proposed-collection",
        mode: "report-only",
      })),
      ...plannedIndexes.map((index) => ({
        collection: index.collection,
        operation:
          index.collection === "employees" && index.options.name === "email_1"
            ? "preserve-historical-email_1-review-only"
            : "review-proposed-index",
        mode: "report-only",
      })),
    ],
    schemaConflicts: [
      {
        model: "User",
        field: "employeeId",
        detail: "Earlier source declared required+unique; current field is optional and has no declared index pending read-only live metadata review. Live index state is unknown.",
      },
      {
        model: "Employee/Project",
        field: "manager references",
        detail: "Legacy and canonical manager fields coexist; no automatic copy or dual-write is defined.",
      },
    ],
    indexConflicts,
    historicalIndexConstraint: {
      collection: "employees",
      indexName: "email_1",
      rule: "Preserve unchanged; verify actual definition read-only before any separately authorized migration.",
    },
    indexConstraints: [],
    notes: duplicateCollections.length
      ? [`Duplicate model collection names: ${[...new Set(duplicateCollections)].join(", ")}`]
      : [],
  };
  report.indexConstraints.push(report.historicalIndexConstraint);
  return assertSafePlan(report);
}

// Backward-compatible name for callers of the earlier static-only reporter.
const buildDryRunPlan = buildStaticReport;

function classifyMetadata(databaseName, collectionMetadata, modelList = models) {
  const actualCollections = new Map(collectionMetadata.map((entry) => [entry.name, entry]));
  const expectedCollections = [...new Set(modelList.map((model) => model.collection.collectionName))];
  const existingCollections = [];
  const missingCollections = [];
  const conflictingCollections = [];
  for (const name of expectedCollections) {
    const existing = actualCollections.get(name);
    if (!existing) {missingCollections.push(name);}
    else if (existing.type !== "collection") {conflictingCollections.push({ name, actualType: existing.type });}
    else {existingCollections.push(name);}
  }

  const existingIndexes = [];
  for (const name of actualCollections.keys()) {
    if (actualCollections.get(name)?.type !== "collection") {continue;}
    const indexes = actualCollections.get(name)?.indexes || [];
    existingIndexes.push(...indexes.map((index) => ({ collection: name, ...index })));
  }

  const proposedIndexes = [];
  const missingIndexes = [];
  const conflictingIndexes = [];
  for (const model of modelList) {
    const collection = model.collection.collectionName;
    for (const [keys, rawOptions] of model.schema.indexes()) {
      const proposed = { key: keys, name: indexName(keys, rawOptions), ...rawOptions };
      const candidates = existingIndexes.filter((index) => index.collection === collection);
      const exact = candidates.find((existing) => sameIndex(existing, proposed));
      if (exact) {continue;}
      const conflict = candidates.find((existing) =>
        existing.name === proposed.name ||
        JSON.stringify(stable(existing.key)) === JSON.stringify(stable(proposed.key))
      );
      if (conflict) {
        conflictingIndexes.push({ collection, proposed, existing: conflict });
      } else {
        missingIndexes.push({ collection, proposed });
        proposedIndexes.push({ collection, proposed, action: "proposed-addition-only" });
      }
    }
  }

  return {
    mode: "read-only-metadata-comparison",
    database: databaseName,
    writesPerformed: false,
    existingCollections,
    missingCollections,
    conflictingCollections,
    existingIndexes,
    missingIndexes,
    conflictingIndexes,
    proposedIndexes,
    note: "Comparison only; proposed additions are not executed and do not authorize production migration.",
  };
}

async function runReadOnlyMetadataComparison({ env = process.env, args = process.argv.slice(2), modelList = models } = {}) {
  const target = validateMetadataMode({ env, args });
  let connection;
  try {
    connection = await mongoose.createConnection(target.uri, {
      dbName: target.databaseName,
      autoIndex: false,
      autoCreate: false,
    }).asPromise();
    const db = connection.db;
    const status = await db.command({ connectionStatus: 1, showPrivileges: true });
    assertReadOnlyMetadataPrivileges(status, target.databaseName);
    const collectionInfos = await db.listCollections({}, { nameOnly: true }).toArray();
    const withIndexes = [];
    for (const info of collectionInfos) {
      if (info.type !== "collection") {
        withIndexes.push({ name: info.name, type: info.type, indexes: [] });
        continue;
      }
      const indexes = await db.collection(info.name).listIndexes().toArray();
      withIndexes.push({ name: info.name, type: info.type, indexes });
    }
    return classifyMetadata(target.databaseName, withIndexes, modelList);
  } finally {
    if (connection) {await connection.close();}
  }
}

if (require.main === module) {
  const metadataMode = process.argv.includes("--metadata-readonly");
  const runner = metadataMode
    ? runReadOnlyMetadataComparison()
    : Promise.resolve(buildStaticReport());
  runner.then((report) => {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  }).catch((error) => {
    process.stderr.write(`${JSON.stringify({
      name: error?.name || "Error",
      code: error?.code,
      message: "Metadata report failed; raw error details were suppressed.",
    })}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  assertSafePlan,
  buildDryRunPlan,
  buildStaticReport,
  validateTestMongoUri,
  validateMetadataMode,
  assertReadOnlyMetadataPrivileges,
  assertTestWritePrivileges,
  validateIntegrationTestMode,
  classifyMetadata,
  runReadOnlyMetadataComparison,
  FORBIDDEN_OPERATION,
  REQUIRED_TEST_DATABASE,
};
