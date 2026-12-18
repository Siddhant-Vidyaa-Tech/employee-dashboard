const express = require("express");
const controller = require("../controllers/attendanceController");
const { requireAuth, requirePermission } = require("../middleware/authMiddleware");

const router = express.Router();
const employee = [requireAuth, requirePermission("attendance:read:self")];
const hr = [requireAuth, requirePermission("attendance:manage")];

router.post("/check-in", ...employee, controller.checkIn);
router.post("/check-out", ...employee, controller.checkOut);
router.get("/monthly", ...employee, controller.monthly);
router.patch("/:id/correct", ...hr, controller.correct);

module.exports = router;
