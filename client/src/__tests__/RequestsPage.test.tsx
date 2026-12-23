import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

describe('RequestsPage', () => {
  beforeEach(() => {
    (useGetLeaveBalanceQuery as jest.Mock).mockReturnValue({
      data: { total: 20, pending: 4, available: 16 },
    });
    (useGetRequestByIdQuery as jest.Mock).mockReturnValue({ data: null });
    (useCreateRequestMutation as jest.Mock).mockReturnValue([
      jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({ id: '1', requestNumber: 2041 }) }),
      { isLoading: false },
    ]);
    (useWithdrawRequestMutation as jest.Mock).mockReturnValue([
      jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) }),
    ]);
    (useListManagersQuery as jest.Mock).mockReturnValue({
      data: [{ id: 'm1', name: 'Priya Nair', email: 'priya@example.com' }],
    });
    (useGetMyManagerRequestsQuery as jest.Mock).mockReturnValue({
      data: { items: [], pagination: { page: 1, limit: 5, total: 0, totalPages: 1 } },
    });
    (useCreateManagerRequestMutation as jest.Mock).mockReturnValue([
      jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) }),
      { isLoading: false },
    ]);
  });

  it('shows no-manager prompt when user has no reporting manager', () => {
    (useGetMyRequestsQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: { items: [], pagination: { page: 1, limit: 5, total: 0, totalPages: 1 } },
    });

    const store = configureStore({ reducer: { auth: authReducer, ui: uiReducer } });
    store.dispatch(
      setCredentials({
        user: {
          id: 'u1',
          name: 'Alex',
          email: 'alex@example.com',
          role: 'Employee',
          managerId: null,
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

    expect(
      screen.getByText(/You do not have a reporting manager assigned yet/i)
    ).toBeInTheDocument();
    expect(screen.getByText('16 days')).toBeInTheDocument();
  });

  it('adapts RequestForm fields and renders MyRequests list with Withdraw', async () => {
    (useGetMyRequestsQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        items: [
          {
            id: 'r1',
            requestNumber: 2041,
            ownerId: 'u1',
            ownerName: 'Alex',
            type: 'Leave',
            status: 'Pending',
            leaveType: 'Casual',
            days: 2,
            reason: 'Family event',
            steps: [],
          },
        ],
        pagination: { page: 1, limit: 5, total: 1, totalPages: 1 },
      },
    });

    const store = configureStore({ reducer: { auth: authReducer, ui: uiReducer } });
    store.dispatch(
      setCredentials({
        user: {
          id: 'u1',
          name: 'Alex',
          email: 'alex@example.com',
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

    expect(screen.getByText('#2041')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'Pending' } });
    fireEvent.change(screen.getByLabelText('Filter by type'), { target: { value: 'Leave' } });
    fireEvent.click(screen.getByRole('button', { name: /Sort:/i }));

    fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: '2026-12-20' } });
    fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '2026-12-21' } });
    fireEvent.change(screen.getByLabelText('Reason / Details'), { target: { value: 'a' } });
    fireEvent.blur(screen.getByLabelText('Reason / Details'));
    fireEvent.change(screen.getByLabelText('Reason / Details'), { target: { value: 'Short leave' } });
    fireEvent.blur(screen.getByLabelText('Reason / Details'));
    fireEvent.click(screen.getByRole('button', { name: 'Submit Request' }));
    await waitFor(() => expect(screen.getByLabelText('Reason / Details')).toHaveValue(''));

    fireEvent.change(screen.getByLabelText('Request Type'), {
      target: { value: 'Expense Claim' },
    });
    expect(screen.getByLabelText('Amount')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit Request' })).toBeDisabled();

    fireEvent.blur(screen.getByLabelText('Expense Date'));
    expect(screen.getByText('Expense date is required')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Expense Date'), {
      target: { value: '2026-12-14' },
    });
    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: 'Travel' },
    });
    fireEvent.change(screen.getByLabelText('Amount'), {
      target: { value: '500' },
    });
    fireEvent.change(screen.getByLabelText('Reason / Details'), {
      target: { value: 'Client visit cab' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Request' }));
    await waitFor(() => expect(screen.getByLabelText('Reason / Details')).toHaveValue(''));

    expect(screen.getByRole('button', { name: 'Submit Manager Request' })).toBeDisabled();
    fireEvent.blur(screen.getByLabelText('Select Manager'));
    expect(screen.getByText('Please select a manager')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Select Manager'), {
      target: { value: 'm1' },
    });
    fireEvent.change(screen.getByLabelText('Reason'), {
      target: { value: 'Moving to Priya team' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Manager Request' }));
    await waitFor(() => expect(screen.getByLabelText('Reason')).toHaveValue(''));
  });
});
