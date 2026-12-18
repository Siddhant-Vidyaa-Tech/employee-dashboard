const express = require("express");
const controller = require("../controllers/employeeController");
const { requireAuth, requirePermission } = require("../middleware/authMiddleware");

const router = express.Router();
const rawDocument = express.raw({ type: ["application/pdf", "image/jpeg", "image/png"], limit: "10mb" });

router.use(requireAuth);
router.get("/", requirePermission("employees:read"), controller.list);
router.post("/", requirePermission("employees:manage"), controller.create);
router.get("/me", requirePermission("profile:read:self"), controller.getMe);
router.patch("/me", requirePermission("profile:update:self"), controller.updateMe);
router.post("/:employeeRecordId/documents", requirePermission("employees:manage"), rawDocument, controller.uploadDocument);
router.get("/:employeeRecordId/documents/:documentId/download", controller.downloadDocument);
router.patch("/:employeeRecordId/documents/:documentId/verification", requirePermission("documents:verify"), controller.verifyDocument);
router.post("/:employeeRecordId/account-suspension", requirePermission("accounts:suspend"), controller.suspendLinkedAccount);
router.post("/:employeeRecordId/onboarding-decision", requirePermission("onboarding:manage"), controller.onboardingDecision);
router.get("/:employeeRecordId", requirePermission("employees:read"), controller.getById);
router.patch("/:employeeRecordId", requirePermission("employees:manage"), controller.update);

module.exports = router;
