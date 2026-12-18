const express = require("express");
const controller = require("../controllers/grievanceController");
const { requireAuth, requirePermission } = require("../middleware/authMiddleware");

const router = express.Router();
const employee = [requireAuth, requirePermission("grievances:read:self")];
const hr = [requireAuth, requirePermission("grievances:manage")];

router.post("/", ...employee, controller.submit);
router.get("/", ...employee, controller.list);
router.patch("/:id", ...hr, controller.update);
router.patch("/:id/resolve", ...hr, controller.resolve);

module.exports = router;
