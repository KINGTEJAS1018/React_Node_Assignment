const mongoose = require('mongoose');

const auditEntrySchema = new mongoose.Schema(
  {
    entityType: {
      type: String,
      enum: ['Request', 'ManagerChangeRequest'],
      required: true,
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    action: { type: String, required: true },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    onBehalfOfId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    comment: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const AuditEntry = mongoose.model('AuditEntry', auditEntrySchema);

module.exports = { AuditEntry };
