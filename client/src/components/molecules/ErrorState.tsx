import React from 'react';
import { Button } from '../atoms/Button';

interface ErrorStateProps {
  message?: string;
  onRetry: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  message = 'Failed to load data.',
  onRetry,
}) => {
  return (
    <div className="card empty-state" role="alert">
      <strong>Something went wrong</strong>
      <p className="page-meta">{message}</p>
      <Button type="button" variant="secondary" onClick={onRetry}>
        Try Again
      </Button>
    </div>
  );
};
