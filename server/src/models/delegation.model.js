const mongoose = require('mongoose');

const delegationSchema = new mongoose.Schema(
  {
    delegatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    delegateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const Delegation = mongoose.model('Delegation', delegationSchema);

module.exports = { Delegation };
