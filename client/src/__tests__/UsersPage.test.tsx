import { render, screen, fireEvent } from '@testing-library/react';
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
});
