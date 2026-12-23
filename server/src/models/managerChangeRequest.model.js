const mongoose = require('mongoose');

const managerChangeRequestSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    requestedManagerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reason: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewComment: { type: String, default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

managerChangeRequestSchema.index(
  { employeeId: 1 },
  { unique: true, partialFilterExpression: { status: 'Pending' } }
);

const ManagerChangeRequest = mongoose.model(
  'ManagerChangeRequest',
  managerChangeRequestSchema
);

module.exports = { ManagerChangeRequest };
