import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/auth/authSlice';
import uiReducer from '../features/ui/uiSlice';
import { RegisterPage } from '../pages/RegisterPage';
import {
  useLazyCheckEmailQuery,
  useRegisterMutation,
} from '../features/auth/authApi';

jest.mock('../features/auth/authApi', () => ({
  useRegisterMutation: jest.fn(),
  useLazyCheckEmailQuery: jest.fn(),
}));

function renderRegister() {
  const store = configureStore({
    reducer: { auth: authReducer, ui: uiReducer },
  });
  return {
    store,
    ...render(
      <Provider store={store}>
        <MemoryRouter>
          <RegisterPage />
        </MemoryRouter>
      </Provider>
    ),
  };
}

describe('RegisterPage', () => {
  beforeEach(() => {
    (useLazyCheckEmailQuery as jest.Mock).mockReturnValue([
      jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({ available: true }) }),
      { isFetching: false },
    ]);
  });

  it('validates fields on blur including confirm password, checks async email, and has no role/manager inputs', async () => {
    (useRegisterMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }]);
    (useLazyCheckEmailQuery as jest.Mock).mockReturnValue([
      jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({ available: false }) }),
      { isFetching: false },
    ]);
    renderRegister();

    expect(screen.queryByLabelText(/role/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/manager/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create account/i })).toBeDisabled();

    fireEvent.blur(screen.getByLabelText(/full name/i));
    expect(screen.getByText('Name must be at least 2 characters')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'taken@example.com' } });
    fireEvent.blur(screen.getByLabelText(/email/i));
    expect(await screen.findByText('Email is already registered')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: '123' } });
    fireEvent.blur(screen.getByLabelText('Password'));
    expect(screen.getByText('Password must be at least 6 characters')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByLabelText('Confirm Password'), { target: { value: 'mismatch' } });
    fireEvent.blur(screen.getByLabelText('Confirm Password'));
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
  });

  it('maps server validation errors to form fields', async () => {
    const unwrap = jest.fn().mockRejectedValue({
      data: {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: [
            { field: 'name', message: 'Server name error' },
            { field: 'email', message: 'Server email error' },
            { field: 'password', message: 'Server password error' },
          ],
        },
      },
    });
    const registerFn = jest.fn().mockReturnValue({ unwrap });
    (useRegisterMutation as jest.Mock).mockReturnValue([registerFn, { isLoading: false }]);

    renderRegister();

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Bob' } });
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'bob@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByLabelText('Confirm Password'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText('Server name error')).toBeInTheDocument();
    expect(screen.getByText('Server email error')).toBeInTheDocument();
    expect(screen.getByText('Server password error')).toBeInTheDocument();
  });

  it('registers valid employee and updates auth store', async () => {
    const unwrap = jest.fn().mockResolvedValue({
      token: 'jwt-token',
      user: {
        id: '1',
        name: 'Bob',
        email: 'bob@example.com',
        role: 'Employee',
        managerId: null,
        isActive: true,
        createdAt: '',
      },
    });
    const registerFn = jest.fn().mockReturnValue({ unwrap });
    (useRegisterMutation as jest.Mock).mockReturnValue([registerFn, { isLoading: false }]);

    const { store } = renderRegister();

    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: 'Bob' },
    });
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'bob@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'secret123' },
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(store.getState().auth.isAuthenticated).toBe(true);
      expect(store.getState().auth.user?.role).toBe('Employee');
    });
  });
});
