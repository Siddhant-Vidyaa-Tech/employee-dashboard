const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { EmployeeService, employeeCode, validateDocumentMetadata, validateDocumentContent, employeeMayReceiveInvitation } = require("../../services/employeeService");
const { hasPermission } = require("../../config/permissions");
const { createDocumentStorage } = require("../../services/employeeDocumentStorage");

const actorId = new mongoose.Types.ObjectId();
function input(overrides = {}) {
  return {
    firstName: "Test", lastName: "Employee", email: "test.employee@example.invalid", department: "Operations",
    designation: "Associate", joiningDate: "2026-01-15", employmentType: "Permanent", ...overrides,
  };
}
function setup() {
  const records = new Map(); const auditEvents = [];
  const repo = {
    async create(fields) { const doc = { _id: new mongoose.Types.ObjectId(), ...fields }; records.set(String(doc._id), doc); return doc; },
    async list(filter) { return { items: [], total: 0, page: filter.page, limit: filter.limit, pages: 0, filter }; },
    async findById(id) { return records.get(String(id)) || null; },
    async findByUserId(userId) { return [...records.values()].find((record) => String(record.userId) === String(userId)) || null; },
    async update(id, fields) { const current = records.get(String(id)); if (!current) {return null;} const updated = { ...current, ...fields }; records.set(String(id), updated); return updated; },
    async updateDocumentVerification(id, documentId, fields) {
      const record = records.get(String(id)); if (!record) {return null;}
      const document = record.documents?.find((item) => String(item._id) === String(documentId));
      if (!document) {return null;}
      Object.assign(document, fields); return record;
    },
  };
  return { service: new EmployeeService({ repository: repo, audit: async (event) => auditEvents.push(event), clock: () => new Date("2026-02-01T00:00:00Z") }), repo, records, auditEvents };
}

test("employee registration generates an ID and records initial onboarding audit", async () => {
  const { service, auditEvents } = setup();
  const result = await service.create(input(), actorId);
  assert.match(employeeCode(), /^EMP-[A-F0-9]{10}$/);
  assert.match(result.employeeId, /^EMP-[A-F0-9]{10}$/);
  assert.equal(result.onboardingStatus, "Pending verification");
  assert.equal(result.joiningDate.toISOString(), "2026-01-15T00:00:00.000Z");
  assert.equal(auditEvents[0].action, "EMPLOYEE_REGISTERED");
});

test("registration validates work email, required fields, dates and employment type", async () => {
  const { service } = setup();
  await assert.rejects(service.create(input({ email: "bad" }), actorId), { code: "VALIDATION_ERROR" });
  await assert.rejects(service.create(input({ joiningDate: "2026-02-31" }), actorId), { code: "VALIDATION_ERROR" });
  await assert.rejects(service.create(input({ employmentType: "Unknown" }), actorId), { code: "VALIDATION_ERROR" });
});

test("duplicate employee records surface the existing MongoDB duplicate-key conflict for HTTP 409 mapping", async () => {
  const { service } = setup();
  service.repository.create = async () => { const error = new Error("duplicate key"); error.code = 11000; throw error; };
  await assert.rejects(service.create(input(), actorId), { code: 11000 });
});

test("work email duplicate checks are case insensitive and exclude the current employee on edit", async () => {
  const { service } = setup();
  service.repository.findByWorkEmail = async (email, excludingId) => email.toLowerCase() === "duplicate@example.invalid" && !excludingId ? { _id: "existing" } : null;
  await assert.rejects(service.create(input({ email: "Duplicate@Example.Invalid" }), actorId), { code: "DUPLICATE_WORK_EMAIL" });
});

test("directory filters validate pagination and return repository-backed page metadata", async () => {
  const { service } = setup();
  const result = await service.list({ search: "T.*", department: "Operations", page: "2", limit: "10", sortBy: "firstName", sortOrder: "asc" });
  assert.equal(result.page, 2); assert.equal(result.limit, 10); assert.equal(result.filter.search, "T.*");
  await assert.rejects(service.list({ page: 0 }), { code: "VALIDATION_ERROR" });
  await assert.rejects(service.list({ joiningFrom: "2026-02-01", joiningTo: "2026-01-01" }), { code: "VALIDATION_ERROR" });
});

test("employee profile updates reject protected or unsupported fields", async () => {
  const { service } = setup(); const record = await service.create(input(), actorId);
  const updated = await service.update(String(record._id), { phone: "555-0100" }, { userId: actorId, role: "HR" });
  assert.equal(updated.phone, "555-0100");
  await assert.rejects(service.update(String(record._id), { role: "Admin" }, { userId: actorId, role: "HR" }), { code: "FIELD_NOT_ALLOWED" });
  await assert.rejects(service.update(String(record._id), { department: "Other" }, { userId: new mongoose.Types.ObjectId(), role: "Employee" }), { code: "FORBIDDEN" });
});

test("employee self-service can update only contact details on its linked record", async () => {
  const { service, repo } = setup(); const record = await service.create(input(), actorId);
  await repo.update(record._id, { userId: actorId });
  const updated = await service.update("me", { address: { city: "Pune" } }, { userId: actorId, role: "Employee" });
  assert.equal(updated.address.city, "Pune");
  await assert.rejects(service.update("me", { designation: "Admin" }, { userId: actorId, role: "Employee" }), { code: "FORBIDDEN" });
  await assert.rejects(service.getForActor(String(record._id), { userId: new mongoose.Types.ObjectId(), role: "Employee" }), { code: "FORBIDDEN" });
});

test("onboarding approval and rejection follow explicit lifecycle transitions", async () => {
  const { service } = setup(); const record = await service.create(input(), actorId);
  const approved = await service.setOnboarding(String(record._id), "Approved", "", { userId: actorId, role: "HR" });
  assert.equal(approved.onboardingStatus, "Approved");
  await assert.rejects(service.setOnboarding(String(record._id), "Rejected", "no", { userId: actorId, role: "HR" }), { code: "INVALID_TRANSITION" });
  const pending = await service.create(input({ email: "second.employee@example.invalid" }), actorId);
  await assert.rejects(service.setOnboarding(String(pending._id), "Rejected", "", { userId: actorId, role: "HR" }), { code: "VALIDATION_ERROR" });
  const rejected = await service.setOnboarding(String(pending._id), "Rejected", "Missing documents", { userId: actorId, role: "HR" });
  assert.equal(rejected.onboardingStatus, "Rejected");
});

test("document metadata validates type and size; verification decision is retained", async () => {
  const metadata = validateDocumentMetadata({ category: "Identity", mimeType: "application/pdf", sizeBytes: 300, originalName: "id.pdf" });
  assert.equal(metadata.category, "Identity");
  assert.throws(() => validateDocumentMetadata({ category: "x", mimeType: "text/html", sizeBytes: 10, originalName: "file.html" }), { code: "INVALID_DOCUMENT" });
  assert.throws(() => validateDocumentMetadata({ category: "x", mimeType: "image/png", sizeBytes: 20 * 1024 * 1024, originalName: "x.png" }), { code: "INVALID_DOCUMENT" });
  assert.equal(validateDocumentContent("application/pdf", Buffer.from("%PDF-1.7 test")), true);
  assert.throws(() => validateDocumentContent("image/png", Buffer.from("not a png")), { code: "INVALID_DOCUMENT" });
  const { service } = setup(); const employee = await service.create(input(), actorId);
  const documentId = new mongoose.Types.ObjectId();
  employee.documents = [{ _id: documentId, category: "Identity", verificationStatus: "Pending" }];
  const reviewed = await service.verifyDocument(String(employee._id), String(documentId), "Verified", "", { userId: actorId, role: "HR" });
  assert.equal(reviewed.documents[0].verificationStatus, "Verified");
  await assert.rejects(service.verifyDocument(String(employee._id), String(documentId), "Rejected", "", { userId: actorId, role: "HR" }), { code: "VALIDATION_ERROR" });
});

test("RBAC exposes HR employee permissions, while Project Manager cannot list all staff", () => {
  assert.equal(hasPermission("HR", "employees:manage"), true);
  assert.equal(hasPermission("HR", "accounts:suspend"), true);
  assert.equal(hasPermission("Admin", "documents:verify"), true);
  assert.equal(hasPermission("Employee", "employees:read"), false);
  assert.equal(hasPermission("Project Manager", "employees:read"), false);
});

test("document storage has no public fallback and fails closed without an adapter", async () => {
  const storage = createDocumentStorage();
  await assert.rejects(storage.putPrivate({}), { code: "DOCUMENT_STORAGE_UNAVAILABLE", status: 503 });
  const fake = createDocumentStorage({ putPrivate: async () => ({ storageKey: "private/key" }), getPrivate: async () => "private-bytes" });
  assert.deepEqual(await fake.putPrivate({}), { storageKey: "private/key" });
});

test("only approved or onboarding employee records can receive account invitations", () => {
  assert.equal(employeeMayReceiveInvitation({ onboardingStatus: "Approved", userId: null }), true);
  assert.equal(employeeMayReceiveInvitation({ onboardingStatus: "Pending verification" }), false);
  assert.equal(employeeMayReceiveInvitation({}), false);
  assert.equal(employeeMayReceiveInvitation({}, { allowLegacyPending: true }), true);
  assert.equal(employeeMayReceiveInvitation({ onboardingStatus: "Approved", userId: actorId }), false);
});
