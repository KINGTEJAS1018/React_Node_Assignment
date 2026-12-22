const workflowService = require('../services/workflow.service');
const { sendSuccess } = require('../utils/response');

async function listWorkflows(_req, res, next) {
  try {
    const workflows = await workflowService.listWorkflows();
    return sendSuccess(res, workflows);
  } catch (err) {
    return next(err);
  }
}

async function getWorkflow(req, res, next) {
  try {
    const workflow = await workflowService.getWorkflowByIdOrType(req.params.id);
    return sendSuccess(res, workflow);
  } catch (err) {
    return next(err);
  }
}

async function createWorkflow(req, res, next) {
  try {
    const workflow = await workflowService.upsertWorkflow(
      req.body.requestType,
      req.body.steps,
      req.user.id
    );
    return sendSuccess(res, workflow, 201);
  } catch (err) {
    return next(err);
  }
}

async function upsertWorkflow(req, res, next) {
  try {
    const workflow = await workflowService.updateWorkflowByIdOrType(
      req.params.id,
      req.body.steps,
      req.user.id
    );
    return sendSuccess(res, workflow);
  } catch (err) {
    return next(err);
  }
}

module.exports = { listWorkflows, getWorkflow, createWorkflow, upsertWorkflow };
