const path = require("path");
const mongoose = require("mongoose");
const connectDB = require("./config/db");

function buildSafeConnectionDiagnostic({ env = process.env, dotenvParsed = {}, cwd = process.cwd() } = {}) {
  const inheritedMongoUri = Object.prototype.hasOwnProperty.call(env, "MONGODB_URI");
  const mongoUriSource = inheritedMongoUri
    ? "inherited process environment"
    : dotenvParsed.MONGODB_URI
      ? path.resolve(cwd, ".env")
      : "not configured";

  try {
    const parsedUri = new URL(env.MONGODB_URI);
    const database = decodeURIComponent(
      parsedUri.pathname.split("/").filter(Boolean)[0] || ""
    );
    return {
      source: mongoUriSource,
      hostname: parsedUri.hostname,
      database,
      usernameConfigured: Boolean(parsedUri.username),
      authSourceSet: parsedUri.searchParams.has("authSource"),
    };
  } catch {
    return {
      source: mongoUriSource,
      hostname: "unavailable",
      database: "unavailable",
      usernameConfigured: false,
      authSourceSet: false,
    };
  }
}

function loadEnvironmentAndReportConfiguration() {
  const dotenvResult = require("dotenv").config({ quiet: true });
  console.info("MongoDB connection configuration:", buildSafeConnectionDiagnostic({
    env: process.env,
    dotenvParsed: dotenvResult.parsed || {},
  }));
}

async function startServer({
  app = require("./app"),
  databaseConnector = connectDB,
  port = process.env.PORT || 5000,
  logger = console,
} = {}) {
  await databaseConnector();
  return app.listen(port, () => {
    logger.log(`Server running on port ${port}`);
  });
}

if (require.main === module) {
  loadEnvironmentAndReportConfiguration();
  let serverInstance = null;
  startServer()
    .then((instance) => {
      serverInstance = instance;
    })
    .catch((error) => {
      console.error("Server startup failed:", {
        name: error?.name || "Error",
        code: error?.code,
      });
      // Fail closed: exit with non-zero code so the platform (Render) can
      // restart or mark the service as unhealthy.
      process.exitCode = 1;
    });

  async function gracefulShutdown(signal) {
    console.info(`Received ${signal} — shutting down gracefully...`);
    try {
      if (serverInstance) {
        serverInstance.close(() => {
          console.info("HTTP server closed.");
        });
      }
      await mongoose.connection.close();
      console.info("MongoDB connection closed.");
    } catch (error) {
      console.error("Error during graceful shutdown:", {
        name: error?.name || "Error",
        code: error?.code,
      });
    } finally {
      process.exit(0);
    }
  }

  process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
  process.on("SIGINT", () => gracefulShutdown("SIGINT"));
}

module.exports = { startServer, loadEnvironmentAndReportConfiguration, buildSafeConnectionDiagnostic };
