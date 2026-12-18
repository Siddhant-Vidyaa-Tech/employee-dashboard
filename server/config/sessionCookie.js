// Cookie name: SESSION_COOKIE_NAME env var (staging: "ems_session_staging"),
// fallback to "ems_session" for local development.
// Cross-site frontend/backend require SameSite=None so the session cookie is
// sent on authenticated cross-origin requests with credentials: 'include'.
// CSRF protection is enforced separately via requireTrustedOrigin() Origin
// header validation on all state-changing /api/* routes, so SameSite=None does
// not weaken cross-site request forgery protection.
const COOKIE_NAME = process.env.SESSION_COOKIE_NAME || "ems_session";
const COOKIE_OPTIONS = Object.freeze({
  httpOnly: true,
  secure: process.env.NODE_ENV !== "development" && process.env.NODE_ENV !== "test",
  sameSite: "none",
  path: "/",
});

module.exports = { COOKIE_NAME, COOKIE_OPTIONS };
