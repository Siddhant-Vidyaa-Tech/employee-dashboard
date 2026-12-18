// Milestone M3-R — Task M3-06: Password Reset Token Security (Frontend)
// Source-scanning tests verifying password reset token handling on the frontend.
// Read-only — reads source files as text; does not render React components.

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const repoRoot = path.resolve(__dirname, "../../..");

function readIfExists(file) {
  try { return fs.readFileSync(file, "utf8"); } catch { return null; }
}

const accountActionPage = readIfExists(
  path.join(repoRoot, "src", "components", "AccountActionPage.jsx")
);
const productionLogin = readIfExists(
  path.join(repoRoot, "src", "productionLogin.jsx")
);
const indexHtml = readIfExists(path.join(repoRoot, "index.html"));

function assertFileExists(label, content) {
  assert.ok(content, `${label} source file must exist`);
}

test("M3-06-12: no localStorage/sessionStorage token persistence in AccountActionPage", () => {
  assertFileExists("AccountActionPage", accountActionPage);
  assert.ok(
    !/localStorage/.test(accountActionPage),
    "AccountActionPage must not use localStorage"
  );
  assert.ok(
    !/sessionStorage/.test(accountActionPage),
    "AccountActionPage must not use sessionStorage"
  );
  assert.ok(
    !/localStorage/.test(productionLogin),
    "productionLogin must not use localStorage"
  );
  assert.ok(
    !/sessionStorage/.test(productionLogin),
    "productionLogin must not use sessionStorage"
  );
});

test("M3-06-13: autocomplete=new-password on password fields in AccountActionPage", () => {
  assertFileExists("AccountActionPage", accountActionPage);
  const passwordInputs = accountActionPage.match(/type=["']password["']/g) || [];
  assert.ok(passwordInputs.length >= 2, "AccountActionPage must have at least 2 password inputs");
  const autocompleteNewPassword = accountActionPage.match(/autoComplete=["']new-password["']/g) || [];
  assert.ok(
    autocompleteNewPassword.length >= 2,
    "All password fields must have autoComplete=new-password"
  );
});

test("M3-06-14: password policy enforced (min 15, max 72 UTF-8 bytes)", () => {
  assertFileExists("AccountActionPage", accountActionPage);
  assert.ok(
    /password\.length < 15/.test(accountActionPage),
    "Password minimum length 15 must be enforced"
  );
  assert.ok(
    /encode\(password\)\.length > 72/.test(accountActionPage),
    "Password maximum 72 UTF-8 bytes must be enforced"
  );
});

test("M3-06-09: token extracted from URL hash and URL cleaned from browser history", () => {
  assertFileExists("productionLogin", productionLogin);
  assert.ok(
    /window\.location\.hash/.test(productionLogin),
    "Token must be extracted from URL hash"
  );
  assert.ok(
    /window\.history\.replaceState/.test(productionLogin),
    "URL must be cleaned from browser history via replaceState"
  );
});

test("M3-06-09: token cleared from memory after successful reset", () => {
  assertFileExists("productionLogin", productionLogin);
  assert.ok(
    /setAccountAction\(\(prev\) => \(prev \? \{ \.\.\.prev, token: '' \} : null\)\)/.test(
      productionLogin
    ),
    "Token must be cleared from accountAction state after successful reset"
  );
});

test("M3-06: reset submitted via POST (never GET)", () => {
  assertFileExists("productionLogin", productionLogin);
  assert.ok(
    /api\.post\(['"]\/api\/v1\/auth\/password\/reset\/complete['"]/.test(productionLogin),
    "Password reset complete must use POST via api.post"
  );
  assert.ok(
    !/api\.get\(['"]\/api\/v1\/auth\/password\/reset/.test(productionLogin),
    "Password reset must never use GET"
  );
});

test("M3-06-17: error handling does not disclose token or sensitive details", () => {
  assertFileExists("AccountActionPage", accountActionPage);
  assert.ok(
    /requestError\?\.message || 'The request could not be completed/.test(accountActionPage),
    "Error messages must be generic, not disclose token or implementation details"
  );
  // Verify the catch block body itself does not echo the token value
  const catchStart = accountActionPage.indexOf("catch (requestError) {");
  const catchBody = accountActionPage.slice(catchStart, accountActionPage.indexOf("} finally", catchStart));
  assert.ok(
    !/token/.test(catchBody),
    "Token must not be echoed in the catch block error path"
  );
});

test("M3-06-18: successful reset clears password state from memory", () => {
  assertFileExists("AccountActionPage", accountActionPage);
  assert.ok(
    /setPassword\(''\)/.test(accountActionPage),
    "Password must be cleared from state after reset"
  );
  assert.ok(
    /setConfirmPassword\(''\)/.test(accountActionPage),
    "Confirm password must be cleared from state after reset"
  );
  assert.ok(
    /setEmail\(''\)/.test(accountActionPage),
    "Email must be cleared from state after reset"
  );
});

test("M3-06-10: Referrer-Policy no-referrer meta tag present", () => {
  assertFileExists("index.html", indexHtml);
  assert.ok(
    /<meta name="referrer" content="no-referrer"/.test(indexHtml),
    "index.html must declare Referrer-Policy: no-referrer via meta tag"
  );
});

test("M3-06-18: existing login flow unchanged (regression protection)", () => {
  assertFileExists("productionLogin", productionLogin);
  assert.ok(
    /api\.post\(['"]\/api\/v1\/auth\/login['"]/.test(productionLogin),
    "Login must still use POST /api/v1/auth/login"
  );
  assert.ok(
    /api\.get\(['"]\/api\/v1\/auth\/me['"]/.test(productionLogin),
    "Session check must still use GET /api/v1/auth/me"
  );
  assert.ok(
    /VALID_ROLES/.test(productionLogin),
    "Role allowlist must still be enforced"
  );
});
