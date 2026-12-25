const mongoose = require('mongoose');

const securityAuditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    actorEmail: {
      type: String,
      trim: true,
    },
    actorRole: {
      type: String,
      trim: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    targetId: {
      type: String,
      trim: true,
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
    },
    ip: {
      type: String,
      trim: true,
    },
  },
  {
    collection: 'security_audit_logs',
    timestamps: true,
  }
);

securityAuditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('SecurityAuditLog', securityAuditLogSchema);
