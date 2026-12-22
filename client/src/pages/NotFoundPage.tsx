import React from 'react';
import { Link } from 'react-router-dom';

export const NotFoundPage: React.FC = () => {
  return (
    <section className="card">
      <h1>404 — Page Not Found</h1>
      <p>
        Return to <Link to="/">Dashboard</Link>.
      </p>
    </section>
  );
};
