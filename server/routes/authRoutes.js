const express = require("express");
const { login, logout, currentSession, disablePublicRegistration } = require("../controllers/authController");
const accountController = require("../controllers/accountController");
const { requireAuth, requirePermission } = require("../middleware/authMiddleware");
const { createLoginRateLimit } = require("../middleware/loginRateLimit");

const router = express.Router();
const rateLimitLogin = createLoginRateLimit({ scope: "login" });
const rateLimitReset = createLoginRateLimit({ scope: "password-reset" });
router.use((_req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); });

router.post("/login", rateLimitLogin, login);
router.post("/logout", logout);
router.post("/logout-all", requireAuth, accountController.logoutAll);
router.get("/me", requireAuth, currentSession);
router.patch("/password", requireAuth, accountController.changePassword);
router.post("/password/reset/request", rateLimitReset, accountController.requestPasswordReset);
router.post("/password/reset/complete", rateLimitReset, accountController.completePasswordReset);

router.post("/invitations", requireAuth, requirePermission("accounts:invite"), accountController.createInvitation);
router.post("/invitations/accept", accountController.acceptInvitation);
router.post("/invitations/:invitationId/resend", requireAuth, requirePermission("accounts:invite"), accountController.resendInvitation);
router.post("/invitations/:invitationId/revoke", requireAuth, requirePermission("accounts:invite"), accountController.revokeInvitation);

// Public account registration stays disabled; invitation acceptance is the only
// account-creation path and remains gated by explicit provisioning configuration.
router.post("/register", disablePublicRegistration);

module.exports = router;
