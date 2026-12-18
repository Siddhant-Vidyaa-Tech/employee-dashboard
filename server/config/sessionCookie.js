const COOKIE_NAME = "ems_session";
const COOKIE_OPTIONS = Object.freeze({
  httpOnly: true,
  secure: process.env.NODE_ENV !== "development" && process.env.NODE_ENV !== "test",
  sameSite: "lax",
  path: "/",
});

module.exports = { COOKIE_NAME, COOKIE_OPTIONS };
