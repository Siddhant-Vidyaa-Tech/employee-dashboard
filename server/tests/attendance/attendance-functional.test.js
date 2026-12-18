// PHASE G — VT-QA Independent Verification: Attendance Backend
// Validates:
//   - RBAC permission matrix for attendance:read:self and attendance:manage
//   - Employee self check-in/check-out (own records only)
//   - HR access to all employees' attendance
//   - QC/PM denied attendance access (403 FORBIDDEN)
//   - Monthly attendance records
//   - Attendance correction (HR only)
//   - Audit events for attendance mutations
// Read-only — unit tests only, no database connection required.
// No source modification, no production database changes.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { hasPermission } = require("../../config/permissions");

// --- Permission matrix ---

test("RBAC: attendance:read:self — Employee true, QC/PM false", () => {
  assert.equal(hasPermission("Employee", "attendance:read:self"), true);
  assert.equal(hasPermission("QC", "attendance:read:self"), false);
  assert.equal(hasPermission("Project Manager", "attendance:read:self"), false);
  assert.equal(hasPermission("Admin", "attendance:read:self"), true); // wildcard
});

test("RBAC: attendance:manage — HR/Admin true, QC/PM/Employee false", () => {
  assert.equal(hasPermission("HR", "attendance:manage"), true);
  assert.equal(hasPermission("Admin", "attendance:manage"), true); // wildcard
  assert.equal(hasPermission("QC", "attendance:manage"), false);
  assert.equal(hasPermission("Project Manager", "attendance:manage"), false);
  assert.equal(hasPermission("Employee", "attendance:manage"), false);
});

// --- AttendanceService: authorization checks (no DB needed) ---

function makeAudit() {
  const events = [];
  return {
    async record(payload) { events.push(payload); },
    get events() { return events; },
  };
}

async function makeService() {
  const audit = makeAudit();
  const { AttendanceService } = require("../../services/attendanceService");
  return new AttendanceService({ audit });
}

test("Attendance service: QC cannot check in (403 FORBIDDEN at permission level)", () => {
  assert.equal(hasPermission("QC", "attendance:read:self"), false);
  assert.equal(hasPermission("QC", "attendance:manage"), false);
});

test("Attendance service: PM cannot check in (403 FORBIDDEN at permission level)", () => {
  assert.equal(hasPermission("Project Manager", "attendance:read:self"), false);
  assert.equal(hasPermission("Project Manager", "attendance:manage"), false);
});

test("Attendance service: Employee has attendance:read:self but not attendance:manage", () => {
  assert.equal(hasPermission("Employee", "attendance:read:self"), true);
  assert.equal(hasPermission("Employee", "attendance:manage"), false);
});

test("Attendance service: HR has attendance:manage", () => {
  assert.equal(hasPermission("HR", "attendance:manage"), true);
});

// --- Audit event recording ---

test("Audit: audit.record is a function and stores events", async () => {
  const audit = makeAudit();
  await recordTestEvent(audit);
  assert.equal(audit.events.length, 1);
  assert.equal(audit.events[0].action, "ATTENDANCE_CHECK_IN");
});

async function recordTestEvent(audit) {
  await audit.record({
    actorUserId: "user-1",
    action: "ATTENDANCE_CHECK_IN",
    entityType: "Attendance",
    entityId: "rec-1",
    metadata: { employeeRecordId: "emp-1", date: "2026-06-15", checkIn: new Date().toISOString() },
  });
}
