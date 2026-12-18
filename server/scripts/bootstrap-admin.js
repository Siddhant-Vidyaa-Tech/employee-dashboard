const crypto = require("node:crypto");
const readline = require("node:readline");
const mongoose = require("mongoose");
const validator = require("validator");
const User = require("../models/User");
const AuditLog = require("../models/AuditLog");
const { hashPassword, validatePassword } = require("../services/authService");

const TEST_DATABASE = "ems_stage3b_test";
const LOCK_ID = "one-time-initial-admin";

function validateBootstrapUri(uri) {
  if (typeof uri !== "string" || !uri.trim()) {throw new Error("EMS_BOOTSTRAP_MONGODB_URI is required.");}
  let parsed;
  try { parsed = new URL(uri); } catch { throw new Error("Bootstrap connection URI is invalid."); }
  const databaseName = decodeURIComponent(parsed.pathname.split("/").filter(Boolean)[0] || "");
  if (databaseName !== TEST_DATABASE) {throw new Error(`Bootstrap is restricted to the isolated ${TEST_DATABASE} database.`);}
  return true;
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
        if (char === "\u0008" || char === "\u007f") {value = value.slice(0, -1);}
        else if (char >= " ") {value += char;}
      }
    };
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.on("data", onData);
  });
}

async function ensureTestUserIndexes(db) {
  const collections = await db.listCollections({ name: "users" }).toArray();
  if (!collections.length) {await db.createCollection("users");}
  const collection = db.collection("users");
  const indexes = await collection.listIndexes().toArray();
  const legacyEmployeeIndex = indexes.find(index => index.key?.employeeId === 1 && Object.keys(index.key).length === 1 && index.unique === true);
  if (legacyEmployeeIndex && !legacyEmployeeIndex.sparse) {
    const filter = legacyEmployeeIndex.partialFilterExpression?.employeeId;
    const safePartial = filter && (filter.$type === "string" || filter.$exists === true);
    if (!safePartial) {throw new Error("The isolated test database has a conflicting unique employeeId index.");}
  }
  const emailIndex = indexes.find(index => index.key?.emailNormalized === 1 && Object.keys(index.key).length === 1);
  if (emailIndex && (emailIndex.unique !== true || emailIndex.sparse || emailIndex.partialFilterExpression)) {
    throw new Error("emailNormalized does not have an unconditional unique index; resolve the test database index conflict first.");
  }
  if (!emailIndex) {await collection.createIndex({ emailNormalized: 1 }, { unique: true, name: "emailNormalized_1" });}
}

async function bootstrapAdmin({ uri = process.env.EMS_BOOTSTRAP_MONGODB_URI, email, displayName, password, confirmPassword } = {}) {
  validateBootstrapUri(uri);
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!validator.isEmail(normalizedEmail)) {throw new Error("A valid administrator email is required.");}
  if (displayName && (typeof displayName !== "string" || displayName.trim().length > 120)) {throw new Error("Display name is invalid.");}
  validatePassword(password);
  if (password !== confirmPassword) {throw new Error("Password confirmation does not match.");}

  await mongoose.connect(uri, { dbName: TEST_DATABASE, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 10000 });
  const db = mongoose.connection.db;
  let lockToken;
  try {
    await ensureTestUserIndexes(db);
    const locks = db.collection("_ems_bootstrap_locks");
    lockToken = crypto.randomBytes(24).toString("hex");
    const now = new Date();
    try {
      await locks.findOneAndUpdate(
        { _id: LOCK_ID, $or: [{ expiresAt: { $lte: now } }, { expiresAt: { $exists: false } }] },
        { $set: { ownerToken: lockToken, expiresAt: new Date(now.getTime() + 5 * 60 * 1000) } },
        { upsert: true, returnDocument: "after" }
      );
    } catch {
      throw new Error("Another bootstrap is in progress or the initial Admin was already provisioned.");
    }
    const lock = await locks.findOne({ _id: LOCK_ID });
    if (lock?.ownerToken !== lockToken) {throw new Error("Another bootstrap is in progress.");}

    const activeAdmin = await User.exists({ role: "Admin", accountStatus: "Active" });
    if (activeAdmin) {throw new Error("An active Admin already exists; bootstrap is one-time only.");}
    if (await User.exists({ emailNormalized: normalizedEmail })) {throw new Error("An account with this normalized email already exists.");}

    const passwordHash = await hashPassword(password);
    const transaction = await mongoose.startSession();
    try {
      await transaction.withTransaction(async () => {
        const [user] = await User.create([{
          name: displayName?.trim() || "Administrator",
          emailNormalized: normalizedEmail,
          passwordHash,
          role: "Admin",
          accountStatus: "Active",
        }], { session: transaction });
        await AuditLog.create([{
          actorType: "System",
          action: "INITIAL_ADMIN_CREATED",
          entityType: "User",
          entityId: user._id,
          occurredAt: new Date(),
          outcome: "SUCCESS",
          redactedChangeMetadata: { contextCode: "TEST_DATABASE_BOOTSTRAP" },
        }], { session: transaction });
      });
    } finally { await transaction.endSession(); }
    return true;
  } finally {
    if (lockToken) {await db.collection("_ems_bootstrap_locks").deleteOne({ _id: LOCK_ID, ownerToken: lockToken }).catch(() => {});}
    await mongoose.disconnect();
  }
}

async function main() {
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
  await bootstrapAdmin({ email, displayName, password, confirmPassword });
  process.stdout.write("Test-database Admin account created and audited.\n");
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`Bootstrap failed: ${error.code || error.name || "Error"}. No credential or connection details were logged.\n`);
    process.exitCode = 1;
  });
}

module.exports = { TEST_DATABASE, validateBootstrapUri, ensureTestUserIndexes, bootstrapAdmin };
