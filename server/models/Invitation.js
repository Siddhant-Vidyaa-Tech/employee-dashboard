const mongoose = require("mongoose");
const validator = require("validator");

const invitationSchema = new mongoose.Schema({
  emailNormalized: {
    type: String, required: true, trim: true, lowercase: true,
    validate: value => validator.isEmail(value),
  },
  tokenHash: { type: String, required: true, select: false },
  role: { type: String, enum: ["Admin", "HR", "Project Manager", "QC", "Employee"], required: true },
  inviterUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  employeeRecordId: { type: mongoose.Schema.Types.ObjectId, ref: "Employee" },
  displayName: { type: String, trim: true, maxlength: 120 },
  createdAt: { type: Date, required: true, default: Date.now },
  expiresAt: { type: Date, required: true },
  acceptedAt: { type: Date, default: null },
  revokedAt: { type: Date, default: null },
}, {
  timestamps: false, strict: true, collection: "invitations", autoIndex: false, autoCreate: false,
});

invitationSchema.index({ tokenHash: 1 }, { unique: true, name: "tokenHash_1" });
invitationSchema.index({ emailNormalized: 1, acceptedAt: 1, revokedAt: 1, expiresAt: 1 }, { name: "email_invitation_state" });
invitationSchema.index(
  { emailNormalized: 1 },
  { unique: true, name: "one_open_invitation_per_email", partialFilterExpression: { acceptedAt: null, revokedAt: null } }
);

module.exports = mongoose.models.Invitation || mongoose.model("Invitation", invitationSchema);
