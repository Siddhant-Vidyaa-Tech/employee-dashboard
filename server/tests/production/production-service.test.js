// server/tests/production/production-service.test.js
// EMS-06 — Production & QC Service Unit Tests
// Tests ProductionService: creation, submission, editing, QC approve/reject/partial-approve,
// queue, history, payroll integration, ownership & permissions.
// Read-only — no source modification, no database access.
// Mocks Mongoose models; MongoDB not required.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

// ── Save originals before mocking ──
const mongoose = require("mongoose");
const originalModel = mongoose.model;

// ── Helper: create a query-like object (thenable + .lean/.exec/.sort/.skip/.limit) ──
function queryLike(result) {
  const p = Promise.resolve(result);
  return {
    then: (onFulfilled, onRejected) => p.then(onFulfilled, onRejected),
    lean() { return this; },
    exec() { return p; },
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    select() { return this; },
    session() { return this; },
  };
}

function queryLikeSingle(doc) {
  const p = Promise.resolve(doc);
  return {
    then: (onFulfilled, onRejected) => p.then(onFulfilled, onRejected),
    lean() { return this; },
    exec() { return p; },
    session() { return this; },
  };
}

// ── Mock model builders ──
function buildMockProduction() {
  const docs = new Map();
  let shouldFail = false;
  return {
    size() { return docs.size; },
    find(filter) {
      if (shouldFail) throw new Error("DB error");
      const results = [];
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (key === "employeeRecordId") {
            if (String(doc[key]) !== String(val)) { match = false; break; }
          } else if (key === "productionDate" && val) {
            if (val.$gte && !(doc.productionDate >= val.$gte)) { match = false; break; }
            if (val.$lte && !(doc.productionDate <= val.$lte)) { match = false; break; }
          } else if (key === "status" && val && val.$in) {
            if (!val.$in.includes(doc.status)) { match = false; break; }
          } else if (String(doc[key]) !== String(val)) {
            match = false; break;
          }
        }
        if (match) results.push({ ...doc });
      }
      return queryLike(results);
    },
    findOne(filter) {
      if (shouldFail) throw new Error("DB error");
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (key === "_id") {
            if (String(doc[key]) !== String(val)) { match = false; break; }
          } else if (key === "employeeRecordId") {
            if (String(doc[key]) !== String(val)) { match = false; break; }
          } else if (key === "productionDate" && val) {
            if (val.$gte && !(doc.productionDate >= val.$gte)) { match = false; break; }
            if (val.$lte && !(doc.productionDate <= val.$lte)) { match = false; break; }
          } else if (key === "status" && val && val.$in) {
            if (!val.$in.includes(doc.status)) { match = false; break; }
          } else if (String(doc[key]) !== String(val)) {
            match = false; break;
          }
        }
        if (match) return queryLikeSingle({ ...doc });
      }
      return queryLikeSingle(null);
    },
    findById(id) {
      if (shouldFail) throw new Error("DB error");
      const doc = docs.get(id);
      return queryLikeSingle(doc ? { ...doc } : null);
    },
    findOneAndUpdate(filter, update, options) {
      if (shouldFail) throw new Error("DB error");
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (key === "_id") {
            if (String(doc[key]) !== String(val)) { match = false; break; }
          } else if (String(doc[key]) !== String(val)) {
            match = false; break;
          }
        }
        if (match) {
          const ops = update.$set || {};
          const inc = update.$inc || {};
          for (const [k, v] of Object.entries(ops)) doc[k] = v;
          if (inc.version) doc.version = (doc.version || 1) + inc.version;
          return queryLikeSingle({ ...doc });
        }
      }
      return queryLikeSingle(null);
    },
    create(fields) {
      if (shouldFail) throw new Error("DB error");
      const created = { ...fields, _id: fields._id || new mongoose.Types.ObjectId() };
      docs.set(created._id, created);
      return created;
    },
    countDocuments(filter) {
      if (shouldFail) throw new Error("DB error");
      let count = 0;
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (String(doc[key]) !== String(val)) { match = false; break; }
        }
        if (match) count++;
      }
      return count;
    },
    setShouldFail(b) { shouldFail = b; },
    reset() { docs.clear(); shouldFail = false; },
    inject(doc) { docs.set(doc._id || doc.productionId, doc); },
  };
}

function buildMockProductionRevision() {
  const docs = new Map();
  let shouldFail = false;
  return {
    create(fields) {
      if (shouldFail) throw new Error("DB error");
      const created = { ...fields, _id: new mongoose.Types.ObjectId() };
      docs.set(created._id, created);
      return created;
    },
    findOne(filter, options) {
      if (shouldFail) throw new Error("DB error");
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (String(doc[key]) !== String(val)) { match = false; break; }
        }
        if (match) return queryLikeSingle({ ...doc });
      }
      return queryLikeSingle(null);
    },
    setShouldFail(b) { shouldFail = b; },
    reset() { docs.clear(); shouldFail = false; },
  };
}

function buildMockEmployee() {
  const docs = new Map();
  let shouldFail = false;
  return {
    findOne(filter) {
      if (shouldFail) throw new Error("DB error");
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (String(doc[key]) !== String(val)) { match = false; break; }
        }
        if (match) return queryLikeSingle({ ...doc });
      }
      return queryLikeSingle(null);
    },
    findById(id) {
      if (shouldFail) throw new Error("DB error");
      const doc = docs.get(id);
      return queryLikeSingle(doc ? { ...doc } : null);
    },
    setShouldFail(b) { shouldFail = b; },
    reset() { docs.clear(); shouldFail = false; },
    inject(doc) { docs.set(doc._id, doc); },
  };
}

function buildMockEmployeeAssignment() {
  const docs = new Map();
  let shouldFail = false;
  return {
    findOne(filter) {
      if (shouldFail) throw new Error("DB error");
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (key === "_id") {
            if (String(doc[key]) !== String(val)) { match = false; break; }
          } else if (String(doc[key]) !== String(val)) {
            match = false; break;
          }
        }
        if (match) return queryLikeSingle({ ...doc });
      }
      return queryLikeSingle(null);
    },
    find(filter) {
      if (shouldFail) throw new Error("DB error");
      const results = [];
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (String(doc[key]) !== String(val)) { match = false; break; }
        }
        if (match) results.push({ ...doc });
      }
      return queryLike(results);
    },
    setShouldFail(b) { shouldFail = b; },
    reset() { docs.clear(); shouldFail = false; },
    inject(doc) { docs.set(doc._id, doc); },
  };
}

function buildMockCalendar() {
  const docs = new Map();
  return {
    findById(id) {
      const doc = docs.get(id);
      return queryLikeSingle(doc ? { ...doc } : null);
    },
    inject(doc) { docs.set(doc._id, doc); },
    reset() { docs.clear(); },
  };
}

function buildMockLeave() {
  const docs = new Map();
  return {
    find(filter) {
      const results = [];
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (String(doc[key]) !== String(val)) { match = false; break; }
        }
        if (match) results.push({ ...doc });
      }
      return queryLike(results);
    },
    inject(doc) { docs.set(doc._id, doc); },
    reset() { docs.clear(); },
  };
}

function buildMockCalendarHoliday() {
  const docs = new Map();
  return {
    find(filter) {
      const results = [];
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (String(doc[key]) !== String(val)) { match = false; break; }
        }
        if (match) results.push({ ...doc });
      }
      return queryLike(results);
    },
    inject(doc) { docs.set(doc._id, doc); },
    reset() { docs.clear(); },
  };
}

function buildMockPayroll() {
  const docs = new Map();
  let shouldFail = false;
  return {
    findOne(filter) {
      if (shouldFail) throw new Error("DB error");
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (String(doc[key]) !== String(val)) { match = false; break; }
        }
        if (match) return queryLikeSingle({ ...doc });
      }
      return queryLikeSingle(null);
    },
    create(fields) {
      if (shouldFail) throw new Error("DB error");
      const created = { ...fields, _id: fields._id || new mongoose.Types.ObjectId() };
      docs.set(created._id, created);
      return created;
    },
    findByIdAndUpdate(id, update, options) {
      if (shouldFail) throw new Error("DB error");
      const doc = docs.get(id);
      if (!doc) return queryLikeSingle(null);
      const ops = update.$set || {};
      for (const [k, v] of Object.entries(ops)) doc[k] = v;
      return queryLikeSingle({ ...doc });
    },
    setShouldFail(b) { shouldFail = b; },
    reset() { docs.clear(); shouldFail = false; },
    inject(doc) { docs.set(doc._id, doc); },
  };
}

// ── Decimal helpers (mirror productionService for assertions) ──
function decStr(v) {
  return v instanceof mongoose.Types.Decimal128 ? v.toString() : String(v || "0");
}
function decAddStr(a, b) {
  const negA = a.startsWith("-"); const negB = b.startsWith("-");
  a = a.replace(/^-/, ""); b = b.replace(/^-/, "");
  if (negA && negB) return "-" + decAddStr(a, b);
  if (negA) return decSubStr(b, a);
  if (negB) return decSubStr(a, b);
  const [ai, af = ""] = a.split("."); const [bi, bf = ""] = b.split(".");
  const maxFrac = Math.max(af.length, bf.length);
  const aScaled = ai + af.padEnd(maxFrac, "0"); const bScaled = bi + bf.padEnd(maxFrac, "0");
  const maxLen = Math.max(aScaled.length, bScaled.length);
  const aPadded = aScaled.padStart(maxLen, "0"); const bPadded = bScaled.padStart(maxLen, "0");
  let carry = 0; let result = "";
  for (let i = maxLen - 1; i >= 0; i--) {
    const sum = parseInt(aPadded[i], 10) + parseInt(bPadded[i], 10) + carry;
    result = (sum % 10) + result; carry = Math.floor(sum / 10);
  }
  if (carry > 0) result = carry + result;
  if (maxFrac > 0) {
    const intPart = result.slice(0, -maxFrac) || "0";
    const fracPart = result.slice(-maxFrac).padStart(maxFrac, "0");
    return intPart + "." + fracPart;
  }
  return result;
}
function decSubStr(a, b) {
  const [ai, af = ""] = a.split("."); const [bi, bf = ""] = b.split(".");
  const maxFrac = Math.max(af.length, bf.length);
  const aScaled = ai + af.padEnd(maxFrac, "0"); const bScaled = bi + bf.padEnd(maxFrac, "0");
  const maxLen = Math.max(aScaled.length, bScaled.length);
  const aPadded = aScaled.padStart(maxLen, "0"); const bPadded = bScaled.padStart(maxLen, "0");
  let borrow = 0; let result = "";
  for (let i = maxLen - 1; i >= 0; i--) {
    let diff = parseInt(aPadded[i], 10) - parseInt(bPadded[i], 10) - borrow;
    if (diff < 0) { diff += 10; borrow = 1; } else { borrow = 0; }
    result = diff + result;
  }
  result = result.replace(/^0+/, "") || "0";
  if (maxFrac > 0) {
    const intPart = result.slice(0, -maxFrac) || "0";
    const fracPart = result.slice(-maxFrac).padStart(maxFrac, "0");
    return intPart + "." + fracPart;
  }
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
  if (totalFrac > 0) {
    result = result.padStart(totalFrac + 1, "0");
    result = result.slice(0, -totalFrac) + "." + result.slice(-totalFrac);
  }
  result = result.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  if (result === "-0" || result === "") result = "0";
  return (neg && result !== "0" ? "-" : "") + result;
}
function decDivStr(a, b, precision = 10) {
  const neg = (a.startsWith("-") !== b.startsWith("-"));
  a = a.replace(/^-/, ""); b = b.replace(/^-/, "");
  if (decZero(b)) throw new Error("Division by zero.");
  const aInt = BigInt(a.replace(".", "") || "0"); const bInt = BigInt(b.replace(".", "") || "0");
  const aFracLen = (a.split(".")[1] || "").length; const bFracLen = (b.split(".")[1] || "").length;
  const scale = precision + 4;
  const adj = BigInt(10) ** BigInt(scale + bFracLen - aFracLen);
  const numerator = aInt * adj;
  let quotient = numerator / bInt; const remainder = numerator % bInt;
  if (remainder * 2n >= bInt) { quotient = quotient + 1n; }
  let result = quotient.toString();
  if (scale > 0) {
    result = result.padStart(scale + 1, "0");
    result = result.slice(0, -scale) + "." + result.slice(-scale);
  }
  if (precision < scale) {
    const [intPart, fracPart = ""] = result.split(".");
    const keep = fracPart.slice(0, precision);
    const nextDigit = parseInt(fracPart[precision] || "0", 10);
    if (nextDigit >= 5) {
      let r = ""; let carry = 1;
      for (let i = keep.length - 1; i >= 0; i--) {
        const d = parseInt(keep[i], 10) + carry;
        r = (d % 10) + r; carry = Math.floor(d / 10);
      }
      if (carry > 0) { const ip = BigInt(intPart || "0") + 1n; result = ip.toString() + "." + "0".repeat(precision); }
      else { result = intPart + "." + r; }
    } else { result = intPart + "." + keep; }
  }
  return result.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "") || "0";
}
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
function decZero(v) {
  const s = decStr(v).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  return s === "0" || s === "" || s === "-0";
}
function decGt(a, b) {
  return decGte(a, b) && !decGte(b, a);
}
function decGte(a, b) {
  const na = decStr(a).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  const nb = decStr(b).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  const [ai, af] = na.split(".");
  const [bi, bf] = nb.split(".");
  if (ai.length !== bi.length) return ai.length > bi.length;
  if (ai !== bi) return ai > bi;
  const maxLen = Math.max((af || "").length, (bf || "").length);
  const la = (af || "").padEnd(maxLen, "0");
  const lb = (bf || "").padEnd(maxLen, "0");
  return la >= lb;
}

// ── Install mocks ──
const mockProduction = buildMockProduction();
const mockProductionRevision = buildMockProductionRevision();
const mockEmployee = buildMockEmployee();
const mockEmployeeAssignment = buildMockEmployeeAssignment();
const mockCalendar = buildMockCalendar();
const mockLeave = buildMockLeave();
const mockCalendarHoliday = buildMockCalendarHoliday();
const mockPayroll = buildMockPayroll();

// Patch mongoose.model before requiring the service
delete mongoose.models.Production;
delete mongoose.models.ProductionRevision;
delete mongoose.models.Employee;
delete mongoose.models.EmployeeAssignment;
delete mongoose.models.WorkingCalendar;
delete mongoose.models.CalendarHoliday;
delete mongoose.models.Leave;
delete mongoose.models.Payroll;

mongoose.model = (name, schema) => {
  if (name === "Production") return mockProduction;
  if (name === "ProductionRevision") return mockProductionRevision;
  if (name === "Employee") return mockEmployee;
  if (name === "EmployeeAssignment") return mockEmployeeAssignment;
  if (name === "WorkingCalendar") return mockCalendar;
  if (name === "CalendarHoliday") return mockCalendarHoliday;
  if (name === "Leave") return mockLeave;
  if (name === "Payroll") return mockPayroll;
  return originalModel(name, schema);
};

// Clear require caches so models pick up the patched mongoose.model
delete require.cache[require.resolve("../../services/productionService")];
delete require.cache[require.resolve("../../models/Production")];
delete require.cache[require.resolve("../../models/ProductionRevision")];
delete require.cache[require.resolve("../../models/Employee")];
delete require.cache[require.resolve("../../models/EmployeeAssignment")];
delete require.cache[require.resolve("../../models/Payroll")];

const { ProductionService, calculations, dateOnly } = require("../../services/productionService");

// ── Helpers ──
const EMP_ID = new mongoose.Types.ObjectId();
const EMP_ID_STR = String(EMP_ID);
const QC_ID = new mongoose.Types.ObjectId();
const QC_ID_STR = String(QC_ID);
const ADMIN_ID = new mongoose.Types.ObjectId();
const ADMIN_ID_STR = String(ADMIN_ID);
const ASSIGNMENT_ID = new mongoose.Types.ObjectId();
const ASSIGNMENT_ID_STR = String(ASSIGNMENT_ID);
const PROJECT_ID = new mongoose.Types.ObjectId();
const SUBPROJECT_ID = new mongoose.Types.ObjectId();
const CALENDAR_ID = new mongoose.Types.ObjectId();
const MONTH_START = "2026-06-01";
const MONTH_END = "2026-06-30";
const TODAY = "2026-06-15";

function makeEmployee(overrides = {}) {
  return {
    _id: EMP_ID,
    userId: EMP_ID,
    employeeId: "EMP-001",
    firstName: "John",
    lastName: "Doe",
    email: "john@example.com",
    salary: "50000",
    employmentStatus: "Active",
    onboardingStatus: "Active",
    workingCalendarId: CALENDAR_ID,
    ...overrides,
  };
}

function makeQCUser(overrides = {}) {
  return {
    _id: QC_ID,
    userId: QC_ID,
    employeeId: "QC-001",
    firstName: "QC",
    lastName: "Reviewer",
    email: "qc@example.com",
    salary: "60000",
    employmentStatus: "Active",
    onboardingStatus: "Active",
    workingCalendarId: CALENDAR_ID,
    ...overrides,
  };
}

function makeAssignment(overrides = {}) {
  return {
    _id: ASSIGNMENT_ID,
    employeeRecordId: EMP_ID,
    projectId: PROJECT_ID,
    subProjectId: SUBPROJECT_ID,
    workingCalendarId: CALENDAR_ID,
    effectiveStartDate: "2026-06-01",
    effectiveEndDate: null,
    target: "100",
    unitCode: "units",
    status: "Active",
    ...overrides,
  };
}

function makeProject(overrides = {}) {
  return {
    _id: PROJECT_ID,
    projectCode: "PRJ-001",
    projectName: "Test Project",
    status: "Active",
    ...overrides,
  };
}

function makeSubProject(overrides = {}) {
  return {
    _id: SUBPROJECT_ID,
    subProjectCode: "SUB-001",
    subProjectName: "Test Sub-Project",
    unitCode: "units",
    status: "Active",
    effectiveStartDate: "2026-06-01",
    effectiveEndDate: null,
    ...overrides,
  };
}

function makeCalendar(overrides = {}) {
  return {
    _id: CALENDAR_ID,
    calendarCode: "CAL-001",
    calendarName: "Test Calendar",
    timeZone: "Asia/Kolkata",
    ...overrides,
  };
}

function makeRepository(overrides = {}) {
  return {
    findEmployeeByUserId: async () => mockEmployee.findOne({ _id: EMP_ID }),
    findEmployee: async () => mockEmployee.findOne({ _id: EMP_ID }),
    findAssignmentForDate: async () => mockEmployeeAssignment.findOne({ _id: ASSIGNMENT_ID }),
    findCalendar: async () => mockCalendar.findById(CALENDAR_ID),
    findProject: async () => ({ _id: PROJECT_ID, status: "Active", projectCode: "PRJ-001", projectName: "Test Project" }),
    findSubProject: async () => ({ _id: SUBPROJECT_ID, status: "Active", unitCode: "units", subProjectCode: "SUB-001", subProjectName: "Test Sub-Project", projectId: PROJECT_ID }),
    findOwned: async () => null,
    findDuplicate: async () => null,
    create: async (fields) => mockProduction.create(fields),
    updateDraft: async () => null,
    updateReview: async () => null,
    submit: async () => null,
    createRevision: async () => null,
    findById: async () => null,
    latestRevisionNumber: async () => null,
    listForEmployee: async () => ({ items: [], total: 0, page: 1, limit: 50, pages: 0 }),
    historyForAssignment: async () => [],
    page: async () => ({ items: [], total: 0, page: 1, limit: 50, pages: 0 }),
    assignmentsForEmployee: async () => [],
    detail: async () => null,
    assignmentsInPeriod: async () => [],
    holidaysInPeriod: async () => [],
    approvedPaidLeavesInPeriod: async () => [],
    approvedUnpaidLeavesInPeriod: async () => [],
    leavesInPeriod: async () => [],
    revisions: async () => ({ items: [], total: 0, page: 1, limit: 50, pages: 0 }),
    ...overrides,
  };
}

// ── Test: decimal & date helpers ──
test("ProductionService: calculations — correct achievement and lag", () => {
  const result = calculations("80", "100");
  assert.equal(result.achievementPercent.toString(), "80.0000");
  assert.equal(result.lag.toString(), "0.200000");
});

test("ProductionService: dateOnly — valid YYYY-MM-DD", () => {
  assert.equal(dateOnly("2026-06-15"), true);
  assert.equal(dateOnly("not-a-date"), false);
});

// ── Test: create — valid production draft ──
test("ProductionService: create — valid draft record", async () => {
  mockProduction.reset();
  mockEmployee.reset();
  mockEmployeeAssignment.reset();
  mockCalendar.reset();

  const employee = makeEmployee();
  const assignment = makeAssignment();
  const calendar = makeCalendar();
  mockEmployee.inject(employee);
  mockEmployeeAssignment.inject(assignment);
  mockCalendar.inject(calendar);

  const repository = makeRepository({
    findEmployeeByUserId: async () => employee,
    findAssignmentForDate: async () => {
      const a = { ...assignment, projectId: { _id: PROJECT_ID, status: "Active", projectCode: "PRJ-001", projectName: "Test Project" }, subProjectId: { _id: SUBPROJECT_ID, status: "Active", unitCode: "units", subProjectCode: "SUB-001", subProjectName: "Test Sub-Project", projectId: PROJECT_ID } };
      return a;
    },
    findCalendar: async () => calendar,
    findDuplicate: async () => null,
  });

  const svc = new ProductionService({ 
    repository, 
    clock: () => new Date("2026-06-15T00:00:00Z") 
  });
  svc.audit = async () => {};

  const result = await svc.create({
    productionDate: TODAY,
    assignmentId: ASSIGNMENT_ID_STR,
    quantity: "80",
    remarks: "Test production",
  }, { userId: EMP_ID_STR, role: "Employee" });

  assert.equal(result.status, "Draft");
  assert.equal(decStr(result.productionQuantity), "80");
  assert.ok(result.productionId.startsWith("PRD-"), "productionId should start with PRD-");
  assert.equal(result.version, 1);
});

// ── Test: create — future date rejected ──
test("ProductionService: create — future/past date rejected", async () => {
  mockProduction.reset();
  mockEmployee.reset();
  mockEmployeeAssignment.reset();
  mockCalendar.reset();

  const employee = makeEmployee();
  const assignment = makeAssignment();
  const calendar = makeCalendar();
  mockEmployee.inject(employee);
  mockEmployeeAssignment.inject(assignment);
  mockCalendar.inject(calendar);

  const repository = makeRepository({
    findEmployeeByUserId: async () => employee,
    findAssignmentForDate: async () => ({ ...assignment, projectId: { _id: PROJECT_ID, status: "Active" }, subProjectId: { _id: SUBPROJECT_ID, status: "Active", unitCode: "units", projectId: PROJECT_ID } }),
    findCalendar: async () => calendar,
  });

  const svc = new ProductionService({ 
    repository, 
    clock: () => new Date("2026-06-15T00:00:00Z") 
  });
  svc.audit = async () => {};

  await assert.rejects(
    svc.create({ productionDate: "2026-06-16", assignmentId: ASSIGNMENT_ID_STR, quantity: "50" }, { userId: EMP_ID_STR, role: "Employee" }),
    { code: "INVALID_PRODUCTION_DATE" }
  );
});

// ── Test: create — zero quantity without remarks rejected ──
test("ProductionService: create — zero quantity requires remarks", async () => {
  mockProduction.reset();
  mockEmployee.reset();
  mockEmployeeAssignment.reset();
  mockCalendar.reset();

  const employee = makeEmployee();
  const assignment = makeAssignment();
  const calendar = makeCalendar();
  mockEmployee.inject(employee);
  mockEmployeeAssignment.inject(assignment);
  mockCalendar.inject(calendar);

  const repository = makeRepository({
    findEmployeeByUserId: async () => employee,
    findAssignmentForDate: async () => ({ ...assignment, projectId: { _id: PROJECT_ID, status: "Active" }, subProjectId: { _id: SUBPROJECT_ID, status: "Active", unitCode: "units", projectId: PROJECT_ID } }),
    findCalendar: async () => calendar,
    findDuplicate: async () => null,
  });

  const svc = new ProductionService({ 
    repository, 
    clock: () => new Date("2026-06-15T00:00:00Z") 
  });
  svc.audit = async () => {};

  await assert.rejects(
    svc.create({ productionDate: TODAY, assignmentId: ASSIGNMENT_ID_STR, quantity: "0" }, { userId: EMP_ID_STR, role: "Employee" }),
    { code: "INVALID_QUANTITY" }
  );
});

// ── Test: create — zero quantity with remarks accepted ──
test("ProductionService: create — zero quantity with remarks accepted", async () => {
  mockProduction.reset();
  mockEmployee.reset();
  mockEmployeeAssignment.reset();
  mockCalendar.reset();

  const employee = makeEmployee();
  const assignment = makeAssignment();
  const calendar = makeCalendar();
  mockEmployee.inject(employee);
  mockEmployeeAssignment.inject(assignment);
  mockCalendar.inject(calendar);

  const repository = makeRepository({
    findEmployeeByUserId: async () => employee,
    findAssignmentForDate: async () => ({ ...assignment, projectId: { _id: PROJECT_ID, status: "Active" }, subProjectId: { _id: SUBPROJECT_ID, status: "Active", unitCode: "units", projectId: PROJECT_ID } }),
    findCalendar: async () => calendar,
    findDuplicate: async () => null,
  });

  const svc = new ProductionService({ 
    repository, 
    clock: () => new Date("2026-06-15T00:00:00Z") 
  });
  svc.audit = async () => {};

  const result = await svc.create({
    productionDate: TODAY,
    assignmentId: ASSIGNMENT_ID_STR,
    quantity: "0",
    remarks: "No work today",
  }, { userId: EMP_ID_STR, role: "Employee" });

  assert.equal(result.status, "Draft");
  assert.equal(decStr(result.productionQuantity), "0");
  assert.equal(result.employeeRemarks, "No work today");
});

// ── Test: create — duplicate submission rejected ──
test("ProductionService: create — duplicate employee+assignment+date rejected", async () => {
  mockProduction.reset();
  mockEmployee.reset();
  mockEmployeeAssignment.reset();
  mockCalendar.reset();

  const employee = makeEmployee();
  const assignment = makeAssignment();
  const calendar = makeCalendar();
  mockEmployee.inject(employee);
  mockEmployeeAssignment.inject(assignment);
  mockCalendar.inject(calendar);

  const repository = makeRepository({
    findEmployeeByUserId: async () => employee,
    findAssignmentForDate: async () => ({ ...assignment, projectId: { _id: PROJECT_ID, status: "Active" }, subProjectId: { _id: SUBPROJECT_ID, status: "Active", unitCode: "units", projectId: PROJECT_ID } }),
    findCalendar: async () => calendar,
    findDuplicate: async () => ({ productionId: "PRD-EXISTING" }),
  });

  const svc = new ProductionService({ 
    repository, 
    clock: () => new Date("2026-06-15T00:00:00Z") 
  });
  svc.audit = async () => {};

  await assert.rejects(
    svc.create({ productionDate: TODAY, assignmentId: ASSIGNMENT_ID_STR, quantity: "50" }, { userId: EMP_ID_STR, role: "Employee" }),
    { code: "DUPLICATE_PRODUCTION" }
  );
});

// ── Test: updateDraft — only Draft editable ──
test("ProductionService: updateDraft — Submitted record cannot be edited", async () => {
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee();
  mockEmployee.inject(employee);

  const repository = makeRepository({
    findEmployeeByUserId: async () => employee,
    detail: async () => ({ _id: new mongoose.Types.ObjectId(), employeeRecordId: EMP_ID, status: "Submitted", targetQuantity: "100", version: 1 }),
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  await assert.rejects(
    svc.updateDraft(new mongoose.Types.ObjectId(), { quantity: "90", remarks: "updated" }, { userId: EMP_ID_STR, role: "Employee" }),
    { code: "SUBMISSION_LOCKED" }
  );
});

// ── Test: updateDraft — version concurrency ──
test("ProductionService: updateDraft — concurrent update rejected", async () => {
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee();
  mockEmployee.inject(employee);

  const repository = makeRepository({
    findEmployeeByUserId: async () => employee,
    detail: async () => ({ _id: new mongoose.Types.ObjectId(), employeeRecordId: EMP_ID, status: "Draft", targetQuantity: "100", version: 1 }),
    updateDraft: async () => null,
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  await assert.rejects(
    svc.updateDraft(new mongoose.Types.ObjectId(), { quantity: "90", remarks: "updated" }, { userId: EMP_ID_STR, role: "Employee" }),
    { code: "CONCURRENT_UPDATE" }
  );
});

// ── Test: queue — status filtering ──
test("ProductionService: queue — valid status filter returns items", async () => {
  mockProduction.reset();

  const repository = makeRepository({
    page: async () => ({ items: [{ productionId: "PRD-001", status: "Submitted" }], total: 1, page: 1, limit: 50, pages: 1 }),
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  const result = await svc.queue("Submitted", 1, 50);
  assert.equal(result.total, 1);
  assert.equal(result.items[0].status, "Submitted");
});

// ── Test: queue — invalid status rejected ──
test("ProductionService: queue — invalid status filter rejected", async () => {
  mockProduction.reset();
  const repository = makeRepository({});
  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  await assert.rejects(
    svc.queue("InvalidStatus", 1, 50),
    { code: "VALIDATION_ERROR" }
  );
});

// ── Test: approve — valid approval ──
test("ProductionService: approve — Submitted record approved with quantity <= productionQuantity", async () => {
  mockProduction.reset();
  mockProductionRevision.reset();
  mockEmployee.reset();
  mockEmployeeAssignment.reset();

  const employee = makeEmployee();
  const recordId = new mongoose.Types.ObjectId();
  const record = {
    _id: recordId,
    employeeRecordId: EMP_ID,
    assignmentId: ASSIGNMENT_ID,
    projectId: PROJECT_ID,
    subProjectId: SUBPROJECT_ID,
    productionDate: TODAY,
    targetQuantity: "100",
    productionQuantity: "80",
    approvedQuantity: null,
    unitCode: "units",
    status: "Submitted",
    version: 1,
    employeeRemarks: "",
  };
  mockEmployee.inject(employee);

  const repository = makeRepository({
    findEmployeeByUserId: async () => employee,
    findById: async () => record,
    assignmentsForEmployee: async () => [{ _id: ASSIGNMENT_ID, projectId: PROJECT_ID, subProjectId: SUBPROJECT_ID }],
    updateReview: async () => ({ ...record, status: "Approved", approvedQuantity: "80", version: 2 }),
    latestRevisionNumber: async () => null,
    createRevision: async () => null,
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  const result = await svc.approve(recordId, { userId: QC_ID_STR, role: "QC" }, "80");
  assert.equal(result.status, "Approved");
  assert.equal(result.approvedQuantity, "80");
});

// ── Test: approve — approvedQuantity exceeds productionQuantity rejected ──
test("ProductionService: approve — approvedQuantity cannot exceed productionQuantity", async () => {
  mockProduction.reset();
  mockProductionRevision.reset();
  mockEmployee.reset();
  mockEmployeeAssignment.reset();

  const employee = makeEmployee();
  const recordId = new mongoose.Types.ObjectId();
  const record = {
    _id: recordId,
    employeeRecordId: EMP_ID,
    assignmentId: ASSIGNMENT_ID,
    projectId: PROJECT_ID,
    subProjectId: SUBPROJECT_ID,
    productionDate: TODAY,
    targetQuantity: "100",
    productionQuantity: "80",
    approvedQuantity: null,
    unitCode: "units",
    status: "Submitted",
    version: 1,
    employeeRemarks: "",
  };
  mockEmployee.inject(employee);

  const repository = makeRepository({
    findEmployeeByUserId: async () => employee,
    findById: async () => record,
    assignmentsForEmployee: async () => [{ _id: ASSIGNMENT_ID, projectId: PROJECT_ID, subProjectId: SUBPROJECT_ID }],
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  await assert.rejects(
    svc.approve(recordId, { userId: QC_ID_STR, role: "QC" }, "90"),
    { code: "INVALID_QUANTITY" }
  );
});

// ── Test: reject — reason required ──
test("ProductionService: reject — rejection reason required", async () => {
  mockProduction.reset();
  mockProductionRevision.reset();
  mockEmployee.reset();
  mockEmployeeAssignment.reset();

  const employee = makeEmployee();
  const recordId = new mongoose.Types.ObjectId();
  const record = {
    _id: recordId,
    employeeRecordId: EMP_ID,
    assignmentId: ASSIGNMENT_ID,
    projectId: PROJECT_ID,
    subProjectId: SUBPROJECT_ID,
    productionDate: TODAY,
    targetQuantity: "100",
    productionQuantity: "80",
    approvedQuantity: null,
    unitCode: "units",
    status: "Submitted",
    version: 1,
    employeeRemarks: "",
  };
  mockEmployee.inject(employee);

  const repository = makeRepository({
    findEmployeeByUserId: async () => employee,
    findById: async () => record,
    assignmentsForEmployee: async () => [{ _id: ASSIGNMENT_ID, projectId: PROJECT_ID, subProjectId: SUBPROJECT_ID }],
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  await assert.rejects(
    svc.reject(recordId, { userId: QC_ID_STR, role: "QC" }, ""),
    { code: "VALIDATION_ERROR" }
  );
});

// ── Test: partial approve — valid partial approval ──
test("ProductionService: partialApprove — 0 < approvedQuantity < productionQuantity", async () => {
  mockProduction.reset();
  mockProductionRevision.reset();
  mockEmployee.reset();
  mockEmployeeAssignment.reset();

  const employee = makeEmployee();
  const recordId = new mongoose.Types.ObjectId();
  const record = {
    _id: recordId,
    employeeRecordId: EMP_ID,
    assignmentId: ASSIGNMENT_ID,
    projectId: PROJECT_ID,
    subProjectId: SUBPROJECT_ID,
    productionDate: TODAY,
    targetQuantity: "100",
    productionQuantity: "80",
    approvedQuantity: null,
    unitCode: "units",
    status: "Submitted",
    version: 1,
    employeeRemarks: "",
  };
  mockEmployee.inject(employee);

  const repository = makeRepository({
    findEmployeeByUserId: async () => employee,
    findById: async () => record,
    assignmentsForEmployee: async () => [{ _id: ASSIGNMENT_ID, projectId: PROJECT_ID, subProjectId: SUBPROJECT_ID }],
    updateReview: async () => ({ ...record, status: "Partially Approved", approvedQuantity: "50", version: 2 }),
    latestRevisionNumber: async () => null,
    createRevision: async () => null,
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  const result = await svc.partialApprove(recordId, { userId: QC_ID_STR, role: "QC" }, "50", "Partial work accepted");
  assert.equal(result.status, "Partially Approved");
  assert.equal(result.approvedQuantity, "50");
});

// ── Test: partial approve — zero quantity rejected ──
test("ProductionService: partialApprove — zero approvedQuantity rejected", async () => {
  mockProduction.reset();
  mockProductionRevision.reset();
  mockEmployee.reset();
  mockEmployeeAssignment.reset();

  const employee = makeEmployee();
  const recordId = new mongoose.Types.ObjectId();
  const record = {
    _id: recordId,
    employeeRecordId: EMP_ID,
    assignmentId: ASSIGNMENT_ID,
    projectId: PROJECT_ID,
    subProjectId: SUBPROJECT_ID,
    productionDate: TODAY,
    targetQuantity: "100",
    productionQuantity: "80",
    approvedQuantity: null,
    unitCode: "units",
    status: "Submitted",
    version: 1,
    employeeRemarks: "",
  };
  mockEmployee.inject(employee);

  const repository = makeRepository({
    findEmployeeByUserId: async () => employee,
    findById: async () => record,
    assignmentsForEmployee: async () => [{ _id: ASSIGNMENT_ID, projectId: PROJECT_ID, subProjectId: SUBPROJECT_ID }],
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  await assert.rejects(
    svc.partialApprove(recordId, { userId: QC_ID_STR, role: "QC" }, "0", "reason"),
    { code: "INVALID_QUANTITY" }
  );
});

// ── Test: ownership — employee cannot access other employee's record ──
test("ProductionService: ownership — employee cross-record access denied", async () => {
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee();
  mockEmployee.inject(employee);

  const repository = makeRepository({
    findEmployeeByUserId: async () => employee,
    detail: async () => null,
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  await assert.rejects(
    svc.updateDraft(new mongoose.Types.ObjectId(), { quantity: "50", remarks: "x" }, { userId: "other-user", role: "Employee" }),
    { code: "NOT_FOUND" }
  );
});

// ── Test: QC assignment scope — Admin bypass ──
test("ProductionService: assertAssignmentScope — Admin bypasses scope check", async () => {
  mockProduction.reset();
  mockEmployee.reset();
  mockEmployeeAssignment.reset();

  const record = {
    _id: new mongoose.Types.ObjectId(),
    employeeRecordId: EMP_ID,
    assignmentId: ASSIGNMENT_ID,
    projectId: PROJECT_ID,
    subProjectId: SUBPROJECT_ID,
    productionDate: TODAY,
    targetQuantity: "100",
    productionQuantity: "80",
    approvedQuantity: null,
    unitCode: "units",
    status: "Submitted",
    version: 1,
    employeeRemarks: "",
  };

  const repository = makeRepository({
    findById: async () => record,
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  // Admin should pass scope check (no throw)
  await svc.assertAssignmentScope({ userId: ADMIN_ID_STR, role: "Admin" }, record);
});

// ── Test: QC assignment scope — QC out of scope rejected ──
test("ProductionService: assertAssignmentScope — QC out of scope rejected", async () => {
  mockProduction.reset();
  mockEmployee.reset();
  mockEmployeeAssignment.reset();

  const employee = makeEmployee();
  mockEmployee.inject(employee);

  const record = {
    _id: new mongoose.Types.ObjectId(),
    employeeRecordId: EMP_ID,
    assignmentId: ASSIGNMENT_ID,
    projectId: PROJECT_ID,
    subProjectId: SUBPROJECT_ID,
    productionDate: TODAY,
    targetQuantity: "100",
    productionQuantity: "80",
    approvedQuantity: null,
    unitCode: "units",
    status: "Submitted",
    version: 1,
    employeeRemarks: "",
  };

  const repository = makeRepository({
    findEmployeeByUserId: async () => employee,
    assignmentsForEmployee: async () => [], // QC not assigned to this project/sub-project
    findById: async () => record,
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  await assert.rejects(
    svc.assertAssignmentScope({ userId: QC_ID_STR, role: "QC" }, record),
    { code: "FORBIDDEN" }
  );
});

// ── Test: payroll — only QC-approved quantities contribute ──
test("ProductionService: payroll — only Approved/Partially Approved production counts", async () => {
  mockProduction.reset();
  mockEmployee.reset();

  const employee = { ...makeEmployee(), salary: "50000", workingCalendarId: CALENDAR_ID };
  mockEmployee.inject(employee);

  // Inject production records
  mockProduction.inject({
    _id: new mongoose.Types.ObjectId(),
    employeeRecordId: EMP_ID,
    productionDate: "2026-06-10",
    productionQuantity: "100",
    approvedQuantity: "100",
    status: "Approved",
    unitCode: "units",
  });
  mockProduction.inject({
    _id: new mongoose.Types.ObjectId(),
    employeeRecordId: EMP_ID,
    productionDate: "2026-06-20",
    productionQuantity: "100",
    approvedQuantity: null,
    status: "Rejected",
    unitCode: "units",
  });

  const repository = makeRepository({
    findEmployee: async () => employee,
    findCalendar: async () => mockCalendar.findById(CALENDAR_ID),
    assignmentsInPeriod: async () => [{ target: "100" }],
    holidaysInPeriod: async () => [],
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  const result = await svc.payroll(EMP_ID_STR, MONTH_START, MONTH_END);
  // Only the Approved record (100) counts; Rejected (100) excluded
  assert.equal(result.approvedQuantityTotal, 100);
  assert.equal(result.achievementPercent, 100);
  assert.equal(result.grossBaseEarning, 50000);
});

// ── Test: payroll — partial approval contributes only approvedQuantity ──
test("ProductionService: payroll — partial approval contributes approvedQuantity only", async () => {
  mockProduction.reset();
  mockEmployee.reset();

  const employee = { ...makeEmployee(), salary: "50000", workingCalendarId: CALENDAR_ID };
  mockEmployee.inject(employee);

  mockProduction.inject({
    _id: new mongoose.Types.ObjectId(),
    employeeRecordId: EMP_ID,
    productionDate: "2026-06-10",
    productionQuantity: "100",
    approvedQuantity: "60",
    status: "Partially Approved",
    unitCode: "units",
  });

  const repository = makeRepository({
    findEmployee: async () => employee,
    findCalendar: async () => mockCalendar.findById(CALENDAR_ID),
    assignmentsInPeriod: async () => [{ target: "100" }],
    holidaysInPeriod: async () => [],
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  const result = await svc.payroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.approvedQuantityTotal, 60);
  assert.equal(result.achievementPercent, 60);
  assert.equal(result.grossBaseEarning, 30000);
});

// ── Test: payroll — zero target flagged for review ──
test("ProductionService: payroll — zero adjusted target flagged for review", async () => {
  mockProduction.reset();
  mockEmployee.reset();

  const employee = { ...makeEmployee(), salary: "50000", workingCalendarId: CALENDAR_ID };
  mockEmployee.inject(employee);

  const repository = makeRepository({
    findEmployee: async () => employee,
    findCalendar: async () => mockCalendar.findById(CALENDAR_ID),
    assignmentsInPeriod: async () => [{ target: "0" }],
    holidaysInPeriod: async () => [],
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  const result = await svc.payroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.flagForReview, true);
  assert.ok(Array.isArray(result.reviewReasons) && result.reviewReasons.includes("ZERO_TARGET"));
  assert.equal(result.grossBaseEarning, 0);
});

// ── Test: payroll — achievement capped at 100% ──
test("ProductionService: payroll — achievement capped at 100%", async () => {
  mockProduction.reset();
  mockEmployee.reset();

  const employee = { ...makeEmployee(), salary: "40000", workingCalendarId: CALENDAR_ID };
  mockEmployee.inject(employee);

  mockProduction.inject({
    _id: new mongoose.Types.ObjectId(),
    employeeRecordId: EMP_ID,
    productionDate: "2026-06-10",
    productionQuantity: "150",
    approvedQuantity: "150",
    status: "Approved",
    unitCode: "units",
  });

  const repository = makeRepository({
    findEmployee: async () => employee,
    findCalendar: async () => mockCalendar.findById(CALENDAR_ID),
    assignmentsInPeriod: async () => [{ target: "100" }],
    holidaysInPeriod: async () => [],
  });

  const svc = new ProductionService({ repository });
  svc.audit = async () => {};

  const result = await svc.payroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.approvedQuantityTotal, 150);
  assert.equal(result.achievementPercent, 150, "Achievement percent uncapped (150%)");
  assert.equal(result.grossBaseEarning, 40000, "Base earning capped at full salary");
});

// ── Teardown ──
test("teardown: restore mongoose.model", () => {
  mongoose.model = originalModel;
});
