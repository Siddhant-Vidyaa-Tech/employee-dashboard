// Run after building into the scratch directory; see command in task report.
// All browser requests are intercepted: no network or backend is used.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || "C:/Users/admin/AppData/Local/hermes/profiles/vidyaa-tech--cto/cache/scratch/P402-start/uitools/node_modules/playwright-core");
const build = process.env.BROWSER_BUILD_DIR || "C:/Users/admin/AppData/Local/hermes/profiles/front-end-developer/cache/scratch/employee-browser-build";
const chrome = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const origin = "http://app.test";
const email = "qc@example.invalid";
const password = "Long-test-password-123";
const token = "synthetic-token";
const link = `${origin}/accept-invitation#token=${token}`;
const employee = { _id: "employee-1", employeeId: "E001", firstName: "Test", lastName: "Reviewer", email, invitationRole: "QC", onboardingStatus: "Approved", address: {}, qualifications: [], subjectExpertise: [] };
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
const visible = async (locator) => { await locator.waitFor({ state: "visible", timeout: 5000 }); };

test("built app: invitation races, admin copy, acceptance, QC session and history", { timeout: 60000 }, async () => {
  const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"] });
  const context = await browser.newContext({ serviceWorkers: "block" });
  const requests = []; const violations = []; const errors = [];
  let actor = null; let loginRole = "Admin"; let accepted = false; let heldResolve; let heldSeen;
  let inviteError = false; let historyStatus = 200;
  const held = new Promise((resolve) => { heldResolve = resolve; });
  const seen = new Promise((resolve) => { heldSeen = resolve; });
  let invites = 0;
  try {
    await context.addInitScript(() => { window.__copied = []; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => window.__copied.push(text) } }); });
    await context.route("**/*", async (route) => {
      const req = route.request(); const url = new URL(req.url());
      if (url.origin !== origin && !(url.origin === "https://employee-dashboard-1-l836.onrender.com" && url.pathname.startsWith("/api/"))) {
        // The built CSS imports this font stylesheet. Substitute an empty local
        // response so CSS preload succeeds without contacting Google.
        if (url.origin === "https://fonts.googleapis.com" && url.pathname === "/css2" && req.method() === "GET") {return route.fulfill({ status: 200, contentType: "text/css", body: "" });}
        violations.push(`external ${req.method()} ${url.href}`); return route.abort();
      }
      if (!url.pathname.startsWith("/api/")) {
        if (req.method() !== "GET") { violations.push(`asset ${req.method()} ${url.pathname}`); return route.abort(); }
        const name = url.pathname === "/" || url.pathname === "/accept-invitation" ? "index.html" : url.pathname.slice(1);
        if (name.includes("..") || name.includes("\\")) { violations.push(`unsafe asset ${name}`); return route.abort(); }
        try { return await route.fulfill({ status: 200, contentType: types[path.extname(name)] || "application/octet-stream", body: await readFile(path.join(build, name)) }); }
        catch { violations.push(`missing asset ${name}`); return route.abort(); }
      }
      const key = `${req.method()} ${url.pathname}`; let body;
      try { body = req.postDataJSON(); } catch { body = undefined; }
      requests.push({ key, query: url.search, body });
      const json = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
      if (key === "GET /api/v1/auth/me") {return actor ? json({ user: { name: "Test User", email, role: actor } }) : json({ message: "Not signed in" }, 401);}
      if (key === "GET /api/v1/hr/dashboard") {return json({ data: { total: 1, counts: {}, pendingReview: [] } });}
      if (key === "GET /api/v1/employees") {return json({ data: { items: [employee], total: 1, page: 1, pages: 1 } });}
      if (key === "GET /api/v1/employees/employee-1") {return json({ data: employee, account: null });}
      if (key === "POST /api/v1/auth/invitations") {
        invites++;
        if (invites === 2) { heldSeen(); await held; }
        if (inviteError) { return json({ message: "Synthetic invitation failure" }, 500); }
        return json({ message: `Invitation response ${invites}`, invitationLink: link });
      }
      if (key === "POST /api/v1/auth/invitations/accept") { accepted = true; return json({ success: true }); }
      if (key === "POST /api/v1/auth/login") { if (loginRole === "QC" && !accepted) {return json({ message: "Not accepted" }, 401);} actor = loginRole; return json({ user: { name: "Test User", email, role: actor } }); }
      if (key === "GET /api/v1/production/history") {if (historyStatus !== 200) { return json({ message: historyStatus === 403 ? "Synthetic history denied" : "Synthetic history error" }, historyStatus); } return json({ data: { items: [{ _id: "revision-1", productionRecordId: "QC-REC-1", submissionStatus: "Submitted", productionDate: "2026-01-02", updatedAt: "2026-01-03" }], total: 1, page: 1, pages: 1 } });}
      if (key === "POST /api/v1/auth/logout") { actor = null; return json({ success: true }); }
      violations.push(`unexpected API ${key}${url.search}`); return route.abort();
    });
    const page = await context.newPage(); page.on("pageerror", e => errors.push(e.message));
    await page.goto(origin + "/");
    await page.getByPlaceholder("name@example.invalid").fill(email);
    await page.getByPlaceholder("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in securely" }).click();
    await visible(page.getByRole("button", { name: "Employee directory" }));
    assert.equal(actor, "Admin");
    assert.deepEqual(requests.find(r => r.key === "POST /api/v1/auth/login").body, { email, password });
    await page.getByRole("button", { name: "Employee directory" }).click();
    await page.getByRole("button", { name: "View profile" }).click();
    await visible(page.getByRole("button", { name: "Send secure invitation" }));
    await page.getByRole("button", { name: "Send secure invitation" }).click();
    await visible(page.getByText("Invitation response 1"));
    await visible(page.getByRole("button", { name: "Copy staging invitation link" }));
    assert.deepEqual(requests.find(r => r.key === "POST /api/v1/auth/invitations").body, { email, role: "QC", employeeRecordId: "employee-1" });
    await page.getByRole("button", { name: "Copy staging invitation link" }).click();
    await visible(page.getByText("Invitation link copied securely."));
    assert.equal(await page.evaluate((expected) => window.__copied.length === 1 && window.__copied[0] === expected, link), true, "Admin copied the expected invitation link");
    assert.equal(await page.getByRole("button", { name: "Copy staging invitation link" }).count(), 0);
    await page.getByRole("button", { name: "Send secure invitation" }).click();
    await seen;
    await page.getByLabel("Invitation / login email").fill("changed@example.invalid");
    heldResolve();
    await page.getByRole("button", { name: "Send secure invitation" }).waitFor({ state: "visible" });
    await page.waitForFunction(() => ![...document.querySelectorAll("button")].find(b => b.textContent === "Send secure invitation")?.disabled);
    assert.equal(await page.getByRole("button", { name: "Copy staging invitation link" }).count(), 0);
    assert.equal(await page.getByText("Invitation response 2").count(), 0);
    assert.deepEqual(requests.filter(r => r.key === "POST /api/v1/auth/invitations")[1].body, { email, role: "QC", employeeRecordId: "employee-1" });
    console.log("PASS first invitation response, Admin copy/clear, and delayed response after target edit");

    actor = "HR";
    await page.goto(origin + "/");
    await page.getByRole("button", { name: "Employee directory" }).click();
    await page.getByRole("button", { name: "View profile" }).click();
    await page.getByRole("button", { name: "Send secure invitation" }).click();
    await visible(page.getByText("Invitation response 3"));
    assert.equal(await page.getByRole("button", { name: "Copy staging invitation link" }).count(), 0);
    assert.equal(await page.evaluate(() => window.__copied.length), 0);
    inviteError = true;
    await page.getByRole("button", { name: "Send secure invitation" }).click();
    await visible(page.getByText("Synthetic invitation failure"));
    assert.equal(await page.getByRole("button", { name: "Copy staging invitation link" }).count(), 0);
    assert.equal(await page.getByText("Invitation response 3").count(), 0);
    console.log("PASS explicit Admin login, HR no-copy, invitation API error");

    await page.goto(link);
    await visible(page.getByRole("heading", { name: "Accept invitation" }));
    assert.equal(new URL(page.url()).hash, "");
    assert.equal(await page.evaluate((value) => [localStorage, sessionStorage].some(store => Object.keys(store).some(key => key.includes(value) || store.getItem(key)?.includes(value))), token), false);
    await page.getByLabel("Invited email").fill(email);
    await page.getByLabel("New password", { exact: true }).fill(password);
    await page.getByLabel("Confirm new password").fill(password);
    await page.getByRole("button", { name: "Activate account" }).click();
    await visible(page.getByRole("heading", { name: "Invitation accepted" }));
    assert.equal(await page.evaluate((value) => [localStorage, sessionStorage].some(store => Object.keys(store).some(key => key.includes(value) || store.getItem(key)?.includes(value))), token), false);
    const acceptance = requests.find(r => r.key === "POST /api/v1/auth/invitations/accept").body;
    assert.equal(acceptance.token === token && acceptance.email === email && acceptance.password === password && Object.keys(acceptance).length === 3, true, "acceptance request matches the synthetic fixture");
    actor = null;
    loginRole = "QC";
    await page.getByRole("button", { name: "Return to sign in" }).click();
    await visible(page.getByText("Invitation accepted. Sign in with your invited email and new password."));
    await page.getByPlaceholder("name@example.invalid").fill(email);
    await page.getByPlaceholder("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in securely" }).click();
    await visible(page.getByRole("heading", { name: "QC Dashboard" }));
    await visible(page.getByText("QC-REC-1"));
    assert.deepEqual(requests.filter(r => r.key === "POST /api/v1/auth/login").at(-1).body, { email, password });
    assert.equal(requests.find(r => r.key === "GET /api/v1/production/history").query, "?page=1&limit=50");
    await visible(page.getByText("1 record(s) — page 1 of 1"));
    for (const status of [403, 500]) {
      historyStatus = status;
      await page.reload();
      await visible(page.getByRole("alert").getByText(status === 403 ? "Synthetic history denied" : "Synthetic history error"));
      assert.equal(await page.getByText("QC-REC-1").count(), 0);
      assert.equal(await page.getByText("1 record(s) — page 1 of 1").count(), 0);
      await visible(page.getByText("No assigned history available."));
    }
    console.log("PASS QC history denial and server error clear history");
    await page.getByRole("button", { name: "Sign out" }).click();
    await visible(page.getByRole("heading", { name: "Welcome back" }));
    assert.equal(requests.filter(r => r.key === "POST /api/v1/auth/logout").length, 1);
    assert.equal(await page.getByText("QC-REC-1").count(), 0);
    assert.deepEqual(violations, []); assert.deepEqual(errors, []);
    console.log("PASS acceptance/token cleanup, login, synthetic assigned QC history, and logout; no unexpected requests or page errors");
  } finally { heldResolve(); await context.close(); await browser.close(); }
});
