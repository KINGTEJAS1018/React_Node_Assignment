import React, { useState } from 'react';
import { ManagerOption } from '../../types/user.types';
import { mapServerFieldErrors, VALIDATION_MESSAGES, validateReason } from '../../utils/validation';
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
  const [errors, setErrors] = useState<{
    requestedManagerId?: string;
    reason?: string;
  }>({});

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

  const isFormValid = Boolean(requestedManagerId) && !validateReason(reason);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next = {
      requestedManagerId: requestedManagerId
        ? undefined
        : VALIDATION_MESSAGES.MANAGER_REQUIRED,
      reason: validateReason(reason),
    };
    setErrors(next);
    if (next.requestedManagerId || next.reason) return;

    try {
      await onSubmit({ requestedManagerId, reason: reason.trim() });
      setRequestedManagerId('');
      setReason('');
      setErrors({});
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        ...mapServerFieldErrors(err, ['requestedManagerId', 'reason'] as const),
      }));
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card" noValidate>
      <h3>Request Reporting Manager Change</h3>
      <div className="form-field">
        <label className="form-label" htmlFor="mgr-select">
          Select Manager
        </label>
        <select
          id="mgr-select"
          className="form-input"
          value={requestedManagerId}
          onChange={(e) => {
            setRequestedManagerId(e.target.value);
            if (e.target.value) {
              setErrors((prev) => ({ ...prev, requestedManagerId: undefined }));
            }
          }}
          onBlur={() =>
            setErrors((prev) => ({
              ...prev,
              requestedManagerId: requestedManagerId
                ? undefined
                : VALIDATION_MESSAGES.MANAGER_REQUIRED,
            }))
          }
        >
          <option value="">Choose a manager...</option>
          {managers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.email})
            </option>
          ))}
        </select>
        {errors.requestedManagerId && (
          <div className="form-error" role="alert">
            {errors.requestedManagerId}
          </div>
        )}
      </div>
      <FormField
        id="mgr-reason"
        label="Reason"
        type="text"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        onBlur={() =>
          setErrors((prev) => ({ ...prev, reason: validateReason(reason) }))
        }
        error={errors.reason}
        placeholder="Reason for reporting manager assignment/change"
      />
      <Button type="submit" disabled={isSubmitting || !isFormValid}>
        {isSubmitting ? 'Submitting...' : 'Submit Manager Request'}
      </Button>
    </form>
  );
};
