"use strict";

// P4-02A: real HTTP + disposable local single-node replica set integration.
// This file never reads .env and never connects outside loopback. MongoDB
// persists all tested entities; only the external email provider is simulated.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const http = require("node:http");
const { spawn, spawnSync } = require("node:child_process");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { hashPassword, hashToken, createSession } = require("../../services/authService");

const DB_NAME = "ems_stage3a_test";
const REPLICA_SET = "p4_02a_isolated_rs";
const ORIGIN = "https://synthetic-ui.example.invalid";
const COOKIE_NAME = "p4_02a_session";
const EMAIL_ENDPOINT = "https://synthetic-mail-provider.example.invalid/send";

function verifyMongodBinary(candidate) {
  if (!candidate) {return null;}
  try {
    if (!fs.statSync(candidate).isFile()) {return null;}
    const result = spawnSync(candidate, ["--version"], { encoding: "utf8", timeout: 10000, windowsHide: true });
    const output = `${result.stdout || ""}\n${result.stderr || ""}`;
    if (result.error || result.status !== 0 || !/db version v\d/i.test(output)) {return null;}
    return path.resolve(candidate);
  } catch { return null; }
}

function discoverMongodBinary() {
  const explicit = process.env.P4_02A_MONGOD_PATH;
  if (explicit) {
    const verified = verifyMongodBinary(explicit);
    if (!verified) {throw new Error("P4_02A_MONGOD_PATH must identify a working MongoDB mongod executable.");}
    return verified;
  }

  const executable = process.platform === "win32" ? "mongod.exe" : "mongod";
  const candidates = [];
  if (process.env.MONGODB_HOME) {candidates.push(path.join(process.env.MONGODB_HOME, "bin", executable));}
  for (const directory of (process.env.PATH || "").split(path.delimiter).filter(Boolean)) {
    candidates.push(path.join(directory, executable));
  }

  const homeMongo = path.join(os.homedir(), "mongodb");
  candidates.push(path.join(homeMongo, "bin", executable));
  try {
    for (const entry of fs.readdirSync(homeMongo).sort().reverse()) {
      candidates.push(path.join(homeMongo, entry, "bin", executable));
    }
  } catch { /* Optional per-user MongoDB installation directory. */ }

  const programFiles = process.env.ProgramFiles;
  if (programFiles) {
    const serverRoot = path.join(programFiles, "MongoDB", "Server");
    try {
      for (const entry of fs.readdirSync(serverRoot).sort().reverse()) {
        candidates.push(path.join(serverRoot, entry, "bin", executable));
      }
    } catch { /* Optional standard Windows installation directory. */ }
  }

  for (const candidate of candidates) {
    const verified = verifyMongodBinary(candidate);
    if (verified) {return verified;}
  }
  throw new Error("MongoDB mongod was not found. Install it on PATH or set P4_02A_MONGOD_PATH.");
}

const MONGOD = discoverMongodBinary();

function assertProcessIdentity(expectedPid, listeningPids) {
  if (!Number.isInteger(expectedPid) || listeningPids.length !== 1 || listeningPids[0] !== expectedPid) {
    throw new Error("Refusing database action: loopback listener PID does not match the spawned mongod process.");
  }
}

function listeningPidsForPort(port) {
  if (process.platform === "win32") {
    const commands = ["netstat.exe", path.join(process.env.SystemRoot || "C:/Windows", "System32", "netstat.exe")];
    for (const command of commands) {
      const result = spawnSync(command, ["-ano", "-p", "tcp"], { encoding: "utf8", timeout: 10000, windowsHide: true });
      if (result.error || result.status !== 0) {continue;}
      const pids = [];
      for (const line of String(result.stdout || "").split(/\r?\n/)) {
        const fields = line.trim().split(/\s+/);
        if (fields.length < 5 || !/\bLISTENING\b/i.test(line)) {continue;}
        if (fields[1].endsWith(`:${port}`)) {
          const pid = Number(fields[fields.length - 1]);
          if (Number.isInteger(pid)) {pids.push(pid);}
        }
      }
      if (pids.length) {return [...new Set(pids)];}
    }
    throw new Error("Cannot verify the Windows process owning the disposable MongoDB port.");
  }

  const ss = spawnSync("ss", ["-ltnp"], { encoding: "utf8", timeout: 10000 });
  if (!ss.error && ss.status === 0) {
    const pids = [];
    for (const line of String(ss.stdout || "").split(/\r?\n/)) {
      if (line.includes(`:${port}`) && /\bLISTEN\b/.test(line)) {
        for (const match of line.matchAll(/pid=(\d+)/g)) {pids.push(Number(match[1]));}
      }
    }
    if (pids.length) {return [...new Set(pids)];}
  }
  const lsof = spawnSync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"], { encoding: "utf8", timeout: 10000 });
  if (!lsof.error && lsof.status === 0) {
    const pids = String(lsof.stdout || "").split(/\s+/).map(Number).filter(Number.isInteger);
    if (pids.length) {return [...new Set(pids)];}
  }
  throw new Error("Cannot verify the process owning the disposable MongoDB port.");
}

function assertDisposableMongoOwnership() {
  if (!mongod || !Number.isInteger(mongod.pid) || mongod.exitCode !== null || !mongoPort) {
    throw new Error("Refusing database action: spawned mongod is not live.");
  }
  assertProcessIdentity(mongod.pid, listeningPidsForPort(mongoPort));
  if (mongoose.connection.readyState === 1) {
    if (mongoose.connection.host !== "127.0.0.1"
      || mongoose.connection.port !== mongoPort
      || mongoose.connection.name !== DB_NAME
      || mongoose.connection.db.databaseName !== DB_NAME) {
      throw new Error("Refusing database action: Mongoose is not connected to the expected loopback test database.");
    }
  }
}

const ENV_KEYS = [
  "NODE_ENV", "MONGODB_URI", "MONGODB_DB_NAME", "SESSION_COOKIE_NAME",
  "EMS_ACCOUNT_PROVISIONING_ENABLED", "EMS_INVITED_ACCOUNT_STATUS", "PUBLIC_APP_URL",
  "EMS_DEPLOYMENT_ENV", "EMS_STAGING_INVITATION_LINK_ENABLED", "RENDER_SERVICE_ID",
  "EMS_STAGING_RENDER_SERVICE_ID", "SECURITY_EMAIL_ENDPOINT", "SECURITY_EMAIL_API_KEY",
  "CORS_ORIGINS", "RATE_LIMIT_SECRET",
];
const previousEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const originalFetch = globalThis.fetch;
for (const key of ENV_KEYS) {delete process.env[key];}
Object.assign(process.env, {
  NODE_ENV: "staging",
  MONGODB_DB_NAME: DB_NAME,
  SESSION_COOKIE_NAME: COOKIE_NAME,
  EMS_ACCOUNT_PROVISIONING_ENABLED: "true",
  EMS_INVITED_ACCOUNT_STATUS: "Active",
  PUBLIC_APP_URL: "https://ems-staging.example.invalid",
  EMS_DEPLOYMENT_ENV: "staging",
  EMS_STAGING_INVITATION_LINK_ENABLED: "true",
  RENDER_SERVICE_ID: "synthetic-local-staging-service",
  EMS_STAGING_RENDER_SERVICE_ID: "synthetic-local-staging-service",
  CORS_ORIGINS: ORIGIN,
  RATE_LIMIT_SECRET: "p4-02a-synthetic-test-secret-only",
});

let providerMode = "success";
const providerCalls = [];
globalThis.fetch = async (url, options = {}) => {
  providerCalls.push({ url: String(url), body: String(options.body || ""), headers: options.headers || {} });
  if (providerMode === "network-outage") {
    const error = new Error("synthetic provider network outage");
    error.code = "ECONNRESET";
    throw error;
  }
  return { ok: providerMode === "success", status: providerMode === "success" ? 202 : 503 };
};

const User = require("../../models/User");
const Employee = require("../../models/Employee");
const Invitation = require("../../models/Invitation");
const Session = require("../../models/Session");
const AuditLog = require("../../models/AuditLog");
const EmployeeAssignment = require("../../models/EmployeeAssignment");
const Project = require("../../models/Project");
const SubProject = require("../../models/SubProject");
const ProductionRevision = require("../../models/ProductionRevision");
const app = require("../../app");

let scratchPath;
let mongoPort;
let mongod;
let server;
let baseUrl;
let adminUser;
let adminCookie;

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

async function getFreePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => socket.once("error", reject).listen(0, "127.0.0.1", resolve));
  const { port } = socket.address();
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

async function waitForTcp(port, child, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {throw new Error("Disposable mongod exited before readiness.");}
    try {
      await new Promise((resolve, reject) => {
        const socket = net.connect(port, "127.0.0.1");
        socket.once("connect", () => {socket.destroy(); resolve();});
        socket.once("error", reject);
        socket.setTimeout(500, () => socket.destroy(new Error("TCP probe timeout")));
      });
      return;
    } catch { await sleep(100); }
  }
  throw new Error("Disposable mongod did not become ready.");
}

async function waitForPrimary(timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const hello = await mongoose.connection.db.admin().command({ hello: 1 });
      if (hello.isWritablePrimary) {return;}
    } catch { /* Wait for the single-node replica set election. */ }
    await sleep(150);
  }
  throw new Error("Disposable replica set did not elect a primary.");
}

async function createRequiredIndexes() {
  await User.collection.createIndex({ emailNormalized: 1 }, { unique: true, name: "emailNormalized_1" });
  await Session.collection.createIndex({ tokenHash: 1 }, { unique: true, name: "tokenHash_1" });
  await Invitation.collection.createIndex({ tokenHash: 1 }, { unique: true, name: "tokenHash_1" });
  await Invitation.collection.createIndex(
    { emailNormalized: 1 },
    { unique: true, name: "one_open_invitation_per_email", partialFilterExpression: { acceptedAt: null, revokedAt: null } }
  );
  await Employee.collection.createIndex({ employeeId: 1 }, { unique: true, name: "employeeId_1" });
  await Employee.collection.createIndex({ email: 1 }, { unique: true, name: "email_1" });
  await Employee.collection.createIndex(
    { userId: 1 },
    { unique: true, name: "userId_objectId_unique", partialFilterExpression: { userId: { $type: "objectId" } } }
  );
}

function request(method, route, { body, cookie = adminCookie, origin = ORIGIN } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
    const req = http.request({
      hostname: "127.0.0.1",
      port: Number(new URL(baseUrl).port),
      path: route,
      method,
      headers: {
        ...(payload ? { "content-type": "application/json", "content-length": payload.length } : {}),
        ...(cookie ? { cookie: `${COOKIE_NAME}=${cookie}` } : {}),
        ...(origin ? { origin } : {}),
      },
    }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        let json = null;
        try { json = text ? JSON.parse(text) : null; } catch { /* Preserve raw body for failure reports. */ }
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.once("error", reject);
    if (payload) {req.write(payload);}
    req.end();
  });
}

async function seedAdmin() {
  const passwordHash = await hashPassword("synthetic-admin-password-123");
  adminUser = await User.create({
    name: "Synthetic Staging Admin",
    emailNormalized: "p4-admin@example.invalid",
    passwordHash,
    role: "Admin",
    accountStatus: "Active",
  });
  const token = await createSession({ userId: adminUser._id, expiresAt: new Date(Date.now() + 60_000) });
  adminCookie = token;
}

async function createEmployee({ suffix, status = "Approved", userId, email } = {}) {
  return Employee.create({
    employeeId: `P402A-${suffix}`,
    firstName: "Synthetic",
    lastName: `Employee ${suffix}`,
    email: email || `p4-${suffix}@example.invalid`,
    onboardingStatus: status,
    ...(userId ? { userId } : {}),
  });
}

function tokenFromLink(link) {
  const parsed = new URL(link);
  return new URLSearchParams(parsed.hash.slice(1)).get("token");
}

async function createInvite({ email, role = "Employee", employeeRecordId, displayName } = {}) {
  return request("POST", "/api/v1/auth/invitations", {
    body: { email, role, ...(employeeRecordId ? { employeeRecordId } : { displayName: displayName || "Synthetic Invitee" }) },
  });
}

async function clearDatabase() {
  assertDisposableMongoOwnership();
  await Promise.all([
    User.deleteMany({}), Employee.deleteMany({}), Invitation.deleteMany({}),
    Session.deleteMany({}), AuditLog.deleteMany({}), EmployeeAssignment.deleteMany({}),
    Project.deleteMany({}), SubProject.deleteMany({}), ProductionRevision.deleteMany({}),
  ]);
  providerCalls.length = 0;
  providerMode = "success";
  process.env.NODE_ENV = "staging";
  process.env.EMS_DEPLOYMENT_ENV = "staging";
  process.env.EMS_STAGING_INVITATION_LINK_ENABLED = "true";
  process.env.RENDER_SERVICE_ID = "synthetic-local-staging-service";
  process.env.EMS_STAGING_RENDER_SERVICE_ID = "synthetic-local-staging-service";
  delete process.env.SECURITY_EMAIL_ENDPOINT;
  delete process.env.SECURITY_EMAIL_API_KEY;
  await seedAdmin();
}

const { before, beforeEach, after } = test;
test("harness rejects a non-mongod listener PID before database operations", () => {
  assert.doesNotThrow(() => assertProcessIdentity(4101, [4101]));
  assert.throws(() => assertProcessIdentity(4101, [7102]), /Refusing database action/);
  assert.throws(() => assertProcessIdentity(4101, [4101, 7102]), /Refusing database action/);
});

before(async () => {
  scratchPath = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), "p4-02a-mongod-"));
  mongoPort = await getFreePort();
  mongod = spawn(MONGOD, [
    "--dbpath", scratchPath,
    "--replSet", REPLICA_SET,
    "--bind_ip", "127.0.0.1",
    "--port", String(mongoPort),
    "--quiet",
    "--logpath", path.join(scratchPath, "mongod.log"),
  ], { stdio: "ignore", windowsHide: true });
  await waitForTcp(mongoPort, mongod);
  assertProcessIdentity(mongod.pid, listeningPidsForPort(mongoPort));
  const uri = `mongodb://127.0.0.1:${mongoPort}/${DB_NAME}?replicaSet=${REPLICA_SET}&directConnection=true`;
  process.env.MONGODB_URI = uri;
  await mongoose.connect(uri, { dbName: DB_NAME, directConnection: true, serverSelectionTimeoutMS: 5000 });
  assertDisposableMongoOwnership();
  await mongoose.connection.db.admin().command({
    replSetInitiate: { _id: REPLICA_SET, members: [{ _id: 0, host: `127.0.0.1:${mongoPort}` }] },
  });
  await waitForPrimary();
  assertDisposableMongoOwnership();
  await createRequiredIndexes();
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {await clearDatabase();});

after(async () => {
  if (server) {await new Promise((resolve) => server.close(resolve));}
  if (mongoose.connection.readyState === 1) {
    let mayShutdown = false;
    try {assertDisposableMongoOwnership(); mayShutdown = true;} catch { /* Never send shutdown to an unverified process. */ }
    if (mayShutdown) {
      try {await mongoose.connection.db.admin().command({ shutdown: 1, force: false });} catch { /* Shutdown closes the command socket by design. */ }
    }
    try {await mongoose.disconnect();} catch { /* Best-effort cleanup after verified shutdown or ownership mismatch. */ }
  }
  if (mongod && mongod.exitCode === null) {
    await Promise.race([
      new Promise((resolve) => mongod.once("exit", resolve)),
      sleep(5000).then(() => {mongod.kill();}),
    ]);
  }
  if (scratchPath) {fs.rmSync(scratchPath, { recursive: true, force: true });}
  globalThis.fetch = originalFetch;
  for (const key of ENV_KEYS) {
    if (previousEnv[key] === undefined) {delete process.env[key];}
    else {process.env[key] = previousEnv[key];}
  }
});

test("manual staging invitation link is no-store and emits one creation audit", async () => {
  const logs = [];
  const originalLog = console.log;
  const originalError = console.error;
  console.log = (...args) => logs.push(args.map(String).join(" "));
  console.error = (...args) => logs.push(args.map(String).join(" "));
  try {
    const email = "p4-manual@example.invalid";
    const response = await createInvite({ email, role: "Employee", displayName: "Synthetic Manual" });
    assert.equal(response.status, 202);
    assert.equal(response.headers["cache-control"], "no-store");
    assert.ok(response.json?.invitationLink);
    const token = tokenFromLink(response.json.invitationLink);
    assert.ok(token && token.length >= 30);
    const invitation = await Invitation.findOne({ emailNormalized: email }).select("+tokenHash").lean();
    assert.ok(invitation);
    assert.ok(invitation.tokenHash === hashToken(token), "Only the token hash may persist");
    assert.equal(JSON.stringify(invitation).includes(token), false);
    assert.equal(await AuditLog.countDocuments({ action: "INVITATION_CREATED" }), 1);
    const manualEvents = await AuditLog.find({ action: "INVITATION_MANUAL_LINK_ISSUED" }).lean();
    assert.equal(manualEvents.length, 1);
    assert.equal(manualEvents[0].outcome, "EMAIL_DELIVERY_NOT_CONFIGURED");
    assert.equal(logs.join("\n").includes(token), false);
    assert.equal(JSON.stringify(await AuditLog.find({}).lean()).includes(token), false);
  } finally {
    console.log = originalLog;
    console.error = originalError;
  }
});

test("configured invitation delivery sends the link and records exactly one creation event", async () => {
  process.env.SECURITY_EMAIL_ENDPOINT = EMAIL_ENDPOINT;
  process.env.SECURITY_EMAIL_API_KEY = "synthetic-provider-key";
  providerMode = "success";
  const email = "p4-configured@example.invalid";
  const response = await createInvite({ email, role: "Employee", displayName: "Synthetic Configured" });
  assert.equal(response.status, 202);
  assert.equal(response.json?.invitationLink, undefined, "Configured delivery must not return the token to the caller");
  assert.equal(providerCalls.length, 1);
  assert.equal(providerCalls[0].url, EMAIL_ENDPOINT);
  assert.match(providerCalls[0].body, /accept-invitation#token=/);
  const providerPayload = JSON.parse(providerCalls[0].body);
  const link = providerPayload.text.split(" ").at(-1);
  const token = tokenFromLink(link);
  assert.ok(token);
  const invitation = await Invitation.findOne({ emailNormalized: email }).select("+tokenHash").lean();
  assert.ok(invitation);
  assert.ok(invitation.tokenHash === hashToken(token), "Stored invitation value must equal only the token hash");
  assert.equal(JSON.stringify(invitation).includes(token), false);
  assert.equal(await AuditLog.countDocuments({ action: "INVITATION_CREATED" }), 1);
  assert.equal(await AuditLog.countDocuments({ action: "INVITATION_MANUAL_LINK_ISSUED" }), 0);
  const delivered = await AuditLog.find({ action: "INVITATION_DELIVERY_SENT" }).lean();
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].outcome, "SUCCESS");
  assert.equal(JSON.stringify(await AuditLog.find({}).lean()).includes(token), false);
});

test("manual staging link is denied outside staging and safely revokes the invitation", async () => {
  process.env.EMS_DEPLOYMENT_ENV = "production";
  const response = await createInvite({ email: "p4-no-manual@example.invalid", displayName: "Synthetic No Link" });
  assert.equal(response.status, 503);
  assert.equal(response.json?.invitationLink, undefined);
  const invitation = await Invitation.findOne({ emailNormalized: "p4-no-manual@example.invalid" });
  assert.ok(invitation?.revokedAt);
  assert.equal(await AuditLog.countDocuments({ action: "INVITATION_MANUAL_LINK_ISSUED" }), 0);
});

test("manual link fallback rejects production NODE_ENV and a mismatched Render service ID", async () => {
  process.env.NODE_ENV = "production";
  process.env.EMS_DEPLOYMENT_ENV = "staging";
  process.env.EMS_STAGING_INVITATION_LINK_ENABLED = "true";
  process.env.RENDER_SERVICE_ID = "synthetic-local-staging-service";
  process.env.EMS_STAGING_RENDER_SERVICE_ID = "synthetic-local-staging-service";
  const productionEnv = await createInvite({ email: "p4-prod-env@example.invalid", displayName: "Synthetic Prod Env" });
  assert.equal(productionEnv.status, 503);
  assert.equal(productionEnv.json?.invitationLink, undefined);
  assert.ok((await Invitation.findOne({ emailNormalized: "p4-prod-env@example.invalid" }))?.revokedAt);

  process.env.NODE_ENV = "staging";
  process.env.RENDER_SERVICE_ID = "wrong-synthetic-service";
  const wrongService = await createInvite({ email: "p4-wrong-service@example.invalid", displayName: "Synthetic Wrong Service" });
  assert.equal(wrongService.status, 503);
  assert.equal(wrongService.json?.invitationLink, undefined);
  assert.ok((await Invitation.findOne({ emailNormalized: "p4-wrong-service@example.invalid" }))?.revokedAt);
  assert.equal(await AuditLog.countDocuments({ action: "INVITATION_MANUAL_LINK_ISSUED" }), 0);
});

test("manual-link audit failure revokes the invitation and withholds the link", async () => {
  const email = "p4-audit-failure@example.invalid";
  const originalCreate = AuditLog.create.bind(AuditLog);
  AuditLog.create = async (documents, options) => {
    const item = Array.isArray(documents) ? documents[0] : documents;
    if (item?.action === "INVITATION_MANUAL_LINK_ISSUED") {
      throw Object.assign(new Error("synthetic audit outage"), { code: "AUDIT_UNAVAILABLE" });
    }
    return originalCreate(documents, options);
  };
  try {
    const response = await createInvite({ email, displayName: "Synthetic Audit Failure" });
    assert.equal(response.status, 500);
    assert.equal(response.json?.invitationLink, undefined);
    const invitation = await Invitation.findOne({ emailNormalized: email });
    assert.ok(invitation?.revokedAt);
    assert.equal(await AuditLog.countDocuments({ action: "INVITATION_CREATED" }), 1);
    assert.equal(await AuditLog.countDocuments({ action: "INVITATION_MANUAL_LINK_ISSUED" }), 0);
  } finally {
    AuditLog.create = originalCreate;
  }
});

test("provider network outage on create and resend returns 503 and revokes all usable tokens", async () => {
  process.env.SECURITY_EMAIL_ENDPOINT = EMAIL_ENDPOINT;
  process.env.SECURITY_EMAIL_API_KEY = "synthetic-provider-key";
  providerMode = "network-outage";
  const createEmail = "p4-network-create@example.invalid";
  const created = await createInvite({ email: createEmail, displayName: "Synthetic Network Create" });
  assert.equal(created.status, 503);
  assert.ok((await Invitation.findOne({ emailNormalized: createEmail }))?.revokedAt);
  assert.equal(await AuditLog.countDocuments({ action: "INVITATION_DELIVERY_FAILED" }), 1);

  delete process.env.SECURITY_EMAIL_ENDPOINT;
  delete process.env.SECURITY_EMAIL_API_KEY;
  providerMode = "success";
  const resendEmail = "p4-network-resend@example.invalid";
  const originalResponse = await createInvite({ email: resendEmail, displayName: "Synthetic Network Resend" });
  assert.equal(originalResponse.status, 202);
  const original = await Invitation.findOne({ emailNormalized: resendEmail });
  process.env.SECURITY_EMAIL_ENDPOINT = EMAIL_ENDPOINT;
  process.env.SECURITY_EMAIL_API_KEY = "synthetic-provider-key";
  providerMode = "network-outage";
  const resent = await request("POST", `/api/v1/auth/invitations/${original._id}/resend`, { body: {} });
  assert.equal(resent.status, 503);
  const rows = await Invitation.find({ emailNormalized: resendEmail });
  assert.equal(rows.length, 2);
  assert.ok(rows.every((row) => row.revokedAt));
  assert.equal(await Invitation.countDocuments({ emailNormalized: resendEmail, acceptedAt: null, revokedAt: null }), 0);
  assert.equal(await AuditLog.countDocuments({ action: "INVITATION_DELIVERY_FAILED" }), 2);
});

test("unauthenticated and non-admin callers cannot create Admin invitations", async () => {
  const email = "p4-unauthorized-admin@example.invalid";
  const anonymous = await request("POST", "/api/v1/auth/invitations", {
    body: { email, role: "Admin", displayName: "Synthetic Unauthorized" }, cookie: null,
  });
  assert.equal(anonymous.status, 401);
  const hr = await User.create({
    name: "Synthetic HR", emailNormalized: "p4-hr@example.invalid",
    passwordHash: await hashPassword("synthetic-hr-password-123"), role: "HR", accountStatus: "Active",
  });
  const hrCookie = await createSession({ userId: hr._id, expiresAt: new Date(Date.now() + 60_000) });
  const denied = await request("POST", "/api/v1/auth/invitations", {
    body: { email, role: "Admin", displayName: "Synthetic Unauthorized" }, cookie: hrCookie,
  });
  assert.equal(denied.status, 403);
  assert.equal(await Invitation.countDocuments({ emailNormalized: email }), 0);
});

test("duplicate email invitation, existing user and ineligible employee are rejected", async () => {
  const email = "p4-duplicate@example.invalid";
  const first = await createInvite({ email, displayName: "Synthetic Duplicate" });
  assert.equal(first.status, 202);
  const duplicate = await createInvite({ email, displayName: "Synthetic Duplicate" });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.json?.code, "INVITATION_PENDING");
  assert.equal(await Invitation.countDocuments({ emailNormalized: email }), 1);

  await User.create({
    name: "Synthetic Existing", emailNormalized: "p4-existing@example.invalid",
    passwordHash: await hashPassword("synthetic-existing-password-123"), role: "Employee", accountStatus: "Active",
  });
  const existingUser = await createInvite({ email: "p4-existing@example.invalid", displayName: "Synthetic Existing" });
  assert.equal(existingUser.status, 409);
  assert.equal(existingUser.json?.code, "ACCOUNT_EXISTS");

  const draft = await createEmployee({ suffix: "draft", status: "Draft" });
  const ineligible = await createInvite({ email: draft.email, employeeRecordId: draft._id });
  assert.equal(ineligible.status, 409);
  assert.equal(ineligible.json?.code, "EMPLOYEE_LINK_UNAVAILABLE");

  const linked = await createEmployee({ suffix: "linked", userId: adminUser._id });
  const alreadyLinked = await createInvite({ email: "p4-other@example.invalid", employeeRecordId: linked._id });
  assert.equal(alreadyLinked.status, 409);
  assert.equal(alreadyLinked.json?.code, "EMPLOYEE_LINK_UNAVAILABLE");
});

test("all five invited roles accept, persist, link eligible employees, and authenticate", async () => {
  const roles = ["Admin", "HR", "Project Manager", "QC", "Employee"];
  for (const [index, role] of roles.entries()) {
    const suffix = `role-${index}`;
    const email = `p4-${suffix}@example.invalid`;
    const employee = await createEmployee({ suffix, email });
    const created = await createInvite({ email, role, employeeRecordId: employee._id });
    assert.equal(created.status, 202, `invite ${role}`);
    const token = tokenFromLink(created.json.invitationLink);
    const password = `synthetic-${role.toLowerCase().replaceAll(" ", "-")}-password-123`;
    const accept = await request("POST", "/api/v1/auth/invitations/accept", {
      cookie: null,
      body: { token, email, password },
    });
    assert.equal(accept.status, 201, `accept ${role}: ${accept.text}`);
    const user = await User.findOne({ emailNormalized: email }).select("+passwordHash");
    assert.ok(user);
    assert.equal(user.role, role);
    assert.equal(user.accountStatus, "Active");
    assert.ok(user.passwordHash);
    assert.equal(await bcrypt.compare(password, user.passwordHash), true);
    const linkedEmployee = await Employee.findById(employee._id);
    assert.equal(String(linkedEmployee.userId), String(user._id));
    assert.equal(linkedEmployee.onboardingStatus, "Active");
    assert.equal(linkedEmployee.employmentStatus, "Active");
    const login = await request("POST", "/api/v1/auth/login", { cookie: null, body: { email, password } });
    assert.equal(login.status, 200, `login ${role}: ${login.text}`);
    const setCookie = Array.isArray(login.headers["set-cookie"]) ? login.headers["set-cookie"][0] : login.headers["set-cookie"];
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /Secure/i);
    assert.match(setCookie, /SameSite=None/i);
    assert.match(setCookie, /Path=\//i);
    const sessionCookie = setCookie.split(";")[0];
    const me = await request("GET", "/api/v1/auth/me", { cookie: sessionCookie.slice(sessionCookie.indexOf("=") + 1) });
    assert.equal(me.status, 200);
    assert.equal(me.json?.user?.role, role);
    assert.equal(me.json?.user?.email, email);
  }
});

test("revoked, expired and replayed invitation tokens are rejected", async () => {
  const revokedEmail = "p4-revoked@example.invalid";
  const revokedInvite = await createInvite({ email: revokedEmail, displayName: "Synthetic Revoked" });
  const revokedToken = tokenFromLink(revokedInvite.json.invitationLink);
  const stored = await Invitation.findOne({ emailNormalized: revokedEmail });
  const revoke = await request("POST", `/api/v1/auth/invitations/${stored._id}/revoke`, { body: {} });
  assert.equal(revoke.status, 204);
  const revokedAccept = await request("POST", "/api/v1/auth/invitations/accept", {
    cookie: null, body: { token: revokedToken, email: revokedEmail, password: "synthetic-revoked-password-123" },
  });
  assert.equal(revokedAccept.status, 400);
  assert.equal(revokedAccept.json?.code, "INVITATION_INVALID");
  assert.equal(await AuditLog.countDocuments({ action: "INVITATION_REVOKED" }), 1);

  const expiredEmail = "p4-expired@example.invalid";
  const expiredInvite = await createInvite({ email: expiredEmail, displayName: "Synthetic Expired" });
  const expiredToken = tokenFromLink(expiredInvite.json.invitationLink);
  await Invitation.updateOne({ emailNormalized: expiredEmail }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  const expiredAccept = await request("POST", "/api/v1/auth/invitations/accept", {
    cookie: null, body: { token: expiredToken, email: expiredEmail, password: "synthetic-expired-password-123" },
  });
  assert.equal(expiredAccept.status, 400);
  assert.equal(expiredAccept.json?.code, "INVITATION_INVALID");

  const replayEmail = "p4-replay@example.invalid";
  const replayInvite = await createInvite({ email: replayEmail, displayName: "Synthetic Replay" });
  const replayToken = tokenFromLink(replayInvite.json.invitationLink);
  const acceptBody = { token: replayToken, email: replayEmail, password: "synthetic-replay-password-123" };
  assert.equal((await request("POST", "/api/v1/auth/invitations/accept", { cookie: null, body: acceptBody })).status, 201);
  const replay = await request("POST", "/api/v1/auth/invitations/accept", { cookie: null, body: acceptBody });
  assert.equal(replay.status, 400);
  assert.equal(replay.json?.code, "INVITATION_INVALID");
});

test("resend revokes the previous token and issues one replacement with auditable status", async () => {
  const email = "p4-resend@example.invalid";
  const created = await createInvite({ email, displayName: "Synthetic Resend" });
  const oldToken = tokenFromLink(created.json.invitationLink);
  const oldInvitation = await Invitation.findOne({ emailNormalized: email });
  const resent = await request("POST", `/api/v1/auth/invitations/${oldInvitation._id}/resend`, { body: {} });
  assert.equal(resent.status, 202);
  assert.equal(resent.headers["cache-control"], "no-store");
  const newToken = tokenFromLink(resent.json.invitationLink);
  assert.ok(newToken && newToken !== oldToken);
  const oldRow = await Invitation.findById(oldInvitation._id);
  const newRow = await Invitation.findOne({ emailNormalized: email, revokedAt: null, acceptedAt: null }).select("+tokenHash");
  assert.ok(oldRow.revokedAt);
  assert.ok(newRow);
  assert.ok(newRow.tokenHash === hashToken(newToken));
  const oldAccept = await request("POST", "/api/v1/auth/invitations/accept", {
    cookie: null, body: { token: oldToken, email, password: "synthetic-resend-password-123" },
  });
  assert.equal(oldAccept.status, 400);
  const newAccept = await request("POST", "/api/v1/auth/invitations/accept", {
    cookie: null, body: { token: newToken, email, password: "synthetic-resend-password-123" },
  });
  assert.equal(newAccept.status, 201);
  assert.equal(await AuditLog.countDocuments({ action: "INVITATION_CREATED" }), 1);
  assert.equal(await AuditLog.countDocuments({ action: "INVITATION_RESEND_REQUESTED" }), 1);
  assert.equal(await AuditLog.countDocuments({ action: "INVITATION_MANUAL_LINK_ISSUED" }), 2);
});

test("failed resend leaves no usable replacement and records failure", async () => {
  const email = "p4-resend-failed@example.invalid";
  const first = await createInvite({ email, displayName: "Synthetic Failed Resend" });
  const original = await Invitation.findOne({ emailNormalized: email });
  process.env.SECURITY_EMAIL_ENDPOINT = EMAIL_ENDPOINT;
  process.env.SECURITY_EMAIL_API_KEY = "synthetic-provider-key";
  providerMode = "failure";
  const response = await request("POST", `/api/v1/auth/invitations/${original._id}/resend`, { body: {} });
  assert.equal(response.status, 503);
  assert.equal(response.json?.invitationLink, undefined);
  const rows = await Invitation.find({ emailNormalized: email });
  assert.equal(rows.length, 2);
  assert.ok(rows.every((row) => row.revokedAt));
  const failure = await AuditLog.find({ action: "INVITATION_DELIVERY_FAILED" }).lean();
  assert.equal(failure.length, 1);
  assert.equal(failure[0].outcome, "FAILURE");
  assert.equal(await Invitation.countDocuments({ emailNormalized: email, acceptedAt: null, revokedAt: null, expiresAt: { $gt: new Date() } }), 0);
});

test("QC history is reachable and exposes only assigned project/sub-project revisions with minimal fields", async () => {
  const qcUser = await User.create({
    name: "Synthetic QC Reviewer",
    emailNormalized: "p4-qc-history@example.invalid",
    passwordHash: await hashPassword("synthetic-qc-history-password-123"),
    role: "QC",
    accountStatus: "Active",
  });
  const qcEmployee = await Employee.create({
    employeeId: "P402A-QC-HISTORY",
    firstName: "Synthetic",
    lastName: "QC Reviewer",
    email: "p4-qc-history@example.invalid",
    userId: qcUser._id,
  });
  const qcCookie = await createSession({ userId: qcUser._id, expiresAt: new Date(Date.now() + 60_000) });
  const today = new Date().toISOString().slice(0, 10);
  const project = await Project.create({
    projectCode: "P402A-QC-PROJECT",
    projectName: "Synthetic QC Project",
    clientName: "Synthetic Client",
    status: "Active",
  });
  const assignedSubProject = await SubProject.create({
    projectId: project._id,
    subProjectCode: "P402A-QC-SUB-ASSIGNED",
    subProjectName: "Assigned Subproject",
    unitCode: "pages",
    status: "Active",
    effectiveStartDate: today,
  });
  const unassignedSubProject = await SubProject.create({
    projectId: project._id,
    subProjectCode: "P402A-QC-SUB-UNASSIGNED",
    subProjectName: "Unassigned Subproject",
    unitCode: "pages",
    status: "Active",
    effectiveStartDate: today,
  });
  await EmployeeAssignment.create({
    employeeRecordId: qcEmployee._id,
    projectId: project._id,
    subProjectId: assignedSubProject._id,
    workingCalendarId: new mongoose.Types.ObjectId(),
    effectiveStartDate: today,
    target: "100",
    unitCode: "pages",
    status: "Active",
    assignedByUserId: adminUser._id,
  });
  const assignedRevision = await ProductionRevision.create({
    productionRecordId: new mongoose.Types.ObjectId(),
    revisionNumber: 1,
    employeeRecordId: new mongoose.Types.ObjectId(),
    assignmentId: new mongoose.Types.ObjectId(),
    projectId: project._id,
    subProjectId: assignedSubProject._id,
    productionDate: today,
    targetQuantity: "100",
    targetRevisionId: new mongoose.Types.ObjectId(),
    submittedQuantity: "25",
    unitCode: "pages",
    employeeRemarks: "synthetic private remark",
    submissionStatus: "Submitted",
    submittedByUserId: new mongoose.Types.ObjectId(),
    submittedAt: new Date(),
    revisionReason: "synthetic private reason",
  });
  await ProductionRevision.create({
    productionRecordId: new mongoose.Types.ObjectId(),
    revisionNumber: 1,
    employeeRecordId: new mongoose.Types.ObjectId(),
    assignmentId: new mongoose.Types.ObjectId(),
    projectId: project._id,
    subProjectId: unassignedSubProject._id,
    productionDate: today,
    targetQuantity: "100",
    targetRevisionId: new mongoose.Types.ObjectId(),
    submittedQuantity: "75",
    unitCode: "pages",
    employeeRemarks: "must remain outside QC scope",
    submissionStatus: "Submitted",
    submittedByUserId: new mongoose.Types.ObjectId(),
    submittedAt: new Date(),
    revisionReason: "must not be disclosed",
  });

  const response = await request("GET", "/api/v1/production/history?page=1&limit=50", { cookie: qcCookie });
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(response.json?.data?.items));
  assert.equal(response.json.data.total, 1);
  assert.equal(response.json.data.items.length, 1);
  const [item] = response.json.data.items;
  assert.equal(String(item.productionRecordId), String(assignedRevision.productionRecordId));
  assert.deepEqual(Object.keys(item).sort(), [
    "_id", "productionDate", "productionRecordId", "revisionNumber",
    "submissionStatus", "submittedAt", "submittedQuantity", "unitCode", "updatedAt",
  ].sort());
  for (const field of ["employeeRecordId", "assignmentId", "projectId", "subProjectId", "targetQuantity", "targetRevisionId", "employeeRemarks", "submittedByUserId", "revisionReason"]) {
    assert.equal(Object.hasOwn(item, field), false, `QC history must omit ${field}`);
  }

  const adminResponse = await request("GET", "/api/v1/production/history?page=1&limit=50", { cookie: adminCookie });
  assert.equal(adminResponse.status, 200);
  assert.equal(adminResponse.json?.data?.total, 2);
  assert.ok(adminResponse.json.data.items.some((revision) => revision.employeeRemarks === "synthetic private remark"), "Admin retains the existing full history projection");
});

test("QC history with no current assignments returns an empty page, never all revisions", async () => {
  const qcUser = await User.create({
    name: "Synthetic Unassigned QC",
    emailNormalized: "p4-qc-unassigned@example.invalid",
    passwordHash: await hashPassword("synthetic-qc-unassigned-password-123"),
    role: "QC",
    accountStatus: "Active",
  });
  const qcEmployee = await Employee.create({
    employeeId: "P402A-QC-UNASSIGNED",
    firstName: "Synthetic",
    lastName: "Unassigned QC",
    email: "p4-qc-unassigned@example.invalid",
    userId: qcUser._id,
  });
  const qcCookie = await createSession({ userId: qcUser._id, expiresAt: new Date(Date.now() + 60_000) });
  const today = new Date().toISOString().slice(0, 10);
  const project = await Project.create({
    projectCode: "P402A-QC-UNASSIGNED-PROJECT",
    projectName: "Synthetic Unassigned Project",
    clientName: "Synthetic Client",
    status: "Active",
  });
  const subProject = await SubProject.create({
    projectId: project._id,
    subProjectCode: "P402A-QC-UNASSIGNED-SUB",
    subProjectName: "Unassigned Subproject",
    unitCode: "pages",
    status: "Active",
    effectiveStartDate: today,
  });
  await ProductionRevision.create({
    productionRecordId: new mongoose.Types.ObjectId(),
    revisionNumber: 1,
    employeeRecordId: new mongoose.Types.ObjectId(),
    assignmentId: new mongoose.Types.ObjectId(),
    projectId: project._id,
    subProjectId: subProject._id,
    productionDate: today,
    targetQuantity: "100",
    targetRevisionId: new mongoose.Types.ObjectId(),
    submittedQuantity: "75",
    unitCode: "pages",
    submissionStatus: "Submitted",
    submittedByUserId: new mongoose.Types.ObjectId(),
    submittedAt: new Date(),
  });
  assert.ok(qcEmployee);

  const response = await request("GET", "/api/v1/production/history?page=1&limit=50", { cookie: qcCookie });
  assert.equal(response.status, 200);
  assert.deepEqual(response.json?.data?.items, []);
  assert.equal(response.json?.data?.total, 0);
  assert.equal(response.json?.data?.page, 1);
  assert.equal(response.json?.data?.limit, 50);
  assert.equal(response.json?.data?.pages, 0);
});

test("QC history filters exact current assignment pairs, policy dates, hostile filters, and pagination", async () => {
  const qcUser = await User.create({
    name: "Synthetic QC Policy Reviewer",
    emailNormalized: "p4-qc-policy@example.invalid",
    passwordHash: await hashPassword("synthetic-qc-policy-password-123"),
    role: "QC",
    accountStatus: "Active",
  });
  const qcEmployee = await Employee.create({
    employeeId: "P402A-QC-POLICY",
    firstName: "Synthetic",
    lastName: "QC Policy",
    email: "p4-qc-policy@example.invalid",
    userId: qcUser._id,
  });
  const qcCookie = await createSession({ userId: qcUser._id, expiresAt: new Date(Date.now() + 60_000) });
  const today = new Date().toISOString().slice(0, 10);
  const shiftDate = (date, days) => {
    const value = new Date(`${date}T00:00:00.000Z`);
    value.setUTCDate(value.getUTCDate() + days);
    return value.toISOString().slice(0, 10);
  };
  const makePair = async (suffix) => {
    const project = await Project.create({
      projectCode: `P402A-POLICY-P-${suffix}`,
      projectName: `Synthetic Policy Project ${suffix}`,
      clientName: "Synthetic Client",
      status: "Active",
    });
    const subProject = await SubProject.create({
      projectId: project._id,
      subProjectCode: `P402A-POLICY-S-${suffix}`,
      subProjectName: `Synthetic Policy Subproject ${suffix}`,
      unitCode: "pages",
      status: "Active",
      effectiveStartDate: "2020-01-01",
    });
    return { projectId: project._id, subProjectId: subProject._id };
  };
  const [pairA, pairB, pairExpired, pairInactive, pairFuture, pairUnassigned] = await Promise.all(
    ["A", "B", "EXPIRED", "INACTIVE", "FUTURE", "UNASSIGNED"].map(makePair),
  );
  const addAssignment = (pair, status, effectiveStartDate, effectiveEndDate) => EmployeeAssignment.create({
    employeeRecordId: qcEmployee._id,
    projectId: pair.projectId,
    subProjectId: pair.subProjectId,
    workingCalendarId: new mongoose.Types.ObjectId(),
    effectiveStartDate,
    ...(effectiveEndDate ? { effectiveEndDate } : {}),
    target: "100",
    unitCode: "pages",
    status,
    assignedByUserId: adminUser._id,
  });
  await Promise.all([
    addAssignment(pairA, "Active", "2020-01-01"),
    addAssignment(pairB, "Scheduled", today, today),
    addAssignment(pairExpired, "Active", "2020-01-01", shiftDate(today, -1)),
    addAssignment(pairInactive, "Inactive", "2020-01-01"),
    addAssignment(pairFuture, "Scheduled", shiftDate(today, 1)),
  ]);
  const makeRevision = (pair, revisionNumber, productionDate) => ProductionRevision.create({
    productionRecordId: new mongoose.Types.ObjectId(),
    revisionNumber,
    employeeRecordId: new mongoose.Types.ObjectId(),
    assignmentId: new mongoose.Types.ObjectId(),
    projectId: pair.projectId,
    subProjectId: pair.subProjectId,
    productionDate,
    targetQuantity: "100",
    targetRevisionId: new mongoose.Types.ObjectId(),
    submittedQuantity: "25",
    unitCode: "pages",
    employeeRemarks: `synthetic remark ${revisionNumber}`,
    submissionStatus: "Submitted",
    submittedByUserId: new mongoose.Types.ObjectId(),
    submittedAt: new Date(),
    revisionReason: `synthetic reason ${revisionNumber}`,
  });
  await Promise.all([
    makeRevision(pairA, 9, today),
    makeRevision(pairB, 8, today),
    makeRevision(pairA, 1, "2024-01-02"),
    makeRevision({ projectId: pairA.projectId, subProjectId: pairB.subProjectId }, 7, today),
    makeRevision({ projectId: pairB.projectId, subProjectId: pairA.subProjectId }, 6, today),
    makeRevision(pairExpired, 5, today),
    makeRevision(pairInactive, 4, today),
    makeRevision(pairFuture, 3, today),
    makeRevision(pairUnassigned, 2, today),
  ]);

  const firstPage = await request(
    "GET",
    `/api/v1/production/history?page=1&limit=2&employeeRecordId=${pairUnassigned.projectId}&projectId=${pairUnassigned.projectId}&subProjectId=${pairUnassigned.subProjectId}&%24or%5B0%5D%5BprojectId%5D=${pairUnassigned.projectId}`,
    { cookie: qcCookie },
  );
  assert.equal(firstPage.status, 200);
  assert.equal(firstPage.json.data.total, 3);
  assert.equal(firstPage.json.data.pages, 2);
  assert.deepEqual(firstPage.json.data.items.map((item) => item.revisionNumber), [9, 8]);

  const secondPage = await request("GET", "/api/v1/production/history?page=2&limit=2", { cookie: qcCookie });
  assert.equal(secondPage.status, 200);
  assert.equal(secondPage.json.data.total, 3);
  assert.equal(secondPage.json.data.pages, 2);
  assert.deepEqual(secondPage.json.data.items.map((item) => item.revisionNumber), [1]);
});

test("QC history with no linked employee returns an empty page", async () => {
  const qcUser = await User.create({
    name: "Synthetic QC Without Employee",
    emailNormalized: "p4-qc-no-employee@example.invalid",
    passwordHash: await hashPassword("synthetic-qc-no-employee-password-123"),
    role: "QC",
    accountStatus: "Active",
  });
  const cookie = await createSession({ userId: qcUser._id, expiresAt: new Date(Date.now() + 60_000) });

  const response = await request("GET", "/api/v1/production/history", { cookie });

  assert.equal(response.status, 200);
  assert.deepEqual(response.json.data.items, []);
  assert.equal(response.json.data.total, 0);
  assert.equal(response.json.data.pages, 0);
});

test("production history rejects HR, PM, and Employee roles", async () => {
  for (const role of ["HR", "Project Manager", "Employee"]) {
    const user = await User.create({
      name: `Synthetic ${role}`,
      emailNormalized: `p4-history-wrong-${role.toLowerCase().replaceAll(" ", "-")}@example.invalid`,
      passwordHash: await hashPassword("synthetic-history-wrong-role-password-123"),
      role,
      accountStatus: "Active",
    });
    const cookie = await createSession({ userId: user._id, expiresAt: new Date(Date.now() + 60_000) });
    const response = await request("GET", "/api/v1/production/history?page=1&limit=50", { cookie });
    assert.equal(response.status, 403, `${role} must not read the QC history route`);
    assert.equal(response.json?.code, "FORBIDDEN");
  }
});

test("simultaneous acceptance has one transaction winner and no partial account/link state", async () => {
  const email = "p4-concurrent@example.invalid";
  const employee = await createEmployee({ suffix: "concurrent", email });
  const created = await createInvite({ email, role: "Employee", employeeRecordId: employee._id });
  const token = tokenFromLink(created.json.invitationLink);
  const body = { token, email, password: "synthetic-concurrent-password-123" };
  const results = await Promise.all([
    request("POST", "/api/v1/auth/invitations/accept", { cookie: null, body }),
    request("POST", "/api/v1/auth/invitations/accept", { cookie: null, body }),
  ]);
  assert.equal(results.filter((result) => result.status === 201).length, 1);
  assert.ok(results.every((result) => [201, 400, 409].includes(result.status)));
  assert.equal(await User.countDocuments({ emailNormalized: email }), 1);
  const linkedEmployee = await Employee.findById(employee._id);
  assert.ok(linkedEmployee.userId);
  assert.equal(await User.countDocuments({ _id: linkedEmployee.userId }), 1);
  const invitation = await Invitation.findOne({ emailNormalized: email });
  assert.ok(invitation.acceptedAt);
  assert.equal(await AuditLog.countDocuments({ action: "INVITATION_ACCEPTED" }), 1);
});

test("configured provider failure returns 503, revokes invitation and never logs the token", async () => {
  process.env.SECURITY_EMAIL_ENDPOINT = EMAIL_ENDPOINT;
  process.env.SECURITY_EMAIL_API_KEY = "synthetic-provider-key";
  providerMode = "failure";
  const errors = [];
  const originalError = console.error;
  console.error = (...args) => errors.push(args.map(String).join(" "));
  try {
    const email = "p4-provider-failure@example.invalid";
    const response = await createInvite({ email, role: "Employee", displayName: "Synthetic Failure" });
    assert.equal(response.status, 503);
    assert.deepEqual(response.json, {
      success: false,
      code: "INTERNAL_ERROR",
      message: "The request could not be completed.",
    });
    const providerPayload = JSON.parse(providerCalls[0].body);
    const token = tokenFromLink(providerPayload.text.split(" ").at(-1));
    assert.ok(token);
    const invitation = await Invitation.findOne({ emailNormalized: email }).select("+tokenHash").lean();
    assert.ok(invitation?.revokedAt, "Failed delivery must revoke the invitation");
    assert.equal(invitation.tokenHash, hashToken(token));
    assert.equal(JSON.stringify(invitation).includes(token), false);
    assert.equal(await AuditLog.countDocuments({ action: "INVITATION_CREATED" }), 1);
    const failed = await AuditLog.find({ action: "INVITATION_DELIVERY_FAILED" }).lean();
    assert.equal(failed.length, 1);
    assert.equal(failed[0].outcome, "FAILURE");
    assert.equal(await AuditLog.countDocuments({ action: "INVITATION_MANUAL_LINK_ISSUED" }), 0);
    assert.equal(errors.join("\n").includes(token), false);
    assert.equal(JSON.stringify(await AuditLog.find({}).lean()).includes(token), false);
  } finally {
    console.error = originalError;
  }
});
