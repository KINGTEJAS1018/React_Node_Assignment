import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuditExplorerPage } from '../pages/AuditExplorerPage';
import {
  useListAllRequestsQuery,
  useListAuditEntriesQuery,
} from '../features/audit/auditApi';
import { useListUsersQuery } from '../features/users/usersApi';

jest.mock('../features/users/usersApi', () => ({ useListUsersQuery: jest.fn() }));

jest.mock('../features/audit/auditApi', () => ({
  useListAllRequestsQuery: jest.fn(),
  useListAuditEntriesQuery: jest.fn(),
}));

describe('AuditExplorerPage', () => {
  beforeEach(() => {
    (useListUsersQuery as jest.Mock).mockReturnValue({ data: { items: [{ id: 'u1', name: 'Alex Smith' }] } });
  });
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

  const pageOf = (items: unknown[], page = 1, totalPages = 3) => ({
    items,
    pagination: { page, limit: 10, total: items.length || 0, totalPages },
  });
  const expense = {
    id: 'r2',
    requestNumber: 7,
    type: 'Expense Claim',
    status: 'Pending',
    category: 'Travel',
    amount: 500,
  };
  const leaveNoDays = {
    id: 'r3',
    requestNumber: 8,
    type: 'Leave',
    status: 'Pending',
    reason: 'Rest',
  };
  const auditRow = {
    id: 'a2',
    entityType: 'Delegation',
    entityId: 'd1',
    action: 'Raised',
    actorName: 'Sam',
    onBehalfOfName: 'Boss',
    comment: '',
    createdAt: '2026-12-16T00:00:00.000Z',
  };

  const setup = (reqs: unknown, audit: unknown) => {
    (useListAllRequestsQuery as jest.Mock).mockReturnValue({ isLoading: false, data: reqs });
    (useListAuditEntriesQuery as jest.Mock).mockReturnValue({ isLoading: false, data: audit });
    return render(
      <MemoryRouter>
        <AuditExplorerPage />
      </MemoryRouter>
    );
  };

  it('shows loading skeleton', () => {
    (useListAllRequestsQuery as jest.Mock).mockReturnValue({ isLoading: true });
    (useListAuditEntriesQuery as jest.Mock).mockReturnValue({ isLoading: false });
    render(
      <MemoryRouter>
        <AuditExplorerPage />
      </MemoryRouter>
    );
    expect(screen.queryByText('All Requests & Audit Explorer')).not.toBeInTheDocument();
  });

  it('shows error state and retries both queries', () => {
    const refetchReqs = jest.fn();
    const refetchAudit = jest.fn();
    (useListAllRequestsQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      isError: true,
      refetch: refetchReqs,
    });
    (useListAuditEntriesQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      refetch: refetchAudit,
    });
    render(
      <MemoryRouter>
        <AuditExplorerPage />
      </MemoryRouter>
    );
    expect(screen.getByText('Failed to load audit data.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(refetchReqs).toHaveBeenCalled();
    expect(refetchAudit).toHaveBeenCalled();
  });

  it('handles audit-only loading and error states', () => {
    const retryRequests = jest.fn();
    (useListAllRequestsQuery as jest.Mock).mockReturnValue({ isLoading: false, refetch: retryRequests });
    (useListAuditEntriesQuery as jest.Mock).mockReturnValue({ isLoading: true });
    const { rerender } = render(<MemoryRouter><AuditExplorerPage /></MemoryRouter>);
    expect(screen.queryByText('All Requests & Audit Explorer')).not.toBeInTheDocument();

    const retry = jest.fn();
    (useListAuditEntriesQuery as jest.Mock).mockReturnValue({ isError: true, refetch: retry });
    rerender(<MemoryRouter><AuditExplorerPage /></MemoryRouter>);
    expect(screen.getByText('Failed to load audit data.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(retry).toHaveBeenCalled();
    expect(retryRequests).toHaveBeenCalled();
  });

  it('shows empty states when no data', () => {
    setup(undefined, { items: [] });
    expect(screen.getByText('No matching requests')).toBeInTheDocument();
    expect(screen.getByText('No audit entries')).toBeInTheDocument();
  });

  it('renders expense, default-days and non-request audit rows', () => {
    setup(pageOf([expense, leaveNoDays]), pageOf([auditRow]));
    expect(screen.getByText('Travel — ₹500')).toBeInTheDocument();
    expect(screen.getByText('— — Rest')).toBeInTheDocument();
    expect(screen.getAllByRole('cell', { name: 'Employee' })).toHaveLength(2);
    expect(screen.getByText('Sam (on behalf of Boss)')).toBeInTheDocument();
    expect(screen.getByText('Delegation')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('applies request filters, search debounce, pagination and reset', () => {
    jest.useFakeTimers();
    try {
      setup(pageOf([expense], 2), pageOf([auditRow], 2));

      fireEvent.change(screen.getByLabelText('Filter all requests by type'), {
        target: { value: 'Leave' },
      });
      fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2026-01-01' } });
      fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2026-02-01' } });
      fireEvent.change(screen.getByLabelText('Filter all requests by employee'), { target: { value: 'u1' } });
      fireEvent.change(screen.getByPlaceholderText('Search reason...'), {
        target: { value: 'trip' },
      });
      act(() => {
        jest.advanceTimersByTime(300);
      });
      expect(useListAllRequestsQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          type: 'Leave',
          startDate: '2026-01-01',
          endDate: '2026-02-01',
          employeeId: 'u1',
          search: 'trip',
          page: 1,
        })
      );

      const nextButtons = screen.getAllByRole('button', { name: 'Next' });
      fireEvent.click(nextButtons[0]);
      expect(useListAllRequestsQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 3 })
      );
      fireEvent.click(nextButtons[1]);
      expect(useListAuditEntriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 3 })
      );

      fireEvent.change(screen.getByPlaceholderText('Search audit comments...'), {
        target: { value: 'x' },
      });
      act(() => { jest.advanceTimersByTime(300); });
      expect(useListAuditEntriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'x', page: 1 })
      );
      fireEvent.change(screen.getAllByLabelText('Sort by')[1], { target: { value: 'action' } });
      expect(useListAuditEntriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({ sortBy: 'action', page: 1 })
      );
      expect(screen.getByPlaceholderText('Search audit comments...')).toHaveValue('x');

      const resets = screen.getAllByRole('button', { name: 'Reset' });
      fireEvent.click(resets[0]);
      expect(useListAllRequestsQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({ type: undefined, startDate: undefined, page: 1 })
      );
      fireEvent.click(resets[1]);
      expect(screen.getByPlaceholderText('Search audit comments...')).toHaveValue('');
    } finally {
      jest.useRealTimers();
    }
  });
});
