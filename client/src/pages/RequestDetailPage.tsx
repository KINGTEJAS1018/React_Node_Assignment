import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  useApproveRequestMutation,
  useCancelRequestMutation,
  useGetRequestByIdQuery,
  useRejectRequestMutation,
  useResubmitRequestMutation,
  useSendBackRequestMutation,
  useWithdrawRequestMutation,
} from '../features/requests/requestsApi';
import { useAppDispatch } from '../app/hooks';
import { showToast } from '../features/ui/uiSlice';
import { StatusBadge } from '../components/molecules/StatusBadge';
import { AuditTimeline } from '../components/molecules/AuditTimeline';
import { ConflictNotice } from '../components/molecules/ConflictNotice';
import { RoleAwareActionBar } from '../components/organisms/RoleAwareActionBar';
import { CommentModal } from '../components/organisms/CommentModal';
import { SkeletonLoader } from '../components/atoms/SkeletonLoader';
import { ErrorState } from '../components/molecules/ErrorState';
import { Button } from '../components/atoms/Button';
import { FormField } from '../components/molecules/FormField';
import { mapServerFieldErrors, RequestFormField, validateRequestFields } from '../utils/validation';
import { CreateRequestPayload, LeaveType } from '../types/request.types';

export const RequestDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading, isError, refetch } = useGetRequestByIdQuery(id!, { skip: !id });
  const [approveRequest, { isLoading: isApproving }] = useApproveRequestMutation();
  const [rejectRequest, { isLoading: isRejecting }] = useRejectRequestMutation();
  const [sendBackRequest, { isLoading: isSendingBack }] = useSendBackRequestMutation();
  const [withdrawRequest, { isLoading: isWithdrawing }] = useWithdrawRequestMutation();
  const [cancelRequest, { isLoading: isCancelling }] = useCancelRequestMutation();
  const [resubmitRequest, { isLoading: isResubmitting }] = useResubmitRequestMutation();

  const [modalMode, setModalMode] = useState<'reject' | 'sendBack' | null>(null);
  const [showResubmit, setShowResubmit] = useState(false);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);

  const [resubReason, setResubReason] = useState('');
  const [resubStart, setResubStart] = useState('');
  const [resubEnd, setResubEnd] = useState('');
  const [resubAmount, setResubAmount] = useState('');
  const [resubExpenseDate, setResubExpenseDate] = useState('');
  const [resubLeaveType, setResubLeaveType] = useState<LeaveType>('Casual');
  const [resubCategory, setResubCategory] = useState('');
  const [resubErrors, setResubErrors] = useState<Partial<Record<RequestFormField, string>>>({});

  const dispatch = useAppDispatch();

  if (isLoading) return <SkeletonLoader rows={5} />;
  if (isError) return <ErrorState message="Failed to load request details." onRetry={refetch} />;
  if (!data) return <div className="card">Request not found.</div>;

  const { request, auditTrail, permissions } = data;
  const isBusy =
    isApproving ||
    isRejecting ||
    isSendingBack ||
    isWithdrawing ||
    isCancelling ||
    isResubmitting;

  function handleActionError(err: unknown) {
    const status = (err as { status?: number })?.status;
    if (status === 409) {
      const serverMessage = (err as { data?: { error?: { message?: string } } })?.data?.error?.message;
      setConflictMsg(
        serverMessage || 'This request was updated by another user. Refreshing latest state.'
      );
      refetch();
    }
  }

  async function handleApprove() {
    try {
      setConflictMsg(null);
      await approveRequest({ id: request.id, version: request.version }).unwrap();
      dispatch(showToast({ type: 'success', message: 'Request approved' }));
    } catch (err) {
      handleActionError(err);
    }
  }

  async function handleCommentConfirm(comment: string) {
    try {
      setConflictMsg(null);
      if (modalMode === 'reject') {
        await rejectRequest({
          id: request.id,
          comment,
          version: request.version,
        }).unwrap();
        dispatch(showToast({ type: 'success', message: 'Request rejected' }));
      } else if (modalMode === 'sendBack') {
        await sendBackRequest({
          id: request.id,
          comment,
          version: request.version,
        }).unwrap();
        dispatch(showToast({ type: 'success', message: 'Request sent back' }));
      }
      setModalMode(null);
    } catch (err) {
      handleActionError(err);
      throw err;
    }
  }

  async function handleWithdraw() {
    try {
      await withdrawRequest(request.id).unwrap();
      dispatch(showToast({ type: 'success', message: 'Request withdrawn' }));
    } catch (err) {
      handleActionError(err);
    }
  }

  async function handleCancelLeave() {
    try {
      setConflictMsg(null);
      await cancelRequest({ id: request.id, version: request.version }).unwrap();
      dispatch(
        showToast({ type: 'success', message: 'Leave cancelled and balance restored' })
      );
    } catch (err) {
      handleActionError(err);
    }
  }

  function openResubmit() {
    setResubReason(request.reason);
    setResubStart(request.startDate ? request.startDate.slice(0, 10) : '');
    setResubEnd(request.endDate ? request.endDate.slice(0, 10) : '');
    setResubAmount(request.amount ? String(request.amount) : '');
    setResubExpenseDate(request.expenseDate ? request.expenseDate.slice(0, 10) : '');
    setResubLeaveType(request.leaveType || 'Casual');
    setResubCategory(request.category || '');
    setResubErrors({});
    setShowResubmit(true);
  }

  function getResubmitPayload(): CreateRequestPayload {
    if (request.type === 'Leave') {
      return {
        type: request.type,
        leaveType: resubLeaveType,
        startDate: resubStart,
        endDate: resubEnd,
        reason: resubReason.trim(),
      };
    }
    if (request.type === 'Work From Home') {
      return {
        type: request.type,
        startDate: resubStart,
        endDate: resubEnd,
        reason: resubReason.trim(),
      };
    }
    return {
      type: request.type,
      expenseDate: resubExpenseDate,
      category: resubCategory.trim(),
      amount: resubAmount ? Number(resubAmount) : undefined,
      reason: resubReason.trim(),
    };
  }

  function validateResubmitField(field: RequestFormField) {
    const fieldErrors = validateRequestFields(getResubmitPayload());
    setResubErrors((prev) => ({ ...prev, [field]: fieldErrors[field] }));
  }

  function clearResubmitFieldError(field: RequestFormField) {
    setResubErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  const resubmitValidationErrors = validateRequestFields(getResubmitPayload());

  async function handleResubmitSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validationErrors = validateRequestFields(getResubmitPayload());
    setResubErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    try {
      setConflictMsg(null);
      await resubmitRequest({
        id: request.id,
        version: request.version,
        payload: getResubmitPayload(),
      }).unwrap();
      setShowResubmit(false);
      dispatch(showToast({ type: 'success', message: 'Request resubmitted' }));
    } catch (err) {
      setResubErrors((prev) => ({
        ...prev,
        ...mapServerFieldErrors(err, [
          'leaveType', 'startDate', 'endDate', 'expenseDate', 'category', 'amount', 'reason',
        ] as const),
      }));
      handleActionError(err);
    }
  }

  return (
    <section className="stack">
      <div className="page-header">
        <div>
          <div className="breadcrumb">ApproveIt / Requests / #{request.requestNumber}</div>
          <h1 className="page-title">
            Request #{request.requestNumber} • {request.type}
          </h1>
          <p className="page-meta">
            Raised by {request.ownerName || 'Employee'} •{' '}
            {new Date(request.createdAt).toLocaleString()}
          </p>
        </div>
        <StatusBadge status={request.status} />
      </div>

      {conflictMsg && (
        <ConflictNotice
          message={conflictMsg}
          onRefresh={() => {
            setConflictMsg(null);
            refetch();
          }}
        />
      )}

      <div className="card stack">
        <div>
          <strong>Details:</strong> {request.reason}
          {request.days && (
            <div className="page-meta">
              Duration: {request.days} day(s) (
              {request.startDate ? new Date(request.startDate).toLocaleDateString() : ''} –{' '}
              {request.endDate ? new Date(request.endDate).toLocaleDateString() : ''})
            </div>
          )}
          {request.amount && (
            <div className="page-meta">
              Amount: ₹{request.amount} ({request.category})
            </div>
          )}
        </div>

        <div>
          <strong>Approval chain</strong>
          <ol className="stepper">
            {request.steps.map((step, i) => {
              const isCurrent = i === request.currentStepIndex && request.status === 'Pending';
              const state = isCurrent
                ? 'current'
                : step.status === 'Approved'
                  ? 'done'
                  : step.status === 'Rejected'
                    ? 'failed'
                    : '';
              return (
                <li key={step.order} className={`stepper-step ${state}`.trim()}>
                  <span className="stepper-dot">{state === 'done' ? '✓' : step.order}</span>
                  <div className="stepper-label">
                    Step {step.order}: {step.approverName || step.approverRole || 'Manager'} —{' '}
                    <strong>{step.status}</strong>
                    {isCurrent ? ' (Current)' : ''}
                    {step.escalated ? ' • Escalated' : ''}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <RoleAwareActionBar
          permissions={permissions}
          isBusy={isBusy}
          onApprove={handleApprove}
          onRejectClick={() => setModalMode('reject')}
          onSendBackClick={() => setModalMode('sendBack')}
          onWithdraw={handleWithdraw}
          onResubmitClick={openResubmit}
          onCancelLeave={handleCancelLeave}
        />
      </div>

      {showResubmit && (
        <form onSubmit={handleResubmitSubmit} className="card" noValidate>
          <h3>Edit &amp; Resubmit Request</h3>
          {request.type === 'Leave' && (
            <div className="form-field">
              <label className="form-label" htmlFor="resub-leave-type">
                Leave Type
              </label>
              <select
                id="resub-leave-type"
                className="form-input"
                value={resubLeaveType}
                onChange={(e) => {
                  setResubLeaveType(e.target.value as LeaveType);
                  clearResubmitFieldError('leaveType');
                }}
                onBlur={() => validateResubmitField('leaveType')}
              >
                <option value="Casual">Casual</option>
                <option value="Annual">Annual</option>
                <option value="Sick">Sick</option>
              </select>
              {resubErrors.leaveType && (
                <div className="form-error" role="alert">{resubErrors.leaveType}</div>
              )}
            </div>
          )}
          {(request.type === 'Leave' || request.type === 'Work From Home') && (
            <div className="grid-2">
              <FormField
                id="resub-start"
                label="Start Date"
                type="date"
                value={resubStart}
                onChange={(e) => {
                  setResubStart(e.target.value);
                  clearResubmitFieldError('startDate');
                }}
                onBlur={() => validateResubmitField('startDate')}
                error={resubErrors.startDate}
              />
              <FormField
                id="resub-end"
                label="End Date"
                type="date"
                value={resubEnd}
                onChange={(e) => {
                  setResubEnd(e.target.value);
                  clearResubmitFieldError('endDate');
                }}
                onBlur={() => validateResubmitField('endDate')}
                error={resubErrors.endDate}
              />
            </div>
          )}
          {request.type === 'Expense Claim' && (
            <div className="grid-3">
              <FormField
                id="resub-expense-date"
                label="Expense Date"
                type="date"
                value={resubExpenseDate}
                onChange={(e) => {
                  setResubExpenseDate(e.target.value);
                  clearResubmitFieldError('expenseDate');
                }}
                onBlur={() => validateResubmitField('expenseDate')}
                error={resubErrors.expenseDate}
              />
              <FormField
                id="resub-category"
                label="Category"
                type="text"
                value={resubCategory}
                onChange={(e) => {
                  setResubCategory(e.target.value);
                  clearResubmitFieldError('category');
                }}
                onBlur={() => validateResubmitField('category')}
                error={resubErrors.category}
              />
              <FormField
                id="resub-amount"
                label="Amount"
                type="number"
                min={1}
                value={resubAmount}
                onChange={(e) => {
                  setResubAmount(e.target.value);
                  clearResubmitFieldError('amount');
                }}
                onBlur={() => validateResubmitField('amount')}
                error={resubErrors.amount}
              />
            </div>
          )}
          <FormField
            id="resub-reason"
            label="Reason"
            type="text"
            value={resubReason}
            onChange={(e) => {
              setResubReason(e.target.value);
              clearResubmitFieldError('reason');
            }}
            onBlur={() => validateResubmitField('reason')}
            error={resubErrors.reason}
          />
          <div className="pagination-controls">
            <Button
              type="submit"
              disabled={isResubmitting || Object.keys(resubmitValidationErrors).length > 0}
            >
              Resubmit
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowResubmit(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      <AuditTimeline entries={auditTrail} />

      <CommentModal
        title={modalMode === 'reject' ? 'Reject Request' : 'Send Request Back'}
        isOpen={Boolean(modalMode)}
        isSubmitting={isRejecting || isSendingBack}
        onConfirm={handleCommentConfirm}
        onClose={() => setModalMode(null)}
      />
    </section>
  );
};
