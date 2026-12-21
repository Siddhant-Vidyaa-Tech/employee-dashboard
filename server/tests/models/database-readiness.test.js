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
  assert.deepEqual(received.options, {
    dbName: "ems",
    autoIndex: false,
    autoCreate: false,
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    retryWrites: true,
    w: "majority",
  });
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

// ── authSource configuration tests ──
test("connectDB passes authSource when MONGODB_AUTH_SOURCE is set", async () => {
  let received;
  const client = {
    connection: { readyState: 1 },
    async connect(uri, options) {
      received = { uri, options };
    },
  };
  const logger = { info() {}, error() {} };
  await connectDB({
    mongooseClient: client,
    env: {
      NODE_ENV: "staging",
      MONGODB_URI: "mongodb+srv://user:pass@cluster-staging.xxxxx.mongodb.net/ems_staging",
      MONGODB_AUTH_SOURCE: "admin",
    },
    logger,
  });
  assert.equal(received.options.authSource, "admin");
  assert.equal(received.options.dbName, "ems_staging");
});

test("connectDB does not pass authSource when MONGODB_AUTH_SOURCE is not set", async () => {
  let received;
  const client = {
    connection: { readyState: 1 },
    async connect(uri, options) {
      received = { uri, options };
    },
  };
  const logger = { info() {}, error() {} };
  await connectDB({
    mongooseClient: client,
    env: {
      NODE_ENV: "staging",
      MONGODB_URI: "mongodb+srv://user:pass@cluster-staging.xxxxx.mongodb.net/ems_staging",
    },
    logger,
  });
  assert.equal(received.options.authSource, undefined);
  assert.equal(received.options.dbName, "ems_staging");
});

// ── Production database isolation tests ──
test("connectDB rejects staging targeting production ems database", async () => {
  let err;
  try {
    await connectDB({
      mongooseClient: { connection: { readyState: 1 }, async connect() {} },
      env: {
        NODE_ENV: "staging",
        MONGODB_URI: "mongodb+srv://user:pass@cluster-staging.xxxxx.mongodb.net/ems",
        MONGODB_DB_NAME: "ems",
      },
      logger: { error() {}, info() {} },
    });
  } catch (e) {
    err = e;
  }
  assert.ok(err, "Should throw when staging targets production ems database");
  assert.equal(err.code, "PRODUCTION_DB_FORBIDDEN");
});

// ── Error classification tests ──
test("connection error classification: NETWORK for MongoServerSelectionError", async () => {
  const logged = [];
  const client = {
    connection: { readyState: 1 },
    async connect() {
      const err = new Error("Server selection timed out");
      err.name = "MongoServerSelectionError";
      err.code = "ETIMEDOUT";
      throw err;
    },
  };
  try {
    await connectDB({
      mongooseClient: client,
      env: { NODE_ENV: "staging", MONGODB_URI: "mongodb+srv://user:pass@cluster.invalid/ems_staging" },
      logger: { error(...args) { logged.push(args); }, info() {} },
    });
  } catch {}
  const logText = JSON.stringify(logged);
  assert.ok(logged.some(args => JSON.stringify(args).includes("NETWORK")), "Should classify as NETWORK error");
});

test("connection error classification: AUTHENTICATION for AuthFailed", async () => {
  const logged = [];
  const client = {
    connection: { readyState: 1 },
    async connect() {
      const err = new Error("Authentication failed");
      err.name = "MongoAuthError";
      err.code = "AuthFailed";
      throw err;
    },
  };
  try {
    await connectDB({
      mongooseClient: client,
      env: { NODE_ENV: "staging", MONGODB_URI: "mongodb+srv://user:pass@cluster-staging.xxxxx.mongodb.net/ems_staging" },
      logger: { error(...args) { logged.push(args); }, info() {} },
    });
  } catch {}
  assert.ok(logged.some(args => JSON.stringify(args).includes("AUTHENTICATION")), "Should classify as AUTHENTICATION error");
});

// ── Safe diagnostic logging: no credentials leaked ──
test("connection error logging does not leak credentials", async () => {
  const logged = [];
  const client = {
    connection: { readyState: 1 },
    async connect() {
      const err = new Error("Auth failed");
      err.name = "MongoAuthError";
      err.code = "AuthFailed";
      throw err;
    },
  };
  try {
    await connectDB({
      mongooseClient: client,
      env: { NODE_ENV: "staging", MONGODB_URI: "mongodb+srv://realuser:realpass@cluster-staging.xxxxx.mongodb.net/ems_staging" },
      logger: { error(...args) { logged.push(args); }, info() {} },
    });
  } catch {}
  const logText = JSON.stringify(logged);
  assert.ok(!logText.includes("realuser"), "Username must not be logged");
  assert.ok(!logText.includes("realpass"), "Password must not be logged");
  assert.ok(!logText.includes("cluster-staging"), "Cluster hostname must not be logged");
  assert.ok(logText.includes("AUTHENTICATION"), "Error category should be logged");
});

test("connection diagnostics omit username, password, and URI", () => {
  const diagnostic = buildSafeConnectionDiagnostic({
    env: { MONGODB_URI: "mongodb://[REDACTED]@atlas.example/ems?authSource=admin" },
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
