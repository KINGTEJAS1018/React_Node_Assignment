const {
  REQUEST_TYPES,
  APPROVER_TYPES,
  CONDITION_FIELDS,
  CONDITION_OPERATORS,
} = require('../models/workflow.model');
const { LEAVE_TYPES } = require('../models/request.model');
const { ROLES } = require('../models/user.model');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

function isValidDateString(val) {
  if (!isNonEmptyString(val)) return false;
  const d = new Date(val);
  return !Number.isNaN(d.getTime());
}

function isIntMin(val, min) {
  return typeof val === 'number' && Number.isInteger(val) && val >= min;
}

function registerValidator(body) {
  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (name.length < 2 || name.length > 100) {
    errors.push({ field: 'name', message: 'Name must be between 2 and 100 characters' });
  }
  if (!EMAIL_REGEX.test(email)) {
    errors.push({ field: 'email', message: 'Invalid email address' });
  }
  if (password.length < 6 || password.length > 100) {
    errors.push({ field: 'password', message: 'Password must be at least 6 characters' });
  }

  return { errors, data: { name, email, password } };
}

function loginValidator(body) {
  const errors = [];
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!EMAIL_REGEX.test(email)) {
    errors.push({ field: 'email', message: 'Invalid email address' });
  }
  if (password.length < 1) {
    errors.push({ field: 'password', message: 'Password is required' });
  }

  return { errors, data: { email, password } };
}

function validateWorkflowSteps(steps, errors) {
  if (!Array.isArray(steps) || steps.length < 1) {
    errors.push({ field: 'steps', message: 'Workflow must have at least one approval step' });
    return [];
  }

  return steps.map((rawStep, idx) => {
    const step = rawStep && typeof rawStep === 'object' ? rawStep : {};
    const prefix = `steps.${idx}`;

    if (step.order !== undefined && !isIntMin(step.order, 1)) {
      errors.push({ field: `${prefix}.order`, message: 'Step order must be a positive integer' });
    }
    if (!APPROVER_TYPES.includes(step.approverType)) {
      errors.push({ field: `${prefix}.approverType`, message: 'Invalid approver type' });
    }
    if (step.approverType === 'Role') {
      if (!['Manager', 'HR', 'Admin'].includes(step.approverRole)) {
        errors.push({
          field: `${prefix}.approverRole`,
          message: 'Approver role is required when approverType is Role',
        });
      }
    } else if (step.approverRole !== undefined && step.approverRole !== null && !['Manager', 'HR', 'Admin'].includes(step.approverRole)) {
      errors.push({ field: `${prefix}.approverRole`, message: 'Invalid approver role' });
    }

    if (!isIntMin(step.escalationTimeoutMinutes, 1)) {
      errors.push({
        field: `${prefix}.escalationTimeoutMinutes`,
        message: 'Timeout must be at least 1 minute',
      });
    }

    let normalizedCondition = null;
    if (step.condition && typeof step.condition === 'object' && step.condition.field) {
      const { field, operator, value } = step.condition;
      if (!CONDITION_FIELDS.includes(field)) {
        errors.push({ field: `${prefix}.condition`, message: 'Invalid condition field' });
      } else if (
        !CONDITION_OPERATORS.includes(operator) ||
        typeof value !== 'number' ||
        Number.isNaN(value) ||
        value < 0
      ) {
        errors.push({
          field: `${prefix}.condition`,
          message: 'Condition operator and non-negative value are required when condition field is set',
        });
      } else {
        normalizedCondition = { field, operator, value };
      }
    }

    return {
      order: step.order,
      approverType: step.approverType,
      approverRole: step.approverType === 'Role' ? step.approverRole : null,
      escalationTimeoutMinutes: step.escalationTimeoutMinutes,
      condition: normalizedCondition,
    };
  });
}

function upsertWorkflowValidator(body) {
  const errors = [];
  const steps = validateWorkflowSteps(body.steps, errors);
  return { errors, data: { steps } };
}

function createWorkflowValidator(body) {
  const errors = [];
  if (!REQUEST_TYPES.includes(body.requestType)) {
    errors.push({ field: 'requestType', message: 'Invalid request type' });
  }
  const steps = validateWorkflowSteps(body.steps, errors);
  return { errors, data: { requestType: body.requestType, steps } };
}

function createRequestValidator(body) {
  const errors = [];
  const type = body.type;
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

  if (!REQUEST_TYPES.includes(type)) {
    errors.push({ field: 'type', message: 'Invalid request type' });
  }
  if (reason.length < 3 || reason.length > 500) {
    errors.push({ field: 'reason', message: 'Reason must be between 3 and 500 characters' });
  }

  const data = { type, reason };
  if (body.version !== undefined) {
    if (!isIntMin(body.version, 0)) {
      errors.push({ field: 'version', message: 'Version must be a non-negative integer' });
    } else {
      data.version = body.version;
    }
  }

  if (type === 'Leave' || type === 'Work From Home') {
    if (!isValidDateString(body.startDate)) {
      errors.push({ field: 'startDate', message: 'Start date is required' });
    } else {
      data.startDate = body.startDate;
    }
    if (!isValidDateString(body.endDate)) {
      errors.push({ field: 'endDate', message: 'End date is required' });
    } else {
      data.endDate = body.endDate;
    }
    if (
      isValidDateString(body.startDate) &&
      isValidDateString(body.endDate) &&
      new Date(body.endDate) < new Date(body.startDate)
    ) {
      errors.push({ field: 'endDate', message: 'End date cannot be before start date' });
    }
  }

  if (type === 'Leave') {
    if (!LEAVE_TYPES.includes(body.leaveType)) {
      errors.push({ field: 'leaveType', message: 'Leave type is required' });
    } else {
      data.leaveType = body.leaveType;
    }
  }

  if (type === 'Expense Claim') {
    if (!isValidDateString(body.expenseDate)) {
      errors.push({ field: 'expenseDate', message: 'Expense date is required' });
    } else {
      data.expenseDate = body.expenseDate;
    }
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    if (category.length < 2) {
      errors.push({ field: 'category', message: 'Category is required' });
    } else {
      data.category = category;
    }
    if (typeof body.amount !== 'number' || Number.isNaN(body.amount) || body.amount <= 0) {
      errors.push({ field: 'amount', message: 'Amount must be greater than 0' });
    } else {
      data.amount = body.amount;
    }
  }

  return { errors, data };
}

function updateUserValidator(body) {
  const errors = [];
  const data = {};

  if (body.role !== undefined) {
    if (!ROLES.includes(body.role)) {
      errors.push({ field: 'role', message: 'Invalid role' });
    } else {
      data.role = body.role;
    }
  }

  if (body.managerId !== undefined) {
    if (body.managerId !== null && typeof body.managerId !== 'string') {
      errors.push({ field: 'managerId', message: 'Invalid managerId' });
    } else {
      data.managerId = body.managerId;
    }
  }

  if (body.leaveBalance !== undefined) {
    if (typeof body.leaveBalance !== 'number' || Number.isNaN(body.leaveBalance) || body.leaveBalance < 0) {
      errors.push({ field: 'leaveBalance', message: 'Leave balance cannot be negative' });
    } else {
      data.leaveBalance = body.leaveBalance;
    }
  }

  return { errors, data };
}

function createManagerRequestValidator(body) {
  const errors = [];
  const requestedManagerId =
    typeof body.requestedManagerId === 'string' ? body.requestedManagerId.trim() : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

  if (!requestedManagerId) {
    errors.push({ field: 'requestedManagerId', message: 'Manager selection is required' });
  }
  if (reason.length < 3 || reason.length > 500) {
    errors.push({ field: 'reason', message: 'Reason must be between 3 and 500 characters' });
  }

  return { errors, data: { requestedManagerId, reason } };
}

function decideManagerRequestValidator(body) {
  const errors = [];
  const decision = body.decision;
  const comment = typeof body.comment === 'string' ? body.comment.trim() : undefined;

  if (!['Approved', 'Rejected'].includes(decision)) {
    errors.push({ field: 'decision', message: 'Decision must be Approved or Rejected' });
  }
  if (comment !== undefined && comment.length > 500) {
    errors.push({ field: 'comment', message: 'Comment must be 500 characters or fewer' });
  }
  if (decision === 'Rejected' && (!comment || comment.length === 0)) {
    errors.push({
      field: 'comment',
      message: 'Comment is required when rejecting a manager request',
    });
  }

  return { errors, data: { decision, comment } };
}

function versionBodyValidator(body) {
  const errors = [];
  const data = {};
  if (body.version !== undefined) {
    if (!isIntMin(body.version, 0)) {
      errors.push({ field: 'version', message: 'Version must be a non-negative integer' });
    } else {
      data.version = body.version;
    }
  }
  return { errors, data };
}

function commentActionValidator(body) {
  const errors = [];
  const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
  if (comment.length < 1 || comment.length > 500) {
    errors.push({ field: 'comment', message: 'Comment is required' });
  }
  const data = { comment };
  if (body.version !== undefined) {
    if (!isIntMin(body.version, 0)) {
      errors.push({ field: 'version', message: 'Version must be a non-negative integer' });
    } else {
      data.version = body.version;
    }
  }
  return { errors, data };
}

function requestActionValidator(body) {
  const errors = [];
  const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : '';
  const comment = typeof body.comment === 'string' ? body.comment.trim() : '';

  if (!['approve', 'reject', 'send-back', 'send_back'].includes(action)) {
    errors.push({ field: 'action', message: 'Action must be approve, reject, or send-back' });
  }

  if (['reject', 'send-back', 'send_back'].includes(action)) {
    if (comment.length < 1 || comment.length > 500) {
      errors.push({ field: 'comment', message: 'Comment is required' });
    }
  } else if (comment.length > 500) {
    errors.push({ field: 'comment', message: 'Comment must be 500 characters or fewer' });
  }

  const data = {
    action: action === 'send_back' ? 'send-back' : action,
    ...(comment ? { comment } : {}),
  };

  if (body.version !== undefined) {
    if (!isIntMin(body.version, 0)) {
      errors.push({ field: 'version', message: 'Version must be a non-negative integer' });
    } else {
      data.version = body.version;
    }
  }

  return { errors, data };
}

function createDelegationValidator(body) {
  const errors = [];
  const delegateId = typeof body.delegateId === 'string' ? body.delegateId.trim() : '';
  const startDate = typeof body.startDate === 'string' ? body.startDate : '';
  const endDate = typeof body.endDate === 'string' ? body.endDate : '';

  if (!delegateId) {
    errors.push({ field: 'delegateId', message: 'Delegate user is required' });
  }
  if (!isValidDateString(startDate)) {
    errors.push({ field: 'startDate', message: 'Start date is required' });
  }
  if (!isValidDateString(endDate)) {
    errors.push({ field: 'endDate', message: 'End date is required' });
  }
  if (
    isValidDateString(startDate) &&
    isValidDateString(endDate) &&
    new Date(endDate) < new Date(startDate)
  ) {
    errors.push({ field: 'endDate', message: 'End date cannot be before start date' });
  }

  return { errors, data: { delegateId, startDate, endDate } };
}

module.exports = {
  registerValidator,
  loginValidator,
  upsertWorkflowValidator,
  createWorkflowValidator,
  createRequestValidator,
  updateUserValidator,
  createManagerRequestValidator,
  decideManagerRequestValidator,
  versionBodyValidator,
  commentActionValidator,
  requestActionValidator,
  createDelegationValidator,
};
