const test = require("node:test");
const assert = require("node:assert/strict");
const { stagingLinkEnabled } = require("../../controllers/accountController");

test("invitation links require explicit staging service identity and Admin", () => {
  const keys = ["NODE_ENV","EMS_DEPLOYMENT_ENV","EMS_STAGING_INVITATION_LINK_ENABLED","RENDER_SERVICE_ID","EMS_STAGING_RENDER_SERVICE_ID","SECURITY_EMAIL_ENDPOINT","SECURITY_EMAIL_API_KEY"];
  const previous = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  try {
    keys.forEach(k => delete process.env[k]);
    const admin = {auth:{role:"Admin"}};
    assert.equal(stagingLinkEnabled(admin), false);
    Object.assign(process.env, {NODE_ENV:"staging", EMS_DEPLOYMENT_ENV:"staging", EMS_STAGING_INVITATION_LINK_ENABLED:"true", RENDER_SERVICE_ID:"test-stage", EMS_STAGING_RENDER_SERVICE_ID:"test-stage"});
    assert.equal(stagingLinkEnabled(admin), true);
    assert.equal(stagingLinkEnabled({auth:{role:"HR"}}), false);
    process.env.NODE_ENV="production";
    assert.equal(stagingLinkEnabled(admin), false, "Production NODE_ENV must deny fallback even with contradictory staging flags");
    process.env.NODE_ENV="staging";
    process.env.RENDER_SERVICE_ID="other-stage";
    assert.equal(stagingLinkEnabled(admin), false, "A different service ID must deny fallback");
    process.env.RENDER_SERVICE_ID="test-stage";
    process.env.EMS_DEPLOYMENT_ENV="production";
    assert.equal(stagingLinkEnabled(admin), false);
    process.env.EMS_DEPLOYMENT_ENV="staging";
    process.env.SECURITY_EMAIL_API_KEY="synthetic";
    assert.equal(stagingLinkEnabled(admin), false);
  } finally {
    for (const k of keys) { if (previous[k] === undefined) {delete process.env[k];} else {process.env[k]=previous[k];} }
  }
});
