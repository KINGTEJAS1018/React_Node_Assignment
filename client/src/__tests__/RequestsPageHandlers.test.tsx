import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import authReducer, { setCredentials } from '../features/auth/authSlice';
import uiReducer from '../features/ui/uiSlice';
import { RequestsPage } from '../pages/RequestsPage';
import {
  useCreateRequestMutation,
  useGetLeaveBalanceQuery,
  useGetMyRequestsQuery,
  useGetRequestByIdQuery,
  useWithdrawRequestMutation,
} from '../features/requests/requestsApi';
import {
  useCreateManagerRequestMutation,
  useGetMyManagerRequestsQuery,
  useListManagersQuery,
} from '../features/users/usersApi';

jest.mock('../features/requests/requestsApi', () => ({
  useGetMyRequestsQuery: jest.fn(),
  useGetLeaveBalanceQuery: jest.fn(),
  useGetRequestByIdQuery: jest.fn(),
  useCreateRequestMutation: jest.fn(),
  useWithdrawRequestMutation: jest.fn(),
}));

jest.mock('../features/users/usersApi', () => ({
  useListManagersQuery: jest.fn(),
  useGetMyManagerRequestsQuery: jest.fn(),
  useCreateManagerRequestMutation: jest.fn(),
}));

let mockRequestSubmit: ((payload: unknown) => Promise<void>) | null = null;
let mockManagerSubmit: ((payload: unknown) => Promise<void>) | null = null;

jest.mock('../components/organisms/RequestForm', () => ({
  RequestForm: (props: {
    onSubmit: (p: unknown) => Promise<void>;
    onRequestManagerClick: () => void;
  }) => {
    mockRequestSubmit = props.onSubmit;
    return (
      <div>
        <button onClick={() => props.onSubmit({ type: 'Leave' })}>mock-create</button>
        <button onClick={props.onRequestManagerClick}>mock-scroll</button>
      </div>
    );
  },
}));

jest.mock('../components/organisms/ManagerRequestForm', () => ({
  ManagerRequestForm: (props: {
    hasPendingRequest: boolean;
    onSubmit: (p: unknown) => Promise<void>;
  }) => {
    mockManagerSubmit = props.onSubmit;
    return (
      <div>
        <span>pending:{String(props.hasPendingRequest)}</span>
        <button onClick={() => props.onSubmit({ requestedManagerId: 'm1', reason: 'r' })}>
          mock-mgr
        </button>
      </div>
    );
  },
}));

const pageData = (items: unknown[], page = 1, totalPages = 3) => ({
  items,
  pagination: { page, limit: 5, total: items.length, totalPages },
});

const leave = {
  id: 'r1',
  requestNumber: 11,
  type: 'Leave',
  status: 'Approved',
  days: 2,
  reason: 'Family',
};
const expense = {
  id: 'r2',
  requestNumber: 12,
  type: 'Expense Claim',
  status: 'Pending',
  category: 'Travel',
  amount: 300,
};
const sentBack = {
  id: 'r3',
  requestNumber: 13,
  type: 'Work From Home',
  status: 'Sent Back',
  reason: 'Internet issue',
  days: 1,
};

const renderPage = () => {
  const store = configureStore({ reducer: { auth: authReducer, ui: uiReducer } });
  store.dispatch(
    setCredentials({
      user: {
        id: 'u1',
        name: 'Alex',
        email: 'a@e.com',
        role: 'Employee',
        managerId: 'm1',
        leaveBalance: 20,
        isActive: true,
        createdAt: '',
      },
    })
  );
  render(
    <Provider store={store}>
      <MemoryRouter>
        <RequestsPage />
      </MemoryRouter>
    </Provider>
  );
  return store;
};

const toasts = (store: ReturnType<typeof renderPage>) =>
  (store.getState() as { ui: { toasts: { type: string; message: string }[] } }).ui.toasts;

describe('RequestsPage handlers and states', () => {
  let createFn: jest.Mock;
  let withdrawFn: jest.Mock;
  let mgrFn: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    createFn = jest.fn();
    withdrawFn = jest.fn();
    mgrFn = jest.fn();
    createFn.mockReturnValue({
      unwrap: jest.fn().mockResolvedValue({ id: 'r9', requestNumber: 99 }),
    });
    withdrawFn.mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) });
    mgrFn.mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) });
    (useGetMyRequestsQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: pageData([leave, expense, sentBack], 2),
    });
    (useGetLeaveBalanceQuery as jest.Mock).mockReturnValue({ data: undefined });
    (useGetRequestByIdQuery as jest.Mock).mockReturnValue({ data: undefined });
    (useCreateRequestMutation as jest.Mock).mockReturnValue([createFn, { isLoading: false }]);
    (useWithdrawRequestMutation as jest.Mock).mockReturnValue([withdrawFn]);
    (useListManagersQuery as jest.Mock).mockReturnValue({ data: undefined });
    (useGetMyManagerRequestsQuery as jest.Mock).mockReturnValue({
      data: pageData([{ id: 'x', status: 'Pending' }]),
    });
    (useCreateManagerRequestMutation as jest.Mock).mockReturnValue([
      mgrFn,
      { isLoading: false },
    ]);
  });

  it('shows skeleton while loading and error state with retry', () => {
    const refetch = jest.fn();
    (useGetMyRequestsQuery as jest.Mock).mockReturnValue({ isLoading: true });
    const { unmount } = render(
      <Provider store={configureStore({ reducer: { auth: authReducer, ui: uiReducer } })}>
        <MemoryRouter>
          <RequestsPage />
        </MemoryRouter>
      </Provider>
    );
    expect(screen.queryByText('My Requests')).not.toBeInTheDocument();
    unmount();

    (useGetMyRequestsQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      isError: true,
      refetch,
    });
    renderPage();
    expect(screen.getByText('Failed to load requests.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('renders leave and expense rows, allows withdrawal for pending and sent-back requests, and shows pending manager flag', () => {
    renderPage();
    expect(screen.getByText('2 day(s) — Family')).toBeInTheDocument();
    expect(screen.getByText('Travel — ₹300')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Withdraw' })).toHaveLength(2);
    expect(screen.getByText('pending:true')).toBeInTheDocument();
  });

  it('creates a request, selects it and toasts success; failure does not toast', async () => {
    const store = renderPage();
    fireEvent.click(screen.getByText('mock-create'));
    await waitFor(() =>
      expect(toasts(store)).toEqual([
        expect.objectContaining({ type: 'success', message: 'Request #99 raised' }),
      ])
    );
    expect(useGetRequestByIdQuery).toHaveBeenLastCalledWith('r9', { skip: false });

    const failure = { data: { error: { message: 'Rejected' } } };
    createFn.mockReturnValue({ unwrap: jest.fn().mockRejectedValue(failure) });
    await expect(mockRequestSubmit!({ type: 'Leave' })).rejects.toBe(failure);
    expect(toasts(store)).toHaveLength(1);
  });

  it('withdraws a request with success toast and swallows failures', async () => {
    const store = renderPage();
    const withdrawButtons = screen.getAllByRole('button', { name: 'Withdraw' });
    fireEvent.click(withdrawButtons[0]);
    await waitFor(() =>
      expect(toasts(store)[0]).toEqual(
        expect.objectContaining({ message: 'Request withdrawn' })
      )
    );
    expect(withdrawFn).toHaveBeenCalledWith('r2');
    fireEvent.click(withdrawButtons[1]);
    await waitFor(() => expect(withdrawFn).toHaveBeenCalledWith('r3'));

    withdrawFn.mockReturnValue({ unwrap: jest.fn().mockRejectedValue(new Error('x')) });
    fireEvent.click(withdrawButtons[0]);
    await act(async () => {});
    expect(toasts(store)).toHaveLength(2);
  });

  it('submits manager request with toast and swallows failures', async () => {
    const store = renderPage();
    fireEvent.click(screen.getByText('mock-mgr'));
    await waitFor(() =>
      expect(toasts(store)[0].message).toBe('Manager change request submitted')
    );
    expect(mgrFn).toHaveBeenCalledWith({ requestedManagerId: 'm1', reason: 'r' });

    const failure = { data: { error: { message: 'Rejected' } } };
    mgrFn.mockReturnValue({ unwrap: jest.fn().mockRejectedValue(failure) });
    await expect(mockManagerSubmit!({ requestedManagerId: 'm1', reason: 'r' })).rejects.toBe(failure);
    expect(toasts(store)).toHaveLength(1);
  });

  it('scrolls to the manager section on request', () => {
    const scroll = jest.fn();
    window.HTMLElement.prototype.scrollIntoView = scroll;
    renderPage();
    fireEvent.click(screen.getByText('mock-scroll'));
    expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth' });
  });

  it('shows detail panel with fallback approver names and audit comments', () => {
    (useGetRequestByIdQuery as jest.Mock).mockReturnValue({
      data: {
        request: {
          requestNumber: 11,
          type: 'Leave',
          reason: 'Family',
          steps: [
            { order: 1, approverName: 'Priya', status: 'Approved' },
            { order: 2, approverRole: 'HR', status: 'Pending' },
            { order: 3, status: 'Pending' },
          ],
        },
        auditTrail: [
          { id: 'a1', action: 'Raised', actorName: 'Alex', comment: 'hi' },
          { id: 'a2', action: 'Approved', actorName: 'Priya' },
        ],
      },
    });
    renderPage();
    expect(screen.getByText('Step 1: Priya — Approved')).toBeInTheDocument();
    expect(screen.getByText('Step 2: HR — Pending')).toBeInTheDocument();
    expect(screen.getByText('Step 3: Reporting Manager — Pending')).toBeInTheDocument();
    expect(screen.getByText('Raised by Alex — "hi"')).toBeInTheDocument();
    expect(screen.getByText('Approved by Priya')).toBeInTheDocument();
  });

  it('handles pagination, search debounce, sort toggle and reset', () => {
    jest.useFakeTimers();
    try {
      renderPage();
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      expect(useGetMyRequestsQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 3 })
      );

      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'abc' },
      });
      act(() => {
        jest.advanceTimersByTime(300);
      });
      expect(useGetMyRequestsQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'abc', page: 1 })
      );

      fireEvent.click(screen.getByRole('button', { name: 'Sort: Newest' }));
      expect(useGetMyRequestsQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({ sortOrder: 'asc' })
      );
      expect(screen.getByRole('button', { name: 'Sort: Oldest' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
      expect(screen.getByPlaceholderText('Search...')).toHaveValue('');
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows empty state when there are no requests', () => {
    (useGetMyRequestsQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: undefined,
    });
    renderPage();
    expect(screen.getByText('No requests found')).toBeInTheDocument();
  });
});
