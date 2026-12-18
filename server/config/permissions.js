const ROLE_PERMISSIONS = Object.freeze({
  Admin: new Set(["*"]),
  HR: new Set([
    "employees:read", "employees:manage", "onboarding:manage", "documents:verify",
    "attendance:manage", "leave:manage", "grievances:manage", "payroll:prepare",
    "payroll:read", "payslips:manage", "reports:hr", "accounts:invite", "accounts:suspend",
    "projects:manage:all",
  ]),
  "Project Manager": new Set([
    "projects:read:scoped", "projects:manage:scoped", "assignments:manage:scoped", "production:read:scoped",
    "targets:manage:scoped", "reports:projects:scoped",
  ]),
  QC: new Set(["production:read:assigned", "production:review:assigned", "reports:qc"]),
  Employee: new Set([
    "profile:read:self", "profile:update:self", "projects:read:self", "production:submit:self",
    "production:read:self", "attendance:read:self", "leave:request:self", "leave:read:self",
    "grievances:create:self", "grievances:read:self", "payroll:read:self", "payslips:read:self",
    "notifications:read:self", "calendar:read",
  ]),
});

function hasPermission(role, permission) {
  const permissions = ROLE_PERMISSIONS[role];
  return Boolean(permissions && (permissions.has("*") || permissions.has(permission)));
}

module.exports = { ROLE_PERMISSIONS, hasPermission };
