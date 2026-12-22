import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/auth/authSlice';
import uiReducer from '../features/ui/uiSlice';
import { RegisterPage } from '../pages/RegisterPage';
import { useRegisterMutation } from '../features/auth/authApi';

jest.mock('../features/auth/authApi', () => ({
  useRegisterMutation: jest.fn(),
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
  it('validates fields and has no role or manager inputs', () => {
    (useRegisterMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }]);
    renderRegister();

    expect(screen.queryByLabelText(/role/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/manager/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    expect(screen.getByText('Name must be at least 2 characters')).toBeInTheDocument();
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: '123' } });
    fireEvent.blur(screen.getByLabelText(/password/i));
    expect(screen.getByText('Password must be at least 6 characters')).toBeInTheDocument();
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
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'secret123' } });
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
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(store.getState().auth.isAuthenticated).toBe(true);
      expect(store.getState().auth.user?.role).toBe('Employee');
    });
  });
});
