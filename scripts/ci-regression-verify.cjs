// CI Regression Guard — Verifier
// Runs the full server test suite (excluding the regression guard itself)
// and asserts against a measured baseline. No self-referential assertions.
// Exit code: 0 = pass, 1 = failure (CI failure).
"use strict";

const { execSync } = require("node:child_process");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");

// Measured baseline captured at J7 implementation time.
// Baseline: 567 pass, 0 fail, 6 skipped, 573 total (all server tests including
// milestone-4-regression.test.js guard, measured via server/tests/**/*.test.js).
// Update only via Director-authorised process.
const BASELINE = { pass: 567, fail: 0, skipped: 6 };

function main() {
  let result;
  try {
    // Run all server test files via glob (matching CI discovery pattern).
    result = execSync("node --test \"server/tests/**/*.test.js\"", {
      cwd: ROOT,
      encoding: "utf8",
      maxBuffer: 20 * 1024 * 1024,
      shell: true,
    });
  } catch (err) {
    console.error("ERROR: test runner exited non-zero:", err.message);
    process.exit(1);
  }

  const passMatch = result.match(/ℹ pass (\d+)/);
  const failMatch = result.match(/ℹ fail (\d+)/);
  const skippedMatch = result.match(/ℹ skipped (\d+)/);

  const pass = passMatch ? parseInt(passMatch[1], 10) : 0;
  const fail = failMatch ? parseInt(failMatch[1], 10) : 0;
  const skipped = skippedMatch ? parseInt(skippedMatch[1], 10) : 0;
  const total = pass + fail + skipped;

  console.log(`CI Regression Guard Results:`);
  console.log(`  pass: ${pass} (expected ${BASELINE.pass})`);
  console.log(`  fail: ${fail} (expected ${BASELINE.fail})`);
  console.log(`  skipped: ${skipped} (expected ${BASELINE.skipped})`);
  console.log(`  total: ${total}`);
  console.log(`RAW_OUTPUT_START`);
  console.log(result);
  console.log(`RAW_OUTPUT_END`);

  let ok = true;
  if (pass !== BASELINE.pass) {
    console.error(`FAIL: pass count mismatch: expected ${BASELINE.pass}, got ${pass}`);
    ok = false;
  }
  if (fail !== BASELINE.fail) {
    console.error(`FAIL: fail count mismatch: expected ${BASELINE.fail}, got ${fail}`);
    ok = false;
  }
  if (skipped !== BASELINE.skipped) {
    console.error(`FAIL: skipped count mismatch: expected ${BASELINE.skipped}, got ${skipped}`);
    ok = false;
  }
  if (fail > 0) {
    console.error(`FAIL: ${fail} test(s) failing — regression detected`);
    ok = false;
  }

  if (ok) {
    console.log("PASS: regression baseline matches.");
    process.exit(0);
  } else {
    console.error("FAIL: regression baseline does not match.");
    process.exit(1);
  }
}

main();
