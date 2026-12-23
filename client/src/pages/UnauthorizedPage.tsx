import React from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/atoms/Icon';

export const UnauthorizedPage: React.FC = () => {
  return (
    <section className="card system-card">
      <span className="system-card-icon">
        <Icon name="lock" size={32} />
      </span>
      <h1>403 — Unauthorized</h1>
      <p>You do not have permission to access this page.</p>
      <div className="system-card-actions">
        <Link to="/" className="btn btn-primary">
          Go to dashboard
        </Link>
      </div>
    </section>
  );
};
