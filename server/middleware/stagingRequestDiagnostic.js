"use strict";

const { randomUUID } = require("node:crypto");

const DEFAULT_SAFE_MOUNT_PREFIXES = Object.freeze([
  "/api/v1/auth",
  "/api/v1/employees",
  "/api/v1/hr",
  "/api/v1/leave",
  "/api/v1/payslips",
  "/api/v1/attendance",
  "/api/v1/reports",
  "/api/v1/grievances",
  "/api/v1/csp",
  "/api/v1/production",
  "/api/v1",
]);

function createStagingRequestDiagnostic({
  env = process.env,
  logger = (record) => console.info("Staging request diagnostic:", record),
  idFactory = randomUUID,
  safeMountPrefixes = DEFAULT_SAFE_MOUNT_PREFIXES,
} = {}) {
  if (env.NODE_ENV !== "staging") {
    throw new Error("Staging request diagnostic can only be enabled in staging");
  }

  const sortedSafeMountPrefixes = [...safeMountPrefixes].sort((left, right) => right.length - left.length);

  function getSafeRoutePath(req) {
    const routePath = typeof req.route?.path === "string" ? req.route.path : null;
    if (routePath === null) return "[unmatched]";

    // The raw URL is used only to select a fixed, allowlisted mount prefix; it is never logged.
    const requestPath = typeof req.originalUrl === "string" ? req.originalUrl.split("?", 1)[0] : "";
    const mountPrefix = sortedSafeMountPrefixes.find((prefix) =>
      requestPath === prefix || requestPath.startsWith(`${prefix}/`)) || "";
    return `${mountPrefix}${routePath}` || "/";
  }

  return function stagingRequestDiagnostic(req, res, next) {
    const requestId = idFactory();
    req.stagingDiagnosticRequestId = requestId;

    const logEvent = (event, path, status) => {
      const record = {
        requestId,
        timestamp: new Date().toISOString(),
        method: req.method,
        path,
        event,
      };
      if (event === "request-completed") record.status = status;
      logger(record);
    };

    logEvent("request-received", "[unmatched]");

    let settled = false;
    res.once("finish", () => {
      if (settled) return;
      settled = true;
      logEvent("request-completed", getSafeRoutePath(req), res.statusCode);
    });
    res.once("close", () => {
      if (settled) return;
      settled = true;
      logEvent("request-incomplete", getSafeRoutePath(req));
    });

    next();
  };
}

module.exports = { createStagingRequestDiagnostic };
