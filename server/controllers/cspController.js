// server/controllers/cspController.js
// Content Security Policy violation report endpoint (Report-Only mode).
// Accepts CSP violation reports, validates payload, enforces rate limits,
// and discards reports without logging sensitive content or reflecting data.

"use strict";

const MAX_REPORT_BYTES = 64 * 1024; // 64 KiB strict payload limit
const REPORT_RATE_LIMIT = 10;       // max reports per window
const REPORT_WINDOW_MS = 60 * 1000; // 1 minute

// In-memory rate-limit counter keyed by IP hash (no secrets, no retention beyond window).
// In production this should be backed by the shared rate-limit service.
const reportCounters = new Map();

function now() {
  return Date.now();
}

function pruneCounters() {
  const cutoff = now() - REPORT_WINDOW_MS;
  for (const [key, { timestamp }] of reportCounters.entries()) {
    if (timestamp < cutoff) {reportCounters.delete(key);}
  }
}

function isRateLimited(key) {
  pruneCounters();
  const entry = reportCounters.get(key);
  if (!entry) {return false;}
  if (entry.count >= REPORT_RATE_LIMIT) {return true;}
  entry.count += 1;
  return false;
}

function recordReport(key) {
  const existing = reportCounters.get(key);
  if (existing) {
    existing.count += 1;
    existing.timestamp = now();
  } else {
    reportCounters.set(key, { count: 1, timestamp: now() });
  }
}

function extractClientIp(req) {
  // Trust X-Forwarded-For only when behind a trusted reverse proxy.
  if (req.app.get("trust proxy") && req.headers["x-forwarded-for"]) {
    const list = String(req.headers["x-forwarded-for"]).split(",").map(s => s.trim());
    return list[0] || req.ip || req.socket.remoteAddress || "unknown";
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

function sanitizeReportBody(body) {
  // Return only safe, non-sensitive metadata for logging. Never log
  // document URIs, referrers, or blocked URIs that may contain PII/credentials.
  return {
    receivedAt: new Date().toISOString(),
    hasReport: Boolean(body && body["csp-report"]),
  };
}

function validateReportBody(body) {
  if (!body || typeof body !== "object") {return false;}
  const report = body["csp-report"];
  if (!report || typeof report !== "object") {return false;}
  // Minimal shape check: a CSP report must contain a csp-report object.
  return true;
}

function createCspController() {
  async function handleReport(req, res) {
    const clientIp = extractClientIp(req);

    // Content-type validation
    const contentType = req.get("content-type") || "";
    if (!contentType.includes("application/csp-report")) {
      return res.status(400).json({
        success: false,
        code: "INVALID_CONTENT_TYPE",
        message: "Expected application/csp-report content type.",
      });
    }

    // Strict payload-size limit: reject declared content-length over the cap.
    const contentLengthHeader = req.get("content-length");
    const contentLength = contentLengthHeader ? Number(contentLengthHeader) : null;
    if (contentLength !== null && contentLength > MAX_REPORT_BYTES) {
      return res.status(413).json({
        success: false,
        code: "PAYLOAD_TOO_LARGE",
        message: "Report payload exceeds size limit.",
      });
    }

    // Rate limiting per client IP
    if (isRateLimited(clientIp)) {
      return res.status(429).json({
        success: false,
        code: "RATE_LIMITED",
        message: "Too many reports. Try again later.",
      });
    }

    // Read and validate body
    let rawBody = "";
    try {
      for await (const chunk of req) {
        rawBody += chunk;
        if (Buffer.byteLength(rawBody, "utf8") > MAX_REPORT_BYTES) {
          recordReport(clientIp);
          return res.status(413).json({
            success: false,
            code: "PAYLOAD_TOO_LARGE",
            message: "Report payload exceeds size limit.",
          });
        }
      }
    } catch {
      recordReport(clientIp);
      return res.status(400).json({
        success: false,
        code: "MALFORMED_PAYLOAD",
        message: "Unable to read report body.",
      });
    }

    let body;
    try {
      body = rawBody.length ? JSON.parse(rawBody) : {};
    } catch {
      recordReport(clientIp);
      return res.status(400).json({
        success: false,
        code: "MALFORMED_PAYLOAD",
        message: "Report body is not valid JSON.",
      });
    }

    if (!validateReportBody(body)) {
      recordReport(clientIp);
      return res.status(204).end(); // Discard malformed reports silently (no reflection)
    }

    // Log only sanitized metadata — never the report content itself.
     
    console.log("csp:report", JSON.stringify(sanitizeReportBody(body)));

    // Accept the report (204 No Content) — do not reflect any report data.
    return res.status(204).end();
  }

  return { handleReport };
}

module.exports = { createCspController, MAX_REPORT_BYTES };
