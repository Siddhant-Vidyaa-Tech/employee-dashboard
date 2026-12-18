const { EmployeeService } = require("../services/employeeService");
const { publicEmployee } = require("./employeeController");
const service = new EmployeeService();

async function dashboard(_req, res, next) {
  try {
    const statuses = ["Draft", "Pending verification", "Approved", "Onboarding", "Active", "Suspended", "Terminated", "Rejected"];
    const results = await Promise.all(statuses.map((status) => service.list({ employmentStatus: status, page: 1, limit: 1 })));
    const counts = Object.fromEntries(statuses.map((status, index) => [status, results[index].total]));
    const pending = await service.list({ employmentStatus: "Pending verification", page: 1, limit: 10, sortBy: "createdAt", sortOrder: "asc" });
    return res.json({ success: true, data: { counts, pendingReview: pending.items.map(publicEmployee), total: Object.values(counts).reduce((sum, value) => sum + value, 0) } });
  } catch (error) { return next(error); }
}

async function employeeReport(_req, res, next) {
  try { return res.json({ success: true, data: await service.report() }); }
  catch (error) { return next(error); }
}

module.exports = { dashboard, employeeReport };
