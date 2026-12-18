const express = require("express");
const { requireAuth, requirePermission } = require("../middleware/authMiddleware");
const { dashboard, employeeReport } = require("../controllers/hrController");

const router = express.Router();
router.get("/dashboard", requireAuth, requirePermission("employees:read"), dashboard);
router.get("/reports/employee-summary", requireAuth, requirePermission("reports:hr"), employeeReport);
module.exports = router;
