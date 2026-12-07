const mongoose = require("mongoose");

const SENSITIVE_FIELD_NAME = /(password|token|secret|credential|authorization|cookie|connection|string|uri|email|phone|address|salary|birth|name|employee(code|id)|bank|tax|ssn|passport|national|personal)/i;
const MAX_CHANGED_FIELDS = 25;

const redactedMetadataSchema = new mongoose.Schema(
  {
    // Field names only: no before/after values or free-form personal data.
    changedFieldNames: {
      type: [{ type: String, trim: true, maxlength: 80 }],
      validate: [
        {
          validator: (fields) => Array.isArray(fields) && fields.length <= MAX_CHANGED_FIELDS,
          message: `changedFieldNames cannot exceed ${MAX_CHANGED_FIELDS} entries`,
        },
        {
          validator: (fields) => fields.every((field) => !SENSITIVE_FIELD_NAME.test(field)),
          message: "changedFieldNames contains a prohibited personal or secret field",
        },
      ],
    },
    changeCount: { type: Number, min: 0, max: 1000, validate: Number.isInteger },
    contextCode: {
      type: String,
      trim: true,
      maxlength: 64,
      match: /^[A-Z0-9_.:-]+$/,
    },
  },
  { _id: false, strict: "throw" }
);

const auditLogSchema = new mongoose.Schema(
  {
    actorType: { type: String, required: true, enum: ["User", "System"], maxlength: 16 },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    action: { type: String, required: true, trim: true, maxlength: 80 },
    entityType: { type: String, required: true, trim: true, maxlength: 80 },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true },
    occurredAt: { type: Date, required: true, default: Date.now },
    correlationId: { type: String, trim: true, maxlength: 100 },
    outcome: { type: String, required: true, trim: true, maxlength: 40 },
    redactedChangeMetadata: { type: redactedMetadataSchema },
  },
  {
    timestamps: false,
    strict: true,
    collection: "auditlogs",
    autoIndex: false,
    autoCreate: false,
    // Append-only behavior, reader access, and retention require enforcement outside this schema.
  }
);

auditLogSchema.index({ entityType: 1, entityId: 1, occurredAt: -1 });
auditLogSchema.index({ actorUserId: 1, occurredAt: -1 });

module.exports = mongoose.models.AuditLog || mongoose.model("AuditLog", auditLogSchema);
module.exports.redactedMetadataSchema = redactedMetadataSchema;
module.exports.SENSITIVE_FIELD_NAME = SENSITIVE_FIELD_NAME;
