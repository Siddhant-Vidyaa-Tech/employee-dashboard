const { EmployeeService, validateDocumentMetadata, validateDocumentContent } = require("../services/employeeService");
const { createDocumentStorage } = require("../services/employeeDocumentStorage");
const User = require("../models/User");
const { onAccountSuspended } = require("../services/accountLifecycleService");

const employeeService = new EmployeeService();
const documentStorage = createDocumentStorage();

function publicEmployee(source) {
  if (!source) {return source;}
  const employee = typeof source.toObject === "function" ? source.toObject() : { ...source };
  delete employee.userId;
  delete employee.password;
  delete employee.profilePhotoStorageKey;
  employee.documents = (employee.documents || []).map((document) => {
    const safe = typeof document.toObject === "function" ? document.toObject() : { ...document };
    delete safe.storageKey;
    return safe;
  });
  return employee;
}

function sendError(next, error) { return next(error); }
async function list(req, res, next) {
  try {
    const result = await employeeService.list(req.query);
    return res.json({ success: true, data: { ...result, items: result.items.map(publicEmployee) } });
  }
  catch (error) { return sendError(next, error); }
}
async function getMe(req, res, next) {
  try {
    const employee = await employeeService.getForActor("me", req.auth);
    return res.json({ success: true, data: publicEmployee(employee), account: { status: req.user.accountStatus, role: req.user.role } });
  }
  catch (error) { return sendError(next, error); }
}
async function getById(req, res, next) {
  try {
    const employee = await employeeService.getForActor(req.params.employeeRecordId, req.auth);
    const linkedUser = employee.userId ? await User.findById(employee.userId).select("accountStatus role").lean() : null;
    return res.json({ success: true, data: publicEmployee(employee), account: linkedUser ? { status: linkedUser.accountStatus, role: linkedUser.role } : null });
  }
  catch (error) { return sendError(next, error); }
}
async function create(req, res, next) {
  try { return res.status(201).json({ success: true, data: publicEmployee(await employeeService.create(req.body, req.auth.userId)) }); }
  catch (error) { return sendError(next, error); }
}
async function update(req, res, next) {
  try { return res.json({ success: true, data: publicEmployee(await employeeService.update(req.params.employeeRecordId, req.body, req.auth)) }); }
  catch (error) { return sendError(next, error); }
}
async function updateMe(req, res, next) {
  try { return res.json({ success: true, data: publicEmployee(await employeeService.update("me", req.body, req.auth)) }); }
  catch (error) { return sendError(next, error); }
}
async function onboardingDecision(req, res, next) {
  try {
    const { status, reason } = req.body || {};
    return res.json({ success: true, data: publicEmployee(await employeeService.setOnboarding(req.params.employeeRecordId, status, reason, req.auth)) });
  } catch (error) { return sendError(next, error); }
}
async function verifyDocument(req, res, next) {
  try {
    const { status, reason } = req.body || {};
    return res.json({ success: true, data: publicEmployee(await employeeService.verifyDocument(req.params.employeeRecordId, req.params.documentId, status, reason, req.auth)) });
  } catch (error) { return sendError(next, error); }
}
async function suspendLinkedAccount(req, res, next) {
  try {
    if (req.body?.confirm !== true) {return res.status(400).json({ success: false, code: "CONFIRMATION_REQUIRED", message: "Confirm that this action should suspend the linked login account." });}
    const employee = await employeeService.getForActor(req.params.employeeRecordId, req.auth);
    if (!employee.userId) {return res.status(409).json({ success: false, code: "ACCOUNT_NOT_LINKED", message: "There is no linked login account to suspend." });}
    const updated = await User.updateOne({ _id: employee.userId, accountStatus: "Active" }, { $set: { accountStatus: "Suspended" } });
    if (updated.modifiedCount === 0) {
      const linkedUser = await User.findById(employee.userId).select("accountStatus").lean();
      if (linkedUser?.accountStatus === "Suspended") {return res.status(204).end();}
      return res.status(409).json({ success: false, code: "ACCOUNT_STATUS_CONFLICT", message: "The linked account is not active." });
    }
    await onAccountSuspended(employee.userId);
    await employeeService.audit({ actorUserId: req.auth.userId, action: "EMPLOYEE_ACCOUNT_SUSPENDED", employeeId: employee._id, contextCode: "HR_EXPLICIT_ACCOUNT_SUSPENSION" });
    return res.status(204).end();
  } catch (error) { return sendError(next, error); }
}
async function uploadDocument(req, res, next) {
  try {
    const metadata = validateDocumentMetadata({
      category: req.get("x-document-category"), mimeType: req.get("content-type"),
      sizeBytes: req.body?.length, originalName: req.get("x-document-filename"),
    });
    validateDocumentContent(metadata.mimeType, req.body);
    const employee = await employeeService.getForActor(req.params.employeeRecordId, req.auth);
    const stored = await documentStorage.putPrivate({ employeeId: String(employee._id), body: req.body, ...metadata });
    const { EmployeeRepository } = require("../repositories/employeeRepository");
    const repository = new EmployeeRepository();
    const record = await repository.addDocument(employee._id, { ...metadata, storageKey: stored.storageKey, uploadedAt: new Date(), verificationStatus: "Pending" });
    if (!record) {throw Object.assign(new Error("Employee record was not found."), { code: "EMPLOYEE_NOT_FOUND", status: 404 });}
    await employeeService.audit({ actorUserId: req.auth.userId, action: "EMPLOYEE_DOCUMENT_UPLOADED", employeeId: employee._id, contextCode: "DOCUMENT_UPLOAD" });
    return res.status(201).json({ success: true, data: { document: record.documents.at(-1) } });
  } catch (error) { return sendError(next, error); }
}
async function downloadDocument(req, res, next) {
  try {
    const employee = await employeeService.getForDownload(req.params.employeeRecordId, req.auth);
    const document = (employee.documents || []).find((entry) => String(entry._id) === req.params.documentId);
    if (!document) {return res.status(404).json({ success: false, code: "DOCUMENT_NOT_FOUND", message: "Document was not found." });}
    const body = await documentStorage.getPrivate(document.storageKey);
    res.setHeader("Content-Type", document.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${String(document.originalName).replace(/["\\\r\n]/g, "_")}"`);
    res.setHeader("Cache-Control", "private, no-store");
    return body.pipe(res);
  } catch (error) { return sendError(next, error); }
}

module.exports = { list, getMe, getById, create, update, updateMe, onboardingDecision, verifyDocument, suspendLinkedAccount, uploadDocument, downloadDocument, publicEmployee };
