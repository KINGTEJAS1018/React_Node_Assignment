import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { InboxPage } from '../pages/InboxPage';
import { useGetInboxQuery } from '../features/requests/requestsApi';

jest.mock('../features/requests/requestsApi', () => ({
  useGetInboxQuery: jest.fn(),
}));

describe('InboxPage', () => {
  it('renders pending inbox items and filters by type', () => {
    (useGetInboxQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        items: [
          {
            id: 'r1',
            requestNumber: 2041,
            ownerName: 'Alex Smith',
            type: 'Leave',
            status: 'Pending',
            days: 3,
            reason: 'Family trip',
            currentStepIndex: 0,
            steps: [{ order: 1 }],
          },
        ],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
    });

    render(
      <MemoryRouter>
        <InboxPage />
      </MemoryRouter>
    );

    expect(screen.getByText('#2041')).toBeInTheDocument();
    expect(screen.getByText('Alex Smith')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter inbox by type'), {
      target: { value: 'Leave' },
    });
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'requestNumber' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sort ascending' }));
    expect(useGetInboxQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ sortBy: 'requestNumber', sortOrder: 'asc', page: 1 })
    );
    expect(useGetInboxQuery).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'Leave' })
    );
  });

  it('renders loading skeleton and error retry state', () => {
    (useGetInboxQuery as jest.Mock).mockReturnValueOnce({ isLoading: true });
    const { rerender } = render(
      <MemoryRouter>
        <InboxPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('status', { name: 'Loading content' })).toBeInTheDocument();

    const refetch = jest.fn();
    (useGetInboxQuery as jest.Mock).mockReturnValueOnce({
      isLoading: false,
      isError: true,
      refetch,
    });
    rerender(
      <MemoryRouter>
        <InboxPage />
      </MemoryRouter>
    );
    expect(screen.getByText('Failed to load inbox.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('renders expense rows, empty state, pagination, debounced search and reset', () => {
    jest.useFakeTimers();
    try {
      (useGetInboxQuery as jest.Mock).mockReturnValue({
        isLoading: false,
        data: {
          items: [
            {
              id: 'r2',
              requestNumber: 7,
              type: 'Expense Claim',
              status: 'Pending',
              category: 'Travel',
              amount: 900,
              currentStepIndex: 1,
              steps: [{ order: 1 }, { order: 2 }],
            },
          ],
          pagination: { page: 1, limit: 10, total: 1, totalPages: 2 },
        },
      });
      render(
        <MemoryRouter>
          <InboxPage />
        </MemoryRouter>
      );
      expect(screen.getByText('Travel — ₹900')).toBeInTheDocument();
      expect(screen.getByRole('cell', { name: 'Employee' })).toBeInTheDocument();
      expect(screen.getByText('Step 2 of 2')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      expect(useGetInboxQuery).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));

      fireEvent.change(screen.getByPlaceholderText('Search reason or category...'), {
        target: { value: 'cab' },
      });
      act(() => {
        jest.advanceTimersByTime(300);
      });
      expect(useGetInboxQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'cab', page: 1 })
      );

      fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
      expect(screen.getByPlaceholderText('Search reason or category...')).toHaveValue('');
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows empty state with zero total when no data', () => {
    (useGetInboxQuery as jest.Mock).mockReturnValue({ isLoading: false, data: undefined });
    render(
      <MemoryRouter>
        <InboxPage />
      </MemoryRouter>
    );
    expect(screen.getByText('All caught up')).toBeInTheDocument();
    expect(screen.getByText('Pending Items (0)')).toBeInTheDocument();
  });
});
