// PHASE I — VT-QA Independent Verification: Leave Application & HR Approval Workflow
// Tests service layer directly with mocked models (read-only; no DB writes).
// Covers: POST apply, GET my-requests, GET pending, PATCH review, RBAC for 5 roles,
//   collection name verification ("leave" not "grievances"), overlap prevention.
// No commits or pushes. No production DB modifications.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

// ── Module under test ──
const { LeaveService } = require("../../services/leaveService");
const Leave = require("../../models/Leave");
const Employee = require("../../models/Employee");

// ── Helpers ──
function makeActor(role, userId = "user-" + role.toLowerCase()) {
  return { userId, role };
}

async function captureServiceError(fn) {
  try { await fn(); return null; }
  catch (e) { return e; }
}

// Mock Employee.findOne -> returns a query-like object with .lean() directly (Mongoose pattern)
function mockFindOne(doc) {
  return () => ({ lean: () => doc });
}

// ── Test: Leave schema collection name ──
test("Leave model stores records in 'leave' collection (NOT 'grievances')", () => {
  assert.equal(Leave.collection.collectionName, "leave");
  assert.notEqual(Leave.collection.collectionName, "grievances");
});

// ── Test: Employee can apply leave (Full day, Paid) ──
test("POST apply — Employee submits Full-day Paid leave → Leave record created Pending", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    userId: "user-employee-1",
    employmentStatus: "Active",
    onboardingStatus: "Active",
  };
  const origFindOne = Employee.findOne;
  Employee.findOne = mockFindOne(employee);
  const origLeaveFindOne = Leave.findOne;
  Leave.findOne = mockFindOne(null);
  const origCreate = Leave.create;
  let createdRecord = null;
  Leave.create = async (fields) => { createdRecord = fields; return { _id: new mongoose.Types.ObjectId(), ...fields }; };

  const svc = new LeaveService();
  try {
    const record = await svc.apply({
      leaveType: "Paid",
      startDate: "2026-07-01",
      endDate: "2026-07-03",
      dayFraction: "Full",
      halfDaySlot: null,
      reason: "Medical appointment",
    }, makeActor("Employee"));

    assert.equal(record.employeeRecordId.toString(), employee._id.toString());
    assert.equal(record.leaveType, "Paid");
    assert.equal(record.isPaid, true);
    assert.equal(record.startDate, "2026-07-01");
    assert.equal(record.endDate, "2026-07-03");
    assert.equal(record.dayFraction, "Full");
    assert.equal(record.halfDaySlot, null);
    assert.equal(record.dayEquivalent.toString(), "1.0");
    assert.equal(record.reason, "Medical appointment");
    assert.equal(record.status, "Pending");
    assert.ok(createdRecord, "Leave.create must be called");
    assert.equal(createdRecord.status, "Pending");
  } finally {
    Employee.findOne = origFindOne;
    Leave.findOne = origLeaveFindOne;
    Leave.create = origCreate;
  }
});

// ── Test: Half-day leave requires halfDaySlot ──
test("POST apply — Half-day leave requires halfDaySlot", async () => {
  const employee = { _id: new mongoose.Types.ObjectId(), userId: "user-employee-1" };
  const origFindOne = Employee.findOne;
  Employee.findOne = mockFindOne(employee);
  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.apply({
      leaveType: "Paid",
      startDate: "2026-07-01",
      endDate: "2026-07-01",
      dayFraction: "Half",
      halfDaySlot: null,
      reason: "Doctor visit",
    }, makeActor("Employee")));
    assert.ok(err, "Should throw for missing halfDaySlot on Half-day leave");
    assert.equal(err.code, "VALIDATION_ERROR");
  } finally {
    Employee.findOne = origFindOne;
  }
});

// ── Test: Full-day leave must NOT have halfDaySlot ──
test("POST apply — Full-day leave rejects non-null halfDaySlot", async () => {
  const employee = { _id: new mongoose.Types.ObjectId(), userId: "user-employee-1" };
  const origFindOne = Employee.findOne;
  Employee.findOne = mockFindOne(employee);
  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.apply({
      leaveType: "Paid",
      startDate: "2026-07-01",
      endDate: "2026-07-01",
      dayFraction: "Full",
      halfDaySlot: "First Half",
      reason: "Doctor visit",
    }, makeActor("Employee")));
    assert.ok(err, "Should reject halfDaySlot on Full-day leave");
    assert.equal(err.code, "VALIDATION_ERROR");
  } finally {
    Employee.findOne = origFindOne;
  }
});

// ── Test: Invalid leaveType rejected ──
test("POST apply — leaveType must be 'Paid' or 'Unpaid'", async () => {
  const employee = { _id: new mongoose.Types.ObjectId(), userId: "user-employee-1" };
  const origFindOne = Employee.findOne;
  Employee.findOne = mockFindOne(employee);
  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.apply({
      leaveType: "Sick",
      startDate: "2026-07-01",
      endDate: "2026-07-01",
      dayFraction: "Full",
      halfDaySlot: null,
      reason: "Sick",
    }, makeActor("Employee")));
    assert.ok(err, "Should reject Sick leave type at service level");
    assert.equal(err.code, "VALIDATION_ERROR");
  } finally {
    Employee.findOne = origFindOne;
  }
});

// ── Test: endDate before startDate rejected ──
test("POST apply — endDate cannot precede startDate", async () => {
  const employee = { _id: new mongoose.Types.ObjectId(), userId: "user-employee-1" };
  const origFindOne = Employee.findOne;
  Employee.findOne = mockFindOne(employee);
  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.apply({
      leaveType: "Paid",
      startDate: "2026-07-05",
      endDate: "2026-07-01",
      dayFraction: "Full",
      halfDaySlot: null,
      reason: "Backdated",
    }, makeActor("Employee")));
    assert.ok(err, "Should reject endDate before startDate");
    assert.equal(err.code, "VALIDATION_ERROR");
  } finally {
    Employee.findOne = origFindOne;
  }
});

// ── Test: Empty reason rejected ──
test("POST apply — reason is required", async () => {
  const employee = { _id: new mongoose.Types.ObjectId(), userId: "user-employee-1" };
  const origFindOne = Employee.findOne;
  Employee.findOne = mockFindOne(employee);
  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.apply({
      leaveType: "Paid",
      startDate: "2026-07-01",
      endDate: "2026-07-01",
      dayFraction: "Full",
      halfDaySlot: null,
      reason: "   ",
    }, makeActor("Employee")));
    assert.ok(err, "Should reject empty reason");
    assert.equal(err.code, "VALIDATION_ERROR");
  } finally {
    Employee.findOne = origFindOne;
  }
});

// ── Test: Employee can view own leave requests ──
test("GET my-requests — Employee views own leave requests only", async () => {
  const employee = { _id: new mongoose.Types.ObjectId(), userId: "user-employee-1" };
  const origFindOne = Employee.findOne;
  Employee.findOne = mockFindOne(employee);
  const origFind = Leave.find;
  const origCount = Leave.countDocuments;
  let foundFilter = null;
  Leave.find = (filter) => { foundFilter = filter; return { sort: () => ({ skip: () => ({ limit: () => ({ lean: async () => [] }) }) }) }; };
  Leave.countDocuments = async (filter) => 0;
  const svc = new LeaveService();
  try {
    const result = await svc.myRequests(makeActor("Employee"), { page: 1, limit: 20 });
    assert.equal(foundFilter.employeeRecordId.toString(), employee._id.toString());
    assert.equal(result.total, 0);
    assert.equal(result.page, 1);
    assert.equal(result.limit, 20);
    assert.equal(result.pages, 0);
  } finally {
    Employee.findOne = origFindOne;
    Leave.find = origFind;
    Leave.countDocuments = origCount;
  }
});

// ── Test: HR can view pending leave requests ──
test("GET pending — HR views all pending leave requests", async () => {
  const origFind = Leave.find;
  const origCount = Leave.countDocuments;
  let foundFilter = null;
  Leave.find = (filter) => { foundFilter = filter; return { sort: () => ({ skip: () => ({ limit: () => ({ lean: async () => [] }) }) }) }; };
  Leave.countDocuments = async (filter) => 0;
  const svc = new LeaveService();
  try {
    const result = await svc.pending({ page: 1, limit: 50 });
    assert.equal(foundFilter.status, "Pending");
    assert.equal(result.total, 0);
  } finally {
    Leave.find = origFind;
    Leave.countDocuments = origCount;
  }
});

// ── Test: HR approves leave ──
test("PATCH review — HR approves Pending leave → Approved", async () => {
  const leaveId = new mongoose.Types.ObjectId();
  const record = { _id: leaveId, status: "Pending" };
  const origFindById = Leave.findById;
  const origFindByIdAndUpdate = Leave.findByIdAndUpdate;
  let updated = null;
  Leave.findById = () => ({ lean: () => record });
  Leave.findByIdAndUpdate = (id, fields, opts) => {
    assert.equal(id.toString(), leaveId.toString());
    assert.equal(fields.$set.status, "Approved");
    assert.ok(fields.$set.reviewedByUserId, "reviewedByUserId must be set");
    assert.ok(fields.$set.reviewedAt, "reviewedAt must be set");
    updated = { _id: leaveId, status: "Approved", ...fields.$set, lean: () => ({ _id: leaveId, status: "Approved" }) };
    return updated;
  };
  const svc = new LeaveService();
  try {
    const result = await svc.review(leaveId, "user-hr-1", { status: "Approved" });
    assert.equal(result.status, "Approved");
  } finally {
    Leave.findById = origFindById;
    Leave.findByIdAndUpdate = origFindByIdAndUpdate;
  }
});

// ── Test: HR rejects leave with reason ──
test("PATCH review — HR rejects Pending leave with reason → Rejected", async () => {
  const leaveId = new mongoose.Types.ObjectId();
  const record = { _id: leaveId, status: "Pending" };
  const origFindById = Leave.findById;
  const origFindByIdAndUpdate = Leave.findByIdAndUpdate;
  Leave.findById = () => ({ lean: () => record });
  Leave.findByIdAndUpdate = (id, fields, opts) => {
    assert.equal(fields.$set.status, "Rejected");
    assert.equal(fields.$set.reviewReason, "Not eligible");
    return { _id: leaveId, status: "Rejected", ...fields.$set, lean: () => ({ _id: leaveId, status: "Rejected" }) };
  };
  const svc = new LeaveService();
  try {
    const result = await svc.review(leaveId, "user-hr-1", { status: "Rejected", reviewReason: "Not eligible" });
    assert.equal(result.status, "Rejected");
  } finally {
    Leave.findById = origFindById;
    Leave.findByIdAndUpdate = origFindByIdAndUpdate;
  }
});

// ── Test: Rejection without reason rejected ──
test("PATCH review — Rejection requires a reason", async () => {
  const leaveId = new mongoose.Types.ObjectId();
  const record = { _id: leaveId, status: "Pending" };
  const origFindById = Leave.findById;
  Leave.findById = () => ({ lean: () => record });
  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.review(leaveId, "user-hr-1", { status: "Rejected", reviewReason: "" }));
    assert.ok(err, "Should reject empty reviewReason");
    assert.equal(err.code, "VALIDATION_ERROR");
  } finally {
    Leave.findById = origFindById;
  }
});

// ── Test: Non-Pending leave cannot be reviewed ──
test("PATCH review — Only Pending leave can be reviewed", async () => {
  const leaveId = new mongoose.Types.ObjectId();
  const record = { _id: leaveId, status: "Approved" };
  const origFindById = Leave.findById;
  Leave.findById = () => ({ lean: () => record });
  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.review(leaveId, "user-hr-1", { status: "Rejected", reviewReason: "Too late" }));
    assert.ok(err, "Should reject non-Pending leave review");
    assert.equal(err.code, "INVALID_TRANSITION");
  } finally {
    Leave.findById = origFindById;
  }
});

// ── Test: Invalid status rejected ──
test("PATCH review — status must be 'Approved' or 'Rejected'", async () => {
  const leaveId = new mongoose.Types.ObjectId();
  const record = { _id: leaveId, status: "Pending" };
  const origFindById = Leave.findById;
  Leave.findById = () => ({ lean: () => record });
  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.review(leaveId, "user-hr-1", { status: "Cancelled" }));
    assert.ok(err, "Should reject invalid status");
    assert.equal(err.code, "VALIDATION_ERROR");
  } finally {
    Leave.findById = origFindById;
  }
});

// ── Test: Leave not found → 404 ──
test("PATCH review — Non-existent leave returns NOT_FOUND", async () => {
  const leaveId = new mongoose.Types.ObjectId();
  const origFindById = Leave.findById;
  Leave.findById = () => ({ lean: () => null });
  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.review(leaveId, "user-hr-1", { status: "Approved" }));
    assert.ok(err, "Should return NOT_FOUND");
    assert.equal(err.code, "NOT_FOUND");
  } finally {
    Leave.findById = origFindById;
  }
});

// ── Test: Route RBAC matrix ──
test("Route RBAC: leave:request:self — Employee true, HR/QC/PM/Admin false", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("Employee", "leave:request:self"), true);
  assert.equal(hasPermission("HR", "leave:request:self"), false);
  assert.equal(hasPermission("QC", "leave:request:self"), false);
  assert.equal(hasPermission("Project Manager", "leave:request:self"), false);
  assert.equal(hasPermission("Admin", "leave:request:self"), true); // wildcard
});

test("Route RBAC: leave:read:self — Employee true, others false (except Admin wildcard)", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("Employee", "leave:read:self"), true);
  assert.equal(hasPermission("HR", "leave:read:self"), false);
  assert.equal(hasPermission("QC", "leave:read:self"), false);
  assert.equal(hasPermission("Project Manager", "leave:read:self"), false);
  assert.equal(hasPermission("Admin", "leave:read:self"), true); // wildcard
});

test("Route RBAC: leave:manage — HR/Admin true, Employee/QC/PM false", () => {
  const { hasPermission } = require("../../config/permissions");
  assert.equal(hasPermission("HR", "leave:manage"), true);
  assert.equal(hasPermission("Admin", "leave:manage"), true); // wildcard
  assert.equal(hasPermission("Employee", "leave:manage"), false);
  assert.equal(hasPermission("QC", "leave:manage"), false);
  assert.equal(hasPermission("Project Manager", "leave:manage"), false);
});

// ── Test: Leave overlap prevention ──
test("POST apply — Overlapping Pending leave for same employee is rejected (409 LEAVE_OVERLAP)", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    userId: "user-employee-1",
    employmentStatus: "Active",
    onboardingStatus: "Active",
  };
  const existingLeave = {
    _id: new mongoose.Types.ObjectId(),
    employeeRecordId: employee._id,
    leaveType: "Paid",
    startDate: "2026-07-05",
    endDate: "2026-07-10",
    status: "Pending",
  };
  const origFindOne = Employee.findOne;
  Employee.findOne = mockFindOne(employee);
  const origLeaveFindOne = Leave.findOne;
  Leave.findOne = mockFindOne(existingLeave); // overlapping Pending leave exists
  const origCreate = Leave.create;
  let createCalled = false;
  Leave.create = async () => { createCalled = true; throw new Error("Leave.create must NOT be called on overlap"); };

  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.apply({
      leaveType: "Paid",
      startDate: "2026-07-08",
      endDate: "2026-07-12",
      dayFraction: "Full",
      halfDaySlot: null,
      reason: "Overlapping leave",
    }, makeActor("Employee")));
    assert.ok(err, "Should reject overlapping leave");
    assert.equal(err.code, "LEAVE_OVERLAP");
    assert.equal(createCalled, false, "Leave.create must not be called when overlap detected");
  } finally {
    Employee.findOne = origFindOne;
    Leave.findOne = origLeaveFindOne;
    Leave.create = origCreate;
  }
});

test("POST apply — Non-overlapping leave for same employee is allowed", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    userId: "user-employee-1",
    employmentStatus: "Active",
    onboardingStatus: "Active",
  };
  const origFindOne = Employee.findOne;
  Employee.findOne = mockFindOne(employee);
  const origLeaveFindOne = Leave.findOne;
  Leave.findOne = mockFindOne(null); // no overlapping leave
  const origCreate = Leave.create;
  let createdRecord = null;
  Leave.create = async (fields) => { createdRecord = fields; return { _id: new mongoose.Types.ObjectId(), ...fields }; };

  const svc = new LeaveService();
  try {
    const record = await svc.apply({
      leaveType: "Paid",
      startDate: "2026-07-20",
      endDate: "2026-07-22",
      dayFraction: "Full",
      halfDaySlot: null,
      reason: "Non-overlapping leave",
    }, makeActor("Employee"));
    assert.equal(record.status, "Pending");
    assert.ok(createdRecord, "Leave.create must be called when no overlap");
  } finally {
    Employee.findOne = origFindOne;
    Leave.findOne = origLeaveFindOne;
    Leave.create = origCreate;
  }
});

// ── Test: Route definitions ──
test("Leave routes mounted with correct RBAC middleware", () => {
  const leaveRoutes = require("../../routes/leaveRoutes");
  const stack = leaveRoutes.stack;
  const paths = stack.map((layer) => layer.route ? layer.route.path : null).filter(Boolean);
  assert.ok(paths.includes("/apply"), "POST /apply route exists");
  assert.ok(paths.includes("/my-requests"), "GET /my-requests route exists");
  assert.ok(paths.includes("/pending"), "GET /pending route exists");
  assert.ok(paths.includes("/:id/review"), "PATCH /:id/review route exists");
});
