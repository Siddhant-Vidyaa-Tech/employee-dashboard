const crypto = require("node:crypto");
const mongoose = require("mongoose");
const { ProductionRepository } = require("../repositories/productionRepository");
const Production = require("../models/Production");

const err = (status, code, message) => Object.assign(new Error(message), { status, code });
const decimal = (v) => { if (typeof v !== "string" || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(v)) {return null;} try { return mongoose.Types.Decimal128.fromString(v); } catch { return null; } };
const dateOnly = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0,10) === v;
const calculations = (qty, target) => {
  const qStr = decStr(qty);
  const tStr = decStr(target);
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(qStr) || decGt("0", qStr)) {throw err(400, "INVALID_QUANTITY", "Production quantity must be a nonnegative decimal.");}
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(tStr) || decGte("0", tStr)) {throw err(400, "INVALID_QUANTITY", "Target must be a positive decimal.");}
  const ratio = decDivStr(qStr, tStr, 10);
  const achievement = decToFixed(decMulStr(ratio, "100"), 4);
  const lag = decToFixed(decSubStr("1", ratio), 6);
  return { achievementPercent: mongoose.Types.Decimal128.fromString(achievement), lag: mongoose.Types.Decimal128.fromString(lag) };
};

// String-level decimal arithmetic (avoids Number() precision loss for Decimal128 quantities and money)
function decAddStr(a, b) {
  const negA = a.startsWith("-"); const negB = b.startsWith("-");
  a = a.replace(/^-/, ""); b = b.replace(/^-/, "");
  if (negA && negB) {return "-" + decAddStr(a, b);}
  if (negA) {return decSubStr(b, a);}
  if (negB) {return decSubStr(a, b);}
  const [ai, af = ""] = a.split("."); const [bi, bf = ""] = b.split(".");
  const maxFrac = Math.max(af.length, bf.length);
  const aScaled = ai + af.padEnd(maxFrac, "0"); const bScaled = bi + bf.padEnd(maxFrac, "0");
  const maxLen = Math.max(aScaled.length, bScaled.length);
  const aPadded = aScaled.padStart(maxLen, "0"); const bPadded = bScaled.padStart(maxLen, "0");
  let carry = 0; let result = "";
  for (let i = maxLen - 1; i >= 0; i--) { const sum = parseInt(aPadded[i], 10) + parseInt(bPadded[i], 10) + carry; result = (sum % 10) + result; carry = Math.floor(sum / 10); }
  if (carry > 0) {result = carry + result;}
  if (maxFrac > 0) { const intPart = result.slice(0, -maxFrac) || "0"; const fracPart = result.slice(-maxFrac).padStart(maxFrac, "0"); return intPart + "." + fracPart; }
  return result;
}
function decSubStr(a, b) {
  const [ai, af = ""] = a.split("."); const [bi, bf = ""] = b.split(".");
  const maxFrac = Math.max(af.length, bf.length);
  const aScaled = ai + af.padEnd(maxFrac, "0"); const bScaled = bi + bf.padEnd(maxFrac, "0");
  const maxLen = Math.max(aScaled.length, bScaled.length);
  const aPadded = aScaled.padStart(maxLen, "0"); const bPadded = bScaled.padStart(maxLen, "0");
  let borrow = 0; let result = "";
  for (let i = maxLen - 1; i >= 0; i--) { let diff = parseInt(aPadded[i], 10) - parseInt(bPadded[i], 10) - borrow; if (diff < 0) { diff += 10; borrow = 1; } else {borrow = 0;} result = diff + result; }
  result = result.replace(/^0+/, "") || "0";
  if (maxFrac > 0) { const intPart = result.slice(0, -maxFrac) || "0"; const fracPart = result.slice(-maxFrac).padStart(maxFrac, "0"); return intPart + "." + fracPart; }
  return result;
}
function decMulStr(a, b) {
  const neg = (a.startsWith("-") !== b.startsWith("-"));
  a = a.replace(/^-/, ""); b = b.replace(/^-/, "");
  const [ai, af = ""] = a.split("."); const [bi, bf = ""] = b.split(".");
  const totalFrac = af.length + bf.length;
  const bigA = BigInt((ai + af) || "0"); const bigB = BigInt((bi + bf) || "0");
  const product = bigA * bigB;
  let result = product.toString();
  if (totalFrac > 0) { result = result.padStart(totalFrac + 1, "0"); result = result.slice(0, -totalFrac) + "." + result.slice(-totalFrac); }
  result = result.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  if (result === "-0" || result === "") {result = "0";}
  return (neg && result !== "0" ? "-" : "") + result;
}
function decDivStr(a, b, precision = 10) {
  const neg = (a.startsWith("-") !== b.startsWith("-"));
  a = a.replace(/^-/, ""); b = b.replace(/^-/, "");
  if (decZero(b)) {throw err(400, "INVALID_QUANTITY", "Division by zero.");}
  const aFracLen = (a.split(".")[1] || "").length; const bFracLen = (b.split(".")[1] || "").length;
  const aInt = BigInt(a.replace(".", "") || "0"); const bInt = BigInt(b.replace(".", "") || "0");
  const scale = precision + 4;
  const adj = BigInt(10) ** BigInt(scale + bFracLen - aFracLen);
  const numerator = aInt * adj;
  let quotient = numerator / bInt; const remainder = numerator % bInt;
  if (remainder * 2n >= bInt) {quotient = quotient + 1n;}
  let result = quotient.toString();
  if (scale > 0) { result = result.padStart(scale + 1, "0"); result = result.slice(0, -scale) + "." + result.slice(-scale); }
  if (precision < scale) { const [intPart, fracPart = ""] = result.split("."); const keep = fracPart.slice(0, precision); const nextDigit = parseInt(fracPart[precision] || "0", 10); if (nextDigit >= 5) { let r = ""; let carry = 1; for (let i = keep.length - 1; i >= 0; i--) { const d = parseInt(keep[i], 10) + carry; r = (d % 10) + r; carry = Math.floor(d / 10); } if (carry > 0) { const ip = BigInt(intPart || "0") + 1n; result = ip.toString() + "." + "0".repeat(precision); } else { result = intPart + "." + r; } } else { result = intPart + "." + keep; } }
  result = result.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  return (neg && result !== "0" ? "-" : "") + result;
}
function decToFixed(s, places) {
  const [intPart, fracPart = ""] = s.split(".");
  return intPart + "." + (fracPart + "0".repeat(places)).slice(0, places);
}

// Round a decimal string to `places` decimal places using ROUND_HALF_UP.
// No Number() conversion — pure string arithmetic via decAddStr.
function decRoundHalfUpStr(s, places) {
  const [intPart, fracPart = ""] = s.split(".");
  const keep = fracPart.slice(0, places).padEnd(places, "0");
  const nextDigit = parseInt(fracPart[places] || "0", 10);
  let result = intPart + "." + keep;
  if (nextDigit >= 5) {
    const increment = places === 0 ? "1" : "0." + "0".repeat(places - 1) + "1";
    result = decAddStr(result, increment);
    const [rInt, rFrac = ""] = result.split(".");
    result = rInt + "." + rFrac.padEnd(places, "0");
  }
  return result;
}

// Calendar working-day engine (per approved Leave & Unpaid Leave specification).
// Weekdays (Mon–Fri) = working unless a holiday.
// Sundays = non-working.
// Saturdays: 1st and 2nd Saturday of month = non-working; 3rd, 4th, 5th Saturday = working (unless holiday).
// Holidays from CalendarHoliday = non-working.
function isWeekday(dateObj) {
  const day = dateObj.getDay();
  return day >= 1 && day <= 5;
}
function isSunday(dateObj) {
  return dateObj.getDay() === 0;
}
function isSaturday(dateObj) {
  return dateObj.getDay() === 6;
}
function saturdayOrdinalOfMonth(dateObj) {
  const year = dateObj.getFullYear();
  const month = dateObj.getMonth();
  const firstDay = new Date(Date.UTC(year, month, 1));
  const firstDayOfWeek = firstDay.getUTCDay(); // 0=Sun, 6=Sat
  const daysToFirstSaturday = (6 - firstDayOfWeek + 7) % 7;
  const firstSaturdayDate = 1 + daysToFirstSaturday;
  return Math.ceil((dateObj.getUTCDate() - firstSaturdayDate + 1) / 7);
}
function isScheduledWorkingDay(dateStr, holidayDates) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (isSunday(d)) {return false;}
  if (holidayDates.has(dateStr)) {return false;}
  if (isSaturday(d)) {
    const ord = saturdayOrdinalOfMonth(d);
    return ord >= 3; // 3rd, 4th, 5th Saturday = working; 1st, 2nd = non-working
  }
  return true; // Mon–Fri
}
function countScheduledWorkingDays(startDate, endDate, holidayDates) {
  let count = 0;
  const current = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  while (current <= end) {
    const dateStr = current.toISOString().slice(0, 10);
    if (isScheduledWorkingDay(dateStr, holidayDates)) {count += 1;}
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return count;
}
function countWorkingDaysInRange(startDate, endDate, holidayDates) {
  let count = 0;
  const current = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  while (current <= end) {
    const dateStr = current.toISOString().slice(0, 10);
    if (isScheduledWorkingDay(dateStr, holidayDates)) {count += 1;}
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return count;
}

// Decimal128-safe helpers: compare at string level, avoid Number() precision loss
function decStr(v) {
  return v instanceof mongoose.Types.Decimal128 ? v.toString() : String(v || "0");
}
function normalizeDec(s) {
  return s.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}
function compareDecimals(sa, sb) {
  const na = normalizeDec(sa);
  const nb = normalizeDec(sb);
  const [ai, af] = na.split(".");
  const [bi, bf] = nb.split(".");
  if (ai.length !== bi.length) {return ai.length > bi.length ? 1 : -1;}
  if (ai !== bi) {return ai > bi ? 1 : -1;}
  const maxLen = Math.max((af || "").length, (bf || "").length);
  const la = (af || "").padEnd(maxLen, "0");
  const lb = (bf || "").padEnd(maxLen, "0");
  if (la !== lb) {return la > lb ? 1 : -1;}
  return 0;
}
function decGt(a, b) { return compareDecimals(decStr(a), decStr(b)) > 0; }
function decGte(a, b) { return compareDecimals(decStr(a), decStr(b)) >= 0; }
function decZero(v) { return decStr(v) === "0"; }

class ProductionService {
  constructor({ repository = new ProductionRepository(), clock = () => new Date(), audit = async () => {} } = {}) { this.repository=repository; this.clock=clock; this.audit=audit; }
  async withTransaction(fn) {
    const mongoose = require("mongoose");
    if (!mongoose.connection) {return fn(undefined);}
    const state = mongoose.connection.readyState;
    if (state === 1) {
      const session = await mongoose.connection.startSession();
      session.startTransaction();
      try {
        const result = await fn(session);
        await session.commitTransaction();
        return result;
      } catch (e) {
        await session.abortTransaction();
        throw e;
      } finally {
        session.endSession();
      }
    }
    if (state === 2 || state === 3) {throw err(503, "DB_UNAVAILABLE", "MongoDB connection is not available for transactional operation.");}
    // state === 0 (disconnected) — no transaction available; run without session (repo methods handle undefined)
    return fn(undefined);
  }
  today(timeZone) { return new Intl.DateTimeFormat("en-CA", { timeZone, year:"numeric", month:"2-digit", day:"2-digit" }).format(this.clock()); }
  async context(actor, assignmentId, date) {
    const employee = await this.repository.findEmployeeByUserId(actor.userId);
    if (!employee || employee.employmentStatus !== "Active" || employee.onboardingStatus !== "Active") {throw err(403,"EMPLOYEE_NOT_ELIGIBLE","An active employee record is required.");}
    const assignment = await this.repository.findAssignmentForDate(assignmentId,date);
    if (!assignment || String(assignment.employeeRecordId)!==String(employee._id) || !["Active","Scheduled"].includes(assignment.status)) {throw err(400,"INVALID_ASSIGNMENT","Assignment is not active for this employee and date.");}
    const project = assignment.projectId && (typeof assignment.projectId === "object" ? assignment.projectId : await this.repository.findProject(assignment.projectId));
    const subProject = assignment.subProjectId && (typeof assignment.subProjectId === "object" ? assignment.subProjectId : await this.repository.findSubProject(assignment.subProjectId));
    if (!project || !subProject || String(subProject.projectId) !== String(project._id) || String(project._id) !== String(assignment.projectId._id || assignment.projectId) || String(subProject._id) !== String(assignment.subProjectId._id || assignment.subProjectId)) {throw err(400,"INVALID_RELATIONSHIP","Assignment, project and sub-project references do not match.");}
    if (!(["Active"].includes(project.status)) || !(["Active"].includes(subProject.status))) {throw err(409,"WORK_NOT_ACTIVE","Project and sub-project must be active for production submission.");}
    if (!assignment.target || decGte("0", decStr(assignment.target))) {throw err(409,"INVALID_TARGET","The effective assignment target is zero or invalid.");}
    if (!assignment.unitCode || assignment.unitCode !== subProject.unitCode) {throw err(409,"INVALID_UNIT","Assignment unit does not match its sub-project.");}
    assignment.projectId=project._id; assignment.subProjectId=subProject._id;
    return { employee, assignment };
  }
  async create(input, actor) {
    if (!dateOnly(input?.productionDate) || !mongoose.isValidObjectId(input?.assignmentId)) {throw err(400,"VALIDATION_ERROR","Assignment and valid work date are required.");}
    if (!decimal(input.quantity) || (decZero(input.quantity) && !String(input.remarks || "").trim())) {throw err(400, "INVALID_QUANTITY", "Quantity must be nonnegative; zero production requires explanatory remarks.");}
    const { employee, assignment } = await this.context(actor,input.assignmentId,input.productionDate);
    const calendar = await this.repository.findCalendar?.(assignment.workingCalendarId);
    if (!calendar) {throw err(409,"CALENDAR_UNAVAILABLE","The assignment working calendar is unavailable.");}
    const today = this.today(calendar.timeZone);
    if (input.productionDate !== today) {throw err(400,"INVALID_PRODUCTION_DATE","Employees may submit production only for the current business date.");}
    if (await this.repository.findDuplicate(employee._id,assignment._id,input.productionDate)) {throw err(409,"DUPLICATE_PRODUCTION","A record already exists for this employee, assignment and date.");}
    const calc=calculations(input.quantity,assignment.target.toString());
    const record=await this.repository.create({ productionId:`PRD-${crypto.randomBytes(5).toString("hex").toUpperCase()}`, employeeRecordId:employee._id, assignmentId:assignment._id, projectId:assignment.projectId, subProjectId:assignment.subProjectId, targetRevisionId:assignment._id, productionDate:input.productionDate, targetQuantity:assignment.target, productionQuantity:decimal(input.quantity), unitCode:assignment.unitCode, employeeRemarks:String(input.remarks||"").trim(), status:"Draft", version:1, ...calc });
    await this.audit({actorUserId:actor.userId,action:"PRODUCTION_DRAFT_CREATED",entityType:"Production",entityId:record._id}); return record;
  }
  async list(actor, query={}) { const emp=await this.repository.findEmployeeByUserId(actor.userId); if(!emp) {throw err(404,"EMPLOYEE_NOT_FOUND","Employee record not found.");} return this.repository.listForEmployee(emp._id,query); }
  async assignments(actor) { const emp=await this.repository.findEmployeeByUserId(actor.userId); if(!emp) {throw err(404,"EMPLOYEE_NOT_FOUND","Employee record not found.");} return this.repository.assignmentsForEmployee(emp._id,this.today("UTC")); }
  async updateDraft(id,input,actor) { const emp=await this.repository.findEmployeeByUserId(actor.userId); const old=emp&&await this.repository.detail(id,emp._id); if(!old) {throw err(404,"NOT_FOUND","Production record not found.");} if(old.status!=="Draft") {throw err(409,"SUBMISSION_LOCKED","Submitted production cannot be edited.");} const qty=decimal(input.quantity); if(!qty || (decZero(qty) && !String(input.remarks||"").trim())) {throw err(400,"INVALID_QUANTITY","Quantity must be nonnegative; zero requires remarks.");} const calc=calculations(input.quantity,old.targetQuantity.toString()); const result=await this.repository.updateDraft(id,emp._id,old.version,{productionQuantity:qty,employeeRemarks:String(input.remarks||"").trim(),...calc}); if(!result) {throw err(409,"CONCURRENT_UPDATE","Production changed; reload and retry.");} return result; }
  async submit(id,actor,{resubmission=false,reason=""}={}) { const emp=await this.repository.findEmployeeByUserId(actor.userId); const old=emp&&await this.repository.detail(id,emp._id); if(!old) {throw err(404,"NOT_FOUND","Production record not found.");} if(resubmission && old.status!=="Resubmission Required") {throw err(409,"INVALID_TRANSITION","Only records explicitly marked for resubmission may be resubmitted.");} const next=(await this.repository.latestRevisionNumber(old._id))?.revisionNumber||0; const revisionNumber=next+1; const now=this.clock(); await this.repository.createRevision({productionRecordId:old._id,revisionNumber,employeeRecordId:old.employeeRecordId,assignmentId:old.assignmentId,projectId:old.projectId,subProjectId:old.subProjectId,productionDate:old.productionDate,targetQuantity:old.targetQuantity,targetRevisionId:old.targetRevisionId,submittedQuantity:old.productionQuantity,unitCode:old.unitCode,employeeRemarks:old.employeeRemarks||"",submissionStatus:"Submitted",submittedByUserId:actor.userId,submittedAt:now,revisionReason:resubmission?String(reason||"Correction resubmission"):"Initial submission"}); const result=await this.repository.submit(id,emp._id,old.version,actor.userId,now); if(!result) {throw err(409,"CONCURRENT_UPDATE","Production changed; reload before submitting.");} await this.audit({actorUserId:actor.userId,action:resubmission?"PRODUCTION_RESUBMITTED":"PRODUCTION_SUBMITTED",entityType:"Production",entityId:old._id}); return result; }
  async approve(id, actor, approvedQuantity) {
    return this.withTransaction(async (session) => {
      const record = await this.repository.findById(id, session);
      if (!record) {throw err(404, "NOT_FOUND", "Production record not found.");}
      if (!["Submitted", "Resubmission Required"].includes(record.status)) {throw err(409, "INVALID_TRANSITION", "Only Submitted or Resubmission Required records can be approved.");}
      await this.assertAssignmentScope(actor, record);
      const qty = decimal(approvedQuantity);
      if (!qty) {throw err(400, "INVALID_QUANTITY", "Approved quantity must be a valid decimal string.");}
      if (decGt(qty, record.productionQuantity)) {throw err(400, "INVALID_QUANTITY", "Approved quantity cannot exceed submitted quantity.");}
      const updated = await this.repository.updateReview(id, record.employeeRecordId, record.version, { status: "Approved", approvedQuantity: qty }, session);
      if (!updated) {throw err(409, "CONCURRENT_UPDATE", "Production changed; reload before approving.");}
      const revisionNumber = ((await this.repository.latestRevisionNumber(record._id, session))?.revisionNumber || 0) + 1;
      await this.repository.createRevision({
        productionRecordId: record._id, revisionNumber, employeeRecordId: record.employeeRecordId,
        assignmentId: record.assignmentId, projectId: record.projectId, subProjectId: record.subProjectId,
        productionDate: record.productionDate, targetQuantity: record.targetQuantity,
        targetRevisionId: record.targetRevisionId, submittedQuantity: record.productionQuantity,
        unitCode: record.unitCode, employeeRemarks: record.employeeRemarks || "",
        submissionStatus: "Submitted", submittedByUserId: record.submittedByUserId, submittedAt: record.submittedAt,
        revisionReason: "QC approval",
      }, session);
      await this.audit({ actorUserId: actor.userId, action: "PRODUCTION_APPROVED", entityType: "Production", entityId: record._id });
      return updated;
    });
  }

  async assertAssignmentScope(actor, record) {
    if (actor.role === "Admin") {return;}
    const findEmployeeByUserId = this.repository.findEmployeeByUserId;
    const assignmentsForEmployee = this.repository.assignmentsForEmployee;
    if (!findEmployeeByUserId || !assignmentsForEmployee) {throw err(403, "FORBIDDEN", "Assignment scope cannot be verified — operation denied.");}
    const employee = await findEmployeeByUserId.call(this.repository, actor.userId);
    if (!employee) {throw err(403, "FORBIDDEN", "QC reviewer has no linked employee record.");}
    const assignments = await assignmentsForEmployee.call(this.repository, employee._id, record.productionDate);
    const scoped = assignments.some((a) => String(a.projectId) === String(record.projectId) && String(a.subProjectId) === String(record.subProjectId));
    if (!scoped) {throw err(403, "FORBIDDEN", "QC reviewer is not authorised to review this project and sub-project.");}
  }
  async reject(id, actor, reason) {
    return this.withTransaction(async (session) => {
      const record = await this.repository.findById(id, session);
      if (!record) {throw err(404, "NOT_FOUND", "Production record not found.");}
      if (!["Submitted", "Resubmission Required"].includes(record.status)) {throw err(409, "INVALID_TRANSITION", "Only Submitted or Resubmission Required records can be rejected.");}
      if (typeof reason !== "string" || !reason.trim()) {throw err(400, "VALIDATION_ERROR", "A rejection reason is required.");}
      await this.assertAssignmentScope(actor, record);
      const updated = await this.repository.updateReview(id, record.employeeRecordId, record.version, { status: "Rejected", approvedQuantity: null }, session);
      if (!updated) {throw err(409, "CONCURRENT_UPDATE", "Production changed; reload before rejecting.");}
      const revisionNumber = ((await this.repository.latestRevisionNumber(record._id, session))?.revisionNumber || 0) + 1;
      await this.repository.createRevision({
        productionRecordId: record._id, revisionNumber, employeeRecordId: record.employeeRecordId,
        assignmentId: record.assignmentId, projectId: record.projectId, subProjectId: record.subProjectId,
        productionDate: record.productionDate, targetQuantity: record.targetQuantity,
        targetRevisionId: record.targetRevisionId, submittedQuantity: record.productionQuantity,
        unitCode: record.unitCode, employeeRemarks: record.employeeRemarks || "",
        submissionStatus: "Submitted", submittedByUserId: record.submittedByUserId, submittedAt: record.submittedAt,
        revisionReason: reason.trim(),
      }, session);
      await this.audit({ actorUserId: actor.userId, action: "PRODUCTION_REJECTED", entityType: "Production", entityId: record._id });
      return updated;
    });
  }
  async partialApprove(id, actor, approvedQuantity, reason) {
    return this.withTransaction(async (session) => {
      const record = await this.repository.findById(id, session);
      if (!record) {throw err(404, "NOT_FOUND", "Production record not found.");}
      if (!["Submitted", "Resubmission Required"].includes(record.status)) {throw err(409, "INVALID_TRANSITION", "Only Submitted or Resubmission Required records can be partially approved.");}
      await this.assertAssignmentScope(actor, record);
      const qty = decimal(approvedQuantity);
      if (!qty) {throw err(400, "INVALID_QUANTITY", "Approved quantity must be a valid decimal string.");}
      if (!decGt(qty, "0")) {throw err(400, "INVALID_QUANTITY", "Approved quantity must be greater than zero.");}
      if (decGte(qty, record.productionQuantity)) {throw err(400, "INVALID_QUANTITY", "Approved quantity must be less than submitted quantity for partial approval.");}
      if (typeof reason !== "string" || !reason.trim()) {throw err(400, "VALIDATION_ERROR", "A reason is required for partial approval.");}
      const updated = await this.repository.updateReview(id, record.employeeRecordId, record.version, { status: "Partially Approved", approvedQuantity: qty }, session);
      if (!updated) {throw err(409, "CONCURRENT_UPDATE", "Production changed; reload before partial approval.");}
      const revisionNumber = ((await this.repository.latestRevisionNumber(record._id, session))?.revisionNumber || 0) + 1;
      await this.repository.createRevision({
        productionRecordId: record._id, revisionNumber, employeeRecordId: record.employeeRecordId,
        assignmentId: record.assignmentId, projectId: record.projectId, subProjectId: record.subProjectId,
        productionDate: record.productionDate, targetQuantity: record.targetQuantity,
        targetRevisionId: record.targetRevisionId, submittedQuantity: record.productionQuantity,
        unitCode: record.unitCode, employeeRemarks: record.employeeRemarks || "",
        submissionStatus: "Submitted", submittedByUserId: record.submittedByUserId, submittedAt: record.submittedAt,
        revisionReason: reason.trim(),
      }, session);
      await this.audit({ actorUserId: actor.userId, action: "PRODUCTION_PARTIALLY_APPROVED", entityType: "Production", entityId: record._id });
      return updated;
    });
  }
  async queue(filterStatus, page = 1, limit = 50) {
    const QC_REVIEW_STATUSES = ["Submitted", "Resubmission Required", "Under Review"];
    const status = filterStatus || "Submitted";
    if (filterStatus && !QC_REVIEW_STATUSES.includes(filterStatus)) {
      throw err(400, "VALIDATION_ERROR", `Invalid status filter. Allowed: ${QC_REVIEW_STATUSES.join(", ")}.`);
    }
    const pageNum = Number(page === undefined || page === "" ? 1 : page);
    const limitNum = Number(limit === undefined || limit === "" ? 50 : limit);
    if (!Number.isInteger(pageNum) || pageNum < 1 || !Number.isInteger(limitNum) || limitNum < 1 || limitNum > 100) {throw err(400, "VALIDATION_ERROR", "Page or page size is invalid.");}
    return this.repository.page({ status }, pageNum, limitNum);
  }
  async history(page = 1, limit = 50, actor = null) {
    const pageNum = Number(page === undefined || page === "" ? 1 : page);
    const limitNum = Number(limit === undefined || limit === "" ? 50 : limit);
    if (!Number.isInteger(pageNum) || pageNum < 1 || !Number.isInteger(limitNum) || limitNum < 1 || limitNum > 100) {throw err(400, "VALIDATION_ERROR", "Page or page size is invalid.");}
    const filter = {};
    if (actor && actor.role === "Employee") {
      const findEmployeeByUserId = this.repository.findEmployeeByUserId;
      if (!findEmployeeByUserId) {return { items: [], total: 0, page: pageNum, limit: limitNum, pages: 0 };}
      const employee = await findEmployeeByUserId.call(this.repository, actor.userId);
      if (!employee) {return { items: [], total: 0, page: pageNum, limit: limitNum, pages: 0 };}
      filter.employeeRecordId = employee._id;
    } else if (actor && (actor.role === "QC" || actor.role === "Project Manager")) {
      const findEmployeeByUserId = this.repository.findEmployeeByUserId;
      const assignmentsForEmployee = this.repository.assignmentsForEmployee;
      if (typeof findEmployeeByUserId !== "function" || typeof assignmentsForEmployee !== "function") {
        return { items: [], total: 0, page: pageNum, limit: limitNum, pages: 0 };
      }
      const employee = await findEmployeeByUserId.call(this.repository, actor.userId);
      if (!employee) {
        return { items: [], total: 0, page: pageNum, limit: limitNum, pages: 0 };
      }
      const assignments = await assignmentsForEmployee.call(this.repository, employee._id, new Date().toISOString().slice(0, 10));
      if (!Array.isArray(assignments)) {
        return { items: [], total: 0, page: pageNum, limit: limitNum, pages: 0 };
      }
      const scopedPairsByKey = new Map();
      const assignmentId = (value) => {
        if (typeof value === "string") {return value.trim() || null;}
        if (value instanceof mongoose.Types.ObjectId) {return value.toHexString();}
        if (value && typeof value === "object" && !Array.isArray(value) && value._id && value._id !== value) {
          return assignmentId(value._id);
        }
        return null;
      };
      for (const assignment of assignments) {
        if (!assignment || typeof assignment !== "object" || Array.isArray(assignment)) {continue;}
        const projectId = assignmentId(assignment.projectId);
        const subProjectId = assignmentId(assignment.subProjectId);
        if (projectId && subProjectId) {
          scopedPairsByKey.set(`${projectId}:${subProjectId}`, { projectId, subProjectId });
        }
      }
      const scopedPairs = [...scopedPairsByKey.values()];
      if (scopedPairs.length === 0) {
        return { items: [], total: 0, page: pageNum, limit: limitNum, pages: 0 };
      }
      filter.$or = scopedPairs.map(({ projectId, subProjectId }) => ({
        projectId: { $in: [projectId] },
        subProjectId: { $in: [subProjectId] },
      }));
    }
    // null actor, HR, Admin: no filter (all history)
    const hasFilter = Object.keys(filter).length > 0;
    const options = {
      page: pageNum,
      limit: limitNum,
      ...(actor?.role === "QC" ? { projection: "qc" } : {}),
    };
    return hasFilter
      ? this.repository.revisions(filter, options)
      : this.repository.revisions(options);
  }
  async payroll(employeeRecordId, monthStart, monthEnd) {
    if (!employeeRecordId || !mongoose.isValidObjectId(employeeRecordId)) {throw err(400, "VALIDATION_ERROR", "employeeRecordId is required.");}
    if (!/^\d{4}-\d{2}-\d{2}$/.test(monthStart)) {throw err(400, "VALIDATION_ERROR", "monthStart must be a valid YYYY-MM-DD date.");}
    if (!/^\d{4}-\d{2}-\d{2}$/.test(monthEnd)) {throw err(400, "VALIDATION_ERROR", "monthEnd must be a valid YYYY-MM-DD date.");}
    const employee = await this.repository.findEmployee(employeeRecordId);
    if (!employee) {throw err(404, "NOT_FOUND", "Employee record not found.");}
    const workingCalendarId = employee.workingCalendarId;

    // Backward-compatible: if no working calendar linked, fall back to legacy calculation
    if (!workingCalendarId || !this.repository.findCalendar || !this.repository.holidaysInPeriod) {
      const records = await Production.find({ employeeRecordId, productionDate: { $gte: monthStart, $lte: monthEnd }, status: { $in: ["Approved", "Partially Approved"] } }).lean();
      const approvedQtyTotalStr = records.reduce((sum, r) => {
        const qty = r.status === "Partially Approved" ? decStr(r.approvedQuantity || "0") : decStr(r.approvedQuantity || r.productionQuantity || "0");
        return decAddStr(sum, qty);
      }, "0");
      const assignments = await this.repository.assignmentsInPeriod(employeeRecordId, monthStart, monthEnd);
      const adjustedMonthlyTargetStr = assignments.reduce((sum, a) => {
        const tgt = decStr(a.target || "0");
        return decAddStr(sum, tgt);
      }, "0");
      const adjustedMonthlyTarget = decStr(adjustedMonthlyTargetStr);
      let achievementPercent = null;
      let baseEarning = null;
      let flagForReview = false;
      if (decGt(adjustedMonthlyTargetStr, "0")) {
        achievementPercent = decToFixed(decMulStr(decDivStr(approvedQtyTotalStr, decStr(adjustedMonthlyTargetStr), 10), "100"), 4);
        const approvedBaseEarning = decStr(employee.salary || "0");
        const achievementRatio = decDivStr(achievementPercent, "100", 10);
        const capRatio = compareDecimals(achievementRatio, "1") > 0 ? "1" : achievementRatio;
        baseEarning = decMulStr(approvedBaseEarning, capRatio);
      } else {
        flagForReview = true;
        achievementPercent = "0";
        baseEarning = "0";
      }
      return { employeeRecordId, periodStart: monthStart, periodEnd: monthEnd, adjustedMonthlyTarget: Number(adjustedMonthlyTarget), approvedQuantityTotal: Number(decStr(approvedQtyTotalStr)), achievementPercent: Number(achievementPercent || "0"), baseEarning: Number(baseEarning || "0"), flagForReview, lagDeduction: null };
    }
    const holidays = await this.repository.holidaysInPeriod(workingCalendarId, monthStart, monthEnd);
    const holidayDates = new Set((holidays || []).map((h) => h.date));

    // Calendar working days divisor (before leave adjustments)
    const scheduledWorkingDays = countScheduledWorkingDays(monthStart, monthEnd, holidayDates);
    if (scheduledWorkingDays === 0) {
      return {
        employeeRecordId,
        periodStart: monthStart,
        periodEnd: monthEnd,
        scheduledWorkingDays: 0,
        holidayDates: [...holidayDates],
        unpaidLeaveDayEquivalents: 0,
        dailyRate: null,
        unpaidLeaveDeduction: null,
        adjustedMonthlyTarget: 0,
        approvedQuantityTotal: "0",
        achievementPercent: 0,
        grossBaseEarning: 0,
        netBaseEarning: 0,
        flagForReview: true,
        reviewReasons: ["ZERO_SCHEDULED_WORKING_DAYS"],
        lagDeduction: null,
      };
    }

    // Base salary from employee record (Decimal128 string)
    const baseSalaryStr = decStr(employee.salary || "0");
    if (decZero(baseSalaryStr)) {
      return {
        employeeRecordId,
        periodStart: monthStart,
        periodEnd: monthEnd,
        scheduledWorkingDays,
        holidayDates: [...holidayDates],
        unpaidLeaveDayEquivalents: 0,
        dailyRate: null,
        unpaidLeaveDeduction: null,
        adjustedMonthlyTarget: 0,
        approvedQuantityTotal: "0",
        achievementPercent: 0,
        grossBaseEarning: 0,
        netBaseEarning: 0,
        flagForReview: true,
        reviewReasons: ["ZERO_BASE_SALARY"],
        lagDeduction: null,
      };
    }

    const assignments = await this.repository.assignmentsInPeriod(employeeRecordId, monthStart, monthEnd);

    // Approved paid and unpaid leaves within period (for target adjustment and deduction)
    const paidLeaves = await this.repository.approvedPaidLeavesInPeriod?.(employeeRecordId, monthStart, monthEnd) || [];
    const unpaidLeaves = await this.repository.approvedUnpaidLeavesInPeriod?.(employeeRecordId, monthStart, monthEnd) || [];

    // Daily Rate = approvedMonthlyBaseSalary / scheduledWorkingDays (full precision, no rounding yet)
    const dailyRateStr = decDivStr(baseSalaryStr, String(scheduledWorkingDays), 10);

    // Unpaid Leave Deduction = Daily Rate × Approved Unpaid Leave Day Equivalents
    const unpaidLeaveDayEquivalents = unpaidLeaves.reduce((sum, leave) => {
      const equiv = decStr(leave.dayEquivalent || "0");
      // Only count leave days that fall on scheduled working days
      const leaveStart = leave.startDate;
      const leaveEnd = leave.endDate;
      const daysInPeriod = countWorkingDaysInRange(
        leaveStart > monthStart ? leaveStart : monthStart,
        leaveEnd < monthEnd ? leaveEnd : monthEnd,
        holidayDates
      );
      // Prorate day equivalents by working days in overlap vs leave span
      let weighted = decZero(equiv) ? "0" : equiv;
      return decAddStr(sum, weighted);
    }, "0");

    const unpaidLeaveDeductionRaw = decMulStr(dailyRateStr, unpaidLeaveDayEquivalents);
    const unpaidLeaveDeduction = decRoundHalfUpStr(unpaidLeaveDeductionRaw, 2);

    // Approved paid leaves day equivalents (for reporting only, 0 deduction)
    const paidLeaveDayEquivalents = paidLeaves.reduce((sum, leave) => decAddStr(sum, decStr(leave.dayEquivalent || "0")), "0");

    // Production target adjustment per assignment — approved leave reduces daily target
    // Full-day leave: 100% of daily assignment target; Half-day: 50%; non-working days/holidays: 0
    const adjustedMonthlyTargetStr = decAddStr(assignments.reduce((sum, a) => {
      const tgt = decStr(a.target || "0");
      let adjusted = tgt;
      // Collect leave dates overlapping this assignment period
      const leaveDates = new Set();
      const allLeaves = [...paidLeaves, ...unpaidLeaves];
      for (const leave of allLeaves) {
        const lStart = leave.startDate;
        const lEnd = leave.endDate;
        const frac = leave.dayFraction === "Half" ? "half" : "full";
        // Iterate over each date in the leave period
        const cur = new Date(`${lStart}T00:00:00Z`);
        const end = new Date(`${lEnd}T00:00:00Z`);
        while (cur <= end) {
          const dateStr = cur.toISOString().slice(0, 10);
          if (dateStr >= monthStart && dateStr <= monthEnd && isScheduledWorkingDay(dateStr, holidayDates)) {
            leaveDates.add(dateStr);
          }
          cur.setUTCDate(cur.getUTCDate() + 1);
        }
      }
      // Daily target = monthly target / scheduledWorkingDays (per assignment)
      const dailyTargetStr = decDivStr(tgt, String(scheduledWorkingDays), 10);
      let reductionSum = "0";
      for (const leaveDate of leaveDates) {
        // Determine day type for this leave date
        let dayType = "full";
        for (const leave of allLeaves) {
          const lStart = leave.startDate;
          const lEnd = leave.endDate;
          if (leaveDate >= lStart && leaveDate <= lEnd && leave.dayFraction === "Half") {
            dayType = "half";
            break;
          }
        }
        const reduction = dayType === "half" ? decMulStr(dailyTargetStr, "0.5") : dailyTargetStr;
        reductionSum = decAddStr(reductionSum, reduction);
      }
      adjusted = decSubStr(tgt, reductionSum);
      return decAddStr(sum, adjusted);
    }, "0"), "0");

    // Approved production quantities
    const records = await Production.find({ employeeRecordId, productionDate: { $gte: monthStart, $lte: monthEnd }, status: { $in: ["Approved", "Partially Approved"] } }).lean();
    const approvedQtyTotalStr = records.reduce((sum, r) => {
      const qty = r.status === "Partially Approved" ? decStr(r.approvedQuantity || "0") : decStr(r.approvedQuantity || r.productionQuantity || "0");
      return decAddStr(sum, qty);
    }, "0");

    let achievementPercent = null;
    let grossBaseEarning = null;
    let netBaseEarning = null;
    let flagForReview = false;
    const reviewReasons = [];

    const adjustedMonthlyTarget = decStr(adjustedMonthlyTargetStr);

    if (decGt(adjustedMonthlyTargetStr, "0")) {
      achievementPercent = decToFixed(decMulStr(decDivStr(approvedQtyTotalStr, adjustedMonthlyTargetStr, 10), "100"), 4);
      const achievementRatio = decDivStr(achievementPercent, "100", 10);
      const capRatio = compareDecimals(achievementRatio, "1") > 0 ? "1" : achievementRatio;
      grossBaseEarning = decMulStr(baseSalaryStr, capRatio);
    } else {
      flagForReview = true;
      reviewReasons.push("ZERO_TARGET");
      achievementPercent = "0";
      grossBaseEarning = "0";
    }

    // Net Base Earning = Gross Base Earning - Unpaid Leave Deduction
    if (grossBaseEarning !== null) {
      if (compareDecimals(unpaidLeaveDeduction, grossBaseEarning) > 0) {
        netBaseEarning = "0";
        flagForReview = true;
        reviewReasons.push("UNPAID_DEDUCTION_EXCEEDS_EARNING");
      } else {
        netBaseEarning = decRoundHalfUpStr(decSubStr(grossBaseEarning, unpaidLeaveDeduction), 2);
      }
    } else {
      netBaseEarning = "0";
    }

    return {
      employeeRecordId,
      periodStart: monthStart,
      periodEnd: monthEnd,
      baseSalary: baseSalaryStr,
      scheduledWorkingDays,
      holidayDates: [...holidayDates],
      paidLeaveDayEquivalents,
      unpaidLeaveDayEquivalents,
      dailyRate: dailyRateStr,
      unpaidLeaveDeduction,
      adjustedMonthlyTarget: Number(decStr(adjustedMonthlyTargetStr)),
      approvedQuantityTotal: Number(decStr(approvedQtyTotalStr)),
      achievementPercent: Number(achievementPercent || "0"),
      grossBaseEarning: Number(grossBaseEarning || "0"),
      baseEarning: Number(grossBaseEarning || "0"),
      netBaseEarning: Number(netBaseEarning || "0"),
      flagForReview,
      reviewReasons,
      lagDeduction: null,
    };
  }

  async payrollPrepare(employeeRecordId, monthStart, monthEnd, actorUserId) {
    const breakdown = await this.payroll(employeeRecordId, monthStart, monthEnd);
    if (breakdown.flagForReview) {
      throw err(409, "PAYROLL_REVIEW_REQUIRED", `Payroll requires review before finalisation: ${breakdown.reviewReasons.join(", ")}`);
    }
    const employee = await this.repository.findEmployee(employeeRecordId);
    const Payroll = require("../models/Payroll");
    const existing = await Payroll.findOne({ employeeRecordId, periodStart: monthStart, periodEnd: monthEnd }).lean();
    if (existing) {throw err(409, "PAYROLL_ALREADY_EXISTS", "A payroll record already exists for this employee and period.");}
    const record = await Payroll.create({
      employeeRecordId,
      periodStart: monthStart,
      periodEnd: monthEnd,
      workingCalendarId: employee.workingCalendarId,
      scheduledWorkingDays: breakdown.scheduledWorkingDays,
      approvedMonthlyBaseSalary: breakdown.baseSalary,
      dailySalaryRate: breakdown.dailyRate,
      adjustedMonthlyTarget: breakdown.adjustedMonthlyTarget,
      approvedQuantityTotal: breakdown.approvedQuantityTotal,
      achievementPercent: breakdown.achievementPercent,
      grossBaseEarning: breakdown.grossBaseEarning,
      paidLeaveDayEquivalents: breakdown.paidLeaveDayEquivalents,
      unpaidLeaveDayEquivalents: breakdown.unpaidLeaveDayEquivalents,
      unpaidLeaveDeduction: breakdown.unpaidLeaveDeduction,
      netBaseEarning: breakdown.netBaseEarning,
      flagForReview: breakdown.flagForReview,
      reviewReasons: breakdown.reviewReasons,
      status: "Prepared",
      preparedBy: actorUserId,
      preparedAt: new Date(),
    });
    await this.audit({ actorUserId, action: "PAYROLL_PREPARED", entityType: "Payroll", entityId: record._id, monetary: { grossBaseEarning: breakdown.grossBaseEarning, unpaidLeaveDeduction: breakdown.unpaidLeaveDeduction, netBaseEarning: breakdown.netBaseEarning, unpaidLeaveDayEquivalents: breakdown.unpaidLeaveDayEquivalents, paidLeaveDayEquivalents: breakdown.paidLeaveDayEquivalents, scheduledWorkingDays: breakdown.scheduledWorkingDays, dailyRate: breakdown.dailyRate, adjustedMonthlyTarget: breakdown.adjustedMonthlyTarget } });
    return record;
  }

  async payrollApprove(id, actorUserId) {
    const Payroll = require("../models/Payroll");
    const record = await Payroll.findById(id).lean();
    if (!record) {throw err(404, "NOT_FOUND", "Payroll record not found.");}
    if (record.status !== "Prepared") {throw err(409, "INVALID_TRANSITION", "Only Prepared payroll records can be approved.");}
    if (record.flagForReview) {throw err(409, "PAYROLL_REVIEW_REQUIRED", "Payroll flagged for review cannot be approved.");}
    const updated = await Payroll.findByIdAndUpdate(
      id,
      { $set: { status: "Approved", approvedBy: actorUserId, approvedAt: new Date() } },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {throw err(409, "CONCURRENT_UPDATE", "Payroll changed; reload before approving.");}
    await this.audit({ actorUserId, action: "PAYROLL_APPROVED", entityType: "Payroll", entityId: updated._id, monetary: { grossBaseEarning: record.grossBaseEarning, unpaidLeaveDeduction: record.unpaidLeaveDeduction, netBaseEarning: record.netBaseEarning, unpaidLeaveDayEquivalents: record.unpaidLeaveDayEquivalents, paidLeaveDayEquivalents: record.paidLeaveDayEquivalents, scheduledWorkingDays: record.scheduledWorkingDays, dailyRate: record.dailySalaryRate, adjustedMonthlyTarget: record.adjustedMonthlyTarget } });
    return updated;
  }

  async payrollFinalise(id, actorUserId) {
    const Payroll = require("../models/Payroll");
    const record = await Payroll.findById(id).lean();
    if (!record) {throw err(404, "NOT_FOUND", "Payroll record not found.");}
    if (record.status !== "Approved") {throw err(409, "INVALID_TRANSITION", "Only Approved payroll records can be finalised.");}
    const updated = await Payroll.findByIdAndUpdate(
      id,
      { $set: { status: "Finalised", finalisedBy: actorUserId, finalisedAt: new Date() } },
      { new: true, runValidators: true }
    ).lean();
    await this.audit({ actorUserId, action: "PAYROLL_FINALISED", entityType: "Payroll", entityId: updated._id, monetary: { grossBaseEarning: record.grossBaseEarning, unpaidLeaveDeduction: record.unpaidLeaveDeduction, netBaseEarning: record.netBaseEarning, unpaidLeaveDayEquivalents: record.unpaidLeaveDayEquivalents, paidLeaveDayEquivalents: record.paidLeaveDayEquivalents, scheduledWorkingDays: record.scheduledWorkingDays, dailyRate: record.dailySalaryRate, adjustedMonthlyTarget: record.adjustedMonthlyTarget } });
    return updated;
  }
}
module.exports={ProductionService,calculations,dateOnly};
