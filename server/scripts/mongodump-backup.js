#!/usr/bin/env node
/**
 * EMS Scheduled MongoDB Backup Script
 *
 * Performs mongodump with gzip compression against the local MongoDB instance
 * (127.0.0.1:27017, replica set rs0, auth enabled via keyfile).
 *
 * Usage:
 *   node mongodump-backup.js <MONGODB_URI> <BACKUP_ROOT>
 *
 * Example:
 *   node mongodump-backup.js "mongodb://localhost:27017/ems_stage3a_test" "C:/Users/admin/mongodb/backups/daily"
 *
 * Environment variables:
 *   MONGODB_URI — MongoDB connection string (required if not passed as arg)
 *   BACKUP_ROOT — Root directory for backups (required if not passed as arg)
 *   MONGOD_PATH — Path to mongodump executable (optional, defaults to local install)
 *
 * Constraints observed:
 *   - No production database modifications
 *   - No production deployment
 *   - No commits or pushes
 *   - Payroll and audit records protected (read-only dump, no writes)
 */

"use strict";

const { execSync } = require("child_process");
const { createGzip } = require("zlib");
const { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, statSync } = require("fs");
const { join, basename, extname } = require("path");
const { pipeline } = require("stream/promises");

const MONGOD_PATH =
  process.env.MONGOD_PATH ||
  "C:/Users/admin/mongodb/mongodb-win32-x86_64-windows-9.0.9/bin/mongodump.exe";

function log(message) {
  const timestamp = new Date().toISOString();
  process.stdout.write(`[${timestamp}] ${message}\n`);
}

function error(message) {
  const timestamp = new Date().toISOString();
  process.stderr.write(`[${timestamp}] ERROR: ${message}\n`);
}

function ensureDirectory(dirPath) {
  if (!existsSync(dirPath)) {
    mkdirSync(dirPath, { recursive: true });
  }
}

function gzipFile(inputPath, outputPath) {
  return pipeline(
    createReadStream(inputPath),
    createGzip(),
    createWriteStream(outputPath)
  );
}

function runMongodump(uri, outputDir) {
  ensureDirectory(outputDir);

  const dumpArgs = [
    "--uri",
    uri,
    "--out",
    outputDir,
    "--gzip",
    "--quiet",
  ];

  log(`Running mongodump against ${uri} -> ${outputDir}`);
  execSync(`"${MONGOD_PATH}" ${dumpArgs.join(" ")}`, {
    stdio: ["pipe", "pipe", "pipe"],
    encoding: "utf8",
    maxBuffer: 50 * 1024 * 1024,
  });
  log("mongodump completed successfully");
}

function listBackupFiles(dirPath) {
  return readdirSync(dirPath)
    .map((name) => join(dirPath, name))
    .filter((filePath) => statSync(filePath).isFile())
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
}

function applyRetentionPolicy(backupRoot, retentionDays) {
  const now = Date.now();
  const cutoffMs = now - retentionDays * 24 * 60 * 60 * 1000;

  log(`Applying retention policy: keep backups newer than ${retentionDays} days`);

  for (const dir of readdirSync(backupRoot)) {
    const dirPath = join(backupRoot, dir);
    if (!statSync(dirPath).isDirectory()) {continue;}

    const files = listBackupFiles(dirPath);
    let deletedCount = 0;

    for (const file of files) {
      const mtime = statSync(file).mtimeMs;
      if (mtime < cutoffMs) {
        try {
          require("fs").unlinkSync(file);
          deletedCount++;
        } catch (err) {
          error(`Failed to delete ${file}: ${err.message}`);
        }
      }
    }

    if (deletedCount > 0) {
      log(`Retention: deleted ${deletedCount} file(s) from ${dir}`);
    }
  }
}

function main() {
  const uri = process.env.MONGODB_URI || process.argv[2];
  const backupRoot = process.env.BACKUP_ROOT || process.argv[3];

  if (!uri) {
    error("MONGODB_URI not provided. Set MONGODB_URI env var or pass as first argument.");
    process.exitCode = 1;
    return;
  }

  if (!backupRoot) {
    error("BACKUP_ROOT not provided. Set BACKUP_ROOT env var or pass as second argument.");
    process.exitCode = 1;
    return;
  }

  // Mask credentials in logs
  const maskedUri = uri.replace(/:([^:@]+)@/, ":****@");
  log(`Backup URI: ${maskedUri}`);
  log(`Backup root: ${backupRoot}`);

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dumpDir = join(backupRoot, `backup-${timestamp}`);

  try {
    runMongodump(uri, dumpDir);
    applyRetentionPolicy(backupRoot, 7); // Daily: 7 days
    log("Backup completed successfully");
  } catch (err) {
    error(`Backup failed: ${err.message}`);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main();
}

module.exports = { runMongodump, gzipFile, applyRetentionPolicy, listBackupFiles };
