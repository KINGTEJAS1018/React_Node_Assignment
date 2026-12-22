import React, { useState } from 'react';
import { RequestType } from '../../types/workflow.types';
import { CreateRequestPayload, LeaveType } from '../../types/request.types';
import { VALIDATION_MESSAGES, validateReason } from '../../utils/validation';
import { FormField } from '../molecules/FormField';
import { Button } from '../atoms/Button';

interface RequestFormProps {
  hasManager: boolean;
  isSubmitting: boolean;
  onSubmit: (payload: CreateRequestPayload) => Promise<void>;
  onRequestManagerClick: () => void;
}

export const RequestForm: React.FC<RequestFormProps> = ({
  hasManager,
  isSubmitting,
  onSubmit,
  onRequestManagerClick,
}) => {
  const [type, setType] = useState<RequestType>('Leave');
  const [leaveType, setLeaveType] = useState<LeaveType>('Casual');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [expenseDate, setExpenseDate] = useState('');
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!hasManager) {
    return (
      <div className="card">
        <h2>Raise New Request</h2>
        <p>
          You do not have a reporting manager assigned yet. Please request a reporting
          manager before raising requests.
        </p>
        <Button type="button" onClick={onRequestManagerClick}>
          Request Reporting Manager
        </Button>
      </div>
    );
  }

  function getFieldErrors(): Record<string, string> {
    const next: Record<string, string> = {};
    if (type === 'Leave' || type === 'Work From Home') {
      if (!startDate) next.startDate = VALIDATION_MESSAGES.START_DATE_REQUIRED;
      if (!endDate) next.endDate = VALIDATION_MESSAGES.END_DATE_REQUIRED;
      if (startDate && endDate && endDate < startDate) {
        next.endDate = VALIDATION_MESSAGES.END_BEFORE_START;
      }
    }
    if (type === 'Expense Claim') {
      if (!expenseDate) next.expenseDate = VALIDATION_MESSAGES.EXPENSE_DATE_REQUIRED;
      if (category.trim().length < 2) next.category = VALIDATION_MESSAGES.CATEGORY_REQUIRED;
      if (!amount || Number(amount) <= 0) next.amount = VALIDATION_MESSAGES.AMOUNT_POSITIVE;
    }
    const reasonErr = validateReason(reason);
    if (reasonErr) next.reason = reasonErr;
    return next;
  }

  const isFormValid = Object.keys(getFieldErrors()).length === 0;

  function validateField(field: string) {
    const all = getFieldErrors();
    setErrors((prev) => {
      const next = { ...prev };
      if (all[field]) {
        next[field] = all[field];
      } else {
        delete next[field];
      }
      return next;
    });
  }

  function validate(): boolean {
    const next = getFieldErrors();
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    const payload: CreateRequestPayload = {
      type,
      reason: reason.trim(),
    };
    if (type === 'Leave') {
      payload.leaveType = leaveType;
      payload.startDate = startDate;
      payload.endDate = endDate;
    } else if (type === 'Work From Home') {
      payload.startDate = startDate;
      payload.endDate = endDate;
    } else {
      payload.expenseDate = expenseDate;
      payload.category = category.trim();
      payload.amount = Number(amount);
    }

    try {
      await onSubmit(payload);
      setReason('');
      setStartDate('');
      setEndDate('');
      setExpenseDate('');
      setCategory('');
      setAmount('');
      setErrors({});
    } catch (err) {
      const details = (err as { data?: { error?: { details?: Array<{ field: string; message: string }> } } })?.data?.error?.details;
      if (details) {
        const fieldErrors: Record<string, string> = {};
        details.forEach((d) => {
          fieldErrors[d.field] = d.message;
        });
        setErrors((prev) => ({ ...prev, ...fieldErrors }));
      }
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card" noValidate>
      <h2>Raise New Request</h2>

      <div className="form-field">
        <label className="form-label" htmlFor="req-type">
          Request Type
        </label>
        <select
          id="req-type"
          className="form-input"
          value={type}
          onChange={(e) => {
            setType(e.target.value as RequestType);
            setErrors({});
          }}
        >
          <option value="Leave">Leave</option>
          <option value="Work From Home">Work From Home</option>
          <option value="Expense Claim">Expense Claim</option>
        </select>
      </div>

      {type === 'Leave' && (
        <div className="form-field">
          <label className="form-label" htmlFor="req-leave-type">
            Leave Type
          </label>
          <select
            id="req-leave-type"
            className="form-input"
            value={leaveType}
            onChange={(e) => setLeaveType(e.target.value as LeaveType)}
          >
            <option value="Casual">Casual</option>
            <option value="Annual">Annual</option>
            <option value="Sick">Sick</option>
          </select>
        </div>
      )}

      {(type === 'Leave' || type === 'Work From Home') && (
        <div className="grid-2">
          <FormField
            id="req-start-date"
            label="Start Date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            onBlur={() => validateField('startDate')}
            error={errors.startDate}
          />
          <FormField
            id="req-end-date"
            label="End Date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            onBlur={() => validateField('endDate')}
            error={errors.endDate}
          />
        </div>
      )}

      {type === 'Expense Claim' && (
        <div className="grid-3">
          <FormField
            id="req-expense-date"
            label="Expense Date"
            type="date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            onBlur={() => validateField('expenseDate')}
            error={errors.expenseDate}
          />
          <FormField
            id="req-category"
            label="Category"
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            onBlur={() => validateField('category')}
            error={errors.category}
            placeholder="Travel, Meals..."
          />
          <FormField
            id="req-amount"
            label="Amount"
            type="number"
            min={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            onBlur={() => validateField('amount')}
            error={errors.amount}
          />
        </div>
      )}

      <FormField
        id="req-reason"
        label="Reason / Details"
        type="text"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        onBlur={() => validateField('reason')}
        error={errors.reason}
        placeholder="Provide brief details"
      />

      <Button type="submit" disabled={isSubmitting || !isFormValid}>
        {isSubmitting ? 'Submitting...' : 'Submit Request'}
      </Button>
    </form>
  );
};
