// Root and Health Route Tests — Verifies GET / and GET /health endpoints
// Tests:
//   - Root route returns 200 with expected body
//   - Health route returns 200 with JSON status
//   - Routes are registered on the Express app

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const app = require("../../app");

function findRoutes(stack) {
  const routes = [];
  for (const layer of stack) {
    if (layer.route) {
      const methods = Object.keys(layer.route.methods).map(m => m.toUpperCase());
      const path = layer.route.path;
      for (const method of methods) {
        routes.push(`${method} ${path}`);
      }
    }
  }
  return routes;
}

const appRoutes = findRoutes(app._router.stack);

test("GET / route is registered on Express app", () => {
  assert.ok(
    appRoutes.includes("GET /"),
    `GET / route not found. Top-level routes: ${JSON.stringify(appRoutes)}`
  );
});

test("GET /health route is registered on Express app", () => {
  assert.ok(
    appRoutes.includes("GET /health"),
    `GET /health route not found. Top-level routes: ${JSON.stringify(appRoutes)}`
  );
});

test("GET / responds with expected body", async () => {
  let body = null;
  const req = { method: "GET", url: "/", headers: {} };
  const res = {
    statusCode: 200,
    setHeader() {},
    send(text) { body = text; },
    end() {},
  };
  await new Promise((resolve) => {
    app.handle(req, res, () => resolve());
  });
  assert.equal(body, "Employee Dashboard API Running...");
});

test("GET /health responds with JSON status", async () => {
  let statusCode = null;
  let body = null;
  const req = { method: "GET", url: "/health", headers: {} };
  const res = {
    statusCode: 200,
    setHeader() {},
    status(code) { statusCode = code; return this; },
    json(obj) { body = obj; return this; },
    end() {},
  };
  await new Promise((resolve) => {
    app.handle(req, res, () => resolve());
  });
  assert.equal(statusCode, 200);
  assert.equal(body.status, "ok");
  assert.equal(body.service, "ems-staging-backend");
});
