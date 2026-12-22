const { Workflow, REQUEST_TYPES } = require('../models/workflow.model');
const ApiError = require('../utils/ApiError');

function isObjectIdLike(val) {
  return typeof val === 'string' && /^[0-9a-fA-F]{24}$/.test(val);
}

function mapWorkflow(wf) {
  return {
    id: String(wf._id),
    requestType: wf.requestType,
    steps: wf.steps.map((s) => ({
      order: s.order,
      approverType: s.approverType,
      approverRole: s.approverRole ?? null,
      escalationTimeoutMinutes: s.escalationTimeoutMinutes,
      condition: s.condition?.field
        ? {
            field: s.condition.field,
            operator: s.condition.operator,
            value: s.condition.value,
          }
        : null,
    })),
    updatedAt: wf.updatedAt,
  };
}

async function listWorkflows() {
  const docs = await Workflow.find().sort({ requestType: 1 });
  const byType = new Map(docs.map((d) => [d.requestType, mapWorkflow(d)]));

  return REQUEST_TYPES.map(
    (requestType) =>
      byType.get(requestType) || {
        id: null,
        requestType,
        steps: [],
        updatedAt: null,
      }
  );
}

async function getWorkflowByType(requestType) {
  if (!REQUEST_TYPES.includes(requestType)) {
    throw new ApiError(400, 'INVALID_REQUEST_TYPE', 'Invalid request type');
  }
  const wf = await Workflow.findOne({ requestType });
  if (!wf) {
    return { id: null, requestType, steps: [], updatedAt: null };
  }
  return mapWorkflow(wf);
}

async function getWorkflowByIdOrType(idOrType) {
  if (REQUEST_TYPES.includes(idOrType)) {
    return getWorkflowByType(idOrType);
  }
  if (!isObjectIdLike(idOrType)) {
    throw new ApiError(400, 'INVALID_REQUEST_TYPE', 'Invalid workflow identifier or request type');
  }
  const wf = await Workflow.findById(idOrType);
  if (!wf) {
    throw new ApiError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
  }
  return mapWorkflow(wf);
}

async function updateWorkflowByIdOrType(idOrType, steps, adminId) {
  if (REQUEST_TYPES.includes(idOrType)) {
    return upsertWorkflow(idOrType, steps, adminId);
  }
  if (!isObjectIdLike(idOrType)) {
    throw new ApiError(400, 'INVALID_REQUEST_TYPE', 'Invalid workflow identifier or request type');
  }
  const existing = await Workflow.findById(idOrType);
  if (!existing) {
    throw new ApiError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
  }
  return upsertWorkflow(existing.requestType, steps, adminId);
}

async function upsertWorkflow(requestType, steps, adminId) {
  if (!REQUEST_TYPES.includes(requestType)) {
    throw new ApiError(400, 'INVALID_REQUEST_TYPE', 'Invalid request type');
  }

  const normalizedSteps = steps.map((step, idx) => ({
    order: idx + 1,
    approverType: step.approverType,
    approverRole: step.approverType === 'Role' ? step.approverRole : null,
    escalationTimeoutMinutes: step.escalationTimeoutMinutes,
    condition: step.condition?.field
      ? {
          field: step.condition.field,
          operator: step.condition.operator,
          value: step.condition.value,
        }
      : { field: null, operator: null, value: null },
  }));

  const updated = await Workflow.findOneAndUpdate(
    { requestType },
    { requestType, steps: normalizedSteps, updatedBy: adminId },
    { new: true, upsert: true, runValidators: true }
  );

  return mapWorkflow(updated);
}

function matchesCondition(condition, context) {
  if (!condition || !condition.field) return true;
  const actual = context[condition.field];
  if (actual === undefined || actual === null) return false;
  const target = condition.value;

  switch (condition.operator) {
    case 'gt':
      return actual > target;
    case 'gte':
      return actual >= target;
    case 'lt':
      return actual < target;
    case 'lte':
      return actual <= target;
    default:
      return false;
  }
}

async function evaluateWorkflow(requestType, context) {
  const wf = await Workflow.findOne({ requestType });
  if (!wf || !wf.steps.length) {
    throw new ApiError(
      400,
      'WORKFLOW_NOT_CONFIGURED',
      `No approval workflow is configured for ${requestType}`
    );
  }

  const sorted = [...wf.steps].sort((a, b) => a.order - b.order);
  const matching = sorted.filter((s) => matchesCondition(s.condition, context));

  if (!matching.length) {
    throw new ApiError(
      400,
      'NO_MATCHING_STEPS',
      `No workflow approval steps match this ${requestType} request`
    );
  }

  return matching;
}

module.exports = {
  listWorkflows,
  getWorkflowByType,
  getWorkflowByIdOrType,
  upsertWorkflow,
  updateWorkflowByIdOrType,
  evaluateWorkflow,
  matchesCondition,
  mapWorkflow,
};
