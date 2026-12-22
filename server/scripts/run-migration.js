"use strict";

// server/scripts/run-migration.js
// Controlled CLI runner for Migration 002 (staging authentication indexes).
// Executes server/migrations/002_staging_auth_indexes.js --create-indexes
// against ems_staging only. Never auto-starts; no HTTP endpoint.

const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { validateStagingMongoUri } = require(
  path.join(__dirname, "../migrations/002_staging_auth_indexes.js")
);

const MIGRATION_SCRIPT = path.join(__dirname, "../migrations/002_staging_auth_indexes.js");
const STAGING_DATABASE = "ems_staging";
const SECRET_TOKEN_ENV = "EMS_MIGRATION_SECRET_TOKEN";
const SECRET_MIN_LENGTH = 32;
const CHILD_TIMEOUT_MS = 300000; // 5 minutes

// Redacts user:password@ credentials from any connection URI appearing in output.
const CREDENTIAL_RE = /([a-zA-Z][a-zA-Z0-9+.-]*:)?\/\/[^@/:#?]+:[^@/?#]*@/;

function redactCredentials(text) {
  if (typeof text !== "string") {
    return text;
  }
  return text.replace(CREDENTIAL_RE, (match, scheme) => {
    const schemePart = scheme || "";
    return `${schemePart}//REDACTED:REDACTED@`;
  });
}

function fail(message) {
  process.stderr.write(`${redactCredentials(String(message))}\n`);
  process.exitCode = 1;
}

function main({ env = process.env, args = process.argv.slice(2) } = {}) {
  // 1. NODE_ENV must be staging.
  if (env.NODE_ENV !== "staging") {
    fail("run-migration requires NODE_ENV=staging.");
    return;
  }

  // 2. EMS_MIGRATION_SECRET_TOKEN must be present and >= 32 characters.
  const token = env[SECRET_TOKEN_ENV];
  if (typeof token !== "string" || token.length < SECRET_MIN_LENGTH) {
    fail(
      `${SECRET_TOKEN_ENV} is required (minimum ${SECRET_MIN_LENGTH} characters).`
    );
    return;
  }

  // 3. Explicit --confirm opt-in required.
  if (!args.includes("--confirm")) {
    fail("run-migration requires the --confirm flag to execute the migration.");
    return;
  }

  // 4. Validate MONGODB_URI through the migration module (staging only).
  let target;
  try {
    target = validateStagingMongoUri(env.MONGODB_URI);
  } catch (error) {
    fail(
      `MONGODB_URI validation failed: ${error?.message || error?.name || "Error"}`
    );
    return;
  }

  // 5. Run the migration as a child process with --create-indexes.
  const child = spawnSync(process.execPath, [MIGRATION_SCRIPT, "--create-indexes"], {
    env: { ...env },
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
    timeout: CHILD_TIMEOUT_MS,
  });

  if (child.stdout) {
    process.stdout.write(redactCredentials(child.stdout));
  }
  if (child.stderr) {
    process.stderr.write(redactCredentials(child.stderr));
  }

  if (child.status !== 0) {
    process.exitCode = child.status ?? 1;
    return;
  }

  process.stdout.write("Migration completed.\n");
}

if (require.main === module) {
  main();
}

module.exports = {
  main,
  redactCredentials,
  MIGRATION_SCRIPT,
  STAGING_DATABASE,
};
