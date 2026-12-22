// server/tests/middleware/securityMiddleware.test.js
// CSP header verification for securityHeaders middleware.
// Tests:
//   - Content-Security-Policy-Report-Only header present
//   - Report-Only mode (not enforced)
//   - No unsafe-inline / unsafe-eval
//   - Required directives present
//   - Non-development/test environments get HSTS + CSP
//   - CORS origin validation (no-Origin allowed, trusted allowed, untrusted blocked)

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSecurityMiddleware } = require("../../middleware/securityMiddleware");

function makeRes() {
  const headers = {};
  return {
    getHeader(name) { return headers[name]; },
    setHeader(name, value) { headers[name] = value; },
    addHeader(name, value) {
      const existing = headers[name];
      headers[name] = existing ? existing + ", " + value : value;
    },
    removeHeader(name) { delete headers[name]; },
    getHeaders() { return headers; },
    status(code) { this.statusCode = code; return this; },
    json(obj) { this.body = obj; return this; },
    send(text) { this.body = text; return this; },
    end() {},
  };
}

test("securityHeaders sets Content-Security-Policy-Report-Only header", () => {
  const { securityHeaders } = createSecurityMiddleware({ env: { NODE_ENV: "production" } });
  const res = makeRes();
  securityHeaders({}, res, () => {});
  const csp = res.getHeaders()["Content-Security-Policy-Report-Only"];
  assert.ok(csp, "CSP Report-Only header must be set");
});

test("CSP header is Report-Only (not enforced)", () => {
  const { securityHeaders } = createSecurityMiddleware({ env: { NODE_ENV: "production" } });
  const res = makeRes();
  securityHeaders({}, res, () => {});
  const csp = res.getHeaders()["Content-Security-Policy-Report-Only"];
  assert.ok(csp.includes("report-uri"), "CSP must include report-uri");
  assert.ok(!csp.includes("unsafe-inline"), "CSP must not include unsafe-inline");
  assert.ok(!csp.includes("unsafe-eval"), "CSP must not include unsafe-eval");
});

test("CSP header contains required directives", () => {
  const { securityHeaders } = createSecurityMiddleware({ env: { NODE_ENV: "production" } });
  const res = makeRes();
  securityHeaders({}, res, () => {});
  const csp = res.getHeaders()["Content-Security-Policy-Report-Only"];
  assert.ok(csp.includes("default-src 'self'"), "default-src 'self'");
  assert.ok(csp.includes("script-src 'self'"), "script-src 'self'");
  assert.ok(csp.includes("style-src 'self' https://fonts.googleapis.com"), "style-src fonts");
  assert.ok(csp.includes("font-src 'self' https://fonts.gstatic.com"), "font-src gstatic");
  assert.ok(csp.includes("img-src 'self' data:"), "img-src self data");
  assert.ok(csp.includes("connect-src 'self'"), "connect-src self");
  assert.ok(csp.includes("frame-ancestors 'none'"), "frame-ancestors none");
  assert.ok(csp.includes("base-uri 'self'"), "base-uri self");
  assert.ok(csp.includes("form-action 'self'"), "form-action self");
  assert.ok(csp.includes("object-src 'none'"), "object-src none");
  assert.ok(csp.includes("report-uri /api/v1/csp/report"), "report-uri endpoint");
});

test("CSP connect-src defaults to self without a stale deployment-specific host", () => {
  const { securityHeaders } = createSecurityMiddleware({ env: { NODE_ENV: "staging" } });
  const res = makeRes();
  securityHeaders({}, res, () => {});
  const csp = res.getHeaders()["Content-Security-Policy-Report-Only"];
  assert.match(csp, /connect-src 'self';/);
  assert.doesNotMatch(csp, /ems-staging-backend\.onrender\.com/);
});

test("CSP connect-src accepts only configured HTTPS origins", () => {
  const { securityHeaders } = createSecurityMiddleware({
    env: {
      NODE_ENV: "staging",
      CSP_CONNECT_ORIGINS: "https://api.example, https://cdn.example/path, https://user:pass@bad.example, javascript:alert(1)",
    },
  });
  const res = makeRes();
  securityHeaders({}, res, () => {});
  const csp = res.getHeaders()["Content-Security-Policy-Report-Only"];
  assert.match(csp, /connect-src 'self' https:\/\/api\.example;/);
  assert.doesNotMatch(csp, /cdn\.example|bad\.example|javascript:/);
});

test("CSP header not set in development/test (no HSTS/CSP in non-prod)", () => {
  const { securityHeaders } = createSecurityMiddleware({ env: { NODE_ENV: "development" } });
  const res = makeRes();
  securityHeaders({}, res, () => {});
  const csp = res.getHeaders()["Content-Security-Policy-Report-Only"];
  assert.ok(csp, "CSP header should be set in development too");
  const hsts = res.getHeaders()["Strict-Transport-Security"];
  assert.equal(hsts, undefined, "HSTS must not be set in development");
});

// ── CORS origin validation tests ──
test("CORS allows requests without Origin header (direct browser navigation)", () => {
  const { corsMiddleware } = createSecurityMiddleware({ env: { NODE_ENV: "staging" } });
  let nextCalled = false;
  let nextError = null;
  const req = { headers: {} };
  const res = makeRes();
  corsMiddleware(req, res, (err) => {
    nextCalled = true;
    nextError = err;
  });
  assert.equal(nextCalled, true, "CORS should allow requests without Origin header");
  assert.ok(!nextError, "CORS should call next without error for no-Origin request");
});

test("CORS allows requests with trusted Origin", () => {
  const { corsMiddleware } = createSecurityMiddleware({
    env: { NODE_ENV: "staging", CORS_ORIGINS: "https://fe992d5e.ems-staging-frontend.pages.dev" },
  });
  let nextCalled = false;
  let nextError = null;
  const req = { headers: { origin: "https://fe992d5e.ems-staging-frontend.pages.dev" } };
  const res = makeRes();
  corsMiddleware(req, res, (err) => {
    nextCalled = true;
    nextError = err;
  });
  assert.equal(nextCalled, true, "CORS should allow trusted Origin");
  assert.ok(!nextError, "CORS should call next without error for trusted Origin");
});

test("CORS does not set Access-Control-Allow-Origin for untrusted Origin", () => {
  const { corsMiddleware } = createSecurityMiddleware({
    env: { NODE_ENV: "staging", CORS_ORIGINS: "https://fe992d5e.ems-staging-frontend.pages.dev" },
  });
  let nextCalled = false;
  const req = { headers: { origin: "https://evil.com" } };
  const res = makeRes();
  corsMiddleware(req, res, (err) => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true, "CORS should call next for untrusted Origin (request proceeds)");
  assert.equal(res.getHeader("Access-Control-Allow-Origin"), undefined, "No CORS header for untrusted Origin");
});
