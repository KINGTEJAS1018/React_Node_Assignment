import React, { useState } from 'react';
import { Button } from '../atoms/Button';

interface CommentModalProps {
  title: string;
  isOpen: boolean;
  isSubmitting: boolean;
  onConfirm: (comment: string) => void;
  onClose: () => void;
}

export const CommentModal: React.FC<CommentModalProps> = ({
  title,
  isOpen,
  isSubmitting,
  onConfirm,
  onClose,
}) => {
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!comment.trim()) {
      setError('Comment is required');
      return;
    }
    setError(null);
    onConfirm(comment.trim());
    setComment('');
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <form onSubmit={handleSubmit} className="card modal-card" noValidate>
        <h3>{title}</h3>
        <div className="form-field">
          <label className="form-label" htmlFor="action-comment">
            Comment (required)
          </label>
          <textarea
            id="action-comment"
            className="form-input"
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Enter reason..."
          />
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
        </div>
        <div className="pagination-controls">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Submitting...' : 'Confirm'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
};
