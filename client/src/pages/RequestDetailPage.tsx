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
      setConflictMsg(
        'This request was updated by another user. Refreshing latest state.'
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
    setShowResubmit(true);
  }

  async function handleResubmitSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      setConflictMsg(null);
      await resubmitRequest({
        id: request.id,
        version: request.version,
        payload: {
          type: request.type,
          leaveType: request.leaveType || undefined,
          startDate: resubStart || undefined,
          endDate: resubEnd || undefined,
          expenseDate: request.expenseDate ? request.expenseDate.slice(0, 10) : undefined,
          category: request.category || undefined,
          amount: resubAmount ? Number(resubAmount) : undefined,
          reason: resubReason.trim(),
        },
      }).unwrap();
      setShowResubmit(false);
      dispatch(showToast({ type: 'success', message: 'Request resubmitted' }));
    } catch (err) {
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
          <strong>Workflow Steps</strong>
          {request.steps.map((step, i) => (
            <div key={step.order} className="page-meta">
              Step {step.order}: {step.approverName || step.approverRole || 'Manager'} —{' '}
              <strong>{step.status}</strong>
              {i === request.currentStepIndex && request.status === 'Pending'
                ? ' (Current)'
                : ''}
              {step.escalated ? ' • Escalated' : ''}
            </div>
          ))}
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
        <form onSubmit={handleResubmitSubmit} className="card">
          <h3>Edit &amp; Resubmit Request</h3>
          {(request.type === 'Leave' || request.type === 'Work From Home') && (
            <div className="grid-2">
              <FormField
                id="resub-start"
                label="Start Date"
                type="date"
                value={resubStart}
                onChange={(e) => setResubStart(e.target.value)}
              />
              <FormField
                id="resub-end"
                label="End Date"
                type="date"
                value={resubEnd}
                onChange={(e) => setResubEnd(e.target.value)}
              />
            </div>
          )}
          {request.type === 'Expense Claim' && (
            <FormField
              id="resub-amount"
              label="Amount"
              type="number"
              min={1}
              value={resubAmount}
              onChange={(e) => setResubAmount(e.target.value)}
            />
          )}
          <FormField
            id="resub-reason"
            label="Reason"
            type="text"
            value={resubReason}
            onChange={(e) => setResubReason(e.target.value)}
          />
          <div className="pagination-controls">
            <Button type="submit" disabled={isResubmitting}>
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
