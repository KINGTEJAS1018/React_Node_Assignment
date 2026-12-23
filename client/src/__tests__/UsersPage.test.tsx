import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import uiReducer from '../features/ui/uiSlice';
import { UsersPage } from '../pages/UsersPage';
import {
  useDecideManagerRequestMutation,
  useListManagerRequestsQuery,
  useListUsersQuery,
  useUpdateUserMutation,
} from '../features/users/usersApi';

jest.mock('../features/users/usersApi', () => ({
  useListUsersQuery: jest.fn(),
  useListManagerRequestsQuery: jest.fn(),
  useUpdateUserMutation: jest.fn(),
  useDecideManagerRequestMutation: jest.fn(),
}));

describe('UsersPage & UserEditForm', () => {
  it('renders users, opens edit form, and approves manager request', () => {
    const updateFn = jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) });
    const decideFn = jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) });

    (useListUsersQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        items: [
          {
            id: 'u1',
            name: 'Alex Smith',
            email: 'alex@example.com',
            role: 'Employee',
            managerId: null,
            managerName: null,
            leaveBalance: 20,
            isActive: true,
            createdAt: '',
          },
        ],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
    });
    (useListManagerRequestsQuery as jest.Mock).mockReturnValue({
      data: {
        items: [
          {
            id: 'mr1',
            employeeId: 'u1',
            employeeName: 'Alex Smith',
            employeeEmail: 'alex@example.com',
            requestedManagerId: 'm1',
            requestedManagerName: 'Priya Nair',
            reason: 'Team transfer',
            status: 'Pending',
            reviewComment: null,
            reviewedAt: null,
            createdAt: '',
          },
        ],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      },
    });
    (useUpdateUserMutation as jest.Mock).mockReturnValue([updateFn, { isLoading: false }]);
    (useDecideManagerRequestMutation as jest.Mock).mockReturnValue([decideFn]);

    const store = configureStore({ reducer: { ui: uiReducer } });
    render(
      <Provider store={store}>
        <UsersPage />
      </Provider>
    );

    expect(screen.getByText('Alex Smith', { selector: 'td' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByText('Edit User: Alex Smith')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'Manager' } });
    fireEvent.change(screen.getByLabelText('Leave Balance (days)'), { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(updateFn).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'u1', role: 'Manager', leaveBalance: 15 })
    );

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(decideFn).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'mr1', decision: 'Approved' })
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    fireEvent.change(screen.getByPlaceholderText('Comment (required to reject)'), {
      target: { value: 'No capacity' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(decideFn).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'mr1', decision: 'Rejected', comment: 'No capacity' })
    );
  });

  describe('states and handlers', () => {
    const user = {
      id: 'u1',
      name: 'Alex Smith',
      email: 'alex@example.com',
      role: 'Employee',
      managerId: 'm1',
      managerName: 'Priya Nair',
      leaveBalance: 20,
      isActive: true,
      createdAt: '',
    };
    const mgrReq = {
      id: 'mr1',
      employeeName: 'Alex Smith',
      requestedManagerName: 'Priya Nair',
      reason: 'Team transfer',
      status: 'Pending',
    };
    let updateFn: jest.Mock;
    let decideFn: jest.Mock;

    const setup = (users: unknown, reqs: unknown) => {
      (useListUsersQuery as jest.Mock).mockReturnValue({ isLoading: false, data: users });
      (useListManagerRequestsQuery as jest.Mock).mockReturnValue({ data: reqs });
      const store = configureStore({ reducer: { ui: uiReducer } });
      render(
        <Provider store={store}>
          <UsersPage />
        </Provider>
      );
      return store;
    };
    const toasts = (store: ReturnType<typeof setup>) =>
      (store.getState() as { ui: { toasts: { type: string; message: string }[] } }).ui.toasts;
    const usersPage = (page = 1) => ({
      items: [user],
      pagination: { page, limit: 10, total: 1, totalPages: 3 },
    });

    beforeEach(() => {
      updateFn = jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) });
      decideFn = jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) });
      (useUpdateUserMutation as jest.Mock).mockReturnValue([updateFn, { isLoading: false }]);
      (useDecideManagerRequestMutation as jest.Mock).mockReturnValue([decideFn]);
    });

    it('shows loading skeleton', () => {
      (useListUsersQuery as jest.Mock).mockReturnValue({ isLoading: true });
      (useListManagerRequestsQuery as jest.Mock).mockReturnValue({});
      render(
        <Provider store={configureStore({ reducer: { ui: uiReducer } })}>
          <UsersPage />
        </Provider>
      );
      expect(screen.queryByText('Users')).not.toBeInTheDocument();
    });

    it('shows error state with retry', () => {
      const refetch = jest.fn();
      (useListUsersQuery as jest.Mock).mockReturnValue({
        isLoading: false,
        isError: true,
        refetch,
      });
      (useListManagerRequestsQuery as jest.Mock).mockReturnValue({});
      render(
        <Provider store={configureStore({ reducer: { ui: uiReducer } })}>
          <UsersPage />
        </Provider>
      );
      expect(screen.getByText('Failed to load users.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
      expect(refetch).toHaveBeenCalled();
    });

    it('shows empty states and "None" manager fallback', () => {
      setup(undefined, undefined);
      expect(screen.getByText('No users found')).toBeInTheDocument();
      expect(screen.getByText('No pending requests')).toBeInTheDocument();
    });

    it('shows manager name for users and None otherwise', () => {
      setup(
        {
          items: [user, { ...user, id: 'u2', name: 'Bo', managerName: null }],
          pagination: { page: 1, limit: 10, total: 2, totalPages: 1 },
        },
        { items: [] }
      );
      expect(screen.getByRole('cell', { name: 'Priya Nair' })).toBeInTheDocument();
      expect(screen.getByRole('cell', { name: 'None' })).toBeInTheDocument();
    });

    it('saves a user, toasts and closes the edit form; cancel closes it too', async () => {
      const store = setup(usersPage(), { items: [] });
      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByText('Edit User: Alex Smith')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
      await waitFor(() =>
        expect(toasts(store)[0]).toEqual(
          expect.objectContaining({ type: 'success', message: 'User updated successfully' })
        )
      );
      await waitFor(() =>
        expect(screen.queryByText('Edit User: Alex Smith')).not.toBeInTheDocument()
      );
    });

    it('keeps the edit form open when update fails', async () => {
      updateFn.mockReturnValue({ unwrap: jest.fn().mockRejectedValue(new Error('x')) });
      const store = setup(usersPage(), { items: [] });
      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
      await waitFor(() => expect(updateFn).toHaveBeenCalled());
      await act(async () => {});
      expect(screen.getByText('Edit User: Alex Smith')).toBeInTheDocument();
      expect(toasts(store)).toHaveLength(0);
    });

    it('requires a comment to reject and toasts an error without calling the API', () => {
      const store = setup(usersPage(), { items: [mgrReq] });
      fireEvent.change(screen.getByPlaceholderText('Comment (required to reject)'), {
        target: { value: '   ' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
      expect(decideFn).not.toHaveBeenCalled();
      expect(toasts(store)[0]).toEqual({
        id: expect.any(String),
        type: 'error',
        message: 'Comment is required to reject',
      });
    });

    it('toasts on approve and reject, and swallows decision failures', async () => {
      const store = setup(usersPage(), { items: [mgrReq] });
      fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
      await waitFor(() =>
        expect(toasts(store).map((t) => t.message)).toContain('Manager request approved')
      );
      expect(decideFn).toHaveBeenCalledWith({ id: 'mr1', decision: 'Approved', comment: undefined });

      fireEvent.change(screen.getByPlaceholderText('Comment (required to reject)'), {
        target: { value: ' Busy ' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
      await waitFor(() =>
        expect(toasts(store).map((t) => t.message)).toContain('Manager request rejected')
      );
      expect(decideFn).toHaveBeenLastCalledWith({ id: 'mr1', decision: 'Rejected', comment: 'Busy' });

      decideFn.mockReturnValue({ unwrap: jest.fn().mockRejectedValue(new Error('x')) });
      fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
      await act(async () => {});
      expect(toasts(store)).toHaveLength(2);
    });

    it('paginates, debounces search and resets', () => {
      jest.useFakeTimers();
      try {
        setup(usersPage(2), { items: [] });
        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
        expect(useListUsersQuery).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3 }));

        fireEvent.change(screen.getByPlaceholderText('Search name or email...'), {
          target: { value: 'ale' },
        });
        act(() => {
          jest.advanceTimersByTime(300);
        });
        expect(useListUsersQuery).toHaveBeenLastCalledWith(
          expect.objectContaining({ search: 'ale', page: 1 })
        );

        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        expect(screen.getByPlaceholderText('Search name or email...')).toHaveValue('');
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
