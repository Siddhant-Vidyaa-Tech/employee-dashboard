const { verifyCredentials, createSession, getSessionTtlSeconds, revokeSession, hashToken, DEFAULT_SESSION_TTL_SECONDS } = require("../services/authService");
const Session = require("../models/Session");
const { recordAuthEvent } = require("../services/auditService");
const { COOKIE_NAME, COOKIE_OPTIONS } = require("../config/sessionCookie");
const { ensureLoginEmailIndexCompatible } = require("../services/userIndexGuard");
const { ensureSessionTokenIndex } = require("../services/authIndexGuard");

function anonymizeIp(value) {
  const ip = String(value || "");
  if (ip.includes(".")) {return ip.split(".").slice(0, 3).join(".") + ".0";}
  if (ip.includes(":")) {return ip.split(":").slice(0, 4).join(":") + "::";}
  return "";
}

function serializeUser(user) {
  return {
    id: String(user._id),
    name: user.name || "",
    email: user.emailNormalized,
    role: user.role,
    employeeId: user.employeeId || null,
  };
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== "string" || email.length > 254 || typeof password !== "string" || password.length < 15 || Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({ success: false, code: "INVALID_CREDENTIALS", message: "Enter a valid email and password." });
    }

    await ensureLoginEmailIndexCompatible();
    await ensureSessionTokenIndex();
    const user = await verifyCredentials({ email, password });
    if (!user) {
      await recordAuthEvent({ action: "LOGIN_FAILED", outcome: "FAILURE", contextCode: "INVALID_CREDENTIALS", correlationId: req.get("x-request-id") });
      return res.status(401).json({ success: false, code: "INVALID_CREDENTIALS", message: "Email or password was not accepted." });
    }

    let ttlSeconds;
    try {
      ttlSeconds = getSessionTtlSeconds();
    } catch (ttlError) {
      // A malformed SESSION_TTL_SECONDS must not take down every login.
      // Surface the configuration problem in the logs, then fall back to the
      // safe default TTL instead of returning 500 on every sign-in attempt.
      console.error("Invalid SESSION_TTL_SECONDS; falling back to default session TTL:", {
        error: ttlError?.message || String(ttlError),
      });
      ttlSeconds = DEFAULT_SESSION_TTL_SECONDS;
    }
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const token = await createSession({
      userId: user._id,
      expiresAt,
      metadata: {
        userAgent: String(req.get("user-agent") || "").slice(0, 300),
        ipPrefix: anonymizeIp(req.ip),
      },
    });
    try {
      await recordAuthEvent({ userId: user._id, action: "LOGIN_SUCCEEDED", contextCode: "SESSION_CREATED", correlationId: req.get("x-request-id") });
    } catch (auditError) {
      await revokeSession(token);
      throw auditError;
    }
    res.cookie(COOKIE_NAME, token, { ...COOKIE_OPTIONS, maxAge: ttlSeconds * 1000, expires: expiresAt });
    return res.json({ success: true, user: serializeUser(user) });
  } catch (error) {
    return next(error);
  }
}

async function logout(req, res, next) {
  try {
    const token = req.cookies?.[COOKIE_NAME];
    const session = typeof token === "string" ? await Session.findOne({ tokenHash: hashToken(token) }) : null;
    await revokeSession(token);
    if (session?.userId) {await recordAuthEvent({ userId: session.userId, action: "LOGOUT", contextCode: "SESSION_REVOKED" });}
    res.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}

function currentSession(req, res) {
  return res.json({ success: true, user: serializeUser(req.user) });
}

async function disablePublicRegistration(_req, res) {
  return res.status(403).json({ success: false, code: "INVITATION_REQUIRED", message: "Public account registration is disabled." });
}

module.exports = { login, logout, currentSession, disablePublicRegistration, COOKIE_NAME, COOKIE_OPTIONS };
