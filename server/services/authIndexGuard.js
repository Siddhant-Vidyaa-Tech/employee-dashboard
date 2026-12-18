const Session = require("../models/Session");
const Invitation = require("../models/Invitation");
const PasswordReset = require("../models/PasswordReset");

class AuthStorageBlockedError extends Error {
  constructor(message) {
    super(message);
    this.name = "AuthStorageBlockedError";
    this.code = "AUTH_INDEX_COMPATIBILITY_UNVERIFIED";
    this.status = 503;
  }
}

async function indexesFor(model) {
  try { return await model.collection.listIndexes().toArray(); }
  catch { throw new AuthStorageBlockedError(`Required ${model.collection.collectionName} index metadata is unavailable.`); }
}

function hasUniqueFieldIndex(indexes, field) {
  return indexes.some(index => index.key?.[field] === 1 && Object.keys(index.key).length === 1 && index.unique === true);
}

function canonical(value) {
  if (Array.isArray(value)) {return value.map(canonical);}
  if (value && typeof value === "object") {return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));}
  return value;
}

async function ensureSessionTokenIndex() {
  if (!hasUniqueFieldIndex(await indexesFor(Session), "tokenHash")) {throw new AuthStorageBlockedError("A unique Session.tokenHash index is required before login is enabled.");}
}

async function ensureInvitationIndexes() {
  const indexes = await indexesFor(Invitation);
  if (!hasUniqueFieldIndex(indexes, "tokenHash")) {throw new AuthStorageBlockedError("A unique Invitation.tokenHash index is required.");}
  const emailIndex = indexes.find(index => index.key?.emailNormalized === 1 && Object.keys(index.key).length === 1 && index.unique === true);
  if (!emailIndex || JSON.stringify(canonical(emailIndex.partialFilterExpression)) !== JSON.stringify(canonical({ acceptedAt: null, revokedAt: null }))) {
    throw new AuthStorageBlockedError("The one-open-invitation-per-email unique partial index is required.");
  }
}

async function ensurePasswordResetIndex() {
  if (!hasUniqueFieldIndex(await indexesFor(PasswordReset), "tokenHash")) {throw new AuthStorageBlockedError("A unique PasswordReset.tokenHash index is required.");}
}

module.exports = { AuthStorageBlockedError, ensureSessionTokenIndex, ensureInvitationIndexes, ensurePasswordResetIndex };
