import { render, screen, fireEvent } from '@testing-library/react';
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
  it('creates and revokes a delegation', () => {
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

    expect(createFn).toHaveBeenCalledWith({
      delegateId: 'm2',
      startDate: '2026-12-20',
      endDate: '2026-12-25',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    expect(revokeFn).toHaveBeenCalledWith('d1');
  });
});
