import React, { useState } from 'react';
import {
  useListWorkflowsQuery,
  useUpsertWorkflowMutation,
} from '../features/workflows/workflowsApi';
import { RequestType, WorkflowStep } from '../types/workflow.types';
import { useAppDispatch } from '../app/hooks';
import { showToast } from '../features/ui/uiSlice';
import { WorkflowBuilder } from '../components/organisms/WorkflowBuilder';
import { Spinner } from '../components/atoms/Spinner';
import { Badge } from '../components/atoms/Badge';
import { Button } from '../components/atoms/Button';

export const WorkflowsPage: React.FC = () => {
  const { data: workflows, isLoading } = useListWorkflowsQuery();
  const [upsertWorkflow, { isLoading: isSaving }] = useUpsertWorkflowMutation();
  const [selectedType, setSelectedType] = useState<RequestType>('Leave');
  const dispatch = useAppDispatch();

  if (isLoading) return <Spinner label="Loading workflows..." />;

  const activeWorkflow = workflows?.find((w) => w.requestType === selectedType);

  async function handleSave(steps: WorkflowStep[]) {
    try {
      await upsertWorkflow({ requestType: selectedType, steps }).unwrap();
      dispatch(
        showToast({ type: 'success', message: `${selectedType} workflow saved` })
      );
    } catch {
      // Handled globally
    }
  }

  return (
    <section className="stack">
      <div className="page-header">
        <div>
          <div className="breadcrumb">ApproveIt / Admin / Workflows</div>
          <h1 className="page-title">Approval Workflows</h1>
          <p className="page-meta">
            Configure ordered approval steps, conditions, and escalation timeouts.
          </p>
        </div>
      </div>

      <div className="grid-3">
        {(workflows || []).map((wf) => (
          <div key={wf.requestType} className="card">
            <div className="toolbar">
              <strong>{wf.requestType}</strong>
              <Badge variant={wf.steps.length ? 'success' : 'warning'}>
                {wf.steps.length} {wf.steps.length === 1 ? 'step' : 'steps'}
              </Badge>
            </div>
            <p className="page-meta">
              {wf.steps.length
                ? wf.steps
                    .map((s) =>
                      s.approverType === 'ReportingManager'
                        ? 'Manager'
                        : s.approverRole
                    )
                    .join(' → ')
                : 'Not configured'}
            </p>
            <Button
              type="button"
              variant={selectedType === wf.requestType ? 'primary' : 'secondary'}
              onClick={() => setSelectedType(wf.requestType)}
            >
              Configure
            </Button>
          </div>
        ))}
      </div>

      <WorkflowBuilder
        requestType={selectedType}
        initialSteps={activeWorkflow?.steps || []}
        isSaving={isSaving}
        onSave={handleSave}
      />
    </section>
  );
};
