import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import authReducer, { setCredentials } from '../features/auth/authSlice';
import uiReducer from '../features/ui/uiSlice';
import { DelegationsPage } from '../pages/DelegationsPage';
import {
  useCreateDelegationMutation,
  useListDelegateCandidatesQuery,
  useListMyDelegationsQuery,
  useRevokeDelegationMutation,
} from '../features/delegations/delegationsApi';

jest.mock('../features/delegations/delegationsApi', () => ({
  useListMyDelegationsQuery: jest.fn(),
  useListDelegateCandidatesQuery: jest.fn(),
  useCreateDelegationMutation: jest.fn(),
  useRevokeDelegationMutation: jest.fn(),
}));

describe('DelegationsPage, DelegationForm & DelegationList', () => {
  it('creates and revokes a delegation', async () => {
    const createFn = jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) });
    const revokeFn = jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) });

    (useListMyDelegationsQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        items: [
          {
            id: 'd1',
            delegatorId: 'm1',
            delegatorName: 'Priya Nair',
            delegateId: 'm2',
            delegateName: 'Rohan',
            delegateEmail: 'rohan@example.com',
            startDate: '2026-12-20',
            endDate: '2026-12-25',
            isActive: true,
          },
        ],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
    });
    (useListDelegateCandidatesQuery as jest.Mock).mockReturnValue({
      data: [{ id: 'm2', name: 'Rohan', email: 'rohan@example.com', role: 'Manager' }],
    });
    (useCreateDelegationMutation as jest.Mock).mockReturnValue([createFn, { isLoading: false }]);
    (useRevokeDelegationMutation as jest.Mock).mockReturnValue([revokeFn]);

    const store = configureStore({ reducer: { auth: authReducer, ui: uiReducer } });
    store.dispatch(
      setCredentials({
        user: {
          id: 'm1',
          name: 'Priya Nair',
          email: 'priya@example.com',
          role: 'Manager',
          managerId: null,
          leaveBalance: 20,
          isActive: true,
          createdAt: '',
        },
      })
    );

    render(
      <Provider store={store}>
        <DelegationsPage />
      </Provider>
    );

    expect(screen.getByRole('button', { name: 'Delegate Authority' })).toBeDisabled();
    fireEvent.blur(screen.getByLabelText('Delegate To'));
    expect(screen.getByText('Please select a delegate user')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Delegate To'), { target: { value: 'm2' } });
    fireEvent.blur(screen.getByLabelText('Start Date'));
    expect(screen.getByText('Start date is required')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: '2026-12-25' } });
    fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '2026-12-20' } });
    fireEvent.blur(screen.getByLabelText('End Date'));
    expect(screen.getByText('End date cannot be before start date')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delegate Authority' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: '2026-12-20' } });
    fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '2026-12-25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Delegate Authority' }));
    await waitFor(() => expect(screen.getByLabelText('Delegate To')).toHaveValue(''));

    expect(createFn).toHaveBeenCalledWith({
      delegateId: 'm2',
      startDate: '2026-12-20',
      endDate: '2026-12-25',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    expect(revokeFn).toHaveBeenCalledWith('d1');
  });

  describe('states and handlers', () => {
    const baseUser = {
      id: 'm1',
      name: 'Priya Nair',
      email: 'priya@example.com',
      role: 'Manager',
      managerId: null,
      leaveBalance: 20,
      isActive: true,
      createdAt: '',
    };
    const delegation = {
      id: 'd1',
      delegatorId: 'm1',
      delegatorName: 'Priya Nair',
      delegateId: 'm2',
      delegateName: 'Rohan',
      delegateEmail: 'rohan@example.com',
      startDate: '2026-12-20',
      endDate: '2026-12-25',
      isActive: true,
    };
    let createFn: jest.Mock;
    let revokeFn: jest.Mock;

    const setup = (role: string | null, listResult: Record<string, unknown> = {}) => {
      (useListMyDelegationsQuery as jest.Mock).mockReturnValue({
        isLoading: false,
        data: {
          items: [delegation],
          pagination: { page: 1, limit: 10, total: 1, totalPages: 2 },
        },
        ...listResult,
      });
      (useListDelegateCandidatesQuery as jest.Mock).mockReturnValue({
        data: [{ id: 'm2', name: 'Rohan', email: 'rohan@example.com', role: 'Manager' }],
      });
      const store = configureStore({ reducer: { auth: authReducer, ui: uiReducer } });
      if (role) {
        store.dispatch(setCredentials({ user: { ...baseUser, role } as never }));
      }
      render(
        <Provider store={store}>
          <DelegationsPage />
        </Provider>
      );
      return store;
    };
    const toasts = (store: ReturnType<typeof setup>) =>
      (store.getState() as { ui: { toasts: { message: string }[] } }).ui.toasts.map(
        (t) => t.message
      );
    const fillForm = () => {
      fireEvent.change(screen.getByLabelText('Delegate To'), { target: { value: 'm2' } });
      fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: '2026-12-20' } });
      fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '2026-12-25' } });
    };

    beforeEach(() => {
      createFn = jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) });
      revokeFn = jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) });
      (useCreateDelegationMutation as jest.Mock).mockReturnValue([createFn, { isLoading: false }]);
      (useRevokeDelegationMutation as jest.Mock).mockReturnValue([revokeFn]);
    });

    it('shows loading skeleton', () => {
      setup('Manager', { isLoading: true });
      expect(screen.queryByText('Approval Delegations')).not.toBeInTheDocument();
    });

    it('shows error state with retry', () => {
      const refetch = jest.fn();
      setup('Manager', { isError: true, refetch });
      fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
      expect(refetch).toHaveBeenCalled();
    });

    it('hides the form for employees', () => {
      setup('Employee');
      expect(screen.queryByRole('button', { name: 'Delegate Authority' })).not.toBeInTheDocument();
      expect(screen.getByText('Delegations')).toBeInTheDocument();
    });

    it('hides the form when logged out and handles missing data', () => {
      setup(null, { data: undefined });
      expect(screen.queryByRole('button', { name: 'Delegate Authority' })).not.toBeInTheDocument();
      expect(screen.getByText('No delegations found.')).toBeInTheDocument();
    });

    it('shows the form for HR', () => {
      setup('HR');
      expect(screen.getByRole('button', { name: 'Delegate Authority' })).toBeInTheDocument();
    });

    it('toasts on create and revoke success', async () => {
      const store = setup('Manager');
      fillForm();
      fireEvent.click(screen.getByRole('button', { name: 'Delegate Authority' }));
      await waitFor(() => expect(toasts(store)).toContain('Delegation created'));
      await waitFor(() => expect(screen.getByLabelText('Delegate To')).toHaveValue(''));

      fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
      await waitFor(() => expect(toasts(store)).toContain('Delegation revoked'));
    });

    it('does not toast when create or revoke fail', async () => {
      createFn.mockReturnValue({ unwrap: jest.fn().mockRejectedValue(new Error('x')) });
      revokeFn.mockReturnValue({ unwrap: jest.fn().mockRejectedValue(new Error('x')) });
      const store = setup('Manager');
      fillForm();
      fireEvent.click(screen.getByRole('button', { name: 'Delegate Authority' }));
      await waitFor(() => expect(createFn).toHaveBeenCalled());
      fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
      await waitFor(() => expect(revokeFn).toHaveBeenCalledWith('d1'));
      await act(async () => {});
      expect(toasts(store)).toHaveLength(0);
    });

    it('changes page through pagination', () => {
      setup('Manager');
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      expect(useListMyDelegationsQuery).toHaveBeenLastCalledWith({ page: 2, limit: 10 });
    });
  });
});
