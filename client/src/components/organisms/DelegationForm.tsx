import React, { useState } from 'react';
import { DelegateCandidate } from '../../types/delegation.types';
import { FormField } from '../molecules/FormField';
import { Button } from '../atoms/Button';

interface DelegationFormProps {
  candidates: DelegateCandidate[];
  isSubmitting: boolean;
  onSubmit: (payload: { delegateId: string; startDate: string; endDate: string }) => Promise<void>;
}

export const DelegationForm: React.FC<DelegationFormProps> = ({
  candidates,
  isSubmitting,
  onSubmit,
}) => {
  const [delegateId, setDelegateId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!delegateId) {
      setError('Please select a delegate user');
      return;
    }
    if (!startDate || !endDate) {
      setError('Start and end dates are required');
      return;
    }
    if (endDate < startDate) {
      setError('End date cannot be before start date');
      return;
    }
    setError(null);
    await onSubmit({ delegateId, startDate, endDate });
    setDelegateId('');
    setStartDate('');
    setEndDate('');
  }

  return (
    <form onSubmit={handleSubmit} className="card" noValidate>
      <h2>Create Delegation</h2>
      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}
      <div className="grid-3">
        <div className="form-field">
          <label className="form-label" htmlFor="delegate-user">
            Delegate To
          </label>
          <select
            id="delegate-user"
            className="form-input"
            value={delegateId}
            onChange={(e) => setDelegateId(e.target.value)}
          >
            <option value="">Choose user...</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.role})
              </option>
            ))}
          </select>
        </div>
        <FormField
          id="del-start"
          label="Start Date"
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
        />
        <FormField
          id="del-end"
          label="End Date"
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
        />
      </div>
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Saving...' : 'Delegate Authority'}
      </Button>
    </form>
  );
};
