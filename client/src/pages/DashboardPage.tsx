import React from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../app/store';
import { Badge } from '../components/atoms/Badge';

export const DashboardPage: React.FC = () => {
  const user = useSelector((state: RootState) => state.auth.user);

  if (!user) return null;

  const firstName = user.name.split(' ')[0];

  return (
    <section>
      <div className="page-header">
        <div>
          <div className="breadcrumb">ApproveIt / Dashboard</div>
          <h1 className="page-title">Welcome, {user.name}</h1>
          <p className="page-meta">
            Good day, {firstName} • {user.email} • Role:{' '}
            <Badge variant="info">{user.role}</Badge>
          </p>
        </div>
      </div>

      <div className="card">
        <p>Your approval workspace is ready.</p>
      </div>
    </section>
  );
};
