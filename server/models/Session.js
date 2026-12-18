const mongoose = require("mongoose");

const sessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    tokenHash: { type: String, required: true, select: false },
    createdAt: { type: Date, required: true, default: Date.now },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    lastSeenAt: { type: Date, required: true, default: Date.now },
    metadata: {
      userAgent: { type: String, maxlength: 300 },
      ipPrefix: { type: String, maxlength: 64 },
    },
  },
  {
    timestamps: false,
    strict: true,
    collection: "sessions",
    autoIndex: false,
    autoCreate: false,
  }
);

sessionSchema.index({ tokenHash: 1 }, { unique: true, name: "tokenHash_1" });
sessionSchema.index({ userId: 1, revokedAt: 1, expiresAt: 1 }, { name: "userId_session_status" });

module.exports = mongoose.models.Session || mongoose.model("Session", sessionSchema);
