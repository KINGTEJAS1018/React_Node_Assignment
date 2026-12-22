import React from 'react';
import { RequestPermissions } from '../../types/request.types';
import { Button } from '../atoms/Button';

interface RoleAwareActionBarProps {
  permissions: RequestPermissions;
  isBusy: boolean;
  onApprove: () => void;
  onRejectClick: () => void;
  onSendBackClick: () => void;
  onWithdraw: () => void;
  onResubmitClick: () => void;
  onCancelLeave: () => void;
}

export const RoleAwareActionBar: React.FC<RoleAwareActionBarProps> = ({
  permissions,
  isBusy,
  onApprove,
  onRejectClick,
  onSendBackClick,
  onWithdraw,
  onResubmitClick,
  onCancelLeave,
}) => {
  const hasAnyAction = Object.values(permissions).some(Boolean);
  if (!hasAnyAction) {
    return (
      <p className="page-meta">
        Read-only view — no actions available for your role in this state.
      </p>
    );
  }

  return (
    <div className="pagination-controls" aria-label="Request actions">
      {permissions.canApprove && (
        <Button type="button" disabled={isBusy} onClick={onApprove}>
          Approve
        </Button>
      )}
      {permissions.canSendBack && (
        <Button type="button" variant="secondary" disabled={isBusy} onClick={onSendBackClick}>
          Send Back
        </Button>
      )}
      {permissions.canReject && (
        <Button type="button" variant="secondary" disabled={isBusy} onClick={onRejectClick}>
          Reject
        </Button>
      )}
      {permissions.canResubmit && (
        <Button type="button" disabled={isBusy} onClick={onResubmitClick}>
          Edit &amp; Resubmit
        </Button>
      )}
      {permissions.canWithdraw && (
        <Button type="button" variant="secondary" disabled={isBusy} onClick={onWithdraw}>
          Withdraw Request
        </Button>
      )}
      {permissions.canCancel && (
        <Button type="button" variant="secondary" disabled={isBusy} onClick={onCancelLeave}>
          Cancel Leave
        </Button>
      )}
    </div>
  );
};
