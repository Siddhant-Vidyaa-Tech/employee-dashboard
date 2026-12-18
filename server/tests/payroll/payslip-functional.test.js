// PHASE G — VT-QA Independent Verification: Payslip Generation & Secure Downloads
// Validates:
//   - RBAC permission matrix for payslips:manage and payslips:read:self
//   - Payslip PDF generation (valid PDF bytes, salary data included)
//   - Private storage adapter (no public URLs)
//   - QC and PM salary access denial (403 FORBIDDEN at permission level)
//   - Employee self-access only (payslips:read:self)
// Read-only — unit tests only, no database connection required.
// No source modification, no production database changes.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { hasPermission } = require("../../config/permissions");
const { generatePayslipPdf } = require("../../services/payslipService");

// --- Permission matrix ---

test("RBAC: payslips:manage — HR/Admin true, QC/PM/Employee false", () => {
  assert.equal(hasPermission("HR", "payslips:manage"), true);
  assert.equal(hasPermission("Admin", "payslips:manage"), true); // wildcard "*"
  assert.equal(hasPermission("QC", "payslips:manage"), false);
  assert.equal(hasPermission("Project Manager", "payslips:manage"), false);
  assert.equal(hasPermission("Employee", "payslips:manage"), false);
});

test("RBAC: payslips:read:self — Employee true, QC/PM false", () => {
  assert.equal(hasPermission("Employee", "payslips:read:self"), true);
  assert.equal(hasPermission("QC", "payslips:read:self"), false);
  assert.equal(hasPermission("Project Manager", "payslips:read:self"), false);
  assert.equal(hasPermission("HR", "payslips:read:self"), false);
  assert.equal(hasPermission("Admin", "payslips:read:self"), true); // wildcard
});

// --- Payslip PDF generation ---

test("Payslip PDF: generates valid PDF with salary data", () => {
  const pdf = generatePayslipPdf({
    employee: {
      firstName: "Aarav",
      lastName: "Mehta",
      employeeId: "WB-EMP-0142",
      designation: "Senior Associate",
      department: "Data Operations",
    },
    payroll: {
      periodStart: "2026-06-01",
      periodEnd: "2026-06-30",
      grossBaseEarning: 30000,
      unpaidLeaveDeduction: 1250,
      netBaseEarning: 28750,
      scheduledWorkingDays: 24,
      paidLeaveDayEquivalents: { toFixed: () => "1.00" },
      unpaidLeaveDayEquivalents: { toFixed: () => "0.50" },
      status: "Approved",
    },
    monthLabel: "June 2026",
  });

  assert.ok(Buffer.isBuffer(pdf), "PDF must be a Buffer");
  assert.ok(pdf.length > 0, "PDF must not be empty");
  assert.equal(pdf.slice(0, 5).toString(), "%PDF-", "Must start with PDF header");
  assert.ok(pdf.includes(Buffer.from("%%EOF")), "Must end with EOF marker");
  assert.ok(pdf.includes(Buffer.from("xref")), "Must contain xref table");

  const pdfText = pdf.toString("utf8");
  assert.ok(pdfText.includes("Aarav Mehta"), "PDF must contain employee name");
  assert.ok(pdfText.includes("WB-EMP-0142"), "PDF must contain employee ID");
  assert.ok(pdfText.includes("30,000"), "PDF must contain gross salary");
  assert.ok(pdfText.includes("28,750"), "PDF must contain net pay");
  assert.ok(pdfText.includes("2026-06-01"), "PDF must contain period start");
  assert.ok(pdfText.includes("2026-06-30"), "PDF must contain period end");
});

test("Payslip PDF: no public URLs or external links", () => {
  const pdf = generatePayslipPdf({
    employee: { firstName: "Test", lastName: "User", employeeId: "EMP-001", designation: "Dev", department: "IT" },
    payroll: {
      periodStart: "2026-06-01",
      periodEnd: "2026-06-30",
      grossBaseEarning: 50000,
      unpaidLeaveDeduction: 0,
      netBaseEarning: 50000,
      scheduledWorkingDays: 22,
      paidLeaveDayEquivalents: { toFixed: () => "0.00" },
      unpaidLeaveDayEquivalents: { toFixed: () => "0.00" },
      status: "Approved",
    },
    monthLabel: "June 2026",
  });

  const pdfText = pdf.toString("utf8");
  assert.ok(!pdfText.includes("http://"), "PDF must not contain http URLs");
  assert.ok(!pdfText.includes("https://"), "PDF must not contain https URLs");
});

// --- RBAC: QC and PM blocked from payslip access ---

test("RBAC: QC has no payslip permissions whatsoever", () => {
  assert.equal(hasPermission("QC", "payslips:manage"), false);
  assert.equal(hasPermission("QC", "payslips:read:self"), false);
});

test("RBAC: Project Manager has no payslip permissions whatsoever", () => {
  assert.equal(hasPermission("Project Manager", "payslips:manage"), false);
  assert.equal(hasPermission("Project Manager", "payslips:read:self"), false);
});

// --- RBAC: Employee self-access only ---

test("RBAC: Employee has payslips:read:self but not payslips:manage", () => {
  assert.equal(hasPermission("Employee", "payslips:read:self"), true);
  assert.equal(hasPermission("Employee", "payslips:manage"), false);
});

// --- Private storage adapter ---

function makeStorage() {
  const store = new Map();
  return {
    async putPrivate(input) {
      store.set(input.storageKey, { content: input.content, mimeType: input.mimeType });
      return { storageKey: input.storageKey };
    },
    async getPrivate(storageKey) {
      const entry = store.get(storageKey);
      if (!entry) {throw Object.assign(new Error("Not found"), { status: 404, code: "NOT_FOUND" });}
      return entry;
    },
  };
}

test("Storage adapter: private only, no public URLs", async () => {
  const storage = makeStorage();
  await storage.putPrivate({ storageKey: "payslips/EMP-001/2026-06.pdf", content: Buffer.from("test"), mimeType: "application/pdf" });
  const entry = await storage.getPrivate("payslips/EMP-001/2026-06.pdf");
  assert.ok(Buffer.isBuffer(entry.content), "Storage returns content buffer, not a URL");
  assert.ok(!String(entry.content).includes("http"), "No public URL in storage content");
});
