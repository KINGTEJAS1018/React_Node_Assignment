const { Workflow } = require('../src/models/workflow.model');

test('workflow model requires at least one approval step and accepts valid steps', () => {
  const invalid = new Workflow({ requestType: 'Leave', steps: [] }).validateSync();
  expect(invalid.errors.steps.message).toBe('At least one approval step is required');
  const valid = new Workflow({
    requestType: 'Leave',
    steps: [{ order: 1, approverType: 'ReportingManager', escalationTimeoutMinutes: 10 }],
  }).validateSync();
  expect(valid).toBeUndefined();
});
