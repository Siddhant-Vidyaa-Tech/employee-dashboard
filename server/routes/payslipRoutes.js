const express = require("express");
const controller = require("../controllers/payslipController");
const { requireAuth, requirePermission } = require("../middleware/authMiddleware");

const router = express.Router();
const authenticated = [requireAuth];
const employeeRead = [requireAuth, requirePermission("payslips:read:self")];
const hr = [requireAuth, requirePermission("payslips:manage")];

router.get("/", ...authenticated, controller.list);
router.post("/generate", ...hr, controller.generate);
router.get("/:id/download", ...hr, controller.download);

module.exports = router;
