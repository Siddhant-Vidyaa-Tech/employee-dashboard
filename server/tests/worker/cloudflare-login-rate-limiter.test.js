// J4 — Cloudflare login rate limiter verification (non-production).
// Verifies: hashed-key-only input, 429 + Retry-After on limit, pass-through
// when allowed, 503 only when bindings are missing, no 503 when configured.

import test from "node:test";
import assert from "node:assert/strict";
import fetchHandler, {
  applyLoginRateLimit,
  sha256HexAsync,
  DEFAULT_LIMIT,
  DEFAULT_WINDOW_MS,
  DEFAULT_RETRY_AFTER_SECONDS,
} from "../../worker/index.js";

function makeBinding(decision) {
  const seen = [];
  return {
    seen,
    async limit({ key }) {
      seen.push(key);
      return { success: decision };
    },
  };
}

function makeRequest(path, method = "POST", body) {
  return new Request(`http://localhost${path}`, {
    method,
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.10" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

test("sha256HexAsync is deterministic, 64 hex chars, and does not reveal input", async () => {
  const a = await sha256HexAsync("user@example.com");
  const b = await sha256HexAsync("user@example.com");
  const c = await sha256HexAsync("203.0.113.10");
  assert.match(a, /^[a-f0-9]{64}$/);
  assert.match(c, /^[a-f0-9]{64}$/);
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.notEqual(a, "user@example.com");
  assert.notEqual(c, "203.0.113.10");
});

test("default policy matches loginRateLimit.js: 5 per 15-minute window", () => {
  assert.equal(DEFAULT_LIMIT, 5);
  assert.equal(DEFAULT_WINDOW_MS, 15 * 60 * 1000);
  assert.equal(DEFAULT_RETRY_AFTER_SECONDS, 900);
});

test("applyLoginRateLimit passes through when both keys allowed", async () => {
  const binding = makeBinding(true);
  const limiter = {
    async consume({ key }) {
      binding.seen.push(key);
      return { allowed: true, retryAfterSeconds: 900 };
    },
  };
  const req = makeRequest("/api/auth/login", "POST", {
    email: " USER@EXAMPLE.COM ",
    password: "LongEnoughPassword123!",
  });
  const decision = await applyLoginRateLimit(limiter, req);
  assert.equal(decision, null);
  // Both keys are hashed — neither contains raw IP or raw email.
  for (const key of binding.seen) {
    assert.ok(!key.includes("203.0.113.10"), `key leaks raw IP: ${key}`);
    assert.ok(!key.includes("user@example.com"), `key leaks raw email: ${key}`);
    assert.match(key, /^login:(ip|account):[a-f0-9]{64}$/);
  }
});

test("applyLoginRateLimit returns 429 with Retry-After when denied", async () => {
  const limiter = {
    async consume() {
      return { allowed: false, retryAfterSeconds: 863 };
    },
  };
  const req = makeRequest("/api/auth/login", "POST", {
    email: "user@example.com",
    password: "LongEnoughPassword123!",
  });
  const decision = await applyLoginRateLimit(limiter, req);
  assert.equal(decision.status, 429);
  assert.equal(decision.headers["Retry-After"], "863");
  assert.ok(decision.body.includes("LOGIN_RATE_LIMITED"));
});

test("applyLoginRateLimit skips account key when no email provided", async () => {
  const seen = [];
  const limiter = {
    async consume({ key }) {
      seen.push(key);
      return { allowed: true };
    },
  };
  const req = makeRequest("/api/auth/login", "POST", {
    password: "LongEnoughPassword123!",
  });
  await applyLoginRateLimit(limiter, req);
  assert.equal(seen.length, 1);
  assert.ok(seen[0].startsWith("login:ip:"));
  assert.ok(!seen[0].includes("account"));
});

test("Worker fetch: missing bindings fail closed with 503", async () => {
  const res = await fetchHandler(
    makeRequest("/api/auth/login", "POST", {
      email: "user@example.com",
      password: "LongEnoughPassword123!",
    }),
    { EMS_LOGIN_IP_LIMITER: undefined, EMS_LOGIN_ACCOUNT_LIMITER: undefined },
    {},
  );
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.equal(body.code, "LOGIN_RATE_LIMITER_UNAVAILABLE");
});

test("Worker fetch: correctly configured bindings do NOT produce 503", async () => {
  const allowIp = makeBinding(true);
  const allowAccount = makeBinding(true);
  const env = {
    EMS_LOGIN_IP_LIMITER: allowIp,
    EMS_LOGIN_ACCOUNT_LIMITER: allowAccount,
  };

  // Allowed login → not blocked (falls through to 501 since origin not wired)
  let res = await fetchHandler(
    makeRequest("/api/auth/login", "POST", {
      email: "user@example.com",
      password: "LongEnoughPassword123!",
    }),
    env,
    {},
  );
  assert.notEqual(res.status, 503, "allowed login must not be 503");
  assert.equal(res.status, 501, "allowed login falls through to not-implemented");

  // Non-login request passes through (501, not 503)
  res = await fetchHandler(makeRequest("/", "GET"), env, {});
  assert.notEqual(res.status, 503);
  assert.equal(res.status, 501);
});

test("Worker fetch: denied binding returns 429 with Retry-After", async () => {
  const denyIp = makeBinding(false);
  const denyAccount = makeBinding(false);
  const env = {
    EMS_LOGIN_IP_LIMITER: denyIp,
    EMS_LOGIN_ACCOUNT_LIMITER: denyAccount,
  };
  const res = await fetchHandler(
    makeRequest("/api/auth/login", "POST", {
      email: "user@example.com",
      password: "LongEnoughPassword123!",
    }),
    env,
    {},
  );
  assert.equal(res.status, 429);
  assert.ok(res.headers.get("Retry-After"));
  const body = await res.json();
  assert.equal(body.code, "LOGIN_RATE_LIMITED");
});

test("normal login is not blocked by allowed bindings (authentication continues to work)", async () => {
  const env = {
    EMS_LOGIN_IP_LIMITER: makeBinding(true),
    EMS_LOGIN_ACCOUNT_LIMITER: makeBinding(true),
  };
  const res = await fetchHandler(
    makeRequest("/api/auth/login", "POST", {
      email: "legitimate.user@example.com",
      password: "LongEnoughPassword123!",
    }),
    env,
    {},
  );
  // Not 429 (rate limited) and not 503 (binding unavailable) — legitimate login proceeds.
  assert.notEqual(res.status, 429);
  assert.notEqual(res.status, 503);
});
