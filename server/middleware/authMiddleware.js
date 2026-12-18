const { hashToken } = require("../services/authService");
const Session = require("../models/Session");
const User = require("../models/User");
const { revokeUserSessionsAndAudit } = require("../services/accountLifecycleService");
const { hasPermission } = require("../config/permissions");
const { COOKIE_NAME, COOKIE_OPTIONS } = require("../config/sessionCookie");

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);
}

async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[COOKIE_NAME];
    if (typeof token !== "string" || token.length < 20) {
      return res.status(401).json({ success: false, code: "UNAUTHENTICATED", message: "Sign in is required." });
    }

    const session = await Session.findOne({
      tokenHash: hashToken(token),
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    });
    if (!session) {
      clearSessionCookie(res);
      return res.status(401).json({ success: false, code: "SESSION_INVALID", message: "Your session is no longer valid." });
    }

    const user = await User.findById(session.userId);
    if (!user || user.accountStatus !== "Active" || !User.ROLES.includes(user.role)) {
      if (user) {await revokeUserSessionsAndAudit({ userId: user._id });}
      else {await Session.updateOne({ _id: session._id, revokedAt: null }, { $set: { revokedAt: new Date() } });}
      clearSessionCookie(res);
      return res.status(401).json({ success: false, code: "ACCOUNT_INACTIVE", message: "Your account is unavailable." });
    }

    req.auth = { userId: user._id, role: user.role, sessionId: session._id };
    req.user = user;
    await Session.updateOne({ _id: session._id }, { $set: { lastSeenAt: new Date() } });
    return next();
  } catch (error) {
    return next(error);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.auth) {return res.status(401).json({ success: false, code: "UNAUTHENTICATED", message: "Sign in is required." });}
    if (!roles.includes(req.auth.role)) {
      return res.status(403).json({ success: false, code: "FORBIDDEN", message: "You do not have access to this action." });
    }
    return next();
  };
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.auth) {return res.status(401).json({ success: false, code: "UNAUTHENTICATED", message: "Sign in is required." });}
    if (!hasPermission(req.auth.role, permission)) {
      return res.status(403).json({ success: false, code: "FORBIDDEN", message: "You do not have access to this action." });
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole, requirePermission };
