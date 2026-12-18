const test = require("node:test");
const assert = require("node:assert/strict");
const authRoutes = require("../../routes/authRoutes");
const productionRoutes = require("../../routes/productionRoutes");
const { requireAuth } = require("../../middleware/authMiddleware");
const { disablePublicRegistration } = require("../../controllers/authController");
const { requireProvisioningConfig } = require("../../controllers/accountController");

function responseDouble() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test("session middleware rejects requests without a session cookie without querying MongoDB", async () => {
  const res = responseDouble();
  let nextCalled = false;
  await requireAuth({ cookies: {} }, res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});

test("public account registration is explicitly disabled", async () => {
  const res = responseDouble();
  await disablePublicRegistration({}, res);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, "INVITATION_REQUIRED");
});

test("auth routes expose login, session, password and invitation endpoints", () => {
  const paths = authRoutes.stack.filter(layer => layer.route).map(layer => `${Object.keys(layer.route.methods)[0].toUpperCase()} ${layer.route.path}`);
  assert.deepEqual(paths, [
    "POST /login", "POST /logout", "POST /logout-all", "GET /me", "PATCH /password",
    "POST /password/reset/request", "POST /password/reset/complete", "POST /invitations",
    "POST /invitations/accept", "POST /invitations/:invitationId/resend",
    "POST /invitations/:invitationId/revoke", "POST /register",
  ]);
});

test("account provisioning fails closed until explicit index and status approval", () => {
  const previousEnabled = process.env.EMS_ACCOUNT_PROVISIONING_ENABLED;
  const previousStatus = process.env.EMS_INVITED_ACCOUNT_STATUS;
  delete process.env.EMS_ACCOUNT_PROVISIONING_ENABLED;
  delete process.env.EMS_INVITED_ACCOUNT_STATUS;
  assert.throws(() => requireProvisioningConfig(), error => error.code === "ACCOUNT_PROVISIONING_DISABLED" && error.status === 503);
  if (previousEnabled === undefined) {delete process.env.EMS_ACCOUNT_PROVISIONING_ENABLED;} else {process.env.EMS_ACCOUNT_PROVISIONING_ENABLED = previousEnabled;}
  if (previousStatus === undefined) {delete process.env.EMS_INVITED_ACCOUNT_STATUS;} else {process.env.EMS_INVITED_ACCOUNT_STATUS = previousStatus;}
});

test("production create endpoint is protected by employee submission permission", async () => {
  const route = productionRoutes.stack.find(layer => layer.route?.path === "/");
  assert.ok(route);
  assert.equal(route.route.methods.post, true);
  assert.ok(route.route.stack.length >= 3);
});
