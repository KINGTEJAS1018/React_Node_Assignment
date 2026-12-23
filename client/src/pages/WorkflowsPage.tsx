import React, { useState } from 'react';
import {
  useListWorkflowsQuery,
  useUpsertWorkflowMutation,
} from '../features/workflows/workflowsApi';
import { RequestType, WorkflowStep } from '../types/workflow.types';
import { useAppDispatch } from '../app/hooks';
import { showToast } from '../features/ui/uiSlice';
import { WorkflowBuilder } from '../components/organisms/WorkflowBuilder';
import { SkeletonLoader } from '../components/atoms/SkeletonLoader';
import { ErrorState } from '../components/molecules/ErrorState';
import { FilterBar } from '../components/molecules/FilterBar';
import { useFilters } from '../hooks/useFilters';
import { Badge } from '../components/atoms/Badge';
import { TypeChip } from '../components/molecules/TypeChip';
import { Button } from '../components/atoms/Button';

const INITIAL_FILTERS = {};

export const WorkflowsPage: React.FC = () => {
  const { data: workflows, isLoading, isError, refetch } = useListWorkflowsQuery();
  const [upsertWorkflow, { isLoading: isSaving }] = useUpsertWorkflowMutation();
  const [selectedType, setSelectedType] = useState<RequestType>('Leave');
  const { search, debouncedSearch, setSearch, resetFilters } =
    useFilters(INITIAL_FILTERS);
  const dispatch = useAppDispatch();

  if (isLoading) return <SkeletonLoader rows={4} />;
  if (isError) return <ErrorState message="Failed to load workflows." onRetry={refetch} />;

  const filteredWorkflows = (workflows || []).filter((wf) =>
    wf.requestType.toLowerCase().includes(debouncedSearch.toLowerCase())
  );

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

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Filter request types..."
        onReset={resetFilters}
      />

      <div className="grid-3">
        {filteredWorkflows.map((wf) => (
          <div key={wf.requestType} className="card">
            <div className="toolbar">
              <TypeChip type={wf.requestType} />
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
