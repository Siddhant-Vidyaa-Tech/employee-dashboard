// EMS Cloudflare Worker entry point — non-production login rate limiter.
//
// This Worker adapts the EMS_LOGIN_IP_LIMITER and EMS_LOGIN_ACCOUNT_LIMITER
// Worker bindings via server/services/cloudflareLoginRateLimiter.js and
// enforces login rate limiting (5 attempts per 15-minute window) before
// requests reach the Express backend.
//
// Only hashed IP/account keys are ever passed to the bindings — raw IP
// addresses and email addresses never leave the request context.
//
// Routes that are not login POST requests pass through to the Express app
// via a service fetch (to be wired to the staging origin).

import {
  createCloudflareLoginRateLimiter,
  attachCloudflareLoginRateLimiter,
} from "../services/cloudflareLoginRateLimiter.js";
import app from "../app.js";

const LOGIN_PATH = "/api/auth/login";
const DEFAULT_LIMIT = 5;
const DEFAULT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const DEFAULT_RETRY_AFTER_SECONDS = 900;

function parseIntEnv(value, fallback) {
  const parsed = Number.parseInt(String(value || ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function sha256Hex(value) {
  const digest = globalThis.crypto.subtle.digestSync
    ? globalThis.crypto.subtle.digestSync("SHA-256", new TextEncoder().encode(value))
    : null;
  if (digest) {
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fallback for Workers runtimes without digestSync — subtle.digest is async.
  return null;
}

async function sha256HexAsync(value) {
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function makeFakeResponse() {
  const headers = {};
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { headers[name] = String(value); return this; },
    json(body) { this.body = JSON.stringify(body); return this; },
    getHeaders() { return headers; },
    getBody() { return this.body; },
  };
}

async function applyLoginRateLimit(limiter, request) {
  const headers = {};
  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {
    body = {};
  }

  const normalizedEmail =
    typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  // Use Cloudflare's connecting-ip header when available; never log raw IP.
  const ip = request.headers.get("cf-connecting-ip") || "unknown";

  const hashedIp = await sha256HexAsync(ip);
  const keys = [`login:ip:${hashedIp}`];

  if (normalizedEmail) {
    const hashedEmail = await sha256HexAsync(normalizedEmail);
    keys.push(`login:account:${hashedEmail}`);
  }

  let retryAfterSeconds = 0;
  for (const key of keys) {
    const result = await limiter.consume({ key });
    if (!result.allowed) {
      retryAfterSeconds = Math.max(retryAfterSeconds, result.retryAfterSeconds || 1);
    }
  }

  if (retryAfterSeconds > 0) {
    headers["Retry-After"] = String(retryAfterSeconds);
    headers["Content-Type"] = "application/json";
    return {
      status: 429,
      headers,
      body: JSON.stringify({
        success: false,
        code: "LOGIN_RATE_LIMITED",
        message: "Too many sign-in attempts. Try again later.",
      }),
    };
  }

  return null; // not rate limited
}

async function fetchHandler(request, env, ctx) {
  const url = new URL(request.url);

  // Attach the Cloudflare login rate limiter using the Worker bindings.
  // If either binding is missing, attachCloudflareLoginRateLimiter will
  // throw CloudflareRateLimiterUnavailableError — we catch that and fail
  // closed only in non-development environments.
  let limiter;
  try {
    limiter = attachCloudflareLoginRateLimiter(app, {
      EMS_LOGIN_IP_LIMITER: env.EMS_LOGIN_IP_LIMITER,
      EMS_LOGIN_ACCOUNT_LIMITER: env.EMS_LOGIN_ACCOUNT_LIMITER,
    });
  } catch {
    // Bindings not configured — fail closed with 503.
    return new Response(
      JSON.stringify({
        success: false,
        code: "LOGIN_RATE_LIMITER_UNAVAILABLE",
        message: "Sign-in is temporarily unavailable.",
      }),
      {
        status: 503,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  // Enforce rate limiting on login POST requests only.
  if (url.pathname === LOGIN_PATH && request.method === "POST") {
    const decision = await applyLoginRateLimit(limiter, request);
    if (decision) {
      return new Response(decision.body, {
        status: decision.status,
        headers: decision.headers,
      });
    }
    // Not rate limited — fall through to normal handling.
  }

  // Non-login requests pass through. In a production Worker this would be
  // forwarded to the staging origin via a service binding or fetch().
  return new Response(
    JSON.stringify({
      success: false,
      code: "NOT_IMPLEMENTED_BY_WORKER",
      message: "Worker entry point — rate-limiter binding verified; origin forwarding not configured in this build.",
    }),
    {
      status: 501,
      headers: { "Content-Type": "application/json" },
    },
  );
}

export default fetchHandler;
export { fetchHandler as fetch };

// Export helpers for testing.
export { applyLoginRateLimit, sha256HexAsync, makeFakeResponse, DEFAULT_LIMIT, DEFAULT_WINDOW_MS, DEFAULT_RETRY_AFTER_SECONDS };
