import React from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/atoms/Icon';

export const NotFoundPage: React.FC = () => {
  return (
    <section className="card system-card">
      <span className="system-card-icon">
        <Icon name="compass" size={32} />
      </span>
      <h1>404 — Page Not Found</h1>
      <p>The page you are looking for does not exist or has moved.</p>
      <div className="system-card-actions">
        <Link to="/" className="btn btn-primary">
          Back to dashboard
        </Link>
      </div>
    </section>
  );
};
