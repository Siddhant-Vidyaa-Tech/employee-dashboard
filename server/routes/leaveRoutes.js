const express = require("express");
const controller = require("../controllers/leaveController");
const { requireAuth, requirePermission } = require("../middleware/authMiddleware");

const router = express.Router();
const employeeApply = [requireAuth, requirePermission("leave:request:self")];
const employeeRead = [requireAuth, requirePermission("leave:read:self")];
const hr = [requireAuth, requirePermission("leave:manage")];

router.post("/apply", ...employeeApply, controller.apply);
router.get("/my-requests", ...employeeRead, controller.myRequests);
router.get("/pending", ...hr, controller.pending);
router.patch("/:id/review", ...hr, controller.review);

module.exports = router;
