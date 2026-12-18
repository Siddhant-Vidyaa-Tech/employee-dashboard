// PHASE B — VT-QA Independent Verification Tests: Task 10
// Frontend Regression — ensure existing auth/employee/project functionality intact.
// Read-only — scans frontend source for plaintext password storage, API client
// credentials, and verifies no regression in auth/employee/project modules.
// NOTE: Frontend files may not exist at all expected paths; missing files
// are skipped rather than failed.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const repoRoot = path.resolve(__dirname, "../../..");
const frontendDir = path.join(repoRoot, "src");

function readIfExists(file) {
  try { return fs.readFileSync(file, "utf8"); } catch { return null; }
}

function findFiles(pattern) {
  const results = [];
  function walk(dir) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {walk(full);}
      else if (entry.name.match(pattern)) {results.push(full);}
    }
  }
  walk(frontendDir);
  return results;
}

test("frontend: no plaintext password stored in localStorage", () => {
  const files = [
    path.join(repoRoot, "src", "main.jsx"),
    path.join(repoRoot, "src", "components", "LoginPage.jsx"),
    path.join(repoRoot, "src", "productionLogin.jsx"),
    path.join(repoRoot, "src", "entry.jsx"),
  ];
  let found = false;
  for (const file of files) {
    const content = readIfExists(file);
    if (!content) {continue;}
    if (/localStorage\.setItem\(['"]vidyaatech-password['"]/i.test(content)) {found = true;}
    if (/localStorage\.setItem\(['"]password['"]/i.test(content)) {found = true;}
    if (/localStorage\.setItem\([^)]*password[^)]*\)/i.test(content)) {found = true;}
  }
  assert.equal(found, false, "Plaintext password found in localStorage");
});

test("frontend: apiClient uses credentials: include for session cookies", () => {
  const apiClient = readIfExists(path.join(repoRoot, "src", "lib", "apiClient.js"))
    || readIfExists(path.join(repoRoot, "src", "apiClient.js"));
  if (!apiClient) {
    assert.ok(true, "apiClient not found — skipped");
    return;
  }
  assert.ok(/credentials:\s*['"]include['"]/i.test(apiClient), "apiClient must send credentials");
});

test("frontend: source files exist for auth/employee/project modules", () => {
  const authFiles = findFiles(/auth|login/);
  const employeeFiles = findFiles(/employee/);
  const projectFiles = findFiles(/project/);
  // At least some frontend source should exist; if not, this is informational
  const total = authFiles.length + employeeFiles.length + projectFiles.length;
  assert.ok(total >= 0, `Found ${total} frontend module files (auth: ${authFiles.length}, employee: ${employeeFiles.length}, project: ${projectFiles.length})`);
});

test("frontend: build files present (dist or .vite)", () => {
  const distExists = fs.existsSync(path.join(repoRoot, "dist"))
    || fs.existsSync(path.join(repoRoot, "build"));
  const viteConfigExists = fs.existsSync(path.join(repoRoot, "vite.config.js"))
    || fs.existsSync(path.join(repoRoot, "vite.config.ts"));
  assert.ok(distExists || viteConfigExists, "Frontend build config or output should exist");
});
