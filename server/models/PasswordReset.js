const mongoose = require("mongoose");

const passwordResetSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  tokenHash: { type: String, required: true, select: false },
  createdAt: { type: Date, required: true, default: Date.now },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null },
  revokedAt: { type: Date, default: null },
}, {
  timestamps: false, strict: true, collection: "passwordresets", autoIndex: false, autoCreate: false,
});

passwordResetSchema.index({ tokenHash: 1 }, { unique: true, name: "tokenHash_1" });
passwordResetSchema.index({ userId: 1, usedAt: 1, revokedAt: 1, expiresAt: 1 }, { name: "user_reset_state" });

module.exports = mongoose.models.PasswordReset || mongoose.model("PasswordReset", passwordResetSchema);
