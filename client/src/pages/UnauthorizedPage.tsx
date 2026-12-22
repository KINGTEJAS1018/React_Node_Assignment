import React from 'react';
import { Link } from 'react-router-dom';

export const UnauthorizedPage: React.FC = () => {
  return (
    <section className="card">
      <h1>403 — Unauthorized</h1>
      <p>You do not have permission to access this page.</p>
      <p>
        Return to <Link to="/">Dashboard</Link>.
      </p>
    </section>
  );
};
