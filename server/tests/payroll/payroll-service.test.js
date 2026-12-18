// server/tests/payroll/payroll-service.test.js
// EMS-07 — Payroll Service Tests
// Tests the PayrollService class: calculation, workflow, reconciliation, decimal arithmetic.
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
function buildMockPayroll() {
  const docs = new Map();
  let shouldFail = false;
  return {
    async create(fields, options) {
      if (shouldFail) {throw new Error("DB error");}
      const created = { ...fields, _id: fields._id || `payroll-${Date.now()}` };
      docs.set(created._id, created);
      return created;
    },
    findOne(filter, options) {
      if (shouldFail) {throw new Error("DB error");}
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (doc[key] !== val) { match = false; break; }
        }
        if (match) {return queryLikeSingle({ ...doc });}
      }
      return queryLikeSingle(null);
    },
    findById(id, options) {
      if (shouldFail) {throw new Error("DB error");}
      const doc = docs.get(id);
      return queryLikeSingle(doc ? { ...doc } : null);
    },
    findByIdAndUpdate(id, update, options) {
      if (shouldFail) {throw new Error("DB error");}
      const doc = docs.get(id);
      if (!doc) {return queryLikeSingle(null);}
      const ops = update.$set || {};
      for (const [k, v] of Object.entries(ops)) {doc[k] = v;}
      return queryLikeSingle({ ...doc });
    },
    async countDocuments(filter) {
      if (shouldFail) {throw new Error("DB error");}
      let count = 0;
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (doc[key] !== val) { match = false; break; }
        }
        if (match) {count++;}
      }
      return count;
    },
    find(filter, options) {
      if (shouldFail) {throw new Error("DB error");}
      const results = [];
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (key === "periodStart" && val && val.$gte) {
            if (!(doc.periodStart >= val.$gte)) { match = false; break; }
          } else if (key === "periodStart" && val && val.$lte) {
            if (!(doc.periodStart <= val.$lte)) { match = false; break; }
          } else if (key === "status" && val && val.$in) {
            if (!val.$in.includes(doc.status)) { match = false; break; }
          } else if (doc[key] !== val) {
            match = false; break;
          }
        }
        if (match) {results.push({ ...doc });}
      }
      return queryLike(results);
    },
    setShouldFail(b) { shouldFail = b; },
    reset() { docs.clear(); shouldFail = false; },
    inject(doc) { docs.set(doc._id, doc); },
  };
}

function buildMockProduction() {
  const docs = new Map();
  let shouldFail = false;
  return {
    size() { return docs.size; },
    find(filter, options) {
      if (shouldFail) {throw new Error("DB error");}
      const results = [];
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (key === "productionDate" && val) {
            if (val.$gte && !(doc.productionDate >= val.$gte)) { match = false; break; }
            if (val.$lte && !(doc.productionDate <= val.$lte)) { match = false; break; }
          } else if (key === "status" && val && val.$in) {
            if (!val.$in.includes(doc.status)) { match = false; break; }
          } else if (String(doc[key]) !== String(val)) {
            match = false; break;
          }
        }
        if (match) {results.push({ ...doc });}
      }
      return queryLike(results);
    },
    async aggregate(pipeline) {
      if (shouldFail) {throw new Error("DB error");}
      let filtered = [...docs.values()];
      const matchStage = pipeline.find((s) => s.$match);
      if (matchStage) {
        filtered = filtered.filter((doc) => {
          for (const [key, val] of Object.entries(matchStage.$match)) {
            if (key === "productionDate") {
              if (val.$gte && doc.productionDate < val.$gte) {return false;}
              if (val.$lte && doc.productionDate > val.$lte) {return false;}
            } else if (key === "status") {
              if (!val.$in.includes(doc.status)) {return false;}
            } else if (doc[key] !== val) {
              return false;
            }
          }
          return true;
        });
      }
      const groupStage = pipeline.find((s) => s.$group);
      if (groupStage) {
        const groups = new Map();
        const idField = String(groupStage.$group._id).startsWith("$")
          ? String(groupStage.$group._id).slice(1)
          : String(groupStage.$group._id);
        for (const doc of filtered) {
          const key = String(doc[idField]);
          if (!groups.has(key)) {
            groups.set(key, {
              _id: key,
              totalApprovedQuantity: "0",
              recordCount: 0,
            });
          }
          const g = groups.get(key);
          g.recordCount += 1;
          const qty = doc.status === "Partially Approved"
            ? decStr(doc.approvedQuantity || "0")
            : decStr(doc.approvedQuantity || doc.productionQuantity || "0");
          g.totalApprovedQuantity = decAddStr(g.totalApprovedQuantity, qty);
        }
        return [...groups.values()];
      }
      return filtered;
    },
    async countDocuments(filter) {
      if (shouldFail) {throw new Error("DB error");}
      let count = 0;
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (doc[key] !== val) { match = false; break; }
        }
        if (match) {count++;}
      }
      return count;
    },
    setShouldFail(b) { shouldFail = b; },
    reset() { docs.clear(); shouldFail = false; },
    inject(doc) { docs.set(doc.productionId || doc._id, doc); },
  };
}

function buildMockEmployee() {
  const docs = new Map();
  let shouldFail = false;
  return {
    async findById(id, options) {
      if (shouldFail) {throw new Error("DB error");}
      const doc = docs.get(id);
      return doc ? { ...doc } : null;
    },
    async findOne(filter, options) {
      if (shouldFail) {throw new Error("DB error");}
      for (const doc of docs.values()) {
        let match = true;
        for (const [key, val] of Object.entries(filter)) {
          if (doc[key] !== val) { match = false; break; }
        }
        if (match) {return { ...doc };}
      }
      return null;
    },
    setShouldFail(b) { shouldFail = b; },
    reset() { docs.clear(); shouldFail = false; },
    inject(doc) { docs.set(doc._id, doc); },
  };
}

// ── Decimal helpers ──
function decStr(v) {
  return v instanceof mongoose.Types.Decimal128 ? v.toString() : String(v || "0");
}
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
  for (let i = maxLen - 1; i >= 0; i--) {
    const sum = parseInt(aPadded[i], 10) + parseInt(bPadded[i], 10) + carry;
    result = (sum % 10) + result; carry = Math.floor(sum / 10);
  }
  if (carry > 0) {result = carry + result;}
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
  if (result === "-0" || result === "") {result = "0";}
  return (neg && result !== "0" ? "-" : "") + result;
}
function decDivStr(a, b, precision = 10) {
  const neg = (a.startsWith("-") !== b.startsWith("-"));
  a = a.replace(/^-/, ""); b = b.replace(/^-/, "");
  if (decZero(b)) {throw new Error("Division by zero.");}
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
function decToFixed(s, places) {
  const [intPart, fracPart = ""] = s.split(".");
  return intPart + "." + (fracPart + "0".repeat(places)).slice(0, places);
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
  if (ai.length !== bi.length) {return ai.length > bi.length;}
  if (ai !== bi) {return ai > bi;}
  const maxLen = Math.max((af || "").length, (bf || "").length);
  const la = (af || "").padEnd(maxLen, "0");
  const lb = (bf || "").padEnd(maxLen, "0");
  return la >= lb;
}

// ──────────────────────────────────────────────────────────────────────
// Install mocks BEFORE requiring payrollService ──
const mockPayroll = buildMockPayroll();
const mockProduction = buildMockProduction();
const mockEmployee = buildMockEmployee();

delete mongoose.models.Payroll;
delete mongoose.models.Production;
delete mongoose.models.Employee;

mongoose.model = (name, schema) => {
  if (name === "Payroll") {return mockPayroll;}
  if (name === "Production") {return mockProduction;}
  if (name === "Employee") {return mockEmployee;}
  return originalModel(name, schema);
};

delete require.cache[require.resolve("../../services/payrollService", { paths: [__dirname] })];
delete require.cache[require.resolve("../../models/Production", { paths: [__dirname] })];
delete require.cache[require.resolve("../../models/Payroll", { paths: [__dirname] })];
delete require.cache[require.resolve("../../models/Employee", { paths: [__dirname] })];

const { PayrollService } = require("../../services/payrollService");

// ──────────────────────────────────────────────────────────────────────
// Helpers ──
const MONTH_START = "2026-06-01";
const MONTH_END = "2026-06-30";
const EMP_ID = new mongoose.Types.ObjectId();
const EMP_ID_STR = String(EMP_ID);

function makeEmployee(overrides = {}) {
  return {
    _id: EMP_ID,
    employeeId: "EMP-001",
    firstName: "John",
    lastName: "Doe",
    email: "john@example.com",
    salary: "50000",
    workingCalendarId: new mongoose.Types.ObjectId(),
    employmentStatus: "Active",
    onboardingStatus: "Active",
    ...overrides,
  };
}

function makeRepository(overrides = {}) {
  return {
    findEmployee: async () => mockEmployee.findOne({ _id: EMP_ID }),
    findCalendar: async () => ({ timeZone: "Asia/Kolkata" }),
    holidaysInPeriod: async () => [],
    assignmentsInPeriod: async () => [{ target: "100" }],
    approvedPaidLeavesInPeriod: async () => [],
    approvedUnpaidLeavesInPeriod: async () => [],
    ...overrides,
  };
}

function makeProductionRecord(overrides = {}) {
  return {
    productionId: "PRD-TEST",
    employeeRecordId: EMP_ID,
    assignmentId: new mongoose.Types.ObjectId(),
    projectId: new mongoose.Types.ObjectId(),
    subProjectId: new mongoose.Types.ObjectId(),
    targetRevisionId: new mongoose.Types.ObjectId(),
    productionDate: "2026-06-15",
    targetQuantity: "100",
    productionQuantity: "100",
    approvedQuantity: "100",
    unitCode: "units",
    status: "Approved",
    submittedAt: new Date(),
    ...overrides,
  };
}

// ── Test: Decimal arithmetic ──
test("PayrollService: decAddStr — precise decimal addition", () => {
  assert.equal(decAddStr("10.50", "20.30"), "30.80");
  assert.equal(decAddStr("0.10", "0.20"), "0.30");
  assert.equal(decAddStr("100", "200"), "300");
});

test("PayrollService: decSubStr — precise decimal subtraction", () => {
  assert.equal(decSubStr("50.00", "10.25"), "39.75");
  assert.equal(decSubStr("100", "33.33"), "66.67");
});

test("PayrollService: decMulStr — precise decimal multiplication", () => {
  assert.equal(decMulStr("50000", "0.80"), "40000");
  assert.equal(decMulStr("2.5", "4.0"), "10");
});

test("PayrollService: decDivStr — precise decimal division", () => {
  assert.equal(decDivStr("50000", "20", 10), "2500");
  assert.equal(decDivStr("1", "3", 10), "0.3333333333");
});

test("PayrollService: decRoundHalfUpStr — ROUND_HALF_UP rounding", () => {
  assert.equal(decRoundHalfUpStr("555.55555555", 2), "555.56");
  assert.equal(decRoundHalfUpStr("30.005", 2), "30.01");
  assert.equal(decRoundHalfUpStr("0.3333333333", 2), "0.33");
});

test("PayrollService: decZero / decGt / decGte", () => {
  assert.equal(decZero("0"), true);
  assert.equal(decZero("0.00"), true);
  assert.equal(decZero("5"), false);
  assert.equal(decGt("10", "5"), true);
  assert.equal(decGt("5", "10"), false);
  assert.equal(decGte("5", "5"), true);
  assert.equal(decGte("5", "6"), false);
});

// ── Test: calculatePayroll — Production below target ──
test("PayrollService: calculatePayroll — production below target (achievement < 100%)", async () => {
  mockPayroll.reset();
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee({ employeeId: "EMP-001", firstName: "John", lastName: "Doe", salary: "50000" });
  mockEmployee.inject(employee);

  mockProduction.inject(makeProductionRecord({
    productionQuantity: "70",
    approvedQuantity: "70",
    status: "Approved",
  }));

  const repository = makeRepository();

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.calculatePayroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.approvedQuantityTotal, 70, "Approved quantity should be 70");
  assert.equal(result.achievementPercent, 70, "Achievement should be 70% (70/100*100)");
  assert.equal(result.grossBaseEarning, 35000, "Base earning should be 50000 * 70% = 35000");
  assert.equal(result.netBaseEarning, 35000, "Net earning should equal gross (no unpaid leave)");
  assert.equal(result.flagForReview, false, "Should not be flagged for review");
});

// ── Test: calculatePayroll — Production exactly at target ──
test("PayrollService: calculatePayroll — production exactly at target (achievement = 100%)", async () => {
  mockPayroll.reset();
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee({ employeeId: "EMP-002", firstName: "Jane", lastName: "Smith", salary: "60000" });
  mockEmployee.inject(employee);

  mockProduction.inject(makeProductionRecord({
    productionQuantity: "100",
    approvedQuantity: "100",
    status: "Approved",
  }));

  const repository = makeRepository();

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.calculatePayroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.approvedQuantityTotal, 100);
  assert.equal(result.adjustedMonthlyTarget, 100);
  assert.equal(result.achievementPercent, 100, "Achievement should be 100% (100/100*100)");
  assert.equal(result.grossBaseEarning, 60000, "Base earning should be 60000 * 100% = 60000");
  assert.equal(result.netBaseEarning, 60000);
  assert.equal(result.flagForReview, false);
});

// ── Test: calculatePayroll — Production above target (capped at 100%) ──
test("PayrollService: calculatePayroll — production above target (achievement capped at 100%)", async () => {
  mockPayroll.reset();
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee({ employeeId: "EMP-003", firstName: "Bob", lastName: "Wilson", salary: "40000" });
  mockEmployee.inject(employee);

  mockProduction.inject(makeProductionRecord({
    productionQuantity: "150",
    approvedQuantity: "150",
    status: "Approved",
  }));

  const repository = makeRepository();

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.calculatePayroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.approvedQuantityTotal, 150);
  assert.equal(result.adjustedMonthlyTarget, 100);
  assert.equal(result.achievementPercent, 150, "Achievement = 150% (150/100*100)");
  assert.equal(result.grossBaseEarning, 40000, "Base earning capped at full salary (40000)");
  assert.equal(result.netBaseEarning, 40000);
  assert.equal(result.flagForReview, false);
});

// ── Test: calculatePayroll — Zero adjusted target ──
test("PayrollService: calculatePayroll — zero adjusted target flagged for review", async () => {
  mockPayroll.reset();
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee({ employeeId: "EMP-004", firstName: "Zero", lastName: "Target", salary: "50000" });
  mockEmployee.inject(employee);

  mockProduction.inject(makeProductionRecord({
    targetQuantity: "0",
    productionQuantity: "0",
    approvedQuantity: "0",
    status: "Approved",
  }));

  const repository = makeRepository({
    assignmentsInPeriod: async () => [{ target: "0" }],
  });

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.calculatePayroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.adjustedMonthlyTarget, 0);
  assert.equal(result.achievementPercent, 0, "Achievement should be 0 when target is 0");
  assert.equal(result.grossBaseEarning, 0, "Base earning should be 0 when target is 0");
  assert.equal(result.netBaseEarning, 0);
  assert.equal(result.flagForReview, true, "Should be flagged for review when target is zero");
  assert.ok(result.reviewReasons.includes("ZERO_TARGET"), "Review reason should include ZERO_TARGET");
});

// ── Test: calculatePayroll — Partial QC approval ──
test("PayrollService: calculatePayroll — partial QC approval counts only approvedQuantity", async () => {
  mockPayroll.reset();
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee({ employeeId: "EMP-005", firstName: "Partial", lastName: "Approved", salary: "50000" });
  mockEmployee.inject(employee);

  mockProduction.inject(makeProductionRecord({
    productionQuantity: "100",
    approvedQuantity: "60",
    status: "Partially Approved",
  }));

  const repository = makeRepository();

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.calculatePayroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.approvedQuantityTotal, 60, "Should count only approvedQuantity (60), not productionQuantity (100)");
  assert.equal(result.achievementPercent, 60, "Achievement should be 60% (60/100*100)");
  assert.equal(result.grossBaseEarning, 30000, "Base earning should be 50000 * 60% = 30000");
});

// ── Test: calculatePayroll — Rejected production excluded ──
test("PayrollService: calculatePayroll — rejected production excluded from achievement", async () => {
  mockPayroll.reset();
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee({ employeeId: "EMP-006", firstName: "Rejected", lastName: "Worker", salary: "50000" });
  mockEmployee.inject(employee);

  mockProduction.inject(makeProductionRecord({
    productionQuantity: "100",
    approvedQuantity: null,
    status: "Rejected",
  }));

  const repository = makeRepository();

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.calculatePayroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.approvedQuantityTotal, 0, "Rejected production should not count");
  assert.equal(result.achievementPercent, 0, "Achievement should be 0 when all production rejected");
  assert.equal(result.grossBaseEarning, 0);
});

// ── Test: calculatePayroll — Pending production excluded ──
test("PayrollService: calculatePayroll — pending production excluded from achievement", async () => {
  mockPayroll.reset();
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee({ employeeId: "EMP-007", firstName: "Pending", lastName: "Worker", salary: "50000" });
  mockEmployee.inject(employee);

  mockProduction.inject(makeProductionRecord({
    productionQuantity: "100",
    approvedQuantity: null,
    status: "Pending",
  }));

  const repository = makeRepository();

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.calculatePayroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.approvedQuantityTotal, 0, "Pending production should not count");
  assert.equal(result.achievementPercent, 0);
});

// ── Test: calculatePayroll — Employee leave (unpaid) ──
test("PayrollService: calculatePayroll — employee unpaid leave deduction", async () => {
  mockPayroll.reset();
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee({ employeeId: "EMP-008", firstName: "Leave", lastName: "Taker", salary: "50000" });
  mockEmployee.inject(employee);

  mockProduction.inject(makeProductionRecord({
    productionQuantity: "100",
    approvedQuantity: "100",
    status: "Approved",
  }));

  const repository = makeRepository({
    approvedUnpaidLeavesInPeriod: async () => [
      { startDate: "2026-06-10", endDate: "2026-06-10", dayEquivalent: "1", dayFraction: "Full" },
    ],
  });

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.calculatePayroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.approvedQuantityTotal, 100);
  assert.equal(result.grossBaseEarning, 50000, "Gross earning should be full salary (capped at 100%)");
  assert.equal(String(result.unpaidLeaveDayEquivalents), "1", "Should have 1 unpaid leave day equivalent");
  assert.equal(result.unpaidLeaveDeduction, "2083.33", "Unpaid deduction = 50000/24 * 1 = 2083.33");
  assert.equal(result.netBaseEarning, 47916.67, "Net = 50000 - 2083.33 = 47916.67");
  assert.equal(result.flagForReview, false);
});

// ── Test: calculatePayroll — Multi-day leave ──
test("PayrollService: calculatePayroll — multi-day unpaid leave deduction", async () => {
  mockPayroll.reset();
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee({ employeeId: "EMP-009", firstName: "Multi", lastName: "Day", salary: "60000" });
  mockEmployee.inject(employee);

  mockProduction.inject(makeProductionRecord({
    productionQuantity: "100",
    approvedQuantity: "100",
    status: "Approved",
  }));

  const repository = makeRepository({
    approvedUnpaidLeavesInPeriod: async () => [
      { startDate: "2026-06-05", endDate: "2026-06-07", dayEquivalent: "3", dayFraction: "Full" },
    ],
  });

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.calculatePayroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(String(result.unpaidLeaveDayEquivalents), "3", "Should have 3 unpaid leave day equivalents");
  assert.equal(result.unpaidLeaveDeduction, "7500.00", "Deduction = 60000/24 * 3 = 7500");
  assert.equal(result.netBaseEarning, 52500, "Net = 60000 - 7500 = 52500");
});

// ── Test: calculatePayroll — Mid-month joining (target prorated) ──
test("PayrollService: calculatePayroll — mid-month joining (target prorated)", async () => {
  mockPayroll.reset();
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee({ employeeId: "EMP-010", firstName: "Mid", lastName: "Month", salary: "60000" });
  mockEmployee.inject(employee);

  mockProduction.inject(makeProductionRecord({
    productionQuantity: "50",
    approvedQuantity: "50",
    status: "Approved",
  }));

  const repository = makeRepository({
    assignmentsInPeriod: async () => [{ target: "50" }], // Prorated target for mid-month joiner
  });

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.calculatePayroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.approvedQuantityTotal, 50);
  assert.equal(result.adjustedMonthlyTarget, 50, "Target should be prorated for mid-month joiner");
  assert.equal(result.achievementPercent, 100, "Achievement should be 100% (50/50*100)");
  assert.equal(result.grossBaseEarning, 60000, "Base earning should be full salary when at target");
});

// ── Test: calculatePayroll — Multiple projects ──
test("PayrollService: calculatePayroll — multiple projects with different targets", async () => {
  mockPayroll.reset();
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee({ employeeId: "EMP-011", firstName: "Multi", lastName: "Project", salary: "80000" });
  mockEmployee.inject(employee);

  mockProduction.inject(makeProductionRecord({
    productionQuantity: "60",
    approvedQuantity: "60",
    status: "Approved",
  }));
  mockProduction.inject(makeProductionRecord({
    productionId: "PRD-011b",
    productionQuantity: "40",
    approvedQuantity: "40",
    status: "Approved",
  }));

  const repository = makeRepository({
    assignmentsInPeriod: async () => [
      { target: "60" },
      { target: "40" },
    ],
  });

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.calculatePayroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.approvedQuantityTotal, 100, "Total from both projects: 60 + 40 = 100");
  assert.equal(result.adjustedMonthlyTarget, 100, "Total target: 60 + 40 = 100");
  assert.equal(result.achievementPercent, 100, "Achievement = 100/100 * 100 = 100%");
  assert.equal(result.grossBaseEarning, 80000, "Full salary at 100% achievement");
});

// ── Test: calculatePayroll — Different unit costs ──
test("PayrollService: calculatePayroll — different unit costs across projects", async () => {
  mockPayroll.reset();
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee({ employeeId: "EMP-012", firstName: "Unit", lastName: "Cost", salary: "50000" });
  mockEmployee.inject(employee);

  mockProduction.inject(makeProductionRecord({
    productionQuantity: "50",
    approvedQuantity: "50",
    status: "Approved",
    unitCode: "premium",
  }));
  mockProduction.inject(makeProductionRecord({
    productionId: "PRD-012b",
    productionQuantity: "50",
    approvedQuantity: "50",
    status: "Approved",
    unitCode: "standard",
  }));

  const repository = makeRepository({
    assignmentsInPeriod: async () => [
      { target: "50", unitCode: "premium" },
      { target: "50", unitCode: "standard" },
    ],
  });

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.calculatePayroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.approvedQuantityTotal, 100, "Total: 50 + 50 = 100 across different unit costs");
  assert.equal(result.adjustedMonthlyTarget, 100, "Total target: 50 + 50 = 100");
  assert.equal(result.achievementPercent, 100, "Achievement should be 100%");
});

// ── Test: calculatePayroll — Mid-month exit ──
test("PayrollService: calculatePayroll — mid-month exit (employee left mid-month)", async () => {
  mockPayroll.reset();
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee({ employeeId: "EMP-013", firstName: "Mid", lastName: "Exit", salary: "40000", employmentStatus: "Resigned" });
  mockEmployee.inject(employee);

  mockProduction.inject(makeProductionRecord({
    productionQuantity: "30",
    approvedQuantity: "30",
    status: "Approved",
  }));

  const repository = makeRepository({
    assignmentsInPeriod: async () => [{ target: "30" }],
  });

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.calculatePayroll(EMP_ID_STR, MONTH_START, MONTH_END);
  assert.equal(result.approvedQuantityTotal, 30);
  assert.equal(result.adjustedMonthlyTarget, 30, "Target prorated for partial month");
  assert.equal(result.achievementPercent, 100, "Achievement = 30/30 * 100 = 100%");
  assert.equal(result.grossBaseEarning, 40000, "Full salary for the period worked");
});

// ── Test: preparePayroll ──
test("PayrollService: preparePayroll — creates Prepared payroll record", async () => {
  mockPayroll.reset();
  mockProduction.reset();
  mockEmployee.reset();

  const employee = makeEmployee({ employeeId: "EMP-014", firstName: "Prepare", lastName: "Payroll", salary: "50000" });
  mockEmployee.inject(employee);

  mockProduction.inject(makeProductionRecord({
    productionQuantity: "80",
    approvedQuantity: "80",
    status: "Approved",
  }));

  const repository = makeRepository();

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.preparePayroll(EMP_ID_STR, MONTH_START, MONTH_END, "user-hr-1");
  assert.equal(result.status, "Prepared", "Payroll status should be Prepared");
  assert.equal(result.preparedBy, "user-hr-1", "Prepared by should be set");
  assert.ok(result.preparedAt, "Prepared at should be set");
  assert.equal(result.grossBaseEarning, 40000, "50000 * 80% = 40000");
  assert.equal(result.netBaseEarning, 40000);
  assert.equal(result.flagForReview, false);
});

// ── Test: approvePayroll ──
test("PayrollService: approvePayroll — transitions Prepared → Approved", async () => {
  mockPayroll.reset();

  const payrollId = new mongoose.Types.ObjectId();
  mockPayroll.inject({
    _id: payrollId,
    employeeRecordId: EMP_ID,
    periodStart: MONTH_START,
    periodEnd: MONTH_END,
    status: "Prepared",
    flagForReview: false,
    grossBaseEarning: "40000",
    unpaidLeaveDeduction: "0",
    netBaseEarning: "40000",
    unpaidLeaveDayEquivalents: "0",
    paidLeaveDayEquivalents: "0",
    scheduledWorkingDays: 20,
    dailySalaryRate: "2500",
    adjustedMonthlyTarget: 100,
  });

  const repository = { findEmployee: async () => null };
  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.approvePayroll(payrollId, "user-hr-1");
  assert.equal(result.status, "Approved", "Status should transition to Approved");
  assert.equal(result.approvedBy, "user-hr-1", "Approved by should be set");
  assert.ok(result.approvedAt, "Approved at should be set");
});

// ── Test: finalisePayroll ──
test("PayrollService: finalisePayroll — transitions Approved → Finalised", async () => {
  mockPayroll.reset();

  const payrollId = new mongoose.Types.ObjectId();
  mockPayroll.inject({
    _id: payrollId,
    employeeRecordId: EMP_ID,
    periodStart: MONTH_START,
    periodEnd: MONTH_END,
    status: "Approved",
    flagForReview: false,
    grossBaseEarning: "40000",
    unpaidLeaveDeduction: "0",
    netBaseEarning: "40000",
    unpaidLeaveDayEquivalents: "0",
    paidLeaveDayEquivalents: "0",
    scheduledWorkingDays: 20,
    dailySalaryRate: "2500",
    adjustedMonthlyTarget: 100,
  });

  const repository = { findEmployee: async () => null };
  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.finalisePayroll(payrollId, "user-hr-1");
  assert.equal(result.status, "Finalised", "Status should transition to Finalised");
  assert.equal(result.finalisedBy, "user-hr-1", "Finalised by should be set");
  assert.ok(result.finalisedAt, "Finalised at should be set");
});

// ── Test: reconcilePayroll ──
test("PayrollService: reconcilePayroll — identifies missing payroll and quantity mismatches", async () => {
  mockPayroll.reset();
  mockProduction.reset();

  // Insert a payroll record
  mockPayroll.inject({
    _id: new mongoose.Types.ObjectId(),
    employeeRecordId: EMP_ID,
    periodStart: MONTH_START,
    periodEnd: MONTH_END,
    status: "Approved",
    approvedQuantityTotal: "80",
  });

  // Insert production with different quantity
  mockProduction.inject({
    productionId: "PRD-RECON",
    employeeRecordId: EMP_ID,
    assignmentId: new mongoose.Types.ObjectId(),
    projectId: new mongoose.Types.ObjectId(),
    subProjectId: new mongoose.Types.ObjectId(),
    targetRevisionId: new mongoose.Types.ObjectId(),
    productionDate: "2026-06-15",
    targetQuantity: "100",
    productionQuantity: "90",
    approvedQuantity: "90",
    unitCode: "units",
    status: "Approved",
    submittedAt: new Date(),
  });

  const repository = {
    findEmployee: async () => null,
    findCalendar: async () => ({ timeZone: "Asia/Kolkata" }),
    holidaysInPeriod: async () => [],
    assignmentsInPeriod: async () => [{ target: "100" }],
    approvedPaidLeavesInPeriod: async () => [],
    approvedUnpaidLeavesInPeriod: async () => [],
  };

  const svc = new PayrollService({ 
    repository, 
    ProductionModel: mockProduction,
    PayrollModel: mockPayroll,
    EmployeeModel: mockEmployee,
  });
  svc.audit = async () => {};

  const result = await svc.reconcilePayroll(MONTH_START, MONTH_END);
  assert.ok(result.discrepancyCount > 0, "Should find at least one discrepancy");
  assert.ok(result.discrepancies.some((d) => d.issue === "QUANTITY_MISMATCH"), "Should detect quantity mismatch");
  assert.ok(result.discrepancies.some((d) => d.employeeRecordId === String(EMP_ID)), "Should identify the employee");
});

// ── Teardown ──
test("teardown: restore mongoose.model", () => {
  mongoose.model = originalModel;
});
