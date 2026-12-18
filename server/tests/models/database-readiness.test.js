const test = require("node:test");
const assert = require("node:assert/strict");
const connectDB = require("../../config/db");
const { startServer, buildSafeConnectionDiagnostic } = require("../../server");

test("connectDB explicitly selects ems and disables auto index/collection creation", async () => {
  let received;
  const client = {
    connection: { readyState: 1 },
    async connect(uri, options) {
      received = { uri, options };
    },
  };
  const logger = { info() {}, error() {} };
  await connectDB({ mongooseClient: client, env: { NODE_ENV: "production", MONGODB_URI: "mongodb://test.invalid" }, logger });
  assert.equal(received.uri, "mongodb://test.invalid");
  assert.deepEqual(received.options, { dbName: "ems", autoIndex: false, autoCreate: false });
});

test("connectDB rejects missing configuration without logging a value", async () => {
  const logged = [];
  const client = { async connect() { assert.fail("must not connect"); } };
  await assert.rejects(
    connectDB({ mongooseClient: client, env: { NODE_ENV: "production" }, logger: { error(...args) { logged.push(args); } } }),
    { code: "MONGODB_URI_MISSING" }
  );
  assert.equal(JSON.stringify(logged).includes("mongodb://"), false);
});

test("connection diagnostics omit username, password, and URI", () => {
  const diagnostic = buildSafeConnectionDiagnostic({
    env: { MONGODB_URI: "mongodb://audit-user:placeholder-pass@atlas.example/ems?authSource=admin" },
    dotenvParsed: {},
  });
  const serialized = JSON.stringify(diagnostic);
  assert.equal(serialized.includes("audit-user"), false);
  assert.equal(serialized.includes("placeholder-pass"), false);
  assert.equal(serialized.includes("mongodb://"), false);
  assert.equal(diagnostic.hostname, "atlas.example");
  assert.equal(diagnostic.database, "ems");
  assert.equal(diagnostic.usernameConfigured, true);
});

test("Express listen waits until database readiness succeeds", async () => {
  let resolveConnection;
  let listened = false;
  const server = startServer({
    app: { listen() { listened = true; return { close() {} }; } },
    databaseConnector: () => new Promise((resolve) => { resolveConnection = resolve; }),
    port: 5000,
    logger: { log() {} },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(listened, false);
  resolveConnection();
  await server;
  assert.equal(listened, true);
});

test("Express never listens when database readiness fails", async () => {
  let listened = false;
  await assert.rejects(startServer({
    app: { listen() { listened = true; } },
    databaseConnector: async () => { throw new Error("connection unavailable"); },
  }));
  assert.equal(listened, false);
});
