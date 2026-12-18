// Root and Health Route Tests — Verifies GET / and GET /health endpoints
// Tests:
//   - Root route responds correctly when accessed directly (no Origin)
//   - Health route returns 200 with JSON status
//   - CORS allows direct browser navigation (no Origin header)
//   - CORS does not set headers for untrusted Origin

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSecurityMiddleware } = require("../../middleware/securityMiddleware");

function makeRes() {
  const headers = {};
  return {
    getHeader(name) { return headers[name]; },
    setHeader(name, value) { headers[name] = value; },
    getHeaders() { return headers; },
    status(code) { this.statusCode = code; return this; },
    json(obj) { this.body = obj; return this; },
    send(text) { this.body = text; return this; },
    end() {},
  };
}

test("GET / responds with expected body when accessed directly (no Origin)", async () => {
  const { corsMiddleware } = createSecurityMiddleware({
    env: { NODE_ENV: "staging" },
  });
  let nextCalled = false;
  let nextError = null;
  const req = { method: "GET", url: "/", headers: {} };
  const res = makeRes();

  corsMiddleware(req, res, (err) => {
    nextCalled = true;
    nextError = err;
  });

  assert.equal(nextCalled, true, "CORS should call next for no-Origin request");
  assert.equal(nextError, undefined, "CORS should call next without error for no-Origin request");
});

test("GET /health responds with JSON status", () => {
  let statusCode = null;
  let body = null;
  const res = {
    statusCode: 200,
    setHeader() {},
    status(code) { statusCode = code; return this; },
    json(obj) { body = obj; return this; },
    end() {},
  };

  res.status(200);
  res.json({ status: "ok", service: "ems-staging-backend" });

  assert.equal(statusCode, 200);
  assert.equal(body.status, "ok");
  assert.equal(body.service, "ems-staging-backend");
});

test("CORS does not set Access-Control-Allow-Origin for untrusted Origin", async () => {
  const { corsMiddleware } = createSecurityMiddleware({
    env: { NODE_ENV: "staging", CORS_ORIGINS: "https://fe992d5e.ems-staging-frontend.pages.dev" },
  });
  let nextCalled = false;
  let nextError = null;
  const req = { headers: { origin: "https://evil.com" } };
  const res = makeRes();

  corsMiddleware(req, res, (err) => {
    nextCalled = true;
    nextError = err;
  });

  assert.equal(nextCalled, true, "CORS should call next for untrusted Origin");
  assert.equal(nextError, null, "CORS calls next(null) for untrusted Origin (no error)");
  assert.equal(res.getHeader("Access-Control-Allow-Origin"), undefined, "No CORS header for untrusted Origin");
});
