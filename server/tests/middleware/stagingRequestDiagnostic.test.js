"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { EventEmitter } = require("node:events");
const http = require("node:http");
const path = require("node:path");
const express = require("express");
const { createSecurityMiddleware } = require("../../middleware/securityMiddleware");
const { createStagingRequestDiagnostic } = require("../../middleware/stagingRequestDiagnostic");

function startDiagnosticTestServer() {
  const records = [];
  const app = express();
  const security = createSecurityMiddleware({
    env: { NODE_ENV: "staging", CORS_ORIGINS: "https://trusted.example" },
  });
  app.use(createStagingRequestDiagnostic({
    env: { NODE_ENV: "staging" },
    safeMountPrefixes: ["/api/v1/employees"],
    logger: (record) => records.push(record),
  }));
  app.use(security.securityHeaders);
  app.use(security.corsMiddleware);
  app.use(security.requireTrustedOrigin);
  app.use(express.json());

  const router = express.Router();
  router.get("/:employeeId", (_req, res) => res.status(202).json({ accepted: true }));
  app.use("/api/v1/employees", router);
  app.use((_req, res) => res.status(404).json({ code: "NOT_FOUND" }));
  const server = app.listen(0);
  return { server, records };
}

function request(server, { method = "GET", path, headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: "127.0.0.1",
      port: server.address().port,
      method,
      path,
      headers,
    }, (res) => {
      let responseBody = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { responseBody += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: responseBody }));
    });
    req.on("error", reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

function assertEventKeys(record, completed = false) {
  const expected = ["event", "method", "path", "requestId", "timestamp"];
  if (completed) expected.push("status");
  assert.deepEqual(Object.keys(record).sort(), expected.sort());
}

test("normal request emits received then completed with shared ID and safe mounted template", async () => {
  const { server, records } = startDiagnosticTestServer();
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const response = await request(server, {
      path: "/api/v1/employees/private-person?token=private-query-value",
      headers: { Cookie: "session=secret-cookie", Authorization: "Bearer secret-auth" },
    });

    assert.equal(response.status, 202);
    assert.equal(records.length, 2);
    assert.equal(records[0].event, "request-received");
    assert.equal(records[0].path, "[unmatched]");
    assertEventKeys(records[0]);
    assert.equal(records[1].event, "request-completed");
    assert.equal(records[1].path, "/api/v1/employees/:employeeId");
    assert.equal(records[1].status, 202);
    assertEventKeys(records[1], true);
    assert.equal(records[0].requestId, records[1].requestId);
    for (const privateValue of ["private-person", "private-query-value", "secret-cookie", "secret-auth"]) {
      assert.equal(JSON.stringify(records).includes(privateValue), false);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("security-rejected request emits correlated received and completed events", async () => {
  const { server, records } = startDiagnosticTestServer();
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const response = await request(server, {
      method: "POST",
      path: "/api/v1/employees/private-person?token=private-query-value",
      headers: {
        Origin: "https://untrusted.example",
        Cookie: "session=secret-cookie",
        Authorization: "Bearer secret-auth",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ personal: "private-body-value" }),
    });

    assert.equal(response.status, 403);
    assert.equal(records.length, 2);
    assert.equal(records[0].event, "request-received");
    assert.equal(records[1].event, "request-completed");
    assert.equal(records[1].status, 403);
    assert.equal(records[0].path, "[unmatched]");
    assert.equal(records[1].path, "[unmatched]");
    assert.equal(records[0].requestId, records[1].requestId);
    assertEventKeys(records[0]);
    assertEventKeys(records[1], true);
    for (const privateValue of ["private-person", "private-query-value", "secret-cookie", "secret-auth", "private-body-value"]) {
      assert.equal(JSON.stringify(records).includes(privateValue), false);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("premature close emits incomplete event without a status", () => {
  const records = [];
  const response = new EventEmitter();
  const req = { method: "GET", originalUrl: "/private-name?secret=query" };
  const middleware = createStagingRequestDiagnostic({
    env: { NODE_ENV: "staging" },
    logger: (record) => records.push(record),
  });

  middleware(req, response, () => {});
  response.emit("close");

  assert.equal(records.length, 2);
  assert.equal(records[0].event, "request-received");
  assert.equal(records[1].event, "request-incomplete");
  assert.equal(records[1].path, "[unmatched]");
  assert.equal(Object.hasOwn(records[1], "status"), false);
  assert.equal(records[0].requestId, records[1].requestId);
  assert.equal(JSON.stringify(records).includes("private-name"), false);
  assert.equal(JSON.stringify(records).includes("secret=query"), false);
});

test("finish followed by close logs one completion only", () => {
  const records = [];
  const response = new EventEmitter();
  response.statusCode = 204;
  const middleware = createStagingRequestDiagnostic({
    env: { NODE_ENV: "staging" },
    logger: (record) => records.push(record),
  });

  middleware({ method: "GET", originalUrl: "/health", route: { path: "/health" } }, response, () => {});
  response.emit("finish");
  response.emit("close");

  assert.equal(records.length, 2);
  assert.equal(records[0].event, "request-received");
  assert.equal(records[1].event, "request-completed");
  assert.equal(records[1].status, 204);
  assert.equal(records.some((record) => record.event === "request-incomplete"), false);
  assert.equal(records[0].requestId, records[1].requestId);
});

test("unmatched paths log only a fixed label and request IDs are unique UUIDs", async () => {
  const { server, records } = startDiagnosticTestServer();
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const first = await request(server, { path: "/private-person?token=first-secret" });
    const second = await request(server, { path: "/another-private-value?token=second-secret" });

    assert.equal(first.status, 404);
    assert.equal(second.status, 404);
    assert.equal(records.length, 4);
    for (const record of records) assert.equal(record.path, "[unmatched]");
    const ids = [...new Set(records.map((record) => record.requestId))];
    assert.equal(ids.length, 2);
    for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    assert.equal(records[1].event, "request-completed");
    assert.equal(records[1].status, 404);
    assert.equal(JSON.stringify(records).includes("private-person"), false);
    assert.equal(JSON.stringify(records).includes("first-secret"), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("diagnostic middleware refuses non-staging environments", () => {
  assert.throws(
    () => createStagingRequestDiagnostic({ env: { NODE_ENV: "production" } }),
    /only be enabled in staging/,
  );
});

test("staging-only health marker is UUID-only and absent outside staging", () => {
  const serverDirectory = path.resolve(__dirname, "../..");
  const appPath = path.join(serverDirectory, "app.js");
  const script = `
    const http = require('node:http');
    const app = require(${JSON.stringify(appPath)});
    const server = app.listen(0, () => {
      const port = server.address().port;
      const get = (path) => new Promise((resolve, reject) => {
        http.get({ hostname: '127.0.0.1', port, path }, (res) => {
          res.resume();
          res.on('end', () => resolve({ status: res.statusCode, marker: res.headers['x-staging-health-diagnostic'] || null }));
        }).on('error', reject);
      });
      Promise.all([get('/health'), get('/')]).then(([health, root]) => {
        console.log('RESULT:' + JSON.stringify({ health, root }));
        server.close();
      }).catch((error) => { console.error(error); process.exitCode = 1; server.close(); });
    });
  `;
  const run = (nodeEnv) => {
    const output = execFileSync(process.execPath, ["-e", script], {
      cwd: serverDirectory,
      env: { ...process.env, NODE_ENV: nodeEnv },
      encoding: "utf8",
      timeout: 15000,
    });
    const resultLine = output.split(/\r?\n/).find((line) => line.startsWith("RESULT:"));
    assert.ok(resultLine, `child process result missing; output: ${output}`);
    return JSON.parse(resultLine.slice("RESULT:".length));
  };

  const staging = run("staging");
  assert.equal(staging.health.status, 200);
  assert.match(staging.health.marker, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.equal(staging.root.marker, null);

  const production = run("production");
  assert.equal(production.health.status, 200);
  assert.equal(production.health.marker, null);
});
