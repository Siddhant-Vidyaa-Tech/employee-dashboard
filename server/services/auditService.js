const mongoose = require("mongoose");
const AuditLog = require("../models/AuditLog");

async function recordAuthEvent({ action, userId, outcome = "SUCCESS", contextCode, correlationId, session }) {
  const actorType = userId ? "User" : "System";
  const entityId = userId || new mongoose.Types.ObjectId();
  const payload = {
    actorType,
    ...(userId ? { actorUserId: userId } : {}),
    action,
    entityType: "Authentication",
    entityId,
    occurredAt: new Date(),
    ...(typeof correlationId === "string" ? { correlationId: correlationId.slice(0, 100) } : {}),
    outcome,
    ...(contextCode ? { redactedChangeMetadata: { contextCode } } : {}),
  };
  return AuditLog.create(session ? [payload] : payload, session ? { session } : undefined);
}

module.exports = { recordAuthEvent };
