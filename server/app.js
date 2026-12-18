const express = require("express");
const cookieParser = require("cookie-parser");
const authRoutes = require("./routes/authRoutes");
const productionRoutes = require("./routes/productionRoutes");
const employeeRoutes = require("./routes/employeeRoutes");
const hrRoutes = require("./routes/hrRoutes");
const projectRoutes = require("./routes/projectRoutes");
const leaveRoutes = require("./routes/leaveRoutes");
const payslipRoutes = require("./routes/payslipRoutes");
const attendanceRoutes = require("./routes/attendanceRoutes");
const reportRoutes = require("./routes/reportRoutes");
const grievanceRoutes = require("./routes/grievanceRoutes");
const cspRoutes = require("./routes/cspRoutes");
const { requireAuth } = require("./middleware/authMiddleware");
const { createSecurityMiddleware } = require("./middleware/securityMiddleware");
const connectDB = require("./config/db");
const { attachMongoRateLimiter } = require("./services/rateLimitService");

const app = express();
const security = createSecurityMiddleware();

app.disable("x-powered-by");
app.use(security.securityHeaders);
app.use(security.corsMiddleware);
app.use(security.requireTrustedOrigin);
app.use(express.json({ limit: "100kb", strict: true }));
app.use(cookieParser());

// Trust proxy for client IP resolution (production behind reverse proxy).
// Never trust arbitrary client-supplied forwarding headers directly.
if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", true);
}

app.get("/", (req, res) => {
  res.send("Employee Dashboard API Running...");
});

// Connect to MongoDB and attach the shared rate limiter after connectDB().
// Production: fails closed if MongoDB is unavailable at startup.
// Development/test: rate limiter attaches but middleware falls back to in-memory
// when NODE_ENV is not set or no shared limiter is available.
(async () => {
  try {
    if (process.env.NODE_ENV) {
      await connectDB();
    }
    await attachMongoRateLimiter(app, { env: process.env });
  } catch (err) {
    if (process.env.NODE_ENV !== "development" && process.env.NODE_ENV !== "test") {
      console.error(
        "❌ Failed to initialize MongoDB-backed rate limiter:",
        err.message,
      );
      process.exit(1);
    }
  }
})();

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/employees", employeeRoutes);
app.use("/api/v1/hr", hrRoutes);
app.use("/api/v1/leave", leaveRoutes);
app.use("/api/v1/payslips", payslipRoutes);
app.use("/api/v1/attendance", attendanceRoutes);
app.use("/api/v1/reports", reportRoutes);
app.use("/api/v1/grievances", grievanceRoutes);
app.use("/api/v1/csp", cspRoutes);
app.use("/api/v1", projectRoutes);
// Production writes remain closed until assignment ownership and target validation are implemented.
app.use("/api/v1/production", requireAuth, productionRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, code: "NOT_FOUND", message: "The requested resource was not found." });
});

app.use((error, _req, res, _next) => {
  const status = Number.isInteger(error?.status) && error.status >= 400 && error.status < 600
    ? error.status
    : error?.name === "ValidationError" || error?.name === "CastError"
      ? 400
      : error?.code === 11000
        ? 409
        : 500;
  if (status >= 500) {console.error("Request failed:", { name: error?.name || "Error", code: error?.code });}
  return res.status(status).json({
    success: false,
    code: status >= 500 ? "INTERNAL_ERROR" : (error?.code || "REQUEST_FAILED"),
    message: status >= 500
      ? "The request could not be completed."
      : status === 409
        ? "The request conflicts with current data."
        : "The request is invalid or not permitted.",
  });
});

module.exports = app;
