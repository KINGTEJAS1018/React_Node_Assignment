import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuditExplorerPage } from '../pages/AuditExplorerPage';
import {
  useListAllRequestsQuery,
  useListAuditEntriesQuery,
} from '../features/audit/auditApi';

jest.mock('../features/audit/auditApi', () => ({
  useListAllRequestsQuery: jest.fn(),
  useListAuditEntriesQuery: jest.fn(),
}));

describe('AuditExplorerPage', () => {
  it('renders all requests and audit entries with filters', () => {
    (useListAllRequestsQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        items: [
          {
            id: 'r1',
            requestNumber: 2041,
            ownerName: 'Alex Smith',
            type: 'Leave',
            status: 'Approved',
            days: 2,
            reason: 'Trip',
            createdAt: '2026-12-15T00:00:00.000Z',
          },
        ],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
    });
    (useListAuditEntriesQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        items: [
          {
            id: 'a1',
            entityType: 'Request',
            entityId: 'r1',
            action: 'Approved',
            actorName: 'Priya Nair',
            onBehalfOfName: null,
            comment: 'Approved',
            createdAt: '2026-12-16T00:00:00.000Z',
          },
        ],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
    });

    render(
      <MemoryRouter>
        <AuditExplorerPage />
      </MemoryRouter>
    );

    expect(screen.getByText('#2041')).toBeInTheDocument();
    expect(screen.getByText('View History')).toBeInTheDocument();
    expect(screen.getByText('Open Request')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter all requests by status'), {
      target: { value: 'Approved' },
    });
    fireEvent.change(screen.getByLabelText('Filter audit by action'), {
      target: { value: 'Approved' },
    });
    expect(useListAuditEntriesQuery).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'Approved' })
    );
  });
});
