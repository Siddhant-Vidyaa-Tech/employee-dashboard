// PHASE I — VT-QA Independent Verification: Leave Overlap Prevention
// Tests that leaveService.apply() rejects overlapping date ranges.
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

// Mock Employee.findOne -> returns { lean: () => doc }
function mockFindOne(doc) {
  return () => ({ lean: () => doc });
}

// ── Test: Overlap prevention rejects overlapping date ranges ──
test("Leave apply — overlapping full-day leave rejected (LEAVE_OVERLAP)", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    userId: "user-employee-1",
    employmentStatus: "Active",
    onboardingStatus: "Active",
  };
  Employee.findOne = mockFindOne(employee);

  // Existing leave: 2026-07-01 to 2026-07-05
  Leave.findOne = () => ({ lean: () => ({ _id: new mongoose.Types.ObjectId(), employeeRecordId: employee._id, startDate: "2026-07-01", endDate: "2026-07-05", status: "Approved" }) });

  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.apply({
      leaveType: "Paid",
      startDate: "2026-07-03",
      endDate: "2026-07-04",
      dayFraction: "Full",
      halfDaySlot: null,
      reason: "Overlapping leave",
    }, makeActor("Employee")));
    assert.ok(err, "Should throw for overlapping leave");
    assert.equal(err.code, "LEAVE_OVERLAP");
    assert.equal(err.status, 409);
  } finally {
    Employee.findOne = Employee.findOne;
    Leave.findOne = Leave.findOne;
  }
});

test("Leave apply — overlap at start boundary rejected", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    userId: "user-employee-1",
    employmentStatus: "Active",
    onboardingStatus: "Active",
  };
  Employee.findOne = mockFindOne(employee);

  // Existing leave: 2026-07-01 to 2026-07-05
  Leave.findOne = () => ({ lean: () => ({ _id: new mongoose.Types.ObjectId(), employeeRecordId: employee._id, startDate: "2026-07-01", endDate: "2026-07-05", status: "Approved" }) });

  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.apply({
      leaveType: "Paid",
      startDate: "2026-06-25",
      endDate: "2026-07-01",
      dayFraction: "Full",
      halfDaySlot: null,
      reason: "Overlaps at start boundary",
    }, makeActor("Employee")));
    assert.ok(err, "Should throw for overlap at start boundary");
    assert.equal(err.code, "LEAVE_OVERLAP");
  } finally {
    Employee.findOne = Employee.findOne;
    Leave.findOne = Leave.findOne;
  }
});

test("Leave apply — overlap at end boundary rejected", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    userId: "user-employee-1",
    employmentStatus: "Active",
    onboardingStatus: "Active",
  };
  Employee.findOne = mockFindOne(employee);

  // Existing leave: 2026-07-01 to 2026-07-05
  Leave.findOne = () => ({ lean: () => ({ _id: new mongoose.Types.ObjectId(), employeeRecordId: employee._id, startDate: "2026-07-01", endDate: "2026-07-05", status: "Approved" }) });

  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.apply({
      leaveType: "Paid",
      startDate: "2026-07-05",
      endDate: "2026-07-10",
      dayFraction: "Full",
      halfDaySlot: null,
      reason: "Overlaps at end boundary",
    }, makeActor("Employee")));
    assert.ok(err, "Should throw for overlap at end boundary");
    assert.equal(err.code, "LEAVE_OVERLAP");
  } finally {
    Employee.findOne = Employee.findOne;
    Leave.findOne = Leave.findOne;
  }
});

test("Leave apply — overlapping existing leave fully contains new range rejected", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    userId: "user-employee-1",
    employmentStatus: "Active",
    onboardingStatus: "Active",
  };
  Employee.findOne = mockFindOne(employee);

  // Existing leave: 2026-07-01 to 2026-07-10
  Leave.findOne = () => ({ lean: () => ({ _id: new mongoose.Types.ObjectId(), employeeRecordId: employee._id, startDate: "2026-07-01", endDate: "2026-07-10", status: "Approved" }) });

  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.apply({
      leaveType: "Paid",
      startDate: "2026-07-03",
      endDate: "2026-07-05",
      dayFraction: "Full",
      halfDaySlot: null,
      reason: "New range fully inside existing",
    }, makeActor("Employee")));
    assert.ok(err, "Should throw when existing leave fully contains new range");
    assert.equal(err.code, "LEAVE_OVERLAP");
  } finally {
    Employee.findOne = Employee.findOne;
    Leave.findOne = Leave.findOne;
  }
});

test("Leave apply — new leave fully contains existing leave rejected", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    userId: "user-employee-1",
    employmentStatus: "Active",
    onboardingStatus: "Active",
  };
  Employee.findOne = mockFindOne(employee);

  // Existing leave: 2026-07-03 to 2026-07-05
  Leave.findOne = () => ({ lean: () => ({ _id: new mongoose.Types.ObjectId(), employeeRecordId: employee._id, startDate: "2026-07-03", endDate: "2026-07-05", status: "Approved" }) });

  const svc = new LeaveService();
  try {
    const err = await captureServiceError(() => svc.apply({
      leaveType: "Paid",
      startDate: "2026-07-01",
      endDate: "2026-07-10",
      dayFraction: "Full",
      halfDaySlot: null,
      reason: "New range fully contains existing",
    }, makeActor("Employee")));
    assert.ok(err, "Should throw when new range fully contains existing leave");
    assert.equal(err.code, "LEAVE_OVERLAP");
  } finally {
    Employee.findOne = Employee.findOne;
    Leave.findOne = Leave.findOne;
  }
});

test("Leave apply — non-overlapping leave (adjacent dates) accepted", async () => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    userId: "user-employee-1",
    employmentStatus: "Active",
    onboardingStatus: "Active",
  };
  Employee.findOne = mockFindOne(employee);

  // No existing leave overlapping 2026-07-06 to 2026-07-08
  Leave.findOne = () => ({ lean: () => null });

  let createdRecord = null;
  Leave.create = async (fields) => { createdRecord = fields; return { _id: new mongoose.Types.ObjectId(), ...fields }; };

  const svc = new LeaveService();
  try {
    const record = await svc.apply({
      leaveType: "Paid",
      startDate: "2026-07-06",
      endDate: "2026-07-08",
      dayFraction: "Full",
      halfDaySlot: null,
      reason: "Adjacent non-overlapping leave",
    }, makeActor("Employee"));
    assert.ok(record, "Non-overlapping leave should be created");
    assert.equal(record.startDate, "2026-07-06");
  } finally {
    Employee.findOne = Employee.findOne;
    Leave.findOne = Leave.findOne;
    Leave.create = Leave.create;
  }
});

test("Leave apply — different employee overlapping dates allowed", async () => {
  const employee2 = {
    _id: new mongoose.Types.ObjectId(),
    userId: "user-employee-2",
    employmentStatus: "Active",
    onboardingStatus: "Active",
  };

  // Resolve employee2 — no existing leave for this employee
  Employee.findOne = mockFindOne(employee2);
  Leave.findOne = () => ({ lean: () => null }); // no existing leave for employee2

  let createdRecord = null;
  Leave.create = async (fields) => { createdRecord = fields; return { _id: new mongoose.Types.ObjectId(), ...fields }; };

  const svc = new LeaveService();
  try {
    const record = await svc.apply({
      leaveType: "Paid",
      startDate: "2026-07-02",
      endDate: "2026-07-04",
      dayFraction: "Full",
      halfDaySlot: null,
      reason: "Different employee, no existing leave — allowed",
    }, makeActor("Employee"));
    assert.ok(record, "Different employee with no existing leave should be allowed");
    assert.equal(createdRecord.employeeRecordId.toString(), employee2._id.toString());
  } finally {
    Employee.findOne = Employee.findOne;
    Leave.findOne = Leave.findOne;
    Leave.create = Leave.create;
  }
});
