import React, { useEffect, useState } from 'react';
import {
  ApproverType,
  ConditionField,
  ConditionOperator,
  RequestType,
  WorkflowStep,
} from '../../types/workflow.types';
import { Button } from '../atoms/Button';

interface WorkflowBuilderProps {
  requestType: RequestType;
  initialSteps: WorkflowStep[];
  isSaving: boolean;
  onSave: (steps: WorkflowStep[]) => void;
}

type TimeoutUnit = 'minutes' | 'hours';

function timeoutUnitFor(minutes: number): TimeoutUnit {
  return minutes >= 60 && minutes % 60 === 0 ? 'hours' : 'minutes';
}

function emptyStep(): WorkflowStep {
  return {
    approverType: 'ReportingManager',
    approverRole: null,
    escalationTimeoutMinutes: 720,
    condition: null,
  };
}

export const WorkflowBuilder: React.FC<WorkflowBuilderProps> = ({
  requestType,
  initialSteps,
  isSaving,
  onSave,
}) => {
  const [steps, setSteps] = useState<WorkflowStep[]>(
    initialSteps.length ? initialSteps : [emptyStep()]
  );
  const [timeoutUnits, setTimeoutUnits] = useState<TimeoutUnit[]>(
    (initialSteps.length ? initialSteps : [emptyStep()]).map((step) =>
      timeoutUnitFor(step.escalationTimeoutMinutes)
    )
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const nextSteps = initialSteps.length ? initialSteps : [emptyStep()];
    setSteps(nextSteps);
    setTimeoutUnits(nextSteps.map((step) => timeoutUnitFor(step.escalationTimeoutMinutes)));
    setError(null);
  }, [requestType, initialSteps]);

  function validateSteps(list: WorkflowStep[]): string | null {
    if (list.length === 0) return 'At least one approval step is required.';
    for (const step of list) {
      if (!Number.isInteger(step.escalationTimeoutMinutes) || step.escalationTimeoutMinutes < 1) {
        return 'Escalation timeout must be at least 1 minute.';
      }
      if (step.approverType === 'Role' && !step.approverRole) {
        return 'Please select a role for each Role-based step.';
      }
    }
    return null;
  }

  const validationError = validateSteps(steps);
  const displayError = error || validationError;

  function updateStep(index: number, patch: Partial<WorkflowStep>) {
    setError(null);
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  function updateTimeoutUnit(index: number, unit: TimeoutUnit) {
    setError(null);
    setTimeoutUnits((prev) => prev.map((value, i) => (i === index ? unit : value)));
  }

  function moveStep(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    setError(null);
    setSteps((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
    setTimeoutUnits((prev) => {
      const copy = [...prev];
      const [unit] = copy.splice(index, 1);
      copy.splice(target, 0, unit);
      return copy;
    });
  }

  function removeStep(index: number) {
    setError(null);
    setSteps((prev) => prev.filter((_, i) => i !== index));
    setTimeoutUnits((prev) => prev.filter((_, i) => i !== index));
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const err = validateSteps(steps);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    onSave(steps);
  }

  return (
    <form onSubmit={handleSave} className="card" noValidate>
      <div className="toolbar">
        <h2>{requestType} Workflow</h2>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setError(null);
            setSteps((prev) => [...prev, emptyStep()]);
            setTimeoutUnits((prev) => [...prev, timeoutUnitFor(emptyStep().escalationTimeoutMinutes)]);
          }}
        >
          + Add Step
        </Button>
      </div>

      {displayError && (
        <div className="form-error" role="alert">
          {displayError}
        </div>
      )}

      {steps.map((step, idx) => (
        <div key={idx} className="step-row">
          <div className="step-header">
            <strong>Step {idx + 1}</strong>
            <div className="pagination-controls">
              <Button
                type="button"
                variant="secondary"
                disabled={idx === 0}
                onClick={() => moveStep(idx, -1)}
              >
                Up
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={idx === steps.length - 1}
                onClick={() => moveStep(idx, 1)}
              >
                Down
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={steps.length <= 1}
                onClick={() => removeStep(idx)}
              >
                Remove
              </Button>
            </div>
          </div>

          <div className="grid-3">
            <div className="form-field">
              <label className="form-label" htmlFor={`approver-type-${idx}`}>
                Approver
              </label>
              <select
                id={`approver-type-${idx}`}
                className="form-input"
                value={step.approverType}
                onChange={(e) => {
                  const approverType = e.target.value as ApproverType;
                  updateStep(idx, {
                    approverType,
                    approverRole: approverType === 'Role' ? 'HR' : null,
                  });
                }}
              >
                <option value="ReportingManager">Reporting Manager</option>
                <option value="Role">Role</option>
              </select>
            </div>

            {step.approverType === 'Role' && (
              <div className="form-field">
                <label className="form-label" htmlFor={`approver-role-${idx}`}>
                  Role
                </label>
                <select
                  id={`approver-role-${idx}`}
                  className="form-input"
                  value={step.approverRole || 'HR'}
                  onChange={(e) =>
                    updateStep(idx, {
                      approverRole: e.target.value as 'Manager' | 'HR' | 'Admin',
                    })
                  }
                >
                  <option value="Manager">Manager</option>
                  <option value="HR">HR</option>
                  <option value="Admin">Admin</option>
                </select>
              </div>
            )}

            <div className="form-field">
              <label className="form-label" htmlFor={`timeout-${idx}`}>
                Timeout (minutes)
              </label>
              <div className="pagination-controls">
                <input
                  id={`timeout-${idx}`}
                  type="number"
                  min={timeoutUnits[idx] === 'hours' ? 1 / 60 : 1}
                  step={timeoutUnits[idx] === 'hours' ? 'any' : 1}
                  className="form-input"
                  value={step.escalationTimeoutMinutes / (timeoutUnits[idx] === 'hours' ? 60 : 1)}
                  onChange={(e) =>
                    updateStep(idx, {
                      escalationTimeoutMinutes:
                        (Number(e.target.value) || 0) * (timeoutUnits[idx] === 'hours' ? 60 : 1),
                    })
                  }
                />
                <div className="form-field">
                  <label className="form-label" htmlFor={`timeout-unit-${idx}`}>
                    Entry Unit
                  </label>
                  <select
                    id={`timeout-unit-${idx}`}
                    className="form-input"
                    value={timeoutUnits[idx]}
                    onChange={(e) => updateTimeoutUnit(idx, e.target.value as TimeoutUnit)}
                  >
                    <option value="minutes">Minutes</option>
                    <option value="hours">Hours</option>
                  </select>
                  <span className="page-meta">Value is entered in the selected unit and saved in minutes.</span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid-3">
            <div className="form-field">
              <label className="form-label" htmlFor={`cond-field-${idx}`}>
                Condition Field
              </label>
              <select
                id={`cond-field-${idx}`}
                className="form-input"
                value={step.condition?.field || ''}
                onChange={(e) => {
                  const field = (e.target.value || null) as ConditionField | null;
                  updateStep(idx, {
                    condition: field
                      ? {
                          field,
                          operator: step.condition?.operator || 'gt',
                          value: step.condition?.value ?? 3,
                        }
                      : null,
                  });
                }}
              >
                <option value="">Always apply</option>
                <option value="days">Days</option>
                <option value="amount">Amount</option>
              </select>
            </div>

            {step.condition?.field && (
              <>
                <div className="form-field">
                  <label className="form-label" htmlFor={`cond-op-${idx}`}>
                    Operator
                  </label>
                  <select
                    id={`cond-op-${idx}`}
                    className="form-input"
                    value={step.condition.operator || 'gt'}
                    onChange={(e) =>
                      updateStep(idx, {
                        condition: {
                          ...step.condition!,
                          operator: e.target.value as ConditionOperator,
                        },
                      })
                    }
                  >
                    <option value="gt">&gt;</option>
                    <option value="gte">&gt;=</option>
                    <option value="lt">&lt;</option>
                    <option value="lte">&lt;=</option>
                  </select>
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor={`cond-val-${idx}`}>
                    Value
                  </label>
                  <input
                    id={`cond-val-${idx}`}
                    type="number"
                    min={0}
                    className="form-input"
                    value={step.condition.value ?? 0}
                    onChange={(e) =>
                      updateStep(idx, {
                        condition: {
                          ...step.condition!,
                          value: Number(e.target.value),
                        },
                      })
                    }
                  />
                </div>
              </>
            )}
          </div>
        </div>
      ))}

      <Button type="submit" disabled={isSaving || Boolean(validationError)}>
        {isSaving ? 'Saving...' : 'Save Workflow'}
      </Button>
    </form>
  );
};
