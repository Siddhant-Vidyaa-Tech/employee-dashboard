const User = require("../models/User");

class ProvisioningBlockedError extends Error {
  constructor(message, code = "USER_INDEX_COMPATIBILITY_UNVERIFIED") {
    super(message);
    this.name = "ProvisioningBlockedError";
    this.code = code;
    this.status = 503;
  }
}

async function readUserIndexes(userModel = User) {
  try {
    return await userModel.collection.listIndexes().toArray();
  } catch {
    throw new ProvisioningBlockedError("User index metadata is unavailable; account provisioning is blocked.");
  }
}

function assertUserIndexesCompatible(indexes) {
  const normalizedEmailIndex = indexes.find(index =>
    index.key?.emailNormalized === 1 && Object.keys(index.key).length === 1 && index.unique === true
  );
  if (!normalizedEmailIndex || normalizedEmailIndex.partialFilterExpression || normalizedEmailIndex.sparse) {
    throw new ProvisioningBlockedError("A full unique emailNormalized index is required before account provisioning.");
  }

  const legacyEmployeeIdIndex = indexes.find(index =>
    index.key?.employeeId === 1 && Object.keys(index.key).length === 1 && index.unique === true
  );
  if (legacyEmployeeIdIndex && !legacyEmployeeIdIndex.sparse) {
    const filter = legacyEmployeeIdIndex.partialFilterExpression?.employeeId;
    const safePartial = filter && (filter.$type === "string" || filter.$exists === true);
    if (!safePartial) {
      throw new ProvisioningBlockedError("The legacy unique employeeId index may reject users without employeeId; account provisioning is blocked.");
    }
  }
  return true;
}

function assertLoginEmailIndexCompatible(indexes) {
  const normalizedEmailIndex = indexes.find(index =>
    index.key?.emailNormalized === 1 && Object.keys(index.key).length === 1 && index.unique === true
  );
  if (!normalizedEmailIndex || normalizedEmailIndex.partialFilterExpression || normalizedEmailIndex.sparse) {
    throw new ProvisioningBlockedError("A full unique emailNormalized index is required before login can be enabled.");
  }
  return true;
}

async function ensureUserIndexesCompatible(userModel = User) {
  return assertUserIndexesCompatible(await readUserIndexes(userModel));
}

async function ensureLoginEmailIndexCompatible(userModel = User) {
  return assertLoginEmailIndexCompatible(await readUserIndexes(userModel));
}

module.exports = { ProvisioningBlockedError, readUserIndexes, assertUserIndexesCompatible, assertLoginEmailIndexCompatible, ensureUserIndexesCompatible, ensureLoginEmailIndexCompatible };
