import React, { useState } from 'react';
import { DelegateCandidate } from '../../types/delegation.types';
import { mapServerFieldErrors, VALIDATION_MESSAGES } from '../../utils/validation';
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
  const [errors, setErrors] = useState<{
    delegateId?: string;
    startDate?: string;
    endDate?: string;
  }>({});

  function getFieldErrors() {
    const next: { delegateId?: string; startDate?: string; endDate?: string } = {};
    if (!delegateId) next.delegateId = VALIDATION_MESSAGES.DELEGATE_REQUIRED;
    if (!startDate) next.startDate = VALIDATION_MESSAGES.START_DATE_REQUIRED;
    if (!endDate) {
      next.endDate = VALIDATION_MESSAGES.END_DATE_REQUIRED;
    } else if (startDate && endDate < startDate) {
      next.endDate = VALIDATION_MESSAGES.END_BEFORE_START;
    }
    return next;
  }

  const isFormValid = Object.keys(getFieldErrors()).length === 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next = getFieldErrors();
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    try {
      await onSubmit({ delegateId, startDate, endDate });
      setDelegateId('');
      setStartDate('');
      setEndDate('');
      setErrors({});
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        ...mapServerFieldErrors(err, ['delegateId', 'startDate', 'endDate'] as const),
      }));
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card" noValidate>
      <h2>Create Delegation</h2>
      <div className="grid-3">
        <div className="form-field">
          <label className="form-label" htmlFor="delegate-user">
            Delegate To
          </label>
          <select
            id="delegate-user"
            className="form-input"
            value={delegateId}
            onChange={(e) => {
              setDelegateId(e.target.value);
              if (e.target.value) setErrors((prev) => ({ ...prev, delegateId: undefined }));
            }}
            onBlur={() =>
              setErrors((prev) => ({
                ...prev,
                delegateId: delegateId ? undefined : VALIDATION_MESSAGES.DELEGATE_REQUIRED,
              }))
            }
          >
            <option value="">Choose user...</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.role})
              </option>
            ))}
          </select>
          {errors.delegateId && (
            <div className="form-error" role="alert">
              {errors.delegateId}
            </div>
          )}
        </div>
        <FormField
          id="del-start"
          label="Start Date"
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          onBlur={() =>
            setErrors((prev) => ({
              ...prev,
              startDate: startDate ? undefined : VALIDATION_MESSAGES.START_DATE_REQUIRED,
            }))
          }
          error={errors.startDate}
        />
        <FormField
          id="del-end"
          label="End Date"
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          onBlur={() =>
            setErrors((prev) => ({
              ...prev,
              endDate: !endDate
                ? VALIDATION_MESSAGES.END_DATE_REQUIRED
                : startDate && endDate < startDate
                  ? VALIDATION_MESSAGES.END_BEFORE_START
                  : undefined,
            }))
          }
          error={errors.endDate}
        />
      </div>
      <Button type="submit" disabled={isSubmitting || !isFormValid}>
        {isSubmitting ? 'Saving...' : 'Delegate Authority'}
      </Button>
    </form>
  );
};
