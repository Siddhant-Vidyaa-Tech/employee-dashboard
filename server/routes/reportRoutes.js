const express = require("express");
const controller = require("../controllers/reportController");
const { requireAuth, requirePermission } = require("../middleware/authMiddleware");

const router = express.Router();

const qc = [requireAuth, requirePermission("reports:qc")];
const hr = [requireAuth, requirePermission("reports:hr")];
const project = [requireAuth, requirePermission("reports:projects:scoped")];

router.get("/qc", ...qc, controller.qc);
router.get("/projects", ...project, controller.projects);
router.get("/attendance", ...hr, controller.attendance);
router.get("/leave", ...hr, controller.leave);
router.get("/payroll", ...hr, controller.payroll);
router.get("/payroll/export", ...hr, controller.payrollExport);

module.exports = router;
