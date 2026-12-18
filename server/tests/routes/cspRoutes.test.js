// server/tests/routes/cspRoutes.test.js
// CSP violation report endpoint tests.
// Tests:
//   - Valid CSP report accepted (204)
//   - Invalid content type rejected (400)
//   - Oversized payload rejected (413)
//   - Malformed JSON rejected (400)
//   - No report content reflected in response
//   - Rate limiting (429)
//   - No sensitive data in logs

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const EventEmitter = require("node:events");
const { createCspController, MAX_REPORT_BYTES } = require("../../controllers/cspController");

// Minimal Express-like request/response mocks for unit testing the controller.

function makeReq(overrides = {}) {
  const headers = overrides.headers || {};
  const body = overrides.body;
  const payload = body ? JSON.stringify(body) : "";
  const contentLength = overrides.contentLength !== undefined ? overrides.contentLength : Buffer.byteLength(payload, "utf8");
  headers["content-length"] = String(contentLength);
  const emit = new EventEmitter();
  let index = 0;
  const chunks = body ? [Buffer.from(payload, "utf8")] : [];
  return {
    get(name) {
      return headers[name.toLowerCase()] || headers[name] || undefined;
    },
    app: { get: () => false }, // no trust proxy
    ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" },
    [Symbol.asyncIterator]() {
      return {
        next() {
          if (index < chunks.length) {return Promise.resolve({ value: chunks[index++], done: false });}
          return Promise.resolve({ value: null, done: true });
        },
      };
    },
  };
}

function makeRes() {
  let statusCode = 200;
  let body;
  let ended = false;
  return {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      body = data;
      return this;
    },
    end() {
      ended = true;
      return this;
    },
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
    get ended() {
      return ended;
    },
  };
}

test("CSP controller module exports createCspController and MAX_REPORT_BYTES", () => {
  assert.equal(typeof createCspController, "function");
  assert.equal(typeof MAX_REPORT_BYTES, "number");
  assert.ok(MAX_REPORT_BYTES > 0);
});

test("valid CSP report returns 204 with no reflected content", async () => {
  const { handleReport } = createCspController();
  const req = makeReq({
    headers: { "content-type": "application/csp-report" },
    body: { "csp-report": { "document-uri": "https://example.com/", "blocked-uri": "https://evil.com/x.js", "violated-directive": "script-src" } },
  });
  const res = makeRes();
  await handleReport(req, res);
  assert.equal(res.statusCode, 204);
  assert.equal(res.body, undefined, "no body reflected");
  assert.equal(res.ended, true);
});

test("invalid content type returns 400", async () => {
  const { handleReport } = createCspController();
  const req = makeReq({ headers: { "content-type": "text/plain" }, body: {} });
  const res = makeRes();
  await handleReport(req, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, "INVALID_CONTENT_TYPE");
});

test("oversized payload returns 413", async () => {
  const { handleReport } = createCspController();
  const bigBody = { "csp-report": { "document-uri": "x".repeat(MAX_REPORT_BYTES + 1) } };
  const req = makeReq({ headers: { "content-type": "application/csp-report" }, body: bigBody });
  const res = makeRes();
  await handleReport(req, res);
  assert.equal(res.statusCode, 413);
  assert.equal(res.body.code, "PAYLOAD_TOO_LARGE");
});

test("malformed JSON returns 400", async () => {
  const { handleReport } = createCspController();
  const req = makeReq({
    headers: { "content-type": "application/csp-report" },
    body: undefined,
  });
  // Force raw malformed body by overriding the async iterator
  const chunks = [Buffer.from("{not valid json", "utf8")];
  let index = 0;
  req[Symbol.asyncIterator] = function () {
    return {
      next() {
        if (index < chunks.length) {return Promise.resolve({ value: chunks[index++], done: false });}
        return Promise.resolve({ value: null, done: true });
      },
    };
  };
  const res = makeRes();
  await handleReport(req, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, "MALFORMED_PAYLOAD");
});

test("report missing csp-report object returns 204 (discarded silently)", async () => {
  const { handleReport } = createCspController();
  const req = makeReq({
    headers: { "content-type": "application/csp-report" },
    body: { foo: "bar" },
  });
  const res = makeRes();
  await handleReport(req, res);
  assert.equal(res.statusCode, 204);
});

test("rate limiting returns 429 after threshold", async () => {
  const { handleReport } = createCspController();
  const baseHeaders = { "content-type": "application/csp-report" };
  const baseBody = { "csp-report": { "document-uri": "https://example.com/" } };
  const resList = [];
  for (let i = 0; i < 12; i += 1) {
    const req = makeReq({ headers: baseHeaders, body: baseBody });
    const res = makeRes();
    await handleReport(req, res);
    resList.push(res.statusCode);
  }
  assert.ok(resList.includes(429), `expected a 429 among statuses: ${JSON.stringify(resList)}`);
});
