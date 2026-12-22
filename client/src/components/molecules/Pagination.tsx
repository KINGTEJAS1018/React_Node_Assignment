import React from 'react';
import { PaginationMeta } from '../../types/api.types';
import { Button } from '../atoms/Button';

interface PaginationProps {
  pagination: PaginationMeta;
  onPageChange: (page: number) => void;
}

export const Pagination: React.FC<PaginationProps> = ({
  pagination,
  onPageChange,
}) => {
  const { page, totalPages, total } = pagination;
  if (total === 0) return null;

  return (
    <div className="pagination" aria-label="Pagination">
      <span>
        Page {page} of {totalPages} ({total} total)
      </span>
      <div className="pagination-controls">
        <Button
          type="button"
          variant="secondary"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
};
