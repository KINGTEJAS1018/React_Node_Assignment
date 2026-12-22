const mongoose = require('mongoose');
const { REQUEST_TYPES, APPROVER_TYPES } = require('./workflow.model');

const REQUEST_STATUSES = [
  'Pending',
  'Sent Back',
  'Approved',
  'Rejected',
  'Withdrawn',
  'Cancelled',
];

const LEAVE_TYPES = ['Casual', 'Annual', 'Sick'];

const requestStepSchema = new mongoose.Schema(
  {
    order: { type: Number, required: true },
    approverType: { type: String, enum: APPROVER_TYPES, required: true },
    approverRole: { type: String, default: null },
    approverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    escalationTimeoutMinutes: { type: Number, required: true },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected', 'Sent Back'],
      default: 'Pending',
    },
    actedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actedAt: { type: Date, default: null },
    comment: { type: String, default: null },
    escalated: { type: Boolean, default: false },
    onBehalfOf: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { _id: false }
);

const requestSchema = new mongoose.Schema(
  {
    requestNumber: { type: Number, required: true, unique: true },
    version: { type: Number, default: 0 },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: { type: String, enum: REQUEST_TYPES, required: true },
    status: { type: String, enum: REQUEST_STATUSES, default: 'Pending' },
    leaveType: { type: String, enum: [...LEAVE_TYPES, null], default: null },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    days: { type: Number, default: null },
    expenseDate: { type: Date, default: null },
    category: { type: String, trim: true, default: null },
    amount: { type: Number, default: null },
    reason: { type: String, required: true, trim: true },
    steps: { type: [requestStepSchema], default: [] },
    currentStepIndex: { type: Number, default: 0 },
    stepStartedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const Request = mongoose.model('Request', requestSchema);

module.exports = { Request, REQUEST_STATUSES, LEAVE_TYPES };
