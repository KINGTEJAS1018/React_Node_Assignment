import React from 'react';
import { DelegationItem } from '../../types/delegation.types';
import { Badge } from '../atoms/Badge';
import { Button } from '../atoms/Button';

interface DelegationListProps {
  items: DelegationItem[];
  currentUserId: string;
  onRevoke: (id: string) => void;
}

export const DelegationList: React.FC<DelegationListProps> = ({
  items,
  currentUserId,
  onRevoke,
}) => {
  return (
    <div className="card">
      <h2>Delegations</h2>
      {items.length === 0 ? (
        <p className="page-meta">No delegations found.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Delegator</th>
                <th>Delegate</th>
                <th>Window</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((d) => (
                <tr key={d.id}>
                  <td>{d.delegatorName}</td>
                  <td>{d.delegateName}</td>
                  <td>
                    {new Date(d.startDate).toLocaleDateString()} –{' '}
                    {new Date(d.endDate).toLocaleDateString()}
                  </td>
                  <td>
                    <Badge variant={d.isActive ? 'success' : 'info'}>
                      {d.isActive ? 'Active' : 'Revoked'}
                    </Badge>
                  </td>
                  <td>
                    {d.isActive && d.delegatorId === currentUserId && (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => onRevoke(d.id)}
                      >
                        Revoke
                      </Button>
                    )}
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
