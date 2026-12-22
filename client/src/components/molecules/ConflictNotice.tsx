import React from 'react';
import { Button } from '../atoms/Button';

interface ConflictNoticeProps {
  message: string;
  onRefresh: () => void;
}

export const ConflictNotice: React.FC<ConflictNoticeProps> = ({
  message,
  onRefresh,
}) => {
  return (
    <div className="toast toast-error" role="alert" style={{ marginBottom: '1rem' }}>
      <span>{message}</span>
      <Button type="button" variant="secondary" onClick={onRefresh}>
        Refresh
      </Button>
    </div>
  );
};
