// server/services/rateLimitService.js
// MongoDB-backed rate-limit counter service for login protection.
// Uses a single atomic findOneAndUpdate with aggregation pipeline per counter key:
//   - First upsert when counter doesn't exist (count = 1, resetAt = now + windowMs)
//   - Reset expired counter atomically (count = 1, resetAt = now + windowMs)
//   - Increment active counter atomically (count += 1, resetAt unchanged)
// All counter keys are hashed (HMAC-SHA256 with server-side secret) to prevent
// account enumeration through counter-key inspection.
// Development/test may use in-memory storage; production must use MongoDB.
// Fail-closed: MongoDB unavailable => login protection errors, never silently downgrades.
"use strict";

const mongoose = require("mongoose");
const crypto = require("node:crypto");

const RATE_LIMIT_SECRET =
  process.env.RATE_LIMIT_SECRET || "rate-limit-dev-secret-change-in-production";

const RateLimitCounterSchema = new mongoose.Schema(
  {
    _id: String, // "login:ip:<sha256>" or "login:account:<sha256>"
    count: { type: Number, default: 0 },
    resetAt: Date, // window expiry (TTL index auto-removes expired docs)
    updatedAt: Date, // last activity
  },
  { collection: "loginRateLimits" },
);

// TTL index: automatically delete expired counter documents.
RateLimitCounterSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

let RateLimitCounter;
try {
  RateLimitCounter = mongoose.model("RateLimitCounter");
} catch {
  RateLimitCounter = mongoose.model("RateLimitCounter", RateLimitCounterSchema);
}

function hashedKey(value, secret) {
  const hmac = crypto.createHmac("sha256", secret || RATE_LIMIT_SECRET);
  return hmac.update(String(value || "").trim().toLowerCase()).digest("hex");
}

function makeCounterKey(scope, type, value, secret) {
  return `${scope}:${type}:${hashedKey(value, secret)}`;
}

// Create a MongoDB-backed rate-limit service.
// Returns { consume({ key, limit, windowMs }) } -> { allowed, retryAfterSeconds }.
// `counterModel` is injected for testing; defaults to the Mongoose model.
async function createMongoRateLimitService({
  limit = 5,
  windowMs = 15 * 60 * 1000,
  scope = "login",
  counterModel,
} = {}) {
  const Counter = counterModel || RateLimitCounter;
  const now = () => new Date();

  async function consume({ key, limit: callLimit, windowMs: callWindowMs }) {
    const effectiveLimit = callLimit ?? limit;
    const effectiveWindowMs = callWindowMs ?? windowMs;
    const time = now();
    const resetAt = new Date(time.getTime() + effectiveWindowMs);

    const doc = await Counter.findOneAndUpdate(
      { _id: key },
      [
        {
          $set: {
            count: {
              $cond: {
                if: { $eq: [{ $type: "$count" }, "missing"] },
                then: 1,
                else: {
                  $cond: {
                    if: { $lte: ["$resetAt", "$$now"] },
                    then: 1,
                    else: { $add: ["$count", 1] },
                  },
                },
              },
            },
            resetAt: {
              $cond: {
                if: { $eq: [{ $type: "$count" }, "missing"] },
                then: "$$resetAt",
                else: {
                  $cond: {
                    if: { $lte: ["$resetAt", "$$now"] },
                    then: "$$resetAt",
                    else: "$resetAt",
                  },
                },
              },
            },
            updatedAt: "$$now",
          },
        },
      ],
      {
        upsert: true,
        new: true,
        let: { now: time, resetAt },
        updatePipeline: true,
      },
    );

    const count = doc.count ?? 1;
    const allowed = count <= effectiveLimit;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((resetAt.getTime() - time.getTime()) / 1000),
    );

    return { allowed, retryAfterSeconds };
  }

  return { consume };
}

// Attach a MongoDB-backed rate limiter to app.locals.authRateLimiter.
// Production: requires MongoDB connection; fails closed if unavailable.
// Development/test: falls back to in-memory (handled by loginRateLimit middleware).
async function attachMongoRateLimiter(app, { env = process.env } = {}) {
  const isProduction =
    env.NODE_ENV === "production";
  if (isProduction && mongoose.connection.readyState !== 1) {
    throw new Error(
      "MongoDB connection is required for production rate limiting",
    );
  }

  const limiter = await createMongoRateLimitService({ scope: "login" });
  app.locals.authRateLimiter = limiter;
  return limiter;
}

module.exports = {
  createMongoRateLimitService,
  attachMongoRateLimiter,
  makeCounterKey,
  hashedKey,
  RateLimitCounter,
};
