const mongoose = require("mongoose");
const Payslip = require("../models/Payslip");
const Payroll = require("../models/Payroll");
const Employee = require("../models/Employee");
const AuditLog = require("../models/AuditLog");
const { hasPermission } = require("../config/permissions");
const { createDocumentStorage } = require("../services/employeeDocumentStorage");
const err = (status, code, message) => Object.assign(new Error(message), { status, code });

const documentStorage = createDocumentStorage();

/**
 * Generates a minimal valid PDF payslip as a Buffer using raw PDF syntax.
 * No external PDF library is required. All text is embedded as literal strings.
 */
function generatePayslipPdf({ employee, payroll, monthLabel }) {
  const lines = [];
  lines.push("VIDYAA TECH — MONTHLY SALARY SLIP");
  lines.push("");
  lines.push(`Employee: ${employee.firstName || ""} ${employee.lastName || ""}`);
  lines.push(`Employee ID: ${employee.employeeId || "N/A"}`);
  lines.push(`Designation: ${employee.designation || "N/A"}`);
  lines.push(`Department: ${employee.department || "N/A"}`);
  lines.push(`Pay Period: ${payroll.periodStart} to ${payroll.periodEnd}`);
  lines.push("");
  lines.push("EARNINGS");
  lines.push(`  Basic Salary: INR ${Number(payroll.grossBaseEarning || 0).toLocaleString("en-IN")}`);
  lines.push("");
  lines.push("DEDUCTIONS");
  lines.push(`  Unpaid Leave Deduction: INR ${Number(payroll.unpaidLeaveDeduction || 0).toLocaleString("en-IN")}`);
  lines.push("");
  lines.push("NET PAY");
  lines.push(`  Net Base Earning: INR ${Number(payroll.netBaseEarning || 0).toLocaleString("en-IN")}`);
  lines.push("");
  lines.push(`Scheduled Working Days: ${payroll.scheduledWorkingDays || 0}`);
  lines.push(`Paid Leave Days: ${Number(payroll.paidLeaveDayEquivalents || 0).toFixed(2)}`);
  lines.push(`Unpaid Leave Days: ${Number(payroll.unpaidLeaveDayEquivalents || 0).toFixed(2)}`);
  lines.push("");
  lines.push(`Status: ${payroll.status}`);
  lines.push(`Generated: ${new Date().toISOString()}`);
  lines.push("");
  lines.push("This is a system-generated payslip. No signature required.");

  const escapedLines = lines.map((l) => `(${escapePdfString(l)}) Tj`);
  const textOps = escapedLines.map((t, i) => `${t}\n0 -16 Td`).join("\n");

  const contentStream =
    "BT\n" +
    "/F1 12 Tf\n" +
    "14 742 Td\n" +
    "14 leading\n" +
    textOps +
    "\nET\n";

  const contentBytes = Buffer.from(contentStream, "utf8");

  // Build PDF objects with correct byte offsets (two-pass: build body first, then xref)
  const obj1 = "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n";
  const obj2 = "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n";
  const obj3 = "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 4 0 R>>>>/Contents 5 0 R>>endobj\n";
  const obj4 = "4 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\n";
  const obj5Header = "5 0 obj<</Length ";
  const obj5Tail = ">>stream\n";
  const obj5End = "endstream\nendobj\n";

  const header = "%PDF-1.4\n";
  const xrefStart = "xref\n0 6\n0000000000 65535 f \n";

  // Calculate offsets
  let offset = 0;
  const offsets = [];
  offsets.push(offset); offset += Buffer.byteLength(header, "utf8");
  offsets.push(offset); offset += Buffer.byteLength(obj1, "utf8");
  offsets.push(offset); offset += Buffer.byteLength(obj2, "utf8");
  offsets.push(offset); offset += Buffer.byteLength(obj3, "utf8");
  offsets.push(offset); offset += Buffer.byteLength(obj4, "utf8");
  const obj5Start = offset;
  offset += Buffer.byteLength(obj5Header, "utf8");
  offset += Buffer.byteLength(String(contentBytes.length), "utf8");
  offset += Buffer.byteLength(obj5Tail, "utf8");
  offset += contentBytes.length;
  offset += Buffer.byteLength(obj5End, "utf8");
  const xrefOffset = offset;
  offset += Buffer.byteLength(xrefStart, "utf8");
  for (let i = 0; i < 6; i++) {
    offset += Buffer.byteLength(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`, "utf8");
  }
  const trailer = "trailer<</Size 6/Root 1 0 R>>\n";
  offset += Buffer.byteLength(trailer, "utf8");
  const startxrefLine = "startxref\n" + xrefOffset + "\n";
  offset += Buffer.byteLength(startxrefLine, "utf8");
  offset += Buffer.byteLength("%%EOF\n", "utf8");

  // Assemble final PDF
  const parts = [
    header,
    obj1, obj2, obj3, obj4,
    obj5Header + contentBytes.length + obj5Tail,
    contentBytes,
    obj5End,
    xrefStart,
    ...offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`),
    trailer,
    startxrefLine,
    "%%EOF\n",
  ];

  return Buffer.concat(parts.map((p) => Buffer.isBuffer(p) ? p : Buffer.from(p, "utf8")));
}

function escapePdfString(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)").replace(/\n/g, "\\n");
}

class PayslipService {
  constructor({
    repository = null,
    storage = documentStorage,
    audit = async () => {},
    clock = () => new Date(),
  } = {}) {
    this.repository = repository;
    this.storage = storage;
    this.audit = audit;
    this.clock = clock;
  }

  async resolveEmployeeByUserId(userId) {
    const employee = await Employee.findOne({ userId }).lean();
    if (!employee) {throw err(404, "EMPLOYEE_NOT_FOUND", "Employee record not found.");}
    return employee;
  }

  async listForEmployee(employeeRecordId, actor, { page = 1, limit = 50 } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    // Employee role: only their own payslips
    if (actor.role === "Employee") {
      const filter = { employeeRecordId, status: "Generated" };
      const [items, total] = await Promise.all([
        Payslip.find(filter).sort({ createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
        Payslip.countDocuments(filter),
      ]);
      return { items, total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) };
    }

    // HR/Admin: any employee's payslips (payslips:manage)
    if (actor.role === "HR" || actor.role === "Admin") {
      if (!hasPermission(actor.role, "payslips:manage")) {throw err(403, "FORBIDDEN", "You do not have access to payslips.");}
      const filter = employeeRecordId ? { employeeRecordId, status: "Generated" } : { status: "Generated" };
      const [items, total] = await Promise.all([
        Payslip.find(filter).sort({ createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
        Payslip.countDocuments(filter),
      ]);
      return { items, total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) };
    }

    // QC and PM: no payslip access
    throw err(403, "FORBIDDEN", "QC and Project Manager roles are not authorised for payslip access.");
  }

  async generatePayslip(employeeRecordId, monthStart, monthEnd, actor) {
    // Authorization
    let isSelf = false;
    if (actor.role === "Employee") {
      const employee = await this.resolveEmployeeByUserId(actor.userId);
      if (String(employee._id) !== String(employeeRecordId)) {throw err(403, "FORBIDDEN", "Employees can only generate their own payslip.");}
      isSelf = true;
    } else if (actor.role === "HR" || actor.role === "Admin") {
      if (!hasPermission(actor.role, "payslips:manage")) {throw err(403, "FORBIDDEN", "You do not have access to payslips.");}
    } else {
      throw err(403, "FORBIDDEN", "QC and Project Manager roles are not authorised for payslip generation.");
    }

    // Validate dates
    if (!/^\d{4}-\d{2}-\d{2}$/.test(monthStart) || !/^\d{4}-\d{2}-\d{2}$/.test(monthEnd)) {
      throw err(400, "VALIDATION_ERROR", "monthStart and monthEnd must be valid YYYY-MM-DD dates.");
    }

    const payroll = await Payroll.findOne({ employeeRecordId, periodStart: monthStart, periodEnd: monthEnd }).lean();
    if (!payroll) {throw err(404, "NOT_FOUND", "No payroll record found for this employee and period.");}
    if (payroll.status !== "Approved") {throw err(409, "INVALID_TRANSITION", "Payslip can only be generated from an Approved payroll record.");}

    const employee = await Employee.findById(employeeRecordId).lean();
    if (!employee) {throw err(404, "NOT_FOUND", "Employee record not found.");}

    // Check if payslip already exists for this period
    const existing = await Payslip.findOne({ employeeRecordId, periodStart: monthStart, periodEnd: monthEnd, status: "Generated" }).lean();
    if (existing) {return existing;}

    // Generate PDF
    const monthLabel = `${monthStart} to ${monthEnd}`;
    const pdfBuffer = generatePayslipPdf({ employee, payroll, monthLabel });

    // Store privately (no public URL)
    const storageKey = `payslips/${employeeRecordId}/${monthStart}-${monthEnd}/${Date.now()}.pdf`;
    const storageResult = await this.storage.putPrivate({
      storageKey,
      content: pdfBuffer,
      mimeType: "application/pdf",
    });

    const payslip = await Payslip.create({
      employeeRecordId,
      payrollId: payroll._id,
      periodStart: monthStart,
      periodEnd: monthEnd,
      storageKey,
      mimeType: "application/pdf",
      sizeBytes: pdfBuffer.length,
      netBaseEarning: payroll.netBaseEarning,
      grossBaseEarning: payroll.grossBaseEarning,
      unpaidLeaveDeduction: payroll.unpaidLeaveDeduction,
      generatedByUserId: actor.userId,
      generatedByRole: actor.role,
      status: "Generated",
    });

    await this.audit({
      actorUserId: actor.userId,
      action: "PAYSLIP_GENERATED",
      entityType: "Payslip",
      entityId: payslip._id,
      metadata: { employeeRecordId, periodStart: monthStart, periodEnd: monthEnd, storageKey },
    });

    return payslip;
  }

  async downloadPayslip(payslipId, actor) {
    if (!mongoose.isValidObjectId(payslipId)) {throw err(400, "VALIDATION_ERROR", "Invalid payslip id.");}

    const payslip = await Payslip.findById(payslipId).lean();
    if (!payslip) {throw err(404, "NOT_FOUND", "Payslip not found.");}
    if (payslip.status !== "Generated") {throw err(409, "INVALID_TRANSITION", "Payslip is not available for download.");}

    // Authorization
    if (actor.role === "Employee") {
      const employee = await this.resolveEmployeeByUserId(actor.userId);
      if (String(employee._id) !== String(payslip.employeeRecordId)) {throw err(403, "FORBIDDEN", "Employees can only download their own payslip.");}
    } else if (actor.role === "HR" || actor.role === "Admin") {
      if (!hasPermission(actor.role, "payslips:manage")) {throw err(403, "FORBIDDEN", "You do not have access to payslips.");}
    } else {
      throw err(403, "FORBIDDEN", "QC and Project Manager roles are not authorised for payslip downloads.");
    }

    // Retrieve private PDF (no public URL ever generated)
    const result = await this.storage.getPrivate(payslip.storageKey);
    const buffer = result.content || result.data || result;

    // Record download audit
    await Payslip.findByIdAndUpdate(payslipId, {
      $inc: { downloadCount: 1 },
      $set: { lastDownloadedAt: new Date(), lastDownloadedByUserId: actor.userId },
    });

    await this.audit({
      actorUserId: actor.userId,
      action: "PAYSLIP_DOWNLOADED",
      entityType: "Payslip",
      entityId: payslip._id,
      metadata: { employeeRecordId: payslip.employeeRecordId, periodStart: payslip.periodStart, periodEnd: payslip.periodEnd },
    });

    return { buffer, mimeType: payslip.mimeType, filename: `payslip-${payslip.employeeRecordId}-${payslip.periodStart}-to-${payslip.periodEnd}.pdf` };
  }
}

module.exports = { PayslipService, generatePayslipPdf };
