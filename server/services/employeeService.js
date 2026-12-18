const crypto = require("node:crypto");
const mongoose = require("mongoose");
const AuditLog = require("../models/AuditLog");
const { EmployeeRepository } = require("../repositories/employeeRepository");
const Employee = require("../models/Employee");
const { hasPermission } = require("../config/permissions");

const LIFECYCLE = ["Draft", "Pending verification", "Approved", "Onboarding", "Active", "Suspended", "Terminated", "Rejected"];
const EMPLOYMENT_TYPES = ["Permanent", "Contract", "Intern", "Freelancer"];
const DOCUMENT_MIMES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const CREATE_FIELDS = new Set([
  "firstName", "lastName", "email", "phone", "fatherName", "motherName", "dateOfBirth", "address",
  "qualifications", "subjectExpertise", "department", "designation", "joiningDate", "employmentType",
  "reportingManagerId", "invitationRole",
]);
const UPDATE_FIELDS = new Set([...CREATE_FIELDS].filter((key) => !["joiningDate"].includes(key)));

function httpError(status, code, message) {
  const error = new Error(message); error.status = status; error.code = code; return error;
}
function cleanText(value, field, max = 160, required = false) {
  if (typeof value !== "string") {
    if (required) {throw httpError(400, "VALIDATION_ERROR", `${field} is required.`);}
    return value;
  }
  const result = value.trim();
  if ((required && !result) || result.length > max) {throw httpError(400, "VALIDATION_ERROR", `${field} is invalid.`);}
  return result;
}
function dateOnly(value, field, required = false) {
  if ((value === undefined || value === "") && !required) {return undefined;}
  if (!Employee.isValidDateOnly(value)) {throw httpError(400, "VALIDATION_ERROR", `${field} must be a valid YYYY-MM-DD date.`);}
  return value;
}
function buildFields(input, allowed, { creating = false } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {throw httpError(400, "VALIDATION_ERROR", "Provide an object with employee details.");}
  const fields = {};
  for (const key of Object.keys(input)) {if (!allowed.has(key)) {throw httpError(400, "FIELD_NOT_ALLOWED", `The field '${key}' cannot be changed here.`);}}
  for (const key of ["firstName", "lastName", "fatherName", "motherName", "phone", "department", "designation"]) {
    if (input[key] !== undefined) {fields[key] = cleanText(input[key], key, key === "phone" ? 30 : 120, creating && ["firstName", "lastName", "department", "designation"].includes(key));}
  }
  if (input.email !== undefined) {
    const email = cleanText(input.email, "email", 254, true).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {throw httpError(400, "VALIDATION_ERROR", "Enter a valid work email.");}
    fields.email = email;
  } else if (creating) {throw httpError(400, "VALIDATION_ERROR", "A work email is required by the existing employee index.");}
  if (input.dateOfBirth !== undefined) {fields.dateOfBirth = dateOnly(input.dateOfBirth, "dateOfBirth");}
  if (input.joiningDate !== undefined || creating) {
    const value = dateOnly(input.joiningDate, "joiningDate", creating);
    if (value) {fields.joiningDate = new Date(`${value}T00:00:00.000Z`);}
  }
  for (const key of ["qualifications", "subjectExpertise"]) {
    if (input[key] !== undefined) {
      if (!Array.isArray(input[key]) || input[key].length > 30) {throw httpError(400, "VALIDATION_ERROR", `${key} must be a list of up to 30 values.`);}
      fields[key] = input[key].map((item) => cleanText(item, key, 160, true));
    }
  }
  if (input.address !== undefined) {
    const allowedAddress = new Set(["line1", "line2", "city", "state", "postalCode", "country"]);
    if (!input.address || typeof input.address !== "object" || Array.isArray(input.address)
      || Object.keys(input.address).some((key) => !allowedAddress.has(key))) {throw httpError(400, "VALIDATION_ERROR", "Address fields are invalid.");}
    fields.address = Object.fromEntries(Object.entries(input.address).map(([key, value]) => [key, cleanText(value, `address.${key}`, key.startsWith("line") ? 200 : 100)]));
  }
  if (input.employmentType !== undefined) {
    if (!EMPLOYMENT_TYPES.includes(input.employmentType)) {throw httpError(400, "VALIDATION_ERROR", "Employment type is invalid.");}
    fields.employmentType = input.employmentType;
  } else if (creating) {throw httpError(400, "VALIDATION_ERROR", "Employment type is required.");}
  if (input.invitationRole !== undefined) {
    if (!["Admin", "HR", "Project Manager", "QC", "Employee"].includes(input.invitationRole)) {throw httpError(400, "VALIDATION_ERROR", "Access role is invalid.");}
    fields.invitationRole = input.invitationRole;
  }
  if (input.reportingManagerId !== undefined) {
    if (input.reportingManagerId !== null && !mongoose.isValidObjectId(input.reportingManagerId)) {throw httpError(400, "VALIDATION_ERROR", "Reporting manager reference is invalid.");}
    fields.reportingManagerId = input.reportingManagerId || null;
  }
  return fields;
}
function employeeCode() { return `EMP-${crypto.randomBytes(5).toString("hex").toUpperCase()}`; }

async function auditEmployee({ actorUserId, action, employeeId, contextCode, outcome = "SUCCESS" }) {
  return AuditLog.create({
    actorType: "User", actorUserId, action, entityType: "Employee", entityId: employeeId,
    occurredAt: new Date(), outcome, redactedChangeMetadata: { contextCode },
  });
}

class EmployeeService {
  constructor({ repository = new EmployeeRepository(), audit = auditEmployee, clock = () => new Date() } = {}) {
    this.repository = repository; this.audit = audit; this.clock = clock;
  }

  async list(query = {}) {
    const page = Number(query.page === undefined || query.page === "" ? 1 : query.page);
    const limit = Number(query.limit === undefined || query.limit === "" ? 20 : query.limit);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {throw httpError(400, "VALIDATION_ERROR", "Page or page size is invalid.");}
    for (const key of ["joiningFrom", "joiningTo"]) {if (query[key]) {dateOnly(query[key], key);}}
    if (query.joiningFrom && query.joiningTo && query.joiningFrom > query.joiningTo) {throw httpError(400, "VALIDATION_ERROR", "Joining date range is invalid.");}
    if (query.employmentStatus && !LIFECYCLE.includes(query.employmentStatus)) {throw httpError(400, "VALIDATION_ERROR", "Employment status is invalid.");}
    return this.repository.list({
      page, limit,
      search: typeof query.search === "string" ? query.search.trim().slice(0, 100) : "",
      department: typeof query.department === "string" ? query.department.trim().slice(0, 100) : "",
      designation: typeof query.designation === "string" ? query.designation.trim().slice(0, 100) : "",
      employmentStatus: query.employmentStatus || "", joiningFrom: query.joiningFrom || "", joiningTo: query.joiningTo || "",
      sortBy: query.sortBy || "createdAt", sortOrder: query.sortOrder || "desc",
    });
  }

  async report() {
    if (!this.repository.report) {throw httpError(503, "REPORT_UNAVAILABLE", "Employee reports are unavailable.");}
    return this.repository.report();
  }

  async create(input, actorUserId) {
    const fields = buildFields(input, CREATE_FIELDS, { creating: true });
    if (this.repository.findByWorkEmail && await this.repository.findByWorkEmail(fields.email)) {throw httpError(409, "DUPLICATE_WORK_EMAIL", "An employee record already uses this work email.");}
    if (fields.reportingManagerId && this.repository.findActiveManager && !await this.repository.findActiveManager(fields.reportingManagerId)) {throw httpError(400, "INVALID_REPORTING_MANAGER", "Choose an active employee as the reporting manager.");}
    const now = this.clock();
    const employee = await this.repository.create({
      ...fields,
      employeeId: employeeCode(),
      employmentStatus: "Pending verification",
      onboardingStatus: "Pending verification",
      verificationStatus: "Pending",
      onboardingHistory: [{ status: "Pending verification", actorUserId, occurredAt: now }],
    });
    await this.audit({ actorUserId, action: "EMPLOYEE_REGISTERED", employeeId: employee._id, contextCode: "HR_REGISTRATION" });
    return employee;
  }

  async getForActor(id, actor) {
    if (id !== "me" && !mongoose.isValidObjectId(id)) {throw httpError(400, "INVALID_EMPLOYEE_ID", "Employee record was not found.");}
    const employee = id === "me" ? await this.repository.findByUserId(actor.userId) : await this.repository.findById(id);
    if (!employee) {throw httpError(404, "EMPLOYEE_NOT_FOUND", "Employee record was not found.");}
    if (actor.role === "Employee" && String(employee.userId) !== String(actor.userId)) {throw httpError(403, "FORBIDDEN", "You cannot access another employee record.");}
    if (actor.role !== "Employee" && !hasPermission(actor.role, "employees:read")) {throw httpError(403, "FORBIDDEN", "You do not have access to employee records.");}
    return employee;
  }

  async getForDownload(id, actor) {
    if (!mongoose.isValidObjectId(id)) {throw httpError(400, "INVALID_EMPLOYEE_ID", "Employee record was not found.");}
    const employee = await this.repository.findByIdWithDocumentKeys(id);
    if (!employee) {throw httpError(404, "EMPLOYEE_NOT_FOUND", "Employee record was not found.");}
    if (actor.role === "Employee" && String(employee.userId) !== String(actor.userId)) {throw httpError(403, "FORBIDDEN", "You cannot access another employee record.");}
    if (actor.role !== "Employee" && !hasPermission(actor.role, "employees:read")) {throw httpError(403, "FORBIDDEN", "You do not have access to employee records.");}
    return employee;
  }

  async update(id, input, actor) {
    const before = await this.getForActor(id, actor);
    if (actor.role === "Employee") {
      const selfAllowed = new Set(["phone", "address"]);
      if (Object.keys(input || {}).some((key) => !selfAllowed.has(key))) {throw httpError(403, "FORBIDDEN", "Employees may update only their contact details.");}
    }
    const allowed = actor.role === "Employee" ? new Set(["phone", "address"]) : UPDATE_FIELDS;
    const fields = buildFields(input, allowed);
    if (fields.invitationRole && before.userId) {throw httpError(409, "ACCOUNT_ROLE_CANONICAL", "A linked account's role must be changed through account administration.");}
    if (!Object.keys(fields).length) {throw httpError(400, "VALIDATION_ERROR", "Provide at least one permitted field to update.");}
    if (fields.email && this.repository.findByWorkEmail && await this.repository.findByWorkEmail(fields.email, before._id)) {throw httpError(409, "DUPLICATE_WORK_EMAIL", "An employee record already uses this work email.");}
    if (fields.reportingManagerId && this.repository.findActiveManager && !await this.repository.findActiveManager(fields.reportingManagerId, before._id)) {throw httpError(400, "INVALID_REPORTING_MANAGER", "Choose another active employee as the reporting manager.");}
    const updated = await this.repository.update(before._id, fields);
    if (!updated) {throw httpError(404, "EMPLOYEE_NOT_FOUND", "Employee record was not found.");}
    await this.audit({ actorUserId: actor.userId, action: "EMPLOYEE_PROFILE_UPDATED", employeeId: before._id, contextCode: actor.role === "Employee" ? "SELF_SERVICE_UPDATE" : "HR_PROFILE_UPDATE" });
    return updated;
  }

  async setOnboarding(id, status, reason, actor) {
    if (!["Approved", "Rejected", "Suspended", "Terminated"].includes(status)) {throw httpError(400, "INVALID_TRANSITION", "That onboarding transition is not allowed.");}
    const employee = await this.getForActor(id, actor);
    if (status === "Approved" && !["Pending verification", "Onboarding"].includes(employee.onboardingStatus)) {throw httpError(409, "INVALID_TRANSITION", "Only pending onboarding can be approved.");}
    if (status === "Rejected" && employee.onboardingStatus !== "Pending verification") {throw httpError(409, "INVALID_TRANSITION", "Only pending onboarding can be rejected.");}
    if (["Suspended", "Terminated"].includes(status) && !["Active", "Onboarding", "Approved"].includes(employee.onboardingStatus)) {throw httpError(409, "INVALID_TRANSITION", "This employee cannot enter that status from the current lifecycle state.");}
    if (status === "Rejected" && !cleanText(reason, "reason", 500, true)) {throw httpError(400, "VALIDATION_ERROR", "A rejection reason is required.");}
    const now = this.clock();
    const updated = await this.repository.update(employee._id, {
      onboardingStatus: status,
      employmentStatus: status,
      ...(status === "Terminated" ? { employmentEndDate: now.toISOString().slice(0, 10) } : {}),
      onboardingHistory: [...(employee.onboardingHistory || []), { status, actorUserId: actor.userId, occurredAt: now, ...(reason ? { reason: cleanText(reason, "reason", 500) } : {}) }],
    });
    await this.audit({ actorUserId: actor.userId, action: `EMPLOYEE_ONBOARDING_${status.toUpperCase().replaceAll(" ", "_")}`, employeeId: employee._id, contextCode: "HR_LIFECYCLE_REVIEW" });
    return updated;
  }

  async verifyDocument(id, documentId, status, reason, actor) {
    if (!mongoose.isValidObjectId(documentId) || !["Verified", "Rejected"].includes(status)) {throw httpError(400, "VALIDATION_ERROR", "Document review details are invalid.");}
    if (status === "Rejected" && !cleanText(reason, "reason", 500, true)) {throw httpError(400, "VALIDATION_ERROR", "A rejection reason is required.");}
    const employee = await this.getForActor(id, actor);
    const updated = await this.repository.updateDocumentVerification(employee._id, documentId, {
      verificationStatus: status, verifiedByUserId: actor.userId, verifiedAt: this.clock(), rejectionReason: status === "Rejected" ? cleanText(reason, "reason", 500, true) : undefined,
    });
    if (!updated) {throw httpError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");}
    await this.audit({ actorUserId: actor.userId, action: `EMPLOYEE_DOCUMENT_${status.toUpperCase()}`, employeeId: employee._id, contextCode: "DOCUMENT_REVIEW" });
    return updated;
  }
}

function validateDocumentMetadata({ category, mimeType, sizeBytes, originalName }) {
  if (typeof category !== "string" || !category.trim() || category.length > 80
    || !DOCUMENT_MIMES.has(mimeType) || !Number.isInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > MAX_DOCUMENT_BYTES
    || typeof originalName !== "string" || !originalName.trim() || originalName.length > 180) {
    throw httpError(400, "INVALID_DOCUMENT", "Document must be a PDF, JPEG or PNG no larger than 10 MB and include a valid category.");
  }
  return { category: category.trim(), mimeType, sizeBytes, originalName: originalName.trim() };
}

function validateDocumentContent(mimeType, body) {
  if (!Buffer.isBuffer(body) || body.length < 8) {throw httpError(400, "INVALID_DOCUMENT", "The uploaded document is empty or invalid.");}
  const signatures = {
    "application/pdf": body.subarray(0, 5).toString() === "%PDF-",
    "image/jpeg": body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff,
    "image/png": body.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  };
  if (!signatures[mimeType]) {throw httpError(400, "INVALID_DOCUMENT", "The file content does not match its declared type.");}
  return true;
}

function employeeMayReceiveInvitation(employee, { allowLegacyPending = false } = {}) {
  return Boolean(employee && !employee.userId && (
    ["Approved", "Onboarding"].includes(employee.onboardingStatus)
    || (allowLegacyPending && !employee.onboardingStatus)
  ));
}

module.exports = { EmployeeService, auditEmployee, buildFields, employeeCode, validateDocumentMetadata, validateDocumentContent, employeeMayReceiveInvitation, LIFECYCLE, MAX_DOCUMENT_BYTES };
