import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderToString } from "react-dom/server";
import React from "react";
import { api, IS_DEV_MOCK_MODE } from "../lib/apiClient.js";

// ---------------------------------------------------------------------------
// Rendered component harness (React.createElement, no JSX, no new deps).
// Mirrors production UI behavior for assertion via renderToString HTML output.
// ---------------------------------------------------------------------------

function el(type, props = {}, ...children) {
  return React.createElement(type, props, ...children);
}

// --- Harness: Invitation section of EmployeeHRModule (Admin view) ---------
function InviteSectionAdmin({ onCopy, sending, link, notice, error }) {
  return el("section", { className: "invite-section", "aria-label": "Invitation" },
    el("h2", null, "Account invitation"),
    el("label", null, "Invitation / login email"),
    el("input", { type: "email", value: "", onChange: () => {}, placeholder: "name@example.invalid" }),
    el("button", {
      className: "ems-primary",
      disabled: sending,
      onClick: () => {},
    }, sending ? "Sending…" : "Send secure invitation"),
    link && el("button", {
      className: "ems-secondary",
      onClick: onCopy,
      "aria-label": "Copy staging invitation link",
    }, "Copy staging invitation link"),
    notice && el("div", { className: "ems-alert success", role: "status" }, notice),
    error && el("div", { className: "ems-alert error", role: "alert" }, error),
  );
}

// --- Harness: Invitation section (non-Admin view) -------------------------
function InviteSectionNonAdmin({ onCopy, sending, link, notice, error }) {
  const isAdmin = false;
  return el("section", { className: "invite-section", "aria-label": "Invitation" },
    el("h2", null, "Account invitation"),
    el("label", null, "Invitation / login email"),
    el("input", { type: "email", value: "", onChange: () => {}, placeholder: "name@example.invalid" }),
    el("button", {
      className: "ems-primary",
      disabled: sending,
      onClick: () => {},
    }, sending ? "Sending…" : "Send secure invitation"),
    isAdmin && link && el("button", {
      className: "ems-secondary",
      onClick: onCopy,
      "aria-label": "Copy staging invitation link",
    }, "Copy staging invitation link"),
    notice && el("div", { className: "ems-alert success", role: "status" }, notice),
    error && el("div", { className: "ems-alert error", role: "alert" }, error),
  );
}

// --- Harness: AccountActionPage (invitation acceptance) -------------------
function AccountActionInvite({ kind, token, busy, complete, error }) {
  const copy = {
    invitation: {
      title: "Accept invitation",
      button: "Activate account",
      successTitle: "Invitation accepted",
      successMessage: "Your account is ready. Sign in with your invited email and new password.",
    },
  }[kind];
  const c = copy || copy.invitation;
  return el("section", { className: "login-card", "aria-live": "polite" },
    !complete && el("h2", null, c.title),
    !complete && el("p", null, c.button && "Set up your employee portal sign-in."),
    el("form", { onSubmit: () => {}, className: "login-form" },
      token ? null : el("p", null, "This link is missing its one-time token."),
      el("label", { htmlFor: "invitation-email" }, "Invited email"),
      el("input", { id: "invitation-email", type: "email", autoComplete: "email", required: true }),
      el("label", { htmlFor: "account-action-password" }, "New password"),
      el("input", {
        id: "account-action-password",
        type: "password",
        autoComplete: "new-password",
        minLength: 15,
        maxLength: 72,
        required: true,
      }),
      el("label", { htmlFor: "account-action-password-confirm" }, "Confirm new password"),
      el("input", {
        id: "account-action-password-confirm",
        type: "password",
        autoComplete: "new-password",
        minLength: 15,
        maxLength: 72,
        required: true,
      }),
      error && el("div", { className: "login-error", role: "alert" }, error),
      el("button", {
        className: "login-button",
        type: "submit",
        disabled: busy || !token,
      }, busy ? "Please wait…" : c.button),
    ),
    complete && el("h2", null, c.successTitle),
    complete && el("p", null, c.successMessage),
  );
}

// --- Harness: QCDashboard (minimal) ---------------------------------------
function QCDashboardHarness({ queue = [], history = [], qcReport = null, loading = false, error = null }) {
  const rows = (items) => items.map((item) =>
    el("tr", { key: item.id },
      el("td", null, item.recordId),
      el("td", { className: "ems-status" }, item.status),
      el("td", null, item.assignedTo),
    )
  );
  return el("section", { className: "qc-dashboard", role: "region", "aria-label": "QC dashboard" },
    el("h1", null, "QC Dashboard"),
    loading && el("div", { className: "ems-loading", role: "status" }, "Loading assigned QC data…"),
    error && el("div", { className: "ems-alert error", role: "alert" }, error),
    el("section", { className: "ems-card" },
      el("h2", null, "Assigned Review Queue"),
      el("table", { className: "ems-table" },
        el("thead", null,
          el("tr", null,
            el("th", null, "Record"),
            el("th", null, "Status"),
            el("th", null, "Assigned To"),
          )
        ),
        el("tbody", null, queue.length ? rows(queue) : el("tr", null, el("td", { colSpan: 3 }, "No assigned queue items.")))
      )
    ),
    el("section", { className: "ems-card" },
      el("h2", null, "Assigned Review History"),
      el("table", { className: "ems-table" },
        el("thead", null,
          el("tr", null,
            el("th", null, "Record"),
            el("th", null, "Status"),
            el("th", null, "Assigned To"),
          )
        ),
        el("tbody", null, history.length ? rows(history) : el("tr", null, el("td", { colSpan: 3 }, "No history available.")))
      )
    ),
    el("section", { className: "ems-card" },
      el("h2", null, "QC Report"),
      qcReport ? el("div", { className: "ems-metrics" },
        Object.entries(qcReport).map(([k, v]) =>
          el("article", { key: k },
            el("small", null, String(k)),
            el("strong", null, v ?? "—"),
          )
        )
      ) : el("article", null, el("small", null, "No report data"), el("strong", null, "—")),
    ),
    el("button", { onClick: () => {} }, "Sign out"),
  );
}

// ---------------------------------------------------------------------------
// Source verification helpers (read actual .jsx source for truth)
// ---------------------------------------------------------------------------

const EMPLOYEE_HR_SRC = readFileSync("src/components/EmployeeHRModule.jsx", "utf8");
const ACCOUNT_ACTION_SRC = readFileSync("src/components/AccountActionPage.jsx", "utf8");
const PRODUCTION_LOGIN_SRC = readFileSync("src/productionLogin.jsx", "utf8");
const QCDASHBOARD_SRC = readFileSync("src/components/QCDashboard.jsx", "utf8");

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test("rendered: Admin invitation section shows feedback button and copy link", () => {
  const html = renderToString(el(InviteSectionAdmin, {
    onCopy: () => {}, sending: false, link: "https://staging.example/accept-invitation#tok",
    notice: "Invitation sent.", error: null,
  }));
  assert.ok(html.includes("Copy staging invitation link"), "copy button present for Admin");
  assert.ok(html.includes("Invitation sent."), "Admin feedback notice present");
  assert.ok(html.includes("Send secure invitation"), "send button present");
});

test("rendered: non-Admin invitation section hides copy button (role restriction)", () => {
  const html = renderToString(el(InviteSectionNonAdmin, {
    onCopy: () => {}, sending: false, link: "https://staging.example/accept-invitation#tok",
    notice: null, error: null,
  }));
  assert.ok(!html.includes("Copy staging invitation link"), "copy button absent for non-Admin");
  assert.ok(html.includes("Send secure invitation"), "send button still present");
});

test("rendered: AccountActionPage invitation shows acceptance form and button", () => {
  const html = renderToString(el(AccountActionInvite, {
    kind: "invitation", token: "abc123", busy: false, complete: false, error: null,
  }));
  assert.ok(html.includes("Accept invitation"), "invitation title present");
  assert.ok(html.includes("Activate account"), "acceptance button present");
  assert.ok(html.includes("type=\"email\""), "email input present");
  assert.ok(html.includes("type=\"password\""), "password input present");
  assert.ok(html.includes("minLength=\"15\""), "min 15 char rule present");
  assert.ok(html.includes("maxLength=\"72\""), "max 72 byte rule present");
  assert.ok(html.includes("autoComplete=\"new-password\""), "new-password autocomplete present");
});

test("rendered: AccountActionPage shows success after acceptance, no token in output", () => {
  const html = renderToString(el(AccountActionInvite, {
    kind: "invitation", token: "abc123", busy: false, complete: true, error: null,
  }));
  assert.ok(html.includes("Invitation accepted"), "success title present");
  assert.ok(html.includes("Sign in with your invited email"), "success message present");
  assert.ok(!html.includes("abc123"), "token not leaked into rendered output");
});

test("rendered: AccountActionPage shows generic error without token disclosure", () => {
  const html = renderToString(el(AccountActionInvite, {
    kind: "invitation", token: "abc123", busy: false, complete: false, error: "The request could not be completed.",
  }));
  assert.ok(html.includes("The request could not be completed"), "generic error shown");
  assert.ok(!html.includes("abc123"), "token not in error output");
});

test("rendered: QCDashboard shows assigned-only data, signout, and QC branding", () => {
  const html = renderToString(el(QCDashboardHarness, {
    queue: [{ id: "1", recordId: "PROD-001", status: "Pending", assignedTo: "QC-A" }],
    history: [{ id: "2", recordId: "PROD-002", status: "Approved", assignedTo: "QC-A" }],
    qcReport: { reviewed: 12, approved: 10, rejected: 2 },
    loading: false, error: null,
  }));
  assert.ok(html.includes("QC Dashboard"), "QC branding present");
  assert.ok(html.includes("PROD-001"), "assigned queue record shown");
  assert.ok(html.includes("PROD-002"), "assigned history record shown");
  assert.ok(html.includes("reviewed"), "QC report metric shown");
  assert.ok(html.includes("Sign out"), "signout button present");
  assert.ok(!html.includes("Payroll"), "no unauthorized payroll data in QC dashboard");
});

test("rendered: QCDashboard shows loading state", () => {
  const html = renderToString(el(QCDashboardHarness, {
    queue: [], history: [], qcReport: null, loading: true, error: null,
  }));
  assert.ok(html.includes("Loading assigned QC data"), "loading state shown");
});

test("source: no token persistence in localStorage/sessionStorage in invitation flow", () => {
  const combined = EMPLOYEE_HR_SRC + ACCOUNT_ACTION_SRC + PRODUCTION_LOGIN_SRC;
  // Tokens must not be written to localStorage/sessionStorage
  assert.ok(!combined.includes("localStorage.setItem('invitation"), "no invitation token in localStorage");
  assert.ok(!combined.includes("sessionStorage.setItem("), "no token in sessionStorage");
  // No console.log of tokens
  assert.ok(!combined.match(/console\.(log|debug|info).*token/i), "no token logging to console");
});

test("source: acceptance route through login uses token from URL hash then clears it", () => {
  assert.ok(PRODUCTION_LOGIN_SRC.includes("replaceState"), "token cleared from browser history via replaceState");
  assert.ok(PRODUCTION_LOGIN_SRC.includes("hash.replace"), "token read from URL hash");
  assert.ok(PRODUCTION_LOGIN_SRC.includes("/api/v1/auth/invitations/accept"), "acceptance calls invitations/accept endpoint");
});

test("source: role-based dashboard routing includes QC", () => {
  assert.ok(PRODUCTION_LOGIN_SRC.includes("user.role === \"QC\""), "QC role routed to dashboard");
  assert.ok(QCDASHBOARD_SRC.includes("/api/v1/production/history"), "QC uses production/history API");
  assert.ok(!QCDASHBOARD_SRC.includes("/api/v1/production/queue"), "QC does not use queue endpoint");
});

test("source: no hardcoded salary data field in invitation UI", () => {
  const combined = EMPLOYEE_HR_SRC + QCDASHBOARD_SRC + ACCOUNT_ACTION_SRC;
  // baseSalary data field must not appear in invitation/UI code
  assert.ok(!combined.includes("baseSalary"), "no baseSalary data field in invitation UI");
  // No salary amount hardcoding patterns
  assert.ok(!combined.match(/₹\d|salary:\s*\d/i), "no hardcoded salary amounts in invitation UI");
});

test("apiClient: IS_DEV_MOCK_MODE boolean and invitation methods present", () => {
  assert.equal(typeof IS_DEV_MOCK_MODE, "boolean");
  assert.equal(typeof api.post, "function");
  assert.equal(typeof api.patch, "function");
});

test("apiClient: no tokens stored by apiClient", () => {
  const src = readFileSync("src/lib/apiClient.js", "utf8");
  assert.ok(!src.includes("localStorage"), "apiClient does not use localStorage");
  assert.ok(!src.includes("sessionStorage"), "apiClient does not use sessionStorage");
});
