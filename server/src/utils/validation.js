const { z } = require('zod');
const {
  REQUEST_TYPES,
  APPROVER_TYPES,
  CONDITION_FIELDS,
  CONDITION_OPERATORS,
} = require('../models/workflow.model');
const { LEAVE_TYPES } = require('../models/request.model');
const { ROLES } = require('../models/user.model');

const registerValidator = z.object({
  name: z.string().trim().min(2, 'Name must be between 2 and 100 characters').max(100),
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
});

const loginValidator = z.object({
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

const workflowStepSchema = z
  .object({
    order: z.number().int().min(1).optional(),
    approverType: z.enum(APPROVER_TYPES),
    approverRole: z.enum(['Manager', 'HR', 'Admin']).nullable().optional(),
    escalationTimeoutMinutes: z.number().int().min(1, 'Timeout must be at least 1 minute'),
    condition: z
      .object({
        field: z.enum(CONDITION_FIELDS).nullable().optional(),
        operator: z.enum(CONDITION_OPERATORS).nullable().optional(),
        value: z.number().min(0).nullable().optional(),
      })
      .nullable()
      .optional(),
  })
  .superRefine((step, ctx) => {
    if (step.approverType === 'Role' && !step.approverRole) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['approverRole'],
        message: 'Approver role is required when approverType is Role',
      });
    }
    if (step.condition?.field) {
      if (!step.condition.operator || step.condition.value === null || step.condition.value === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['condition'],
          message: 'Condition operator and value are required when condition field is set',
        });
      }
    }
  });

const upsertWorkflowValidator = z.object({
  steps: z.array(workflowStepSchema).min(1, 'Workflow must have at least one approval step'),
});

const createWorkflowValidator = z.object({
  requestType: z.enum(REQUEST_TYPES),
  steps: z.array(workflowStepSchema).min(1, 'Workflow must have at least one approval step'),
});

const createRequestValidator = z
  .object({
    type: z.enum(REQUEST_TYPES),
    leaveType: z.enum(LEAVE_TYPES).optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    expenseDate: z.string().optional(),
    category: z.string().trim().optional(),
    amount: z.number().positive('Amount must be greater than 0').optional(),
    reason: z.string().trim().min(3, 'Reason must be at least 3 characters').max(500),
    version: z.number().int().min(0).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'Leave' || data.type === 'Work From Home') {
      if (!data.startDate) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['startDate'], message: 'Start date is required' });
      }
      if (!data.endDate) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endDate'], message: 'End date is required' });
      }
      if (data.startDate && data.endDate && new Date(data.endDate) < new Date(data.startDate)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endDate'], message: 'End date cannot be before start date' });
      }
    }
    if (data.type === 'Leave' && !data.leaveType) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['leaveType'], message: 'Leave type is required' });
    }
    if (data.type === 'Expense Claim') {
      if (!data.expenseDate) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['expenseDate'], message: 'Expense date is required' });
      }
      if (!data.category || data.category.trim().length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['category'], message: 'Category is required' });
      }
      if (data.amount === undefined || data.amount <= 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['amount'], message: 'Amount must be greater than 0' });
      }
    }
  });

const updateUserValidator = z.object({
  role: z.enum(ROLES).optional(),
  managerId: z.string().nullable().optional(),
  leaveBalance: z.number().min(0, 'Leave balance cannot be negative').optional(),
});

const createManagerRequestValidator = z.object({
  requestedManagerId: z.string().min(1, 'Manager selection is required'),
  reason: z.string().trim().min(3, 'Reason must be at least 3 characters').max(500),
});

const decideManagerRequestValidator = z
  .object({
    decision: z.enum(['Approved', 'Rejected']),
    comment: z.string().trim().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'Rejected' && (!data.comment || data.comment.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['comment'],
        message: 'Comment is required when rejecting a manager request',
      });
    }
  });

const versionBodyValidator = z.object({
  version: z.number().int().min(0).optional(),
});

const requestActionValidator = z
  .object({
    action: z
      .enum(['approve', 'reject', 'send-back', 'send_back'])
      .transform((val) => (val === 'send_back' ? 'send-back' : val)),
    comment: z.string().trim().max(500).optional(),
    version: z.number().int().min(0).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      (data.action === 'reject' || data.action === 'send-back') &&
      (!data.comment || data.comment.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['comment'],
        message: 'Comment is required for reject and send-back actions',
      });
    }
  });

const createDelegationValidator = z
  .object({
    delegateId: z.string().min(1, 'Delegate user is required'),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().min(1, 'End date is required'),
  })
  .superRefine((data, ctx) => {
    if (new Date(data.endDate) < new Date(data.startDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'End date cannot be before start date',
      });
    }
  });

module.exports = {
  registerValidator,
  loginValidator,
  createWorkflowValidator,
  upsertWorkflowValidator,
  createRequestValidator,
  updateUserValidator,
  createManagerRequestValidator,
  decideManagerRequestValidator,
  versionBodyValidator,
  requestActionValidator,
  createDelegationValidator,
};
