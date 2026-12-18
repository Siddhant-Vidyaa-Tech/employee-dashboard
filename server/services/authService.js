const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Session = require("../models/Session");

const TOKEN_BYTES = 32;
const BCRYPT_COST = 12;
const DEFAULT_SESSION_TTL_SECONDS = 8 * 60 * 60;
const VALID_ROLES = new Set(["Admin", "HR", "Project Manager", "QC", "Employee"]);
let dummyPasswordHashPromise;

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function hashPassword(password) {
  validatePassword(password);
  return bcrypt.hash(password, BCRYPT_COST);
}

function validatePassword(password) {
  if (typeof password !== "string") {throw new Error("Password must be text");}
  const bytes = Buffer.byteLength(password, "utf8");
  if (password.length < 15 || bytes > 72) {throw new Error("Password must be at least 15 characters and no more than 72 UTF-8 bytes");}
}

async function performDummyPasswordCheck(password, passwordVerifier = bcrypt.compare) {
  if (!dummyPasswordHashPromise) {
    const randomPassword = crypto.randomBytes(32).toString("base64url");
    dummyPasswordHashPromise = bcrypt.hash(randomPassword, BCRYPT_COST);
  }
  const dummyHash = await dummyPasswordHashPromise;
  if (typeof password === "string" && Buffer.byteLength(password, "utf8") <= 72) {
    await passwordVerifier(password, dummyHash);
  }
}

function getSessionTtlSeconds(env = process.env) {
  const value = env.SESSION_TTL_SECONDS;
  if (value === undefined || value === "") {return DEFAULT_SESSION_TTL_SECONDS;}
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 300 || parsed > 86400) {
    throw new Error("SESSION_TTL_SECONDS must be an integer from 300 to 86400");
  }
  return parsed;
}

async function verifyCredentials({ email, password, userModel = User, passwordVerifier = bcrypt.compare }) {
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!normalizedEmail || typeof password !== "string") {return null;}
  const users = await userModel.find({ emailNormalized: normalizedEmail }).limit(2).select("+passwordHash");
  if (users.length !== 1) {
    await performDummyPasswordCheck(password, passwordVerifier);
    return null;
  }
  const user = users[0];
  if (!user || user.accountStatus !== "Active" || !VALID_ROLES.has(user.role)) {
    await performDummyPasswordCheck(password, passwordVerifier);
    return null;
  }
  if (typeof user.passwordHash !== "string" || !await passwordVerifier(password, user.passwordHash)) {return null;}
  return user;
}

async function createSession({ userId, expiresAt, metadata, sessionModel = Session }) {
  const token = crypto.randomBytes(TOKEN_BYTES).toString("base64url");
  const now = new Date();
  await sessionModel.create({
    userId,
    tokenHash: hashToken(token),
    createdAt: now,
    expiresAt,
    lastSeenAt: now,
    metadata,
  });
  return token;
}

async function revokeSession(token, { sessionModel = Session } = {}) {
  if (typeof token !== "string" || token.length < 20) {return;}
  await sessionModel.updateOne(
    { tokenHash: hashToken(token), revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

async function revokeUserSessions(userId, { sessionModel = Session, now = new Date(), session } = {}) {
  return sessionModel.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: now } },
    session ? { session } : undefined
  );
}

module.exports = {
  BCRYPT_COST,
  DEFAULT_SESSION_TTL_SECONDS,
  hashToken,
  hashPassword,
  validatePassword,
  getSessionTtlSeconds,
  verifyCredentials,
  createSession,
  revokeSession,
  revokeUserSessions,
};
