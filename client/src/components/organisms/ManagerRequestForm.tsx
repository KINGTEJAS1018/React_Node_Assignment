import React, { useState } from 'react';
import { ManagerOption } from '../../types/user.types';
import { FormField } from '../molecules/FormField';
import { Button } from '../atoms/Button';

interface ManagerRequestFormProps {
  managers: ManagerOption[];
  hasPendingRequest: boolean;
  isSubmitting: boolean;
  onSubmit: (payload: { requestedManagerId: string; reason: string }) => Promise<void>;
}

export const ManagerRequestForm: React.FC<ManagerRequestFormProps> = ({
  managers,
  hasPendingRequest,
  isSubmitting,
  onSubmit,
}) => {
  const [requestedManagerId, setRequestedManagerId] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (hasPendingRequest) {
    return (
      <div className="card">
        <h3>Request Reporting Manager</h3>
        <p className="page-meta">
          You already have a pending manager-change request awaiting Admin approval.
        </p>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!requestedManagerId) {
      setError('Please select a manager');
      return;
    }
    if (reason.trim().length < 3) {
      setError('Reason must be at least 3 characters');
      return;
    }
    setError(null);
    await onSubmit({ requestedManagerId, reason: reason.trim() });
    setRequestedManagerId('');
    setReason('');
  }

  return (
    <form onSubmit={handleSubmit} className="card" noValidate>
      <h3>Request Reporting Manager Change</h3>
      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}
      <div className="form-field">
        <label className="form-label" htmlFor="mgr-select">
          Select Manager
        </label>
        <select
          id="mgr-select"
          className="form-input"
          value={requestedManagerId}
          onChange={(e) => setRequestedManagerId(e.target.value)}
        >
          <option value="">Choose a manager...</option>
          {managers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.email})
            </option>
          ))}
        </select>
      </div>
      <FormField
        id="mgr-reason"
        label="Reason"
        type="text"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason for reporting manager assignment/change"
      />
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Submitting...' : 'Submit Manager Request'}
      </Button>
    </form>
  );
};
