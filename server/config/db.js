const mongoose = require("mongoose");

const DATABASE_NAME = "ems";

async function connectDB({
  mongooseClient = mongoose,
  env = process.env,
  logger = console,
} = {}) {
  const uri = env.MONGODB_URI;
  if (typeof uri !== "string" || uri.trim() === "") {
    const error = new Error("MONGODB_URI is not configured");
    error.code = "MONGODB_URI_MISSING";
    logger.error("MongoDB Connection Error:", {
      name: error.name,
      code: error.code,
    });
    throw error;
  }

  try {
    await mongooseClient.connect(uri, {
      dbName: DATABASE_NAME,
      autoIndex: false,
      autoCreate: false,
    });
    logger.info("✅ MongoDB Connected");
    return mongooseClient.connection;
  } catch (error) {
    logger.error("❌ MongoDB Connection Error:", {
      name: error?.name || "Error",
      code: error?.code,
    });
    throw error;
  }
}

module.exports = connectDB;
module.exports.DATABASE_NAME = DATABASE_NAME;
