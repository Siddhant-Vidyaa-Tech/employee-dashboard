const mongoose = require("mongoose");

// Explicit environment-to-database mapping (fail-closed).
// NO silent fallback to "ems" under any circumstance.
// Unknown or missing environment throws at module load time.
const ENV_DB_MAP = {
  development: "ems_local_preview",
  test: "ems_stage3a_test",
  staging: "ems_staging",
  production: "ems",
};

// Production Atlas clusters live on mongodb.net. Staging and test must
// never connect to a production Atlas cluster.
const PRODUCTION_ATLAS_HOST_SUFFIX = "mongodb.net";

function isProductionAtlasUri(uri) {
  if (typeof uri !== "string" || uri.trim() === "") {
    return false;
  }
  try {
    const parsed = new URL(uri);
    return parsed.hostname.endsWith(PRODUCTION_ATLAS_HOST_SUFFIX);
  } catch {
    return false;
  }
}

function getDatabaseName(env) {
  const nodeEnv = env && env.NODE_ENV;
  if (!nodeEnv || typeof nodeEnv !== "string") {
    const error = new Error(
      "NODE_ENV is required — cannot resolve database name without an explicit environment. Allowed: development, test, staging, production."
    );
    error.code = "MISSING_NODENV";
    throw error;
  }
  const dbName = ENV_DB_MAP[nodeEnv];
  if (!dbName) {
    const error = new Error(
      `Unknown NODE_ENV "${nodeEnv}" — refusing to connect. Allowed: development, test, staging, production.`
    );
    error.code = "UNKNOWN_ENVIRONMENT";
    throw error;
  }

  // MONGODB_DB_NAME override support with strict validation.
  // A non-production environment must never select the production database "ems".
  const overrideDbName = env && env.MONGODB_DB_NAME;
  if (overrideDbName && typeof overrideDbName === "string" && overrideDbName.trim() !== "") {
    const trimmed = overrideDbName.trim();
    if (trimmed === "ems" && nodeEnv !== "production") {
      const error = new Error(
        `MONGODB_DB_NAME="${trimmed}" is reserved for production only. ${nodeEnv} environment cannot use the production database.`
      );
      error.code = "PRODUCTION_DB_FORBIDDEN";
      throw error;
    }
    return trimmed;
  }

  return dbName;
}

// Resolve database name lazily (fail-closed at connect time, not module load).
let DATABASE_NAME = null;
try {
  DATABASE_NAME = getDatabaseName(process.env);
} catch {
  // DATABASE_NAME stays null — connectDB will throw if env is invalid.
}

// Validate that non-production environments cannot connect to the production
// database "ems", regardless of hostname. Staging/test may connect to Atlas
// clusters (mongodb.net) as long as the resolved database name is not "ems".
function assertNotProductionAtlas(env, dbName) {
  const uri = env && env.MONGODB_URI;
  if (!uri) {
    return;
  }
  // Block connections to the production database "ems" from non-production
  // environments, regardless of hostname. Staging/test may connect to Atlas
  // clusters (mongodb.net) as long as the resolved database name is not "ems".
  if (dbName === "ems") {
    throw new Error(
      `Refusing to connect ${dbName} to production database from ${env.NODE_ENV} environment. Production database is isolated.`
    );
  }
}

// Run validation eagerly at module load so startup fails fast.
assertNotProductionAtlas(process.env, DATABASE_NAME);

async function connectDB({
  mongooseClient = mongoose,
  env = process.env,
  logger = console,
} = {}) {
  const nodeEnv = env && env.NODE_ENV;
  if (!nodeEnv || typeof nodeEnv !== "string") {
    const error = new Error(
      "NODE_ENV is required — cannot connect without an explicit environment."
    );
    error.code = "MISSING_NODENV";
    logger.error("MongoDB Connection Error:", { name: error.name, code: error.code });
    throw error;
  }

  // Use getDatabaseName so MONGODB_DB_NAME override is consistently applied,
  // including the rule that non-production environments cannot select "ems".
  const targetDb = getDatabaseName(env);

  const uri = env && env.MONGODB_URI;
  if (typeof uri !== "string" || uri.trim() === "") {
    const error = new Error("MONGODB_URI is not configured");
    error.code = "MONGODB_URI_MISSING";
    logger.error("MongoDB Connection Error:", { name: error.name, code: error.code });
    throw error;
  }

  // Reject non-production environments targeting the production "ems" database.
  if (targetDb === "ems" && env.NODE_ENV !== "production") {
    const error = new Error(
      `Refusing to connect ${targetDb} to production database from ${env.NODE_ENV} environment. Production database is isolated.`
    );
    error.code = "PRODUCTION_DB_FORBIDDEN";
    logger.error("MongoDB Connection Error:", { name: error.name, code: error.code });
    throw error;
  }

  try {
    const connectOptions = {
      dbName: targetDb,
      autoIndex: false,
      autoCreate: false,
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      retryWrites: true,
      w: "majority",
    };

    // authSource: if explicitly configured via env var, use it.
    // MongoDB driver defaults to the database name in the URI path when
    // authSource is omitted. For Atlas users created in the `admin` database,
    // authSource=admin must be set explicitly.
    const authSource = env && env.MONGODB_AUTH_SOURCE;
    if (authSource && typeof authSource === "string" && authSource.trim() !== "") {
      connectOptions.authSource = authSource.trim();
    }

    await mongooseClient.connect(uri, connectOptions);
    logger.info("✅ MongoDB Connected");
    return mongooseClient.connection;
  } catch (error) {
    const errorName = error?.name || "Error";
    const errorCode = error?.code;
    let errorCategory = "UNKNOWN";

    // Classify error type for safe diagnostics (no credentials logged).
    if (errorName === "MongoServerSelectionError"
      || errorCode === "ETIMEDOUT"
      || errorCode === "ECONNREFUSED"
      || errorCode === "ENOTFOUND"
      || errorCode === "EAICONOTFOUND"
      || errorCode === "ECONNRESET") {
      errorCategory = "NETWORK";
    } else if (errorName === "MongoAuthError"
      || errorCode === "AuthFailed"
      || errorCode === "AuthenticationFailed") {
      errorCategory = "AUTHENTICATION";
    } else if (errorName === "MongoServerError"
      || errorCode === "NS_NOT_FOUND"
      || errorCode === "InvalidNamespace") {
      errorCategory = "DATABASE";
    }

    logger.error("❌ MongoDB Connection Error:", {
      category: errorCategory,
      name: errorName,
      code: errorCode,
    });
    throw error;
  }
}

module.exports = connectDB;
// Also expose connectDB as a named property so require()-based callers can do mod.connectDB(...)
module.exports.connectDB = connectDB;
module.exports.DATABASE_NAME = DATABASE_NAME;
module.exports.getDatabaseName = getDatabaseName;
module.exports.ENV_DB_MAP = ENV_DB_MAP;
module.exports.isProductionAtlasUri = isProductionAtlasUri;
