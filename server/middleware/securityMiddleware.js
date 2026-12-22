const cors = require("cors");

function getAllowedOrigins(env = process.env) {
  const configured = String(env.CORS_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean);
  if (configured.length) {return new Set(configured);}
  if (env.NODE_ENV !== "development") {return new Set();}
  return new Set(["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174", "http://127.0.0.1:5174"]);
}

function getCspConnectOrigins(env = process.env) {
  const values = String(env.CSP_CONNECT_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean);
  const origins = [];
  for (const value of values) {
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {continue;}
      if (!origins.includes(url.origin)) {origins.push(url.origin);}
    } catch {
      // Ignore invalid allowlist entries; connect-src remains restricted to 'self'.
    }
  }
  return origins;
}

function createSecurityMiddleware({ env = process.env } = {}) {
  const allowedOrigins = getAllowedOrigins(env);
  const connectSrc = ["'self'", ...getCspConnectOrigins(env)].join(" ");
  const corsMiddleware = cors({
    origin(origin, callback) {
      // Allow requests without an Origin header: direct browser navigation,
      // same-origin requests, and server-to-server calls. These are not
      // cross-site state-changing requests and don't need CORS preflight
      // validation. CSRF protection for state-changing /api/* routes is
      // enforced separately by requireTrustedOrigin() which validates the
      // Origin header on POST/PUT/PATCH/DELETE.
      if (!origin) { return callback(null, true); }
      return callback(null, allowedOrigins.has(origin));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Accept", "X-Requested-With"],
    maxAge: 600,
  });

  function securityHeaders(_req, res, next) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (env.NODE_ENV !== "development" && env.NODE_ENV !== "test") {res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");}
    res.setHeader(
      "Content-Security-Policy-Report-Only",
      "default-src 'self'; " +
      "script-src 'self'; " +
      "style-src 'self' https://fonts.googleapis.com; " +
      "font-src 'self' https://fonts.gstatic.com; " +
      "img-src 'self' data:; " +
      `connect-src ${connectSrc}; ` +
      "frame-ancestors 'none'; " +
      "base-uri 'self'; " +
      "form-action 'self'; " +
      "object-src 'none'; " +
      "report-uri /api/v1/csp/report",
    );
    next();
  }

  function requireTrustedOrigin(req, res, next) {
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method) || !req.path.startsWith("/api/")) {return next();}
    const origin = req.get("origin");
    if (typeof origin !== "string" || !allowedOrigins.has(origin)) {
      return res.status(403).json({ success: false, code: "UNTRUSTED_ORIGIN", message: "This request origin is not allowed." });
    }
    return next();
  }

  return { allowedOrigins, corsMiddleware, securityHeaders, requireTrustedOrigin };
}

module.exports = { getAllowedOrigins, getCspConnectOrigins, createSecurityMiddleware };
