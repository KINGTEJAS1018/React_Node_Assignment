const mongoose = require('mongoose');

const REQUEST_TYPES = ['Leave', 'Work From Home', 'Expense Claim'];
const APPROVER_TYPES = ['ReportingManager', 'Role'];
const CONDITION_FIELDS = ['days', 'amount'];
const CONDITION_OPERATORS = ['gt', 'gte', 'lt', 'lte'];

const workflowStepSchema = new mongoose.Schema(
  {
    order: { type: Number, required: true, min: 1 },
    approverType: { type: String, enum: APPROVER_TYPES, required: true },
    approverRole: {
      type: String,
      enum: ['Manager', 'HR', 'Admin', null],
      default: null,
    },
    escalationTimeoutMinutes: { type: Number, required: true, min: 1 },
    condition: {
      field: { type: String, enum: [...CONDITION_FIELDS, null], default: null },
      operator: { type: String, enum: [...CONDITION_OPERATORS, null], default: null },
      value: { type: Number, default: null },
    },
  },
  { _id: false }
);

const workflowSchema = new mongoose.Schema(
  {
    requestType: {
      type: String,
      enum: REQUEST_TYPES,
      required: true,
      unique: true,
    },
    steps: {
      type: [workflowStepSchema],
      validate: [(arr) => arr.length >= 1, 'At least one approval step is required'],
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

const Workflow = mongoose.model('Workflow', workflowSchema);

module.exports = {
  Workflow,
  REQUEST_TYPES,
  APPROVER_TYPES,
  CONDITION_FIELDS,
  CONDITION_OPERATORS,
};
