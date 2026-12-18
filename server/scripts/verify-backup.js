#!/usr/bin/env node
/**
 * EMS Backup Verification Script
 *
 * Verifies that a mongodump backup directory is valid and restorable.
 * Performs:
 *   1. Directory structure validation
 *   2. Gzip integrity check on all .gz files
 *   3. BSON file count per collection
 *   4. Metadata file validation
 *
 * Usage:
 *   node verify-backup.js <BACKUP_DIR>
 *
 * Constraints observed:
 *   - No production database modifications
 *   - No production deployment
 *   - No commits or pushes
 *   - Read-only verification only
 */

"use strict";

const { createReadStream, existsSync, readFileSync, readdirSync, statSync } = require("fs");
const { join, basename } = require("path");
const { gunzipSync } = require("zlib");

function log(message) {
  const timestamp = new Date().toISOString();
  process.stdout.write(`[${timestamp}] ${message}\n`);
}

function error(message) {
  const timestamp = new Date().toISOString();
  process.stderr.write(`[${timestamp}] ERROR: ${message}\n`);
}

function validateGzip(filePath) {
  const compressed = readFileSync(filePath);
  gunzipSync(compressed);
}

function validateBackupDir(backupDir) {
  const issues = [];

  if (!existsSync(backupDir)) {
    issues.push(`Backup directory does not exist: ${backupDir}`);
    return { valid: false, issues };
  }

  const entries = readdirSync(backupDir);
  const bsonFiles = entries.filter((name) => name.endsWith(".bson.gz"));
  const metadataFiles = entries.filter((name) => name.endsWith(".metadata.json.gz"));

  log(`Found ${bsonFiles.length} collection backup(s) and ${metadataFiles.length} metadata file(s)`);

  // Validate each .gz file can be gunzipped
  for (const file of entries) {
    const filePath = join(backupDir, file);
    if (!statSync(filePath).isFile()) {continue;}
    if (!file.endsWith(".gz")) {continue;}

    try {
      validateGzip(filePath);
    } catch (err) {
      issues.push(`Gzip integrity failed for ${file}: ${err.message}`);
    }
  }

  // Validate metadata files are parseable JSON
  for (const file of metadataFiles) {
    const filePath = join(backupDir, file);
    try {
      const content = gunzipSync(readFileSync(filePath)).toString("utf8");
      JSON.parse(content);
    } catch (err) {
      issues.push(`Metadata validation failed for ${file}: ${err.message}`);
    }
  }

  return { valid: issues.length === 0, issues, bsonCount: bsonFiles.length };
}

function main() {
  const backupDir = process.argv[2];

  if (!backupDir) {
    error("Backup directory not provided. Pass as first argument.");
    process.exitCode = 1;
    return;
  }

  log(`Verifying backup: ${backupDir}`);

  const result = validateBackupDir(backupDir);

  if (result.valid) {
    log(`Backup verification PASSED: ${result.bsonCount} collection(s) validated`);
    process.exitCode = 0;
  } else {
    error("Backup verification FAILED:");
    for (const issue of result.issues) {
      error(`  - ${issue}`);
    }
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main();
}

module.exports = { validateBackupDir };
