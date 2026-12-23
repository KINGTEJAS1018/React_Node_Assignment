import React from 'react';
import { LeaveBalanceSummary } from '../../types/request.types';

interface LeaveBalanceCardProps {
  balance: LeaveBalanceSummary;
}

export const LeaveBalanceCard: React.FC<LeaveBalanceCardProps> = ({ balance }) => {
  const { total, pending, available } = balance;
  const usedOrTotal = Math.max(1, total);
  const pendingPct = Math.min(100, Math.round((pending / usedOrTotal) * 100));
  const availPct = Math.max(0, 100 - pendingPct);

  return (
    <div className="card stat-card stat-card-green">
      <div className="page-meta">Leave balance</div>
      <div className="kpi-value">{available} days</div>
      <div className="balance-bar" aria-label="Leave balance breakdown">
        <div className="balance-bar-pending" style={{ width: `${pendingPct}%` }} />
        <div className="balance-bar-available" style={{ width: `${availPct}%` }} />
      </div>
      <div className="balance-legend">
        Total: {total} • Pending: {pending} • Available: {available}
      </div>
    </div>
  );
};
