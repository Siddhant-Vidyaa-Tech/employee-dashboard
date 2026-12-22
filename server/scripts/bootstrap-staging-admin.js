const crypto = require("node:crypto");
const readline = require("node:readline");
const mongoose = require("mongoose");
const validator = require("validator");
const User = require("../models/User");
const AuditLog = require("../models/AuditLog");
const { hashPassword, validatePassword } = require("../services/authService");

const ALLOWED_DATABASE = "ems_staging";
const PRODUCTION_DATABASE = "ems";
const TEST_DATABASE = "ems_stage3b_test";
const LOCK_ID = "one-time-staging-admin-bootstrap";
const LOCK_TTL_MS = 5 * 60 * 1000;

function validateBootstrapUri(uri) {
  if (typeof uri !== "string" || !uri.trim()) {
    throw new Error("EMS_BOOTSTRAP_MONGODB_URI is required.");
  }
  let parsed;
  try { parsed = new URL(uri); } catch { throw new Error("Bootstrap connection URI is invalid."); }
  const databaseName = decodeURIComponent(parsed.pathname.split("/").filter(Boolean)[0] || "");
  if (databaseName === PRODUCTION_DATABASE) {
    throw new Error("Bootstrap cannot target the production ems database.");
  }
  if (databaseName === TEST_DATABASE) {
    throw new Error("Bootstrap cannot target the test ems_stage3b_test database.");
  }
  if (databaseName !== ALLOWED_DATABASE) {
    throw new Error(`Bootstrap is restricted to the isolated ${ALLOWED_DATABASE} database.`);
  }
  return true;
}

function requireStagingEnv() {
  if (process.env.NODE_ENV !== "staging") {
    throw new Error("Bootstrap is restricted to NODE_ENV=staging.");
  }
}

function readHidden(label) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
      reject(new Error("A TTY is required to enter the bootstrap password without echo."));
      return;
    }
    process.stdout.write(label);
    let value = "";
    const onData = chunk => {
      for (const char of chunk.toString("utf8")) {
        if (char === "\u0003") {
          process.stdin.setRawMode(false); process.stdin.pause(); process.stdout.write("\n");
          reject(new Error("Bootstrap cancelled.")); return;
        }
        if (char === "\r" || char === "\n") {
          process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.removeListener("data", onData);
          process.stdout.write("\n"); resolve(value); return;
        }
        if (char === "\u0008" || char === "\u007f") { value = value.slice(0, -1); }
        else if (char >= " ") { value += char; }
      }
    };
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.on("data", onData);
  });
}

async function bootstrapStagingAdmin({
  uri = process.env.EMS_BOOTSTRAP_MONGODB_URI,
  email,
  displayName,
  password,
  confirmPassword,
  userModel = User,
  auditLogModel = AuditLog,
  mongooseInstance = mongoose,
  hashPasswordFn = hashPassword,
  validatePasswordFn = validatePassword,
} = {}) {
  // Explicit NODE_ENV guard — must be first check.
  requireStagingEnv();

  validateBootstrapUri(uri);

  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!validator.isEmail(normalizedEmail)) {
    throw new Error("A valid administrator email is required.");
  }
  if (displayName && (typeof displayName !== "string" || displayName.trim().length > 120)) {
    throw new Error("Display name is invalid.");
  }
  validatePasswordFn(password);
  if (password !== confirmPassword) {
    throw new Error("Password confirmation does not match.");
  }

  await mongooseInstance.connect(uri, {
    dbName: ALLOWED_DATABASE,
    autoIndex: false,
    autoCreate: false,
    serverSelectionTimeoutMS: 10000,
  });
  const db = mongooseInstance.connection.db;
  let lockToken;

  try {
    // Ensure users collection and unique emailNormalized index.
    const collections = await db.listCollections({ name: "users" }).toArray();
    if (!collections.length) { await db.createCollection("users"); }
    const collection = db.collection("users");
    const indexes = await collection.listIndexes().toArray();
    const emailIndex = indexes.find(index =>
      index.key?.emailNormalized === 1 && Object.keys(index.key).length === 1
    );
    if (emailIndex && (emailIndex.unique !== true || emailIndex.sparse || emailIndex.partialFilterExpression)) {
      throw new Error("emailNormalized does not have an unconditional unique index; resolve the staging index conflict first.");
    }
    if (!emailIndex) {
      await collection.createIndex({ emailNormalized: 1 }, { unique: true, name: "emailNormalized_1" });
    }

    // Atomic lock with TTL for concurrency protection and one-time execution.
    const locks = db.collection("_ems_bootstrap_locks");
    lockToken = crypto.randomBytes(24).toString("hex");
    const now = new Date();
    try {
      await locks.findOneAndUpdate(
        { _id: LOCK_ID, $or: [{ expiresAt: { $lte: now } }, { expiresAt: { $exists: false } }] },
        { $set: { ownerToken: lockToken, expiresAt: new Date(now.getTime() + LOCK_TTL_MS) } },
        { upsert: true, returnDocument: "after" }
      );
    } catch (error) {
      throw Object.assign(
        new Error(`Lock acquisition failed: ${error.message}`),
        { code: error.code, name: error.name }
      );
    }
    const lock = await locks.findOne({ _id: LOCK_ID });
    if (lock?.ownerToken !== lockToken) {
      throw new Error("Another bootstrap is in progress.");
    }

    // Duplicate prevention: refuse if any active Admin OR HR account exists.
    const activeAdminOrHR = await userModel.exists({
      $or: [{ role: "Admin" }, { role: "HR" }],
      accountStatus: "Active",
    });
    if (activeAdminOrHR) {
      throw new Error("An active Admin or HR account already exists; bootstrap is one-time only.");
    }
    if (await userModel.exists({ emailNormalized: normalizedEmail })) {
      throw new Error("An account with this normalized email already exists.");
    }

    const passwordHash = await hashPasswordFn(password);
    const transaction = await mongooseInstance.startSession();
    try {
      await transaction.withTransaction(async () => {
        const [user] = await userModel.create([{
          name: displayName?.trim() || "Administrator",
          emailNormalized: normalizedEmail,
          passwordHash,
          role: "Admin",
          accountStatus: "Active",
        }], { session: transaction });
        await auditLogModel.create([{
          actorType: "System",
          action: "INITIAL_ADMIN_CREATED",
          entityType: "User",
          entityId: user._id,
          occurredAt: new Date(),
          outcome: "SUCCESS",
          redactedChangeMetadata: { contextCode: "STAGING_BOOTSTRAP" },
        }], { session: transaction });
      });
    } finally {
      await transaction.endSession();
    }
    return true;
  } finally {
    // Lock deleted after execution (cleanup).
    if (lockToken) {
      await db.collection("_ems_bootstrap_locks").deleteOne({ _id: LOCK_ID, ownerToken: lockToken }).catch(() => {});
    }
    try {
      await mongooseInstance.disconnect();
    } catch (disconnectError) {
      process.stderr.write(`Disconnect warning: ${disconnectError.message}\n`);
    }
  }
}

async function gatherInputs() {
  const email = await new Promise((resolve, reject) => {
    const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
    terminal.question("Admin email: ", answer => { terminal.close(); resolve(answer); });
    terminal.on("SIGINT", () => { terminal.close(); reject(new Error("Bootstrap cancelled.")); });
  });
  const displayName = await new Promise(resolve => {
    const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
    terminal.question("Admin display name (optional): ", answer => { terminal.close(); resolve(answer); });
  });
  const password = await readHidden("Admin password (minimum 15 characters): ");
  const confirmPassword = await readHidden("Confirm password: ");
  return { email, displayName, password, confirmPassword };
}

async function main() {
  const { email, displayName, password, confirmPassword } = await gatherInputs();
  await bootstrapStagingAdmin({ email, displayName, password, confirmPassword });
  process.stdout.write("Staging Admin account created and audited.\n");
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`Bootstrap failed: ${error.code || error.name || "Error"}: ${error.message || "no message"}. No credential or connection details were logged.\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  ALLOWED_DATABASE,
  PRODUCTION_DATABASE,
  TEST_DATABASE,
  LOCK_ID,
  validateBootstrapUri,
  requireStagingEnv,
  readHidden,
  bootstrapStagingAdmin,
  gatherInputs,
};
