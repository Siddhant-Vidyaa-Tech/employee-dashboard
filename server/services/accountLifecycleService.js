const Session = require("../models/Session");
const { revokeUserSessions } = require("./authService");
const { recordAuthEvent } = require("./auditService");

async function revokeUserSessionsAndAudit({ userId, action, sessionModel = Session }) {
  await revokeUserSessions(userId, { sessionModel });
  await recordAuthEvent({ userId, action, outcome: "SUCCESS", contextCode: "ALL_SESSIONS_REVOKED" });
}

async function onAccountSuspended(userId, { sessionModel = Session } = {}) {
  await revokeUserSessionsAndAudit({ userId, action: "ACCOUNT_SESSIONS_REVOKED", sessionModel });
}

module.exports = { revokeUserSessionsAndAudit, onAccountSuspended };
