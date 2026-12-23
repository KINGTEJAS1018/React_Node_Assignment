import React from 'react';
import { Link } from 'react-router-dom';
import { RequestItem } from '../../types/request.types';
import { TypeChip } from '../molecules/TypeChip';
import { StatusBadge } from '../molecules/StatusBadge';

interface RecentRequestsListProps {
  title: string;
  requests: RequestItem[];
}

export const RecentRequestsList: React.FC<RecentRequestsListProps> = ({
  title,
  requests,
}) => {
  return (
    <div className="card">
      <h2>{title}</h2>
      {requests.length === 0 ? (
        <p className="page-meta">No recent requests.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>ID & Type</th>
                <th>Owner</th>
                <th>Details</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link to={`/requests/${r.id}`}>
                      <strong>#{r.requestNumber}</strong> <TypeChip type={r.type} />
                    </Link>
                  </td>
                  <td>{r.ownerName || 'Employee'}</td>
                  <td>
                    {r.type === 'Expense Claim'
                      ? `${r.category} — ₹${r.amount}`
                      : `${r.days == null ? '—' : `${r.days} day(s)`} — ${r.reason}`}
                  </td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
