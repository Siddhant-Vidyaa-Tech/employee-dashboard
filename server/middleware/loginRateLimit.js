const crypto = require("node:crypto");
const { hashedKey } = require("../services/rateLimitService");

function createLoginRateLimit({ limit = 5, windowMs = 15 * 60 * 1000, now = Date.now, env = process.env, scope = "login" } = {}) {
  const attempts = new Map();

  async function consumeLocal(key) {
    const time = now();
    for (const [trackedKey, attempt] of attempts) {if (attempt.resetAt <= time) {attempts.delete(trackedKey);}}
    const current = attempts.get(key);
    if (!current || current.resetAt <= time) {
      attempts.set(key, { count: 1, resetAt: time + windowMs });
      return { allowed: true, retryAfterSeconds: Math.ceil(windowMs / 1000) };
    }
    current.count += 1;
    return {
      allowed: current.count <= limit,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - time) / 1000)),
    };
  }

  return async function loginRateLimit(req, res, next) {
    try {
      const normalizedEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      const ip = String(req.ip || req.socket?.remoteAddress || "unknown");
      const keys = [`${scope}:ip:${hashedKey(ip)}`];
      if (normalizedEmail) {keys.push(`${scope}:account:${hashedKey(normalizedEmail)}`);}

      const sharedLimiter = req.app?.locals?.authRateLimiter;
      const localEnvironment = env.NODE_ENV === "development" || env.NODE_ENV === "test" || env.NODE_ENV === "staging";
      if (!localEnvironment && !sharedLimiter) {
        return res.status(503).json({ success: false, code: "LOGIN_RATE_LIMITER_UNAVAILABLE", message: "Sign-in is temporarily unavailable." });
      }

      let retryAfterSeconds = 0;
      for (const key of keys) {
        const result = sharedLimiter
          ? await sharedLimiter.consume({ key, limit, windowMs })
          : await consumeLocal(key);
        if (!result?.allowed) {retryAfterSeconds = Math.max(retryAfterSeconds, result?.retryAfterSeconds || 1);}
      }
      if (retryAfterSeconds) {
        res.setHeader("Retry-After", String(retryAfterSeconds));
        return res.status(429).json({ success: false, code: "LOGIN_RATE_LIMITED", message: "Too many sign-in attempts. Try again later." });
      }
      return next();
    } catch (error) {
      if (env.NODE_ENV !== "development" && env.NODE_ENV !== "test" && env.NODE_ENV !== "staging") {
        return res.status(503).json({ success: false, code: "LOGIN_RATE_LIMITER_UNAVAILABLE", message: "Sign-in is temporarily unavailable." });
      }
      // Staging/dev/test: shared limiter unavailable — fall back to in-memory
      // rate limiting instead of failing the request. Surface the issue in logs
      // for operators without masking it silently.
      console.error("Shared rate limiter unavailable, falling back to in-memory:", {
        error: error?.message || String(error),
      });
      let retryAfterSeconds = 0;
      for (const key of keys) {
        const result = await consumeLocal(key);
        if (!result?.allowed) {retryAfterSeconds = Math.max(retryAfterSeconds, result?.retryAfterSeconds || 1);}
      }
      if (retryAfterSeconds) {
        res.setHeader("Retry-After", String(retryAfterSeconds));
        return res.status(429).json({ success: false, code: "LOGIN_RATE_LIMITED", message: "Too many sign-in attempts. Try again later." });
      }
      return next();
    }
  };
}

module.exports = { createLoginRateLimit, hashedKey };
