import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../atoms/Button';

interface QuickActionCardProps {
  title: string;
  description: string;
  to: string;
  ctaLabel: string;
}

export const QuickActionCard: React.FC<QuickActionCardProps> = ({
  title,
  description,
  to,
  ctaLabel,
}) => {
  return (
    <div className="card quick-action">
      <strong>{title}</strong>
      <p className="page-meta">{description}</p>
      <Link to={to}>
        <Button type="button" variant="secondary">
          {ctaLabel}
        </Button>
      </Link>
    </div>
  );
};
