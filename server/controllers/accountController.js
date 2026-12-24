const crypto = require("node:crypto");
const mongoose = require("mongoose");
const User = require("../models/User");
const Employee = require("../models/Employee");
const Invitation = require("../models/Invitation");
const PasswordReset = require("../models/PasswordReset");
const Session = require("../models/Session");
const { hashToken, hashPassword, validatePassword, revokeUserSessions } = require("../services/authService");
const { recordAuthEvent } = require("../services/auditService");
const { ensureUserIndexesCompatible } = require("../services/userIndexGuard");
const { ensureInvitationIndexes, ensurePasswordResetIndex } = require("../services/authIndexGuard");
const { createSecurityEmailService } = require("../services/securityEmailService");
const { employeeMayReceiveInvitation } = require("../services/employeeService");
const { COOKIE_NAME, COOKIE_OPTIONS } = require("../config/sessionCookie");

const INVITATION_TTL_MS = 48 * 60 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;
const TOKEN_BYTES = 32;
const emailService = createSecurityEmailService();
function stagingLinkEnabled(req) {
  return process.env.NODE_ENV === "staging"
    && process.env.EMS_DEPLOYMENT_ENV === "staging"
    && process.env.EMS_STAGING_INVITATION_LINK_ENABLED === "true"
    && process.env.RENDER_SERVICE_ID === process.env.EMS_STAGING_RENDER_SERVICE_ID
    && Boolean(process.env.EMS_STAGING_RENDER_SERVICE_ID)
    && !process.env.SECURITY_EMAIL_ENDPOINT && !process.env.SECURITY_EMAIL_API_KEY
    && req.auth?.role === "Admin";
}

function normalizedEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function newToken() {
  return crypto.randomBytes(TOKEN_BYTES).toString("base64url");
}

function validateNewPassword(password) {
  try { validatePassword(password); }
  catch {
    const error = new Error("Password must be at least 15 characters and no more than 72 UTF-8 bytes.");
    error.code = "PASSWORD_POLICY_VIOLATION";
    error.status = 400;
    throw error;
  }
}

function provisioningEnabled() {
  return process.env.EMS_ACCOUNT_PROVISIONING_ENABLED === "true"
    && process.env.EMS_INVITED_ACCOUNT_STATUS === "Active";
}

function requireProvisioningConfig() {
  if (!provisioningEnabled()) {
    const error = new Error("Account provisioning is disabled until index and account-status approval is recorded.");
    error.code = "ACCOUNT_PROVISIONING_DISABLED";
    error.status = 503;
    throw error;
  }
}

function appLink(kind, token) {
  const base = process.env.PUBLIC_APP_URL;
  let parsed;
  try { parsed = new URL(base); } catch { parsed = null; }
  const allowedProtocol = process.env.NODE_ENV === "production"
    ? parsed?.protocol === "https:"
    : parsed && (parsed.protocol === "https:" || (parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)));
  if (!allowedProtocol || parsed.username || parsed.password || parsed.search || parsed.hash) {
    const error = new Error("A valid public application URL is required for security email delivery.");
    error.code = "PUBLIC_APP_URL_INVALID";
    error.status = 503;
    throw error;
  }
  return `${parsed.origin}/${kind}#token=${encodeURIComponent(token)}`;
}

async function createInvitation(req, res, next) {
  try {
    requireProvisioningConfig();
    await ensureUserIndexesCompatible();
    await ensureInvitationIndexes();
    const { email, role, employeeRecordId, displayName } = req.body || {};
    const targetEmail = normalizedEmail(email);
    const hasEmployeeRecord = employeeRecordId !== undefined && employeeRecordId !== null && employeeRecordId !== "";
    const cleanDisplayName = typeof displayName === "string" ? displayName.trim() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail) || !User.ROLES.includes(role)
      || (hasEmployeeRecord && !mongoose.isValidObjectId(employeeRecordId))
      || (!hasEmployeeRecord && (!cleanDisplayName || cleanDisplayName.length > 120))) {
      return res.status(400).json({ success: false, code: "INVALID_INVITATION", message: "Provide a valid email, role and either an employee record or display name." });
    }
    if (role === "Admin" && req.auth.role !== "Admin") {
      return res.status(403).json({ success: false, code: "FORBIDDEN", message: "Only an Admin can invite an Admin account." });
    }
    const now = new Date();
    await Invitation.updateMany({ emailNormalized: targetEmail, acceptedAt: null, revokedAt: null, expiresAt: { $lte: now } }, { $set: { revokedAt: now } });
    const [existingUser, employee, existingInvitation] = await Promise.all([
      User.findOne({ emailNormalized: targetEmail }).select("_id"),
      hasEmployeeRecord ? Employee.findById(employeeRecordId).select("_id userId onboardingStatus") : Promise.resolve(null),
      Invitation.findOne({ emailNormalized: targetEmail, acceptedAt: null, revokedAt: null, expiresAt: { $gt: new Date() } }),
    ]);
    if (existingUser) {return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account already exists for this email." });}
    if (hasEmployeeRecord && !employeeMayReceiveInvitation(employee)) {return res.status(409).json({ success: false, code: "EMPLOYEE_LINK_UNAVAILABLE", message: "The employee record is missing, not approved for onboarding, or already linked." });}
    if (existingInvitation) {return res.status(409).json({ success: false, code: "INVITATION_PENDING", message: "A valid invitation already exists." });}

    const token = newToken();
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    const invitation = await Invitation.create({
      emailNormalized: targetEmail, tokenHash: hashToken(token), role,
      inviterUserId: req.auth.userId,
      ...(hasEmployeeRecord ? { employeeRecordId } : { displayName: cleanDisplayName }),
      expiresAt,
    });
    try {
      await recordAuthEvent({ userId: req.auth.userId, action: "INVITATION_CREATED", contextCode: "INVITATION_CREATED" });
    } catch (auditError) {
      await Invitation.updateOne({ _id: invitation._id, acceptedAt: null }, { $set: { revokedAt: new Date() } });
      throw auditError;
    }
    try {
      const link = appLink("accept-invitation", token);
      await emailService.send({
        to: targetEmail,
        subject: "Your Vidyaa Tech EMS invitation",
        text: `Use this one-time invitation link before it expires: ${link}`,
      });
    } catch (deliveryError) {
      if (deliveryError.code === "EMAIL_DELIVERY_NOT_CONFIGURED" && stagingLinkEnabled(req)) {
        // Staging-only: email service not configured. Return the invitation link
        // so the operator can deliver it manually. Keep the invitation valid.
        try {
          await recordAuthEvent({
            userId: req.auth.userId,
            action: "INVITATION_MANUAL_LINK_ISSUED",
            contextCode: "STAGING_MANUAL_DELIVERY",
            outcome: "EMAIL_DELIVERY_NOT_CONFIGURED",
          });
        } catch (auditError) {
          await Invitation.updateOne({ _id: invitation._id, acceptedAt: null }, { $set: { revokedAt: new Date() } });
          throw auditError;
        }
        const link = appLink("accept-invitation", token);
        return res.set("Cache-Control", "no-store").status(202).json({ success: true, message: "Staging invitation created. Copy the link securely.", invitationLink: link });
      }
      const deliveryFailure = deliveryError instanceof Error ? deliveryError : new Error("Security email delivery failed");
      deliveryFailure.status = 503;
      deliveryFailure.code = deliveryFailure.code || "EMAIL_DELIVERY_FAILED";
      await Invitation.updateOne({ _id: invitation._id, acceptedAt: null }, { $set: { revokedAt: new Date() } });
      await recordAuthEvent({ userId: req.auth.userId, action: "INVITATION_DELIVERY_FAILED", outcome: "FAILURE", contextCode: "DELIVERY_FAILED" }).catch(() => {});
      throw deliveryFailure;
    }
    await recordAuthEvent({
      userId: req.auth.userId,
      action: "INVITATION_DELIVERY_SENT",
      contextCode: "CONFIGURED_PROVIDER",
      outcome: "SUCCESS",
    }).catch((auditError) => console.error("Invitation delivery audit write failed:", { name: auditError?.name || "Error", code: auditError?.code }));
    return res.status(202).json({ success: true, message: "Invitation sent." });
  } catch (error) {
    return next(error);
  }
}

async function revokeInvitation(req, res, next) {
  try {
    const invitation = await Invitation.findOneAndUpdate(
      { _id: req.params.invitationId, acceptedAt: null, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { returnDocument: "after", projection: { _id: 1, inviterUserId: 1 } }
    );
    if (!invitation) {return res.status(404).json({ success: false, code: "INVITATION_NOT_FOUND", message: "Invitation was not found or is no longer pending." });}
    await recordAuthEvent({ userId: req.auth.userId, action: "INVITATION_REVOKED", contextCode: "INVITATION_REVOKED" });
    return res.status(204).end();
  } catch (error) { return next(error); }
}

async function resendInvitation(req, res, next) {
  try {
    requireProvisioningConfig();
    await ensureUserIndexesCompatible();
    await ensureInvitationIndexes();
    const previous = await Invitation.findById(req.params.invitationId);
    if (!previous || previous.acceptedAt || previous.revokedAt) {return res.status(404).json({ success: false, code: "INVITATION_NOT_FOUND", message: "Invitation was not found or is no longer pending." });}
    if (await User.exists({ emailNormalized: previous.emailNormalized })) {return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account already exists for this email." });}
    const employee = previous.employeeRecordId
      ? await Employee.findById(previous.employeeRecordId).select("_id userId firstName lastName onboardingStatus")
      : null;
    if (previous.employeeRecordId && !employeeMayReceiveInvitation(employee)) {return res.status(409).json({ success: false, code: "EMPLOYEE_LINK_UNAVAILABLE", message: "The linked employee record is unavailable." });}
    const revoked = await Invitation.updateOne({ _id: previous._id, acceptedAt: null, revokedAt: null }, { $set: { revokedAt: new Date() } });
    if (revoked.modifiedCount !== 1) {return res.status(409).json({ success: false, code: "INVITATION_CONFLICT", message: "Invitation changed while it was being resent." });}
    const token = newToken();
    const replacement = await Invitation.create({
      emailNormalized: previous.emailNormalized,
      tokenHash: hashToken(token),
      role: previous.role,
      inviterUserId: req.auth.userId,
      ...(previous.employeeRecordId ? { employeeRecordId: previous.employeeRecordId } : { displayName: previous.displayName }),
      expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
    });
    await recordAuthEvent({ userId: req.auth.userId, action: "INVITATION_RESEND_REQUESTED", contextCode: "REPLACEMENT_CREATED" });
    try {
      const link = appLink("accept-invitation", token);
      await emailService.send({ to: previous.emailNormalized, subject: "Your Vidyaa Tech EMS invitation", text: `Use this one-time invitation link before it expires: ${link}` });
    } catch (deliveryError) {
      if (deliveryError.code === "EMAIL_DELIVERY_NOT_CONFIGURED" && stagingLinkEnabled(req)) {
        // Staging-only: email service not configured. Keep the replacement
        // invitation valid and return its link only after recording the event.
        try {
          await recordAuthEvent({
            userId: req.auth.userId,
            action: "INVITATION_MANUAL_LINK_ISSUED",
            contextCode: "STAGING_RESEND_MANUAL_DELIVERY",
            outcome: "EMAIL_DELIVERY_NOT_CONFIGURED",
          });
        } catch (auditError) {
          await Invitation.updateOne({ _id: replacement._id, acceptedAt: null }, { $set: { revokedAt: new Date() } });
          throw auditError;
        }
        const link = appLink("accept-invitation", token);
        return res.set("Cache-Control", "no-store").status(202).json({ success: true, message: "Staging invitation created. Copy the link securely.", invitationLink: link });
      }
      const deliveryFailure = deliveryError instanceof Error ? deliveryError : new Error("Security email delivery failed");
      deliveryFailure.status = 503;
      deliveryFailure.code = deliveryFailure.code || "EMAIL_DELIVERY_FAILED";
      await Invitation.updateOne({ _id: replacement._id, acceptedAt: null }, { $set: { revokedAt: new Date() } });
      await recordAuthEvent({ userId: req.auth.userId, action: "INVITATION_DELIVERY_FAILED", outcome: "FAILURE", contextCode: "DELIVERY_FAILED" }).catch(() => {});
      throw deliveryFailure;
    }
    await recordAuthEvent({
      userId: req.auth.userId,
      action: "INVITATION_DELIVERY_SENT",
      contextCode: "RESEND_CONFIGURED_PROVIDER",
      outcome: "SUCCESS",
    }).catch((auditError) => console.error("Invitation delivery audit write failed:", { name: auditError?.name || "Error", code: auditError?.code }));
    return res.status(202).json({ success: true, message: "A replacement invitation was sent." });
  } catch (error) { return next(error); }
}

async function acceptInvitation(req, res, next) {
  const session = await mongoose.startSession();
  try {
    requireProvisioningConfig();
    await ensureUserIndexesCompatible();
    await ensureInvitationIndexes();
    const { token, email, password } = req.body || {};
    const targetEmail = normalizedEmail(email);
    validateNewPassword(password);
    if (typeof token !== "string" || token.length < 30 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      return res.status(400).json({ success: false, code: "INVITATION_INVALID", message: "The invitation could not be accepted." });
    }
    const tokenDigest = hashToken(token);
    const passwordHash = await hashPassword(password);
    await session.withTransaction(async () => {
      const now = new Date();
      const invitation = await Invitation.findOne({ tokenHash: tokenDigest, emailNormalized: targetEmail, acceptedAt: null, revokedAt: null, expiresAt: { $gt: now } }).session(session);
      if (!invitation) {
        const error = new Error("The invitation could not be accepted."); error.code = "INVITATION_INVALID"; error.status = 400; throw error;
      }
      if (!User.ROLES.includes(invitation.role)) {
        const error = new Error("The invitation could not be accepted."); error.code = "INVITATION_INVALID"; error.status = 400; throw error;
      }
      const employee = invitation.employeeRecordId
        ? await Employee.findById(invitation.employeeRecordId).session(session)
        : null;
      if (invitation.employeeRecordId && !employeeMayReceiveInvitation(employee, { allowLegacyPending: true })) {
        const error = new Error("The linked employee record is unavailable."); error.code = "EMPLOYEE_LINK_UNAVAILABLE"; error.status = 409; throw error;
      }
      const existing = await User.findOne({ emailNormalized: targetEmail }).session(session);
      if (existing) {
        const error = new Error("An account already exists for this email."); error.code = "ACCOUNT_EXISTS"; error.status = 409; throw error;
      }
      const [user] = await User.create([{
        name: employee ? [employee.firstName, employee.lastName].filter(Boolean).join(" ") : invitation.displayName,
        emailNormalized: targetEmail,
        passwordHash,
        role: invitation.role,
        accountStatus: process.env.EMS_INVITED_ACCOUNT_STATUS,
      }], { session });
      const employeeResult = employee
        ? await Employee.updateOne(
          { _id: employee._id, $or: [{ userId: null }, { userId: { $exists: false } }] },
          {
            $set: {
              userId: user._id,
              ...(employee.onboardingStatus ? { onboardingStatus: "Active", employmentStatus: "Active" } : {}),
            },
            ...(employee.onboardingStatus ? { $push: { onboardingHistory: { status: "Active", actorUserId: user._id, occurredAt: now } } } : {}),
          },
          { session }
        )
        : { modifiedCount: 1 };
      const inviteResult = await Invitation.updateOne(
        { _id: invitation._id, acceptedAt: null, revokedAt: null, expiresAt: { $gt: now } },
        { $set: { acceptedAt: now } },
        { session }
      );
      if (employeeResult.modifiedCount !== 1 || inviteResult.modifiedCount !== 1) {
        const error = new Error("Invitation acceptance conflicted with another request."); error.code = "INVITATION_CONFLICT"; error.status = 409; throw error;
      }
      await recordAuthEvent({ userId: user._id, action: "INVITATION_ACCEPTED", contextCode: "ACCOUNT_CREATED", session });
    });
    return res.status(201).json({ success: true, message: "Invitation accepted. You can now sign in." });
  } catch (error) {
    return next(error);
  } finally {
    await session.endSession();
  }
}

async function requestPasswordReset(req, res, next) {
  try {
    const startedAt = Date.now();
    const targetEmail = normalizedEmail(req.body?.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      await new Promise(resolve => setTimeout(resolve, Math.max(0, 250 - (Date.now() - startedAt))));
      return res.status(202).json({ success: true, message: "If the account is eligible, password reset instructions will be sent." });
    }
    const users = await User.find({ emailNormalized: targetEmail }).limit(2).select("_id accountStatus");
    if (users.length === 1 && users[0].accountStatus === "Active" && emailService.isConfigured()) {
      try {
        await ensurePasswordResetIndex();
        const user = users[0];
        const token = newToken();
        const tokenHash = hashToken(token);
        const resetTtl = new Date(Date.now() + RESET_TTL_MS);

        // Atomic: create new reset token and revoke all previous unused tokens
        // in a single MongoDB transaction so replacement is explicit and crash-safe.
        const resetSession = await mongoose.startSession();
        try {
          await resetSession.withTransaction(async () => {
            const created = await PasswordReset.create([{
              userId: user._id,
              tokenHash,
              expiresAt: resetTtl,
            }], { session: resetSession });
            await PasswordReset.updateMany(
              { userId: user._id, _id: { $ne: created[0]._id }, usedAt: null, revokedAt: null },
              { $set: { revokedAt: new Date() } },
              { session: resetSession }
            );
          });
        } finally {
          await resetSession.endSession();
        }

        const delivery = Promise.resolve().then(() => {
          const link = appLink("reset-password", token);
          return emailService.send({ to: targetEmail, subject: "Reset your EMS password", text: `Use this one-time password reset link before it expires: ${link}` });
        })
          .then(() => recordAuthEvent({ userId: user._id, action: "PASSWORD_RESET_EMAIL_SENT", contextCode: "RESET_EMAIL_SENT" }))
          .catch(async error => {
            // Token was created but email failed — revoke it to avoid orphaned valid token.
            await PasswordReset.updateOne({ tokenHash, usedAt: null }, { $set: { revokedAt: new Date() } }).catch(() => {});
            await recordAuthEvent({ userId: user._id, action: "PASSWORD_RESET_EMAIL_FAILED", outcome: "FAILURE", contextCode: error.code === "EMAIL_DELIVERY_NOT_CONFIGURED" ? "EMAIL_NOT_CONFIGURED" : "EMAIL_DELIVERY_FAILED" }).catch(() => {});
          });
        const waitUntil = req.app?.locals?.waitUntil;
        if (typeof waitUntil === "function") {waitUntil(delivery);}
        else {void delivery;}
      } catch {
        await recordAuthEvent({ action: "PASSWORD_RESET_REQUESTED", outcome: "NOT_ISSUED", contextCode: "RESET_NOT_ISSUED" }).catch(() => {});
      }
    } else {
      await recordAuthEvent({ action: "PASSWORD_RESET_REQUESTED", outcome: "NOT_ISSUED", contextCode: "RESET_NOT_ISSUED" });
    }
    await new Promise(resolve => setTimeout(resolve, Math.max(0, 250 - (Date.now() - startedAt))));
    return res.status(202).json({ success: true, message: "If the account is eligible, password reset instructions will be sent." });
  } catch (error) { return next(error); }
}

async function completePasswordReset(req, res, next) {
  const session = await mongoose.startSession();
  try {
    const { token, password } = req.body || {};
    if (typeof token !== "string" || token.length < 30) {return res.status(400).json({ success: false, code: "RESET_INVALID", message: "The reset request is invalid or expired." });}
    validateNewPassword(password);
    const digest = hashToken(token);
    await ensurePasswordResetIndex();
    const passwordHash = await hashPassword(password);
    await session.withTransaction(async () => {
      const now = new Date();
      const reset = await PasswordReset.findOne({ tokenHash: digest, usedAt: null, revokedAt: null, expiresAt: { $gt: now } }).session(session);
      if (!reset) {
        const error = new Error("The reset request is invalid or expired."); error.code = "RESET_INVALID"; error.status = 400; throw error;
      }
      const updated = await User.updateOne({ _id: reset.userId, accountStatus: "Active" }, { $set: { passwordHash } }, { session, runValidators: true });
      const consumed = await PasswordReset.updateOne({ _id: reset._id, usedAt: null, revokedAt: null, expiresAt: { $gt: now } }, { $set: { usedAt: now } }, { session });
      if (updated.modifiedCount !== 1 || consumed.modifiedCount !== 1) {
        const error = new Error("The reset request is invalid or expired."); error.code = "RESET_INVALID"; error.status = 400; throw error;
      }
      await PasswordReset.updateMany({ userId: reset.userId, _id: { $ne: reset._id }, usedAt: null, revokedAt: null }, { $set: { revokedAt: now } }, { session });
      await revokeUserSessions(reset.userId, { sessionModel: Session, now, session });
      await recordAuthEvent({ userId: reset.userId, action: "PASSWORD_RESET_COMPLETED", contextCode: "SESSIONS_REVOKED", session });
    });
    return res.json({ success: true, message: "Password reset completed. Sign in again." });
  } catch (error) { return next(error); }
  finally { await session.endSession(); }
}

async function changePassword(req, res, next) {
  const session = await mongoose.startSession();
  try {
    const { currentPassword, newPassword } = req.body || {};
    validateNewPassword(newPassword);
    if (typeof currentPassword !== "string" || Buffer.byteLength(currentPassword, "utf8") > 72) {
      return res.status(400).json({ success: false, code: "PASSWORD_CHANGE_INVALID", message: "Current password was not accepted." });
    }
    const user = await User.findById(req.auth.userId).select("+passwordHash");
    const bcrypt = require("bcryptjs");
    if (!user || !user.passwordHash || !await bcrypt.compare(currentPassword, user.passwordHash)) {
      return res.status(400).json({ success: false, code: "PASSWORD_CHANGE_INVALID", message: "Current password was not accepted." });
    }
    const passwordHash = await hashPassword(newPassword);
    await session.withTransaction(async () => {
      const updated = await User.updateOne({ _id: user._id }, { $set: { passwordHash } }, { session, runValidators: true });
      if (updated.modifiedCount !== 1) {
        const error = new Error("The password could not be changed."); error.code = "PASSWORD_CHANGE_FAILED"; error.status = 409; throw error;
      }
      await revokeUserSessions(user._id, { sessionModel: Session, now: new Date(), session });
      await PasswordReset.updateMany({ userId: user._id, usedAt: null, revokedAt: null }, { $set: { revokedAt: new Date() } }, { session });
      await recordAuthEvent({ userId: user._id, action: "PASSWORD_CHANGED", contextCode: "ALL_SESSIONS_REVOKED", session });
    });
    res.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);
    return res.json({ success: true, message: "Password changed. Sign in again on this device." });
  } catch (error) { return next(error); }
  finally { await session.endSession(); }
}

async function logoutAll(req, res, next) {
  try {
    await revokeUserSessions(req.auth.userId);
    await recordAuthEvent({ userId: req.auth.userId, action: "LOGOUT_ALL", contextCode: "ALL_SESSIONS_REVOKED" });
    res.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);
    return res.status(204).end();
  } catch (error) { return next(error); }
}

module.exports = { createInvitation, revokeInvitation, resendInvitation, acceptInvitation, requestPasswordReset, completePasswordReset, changePassword, logoutAll, requireProvisioningConfig, provisioningEnabled, stagingLinkEnabled };
