import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/auth/authSlice';
import uiReducer from '../features/ui/uiSlice';
import { LoginPage } from '../pages/LoginPage';
import { useLoginMutation } from '../features/auth/authApi';

jest.mock('../features/auth/authApi', () => ({
  useLoginMutation: jest.fn(),
}));

function renderLogin() {
  const store = configureStore({
    reducer: { auth: authReducer, ui: uiReducer },
  });
  return {
    store,
    ...render(
      <Provider store={store}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </Provider>
    ),
  };
}

describe('LoginPage', () => {
  it('disables submit until valid, toggles password visibility, and validates on blur', () => {
    (useLoginMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }]);
    renderLogin();

    const submitBtn = screen.getByRole('button', { name: /sign in/i });
    expect(submitBtn).toBeDisabled();

    fireEvent.blur(screen.getByLabelText(/email/i));
    expect(screen.getByText('Email is required')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'invalid-email' },
    });
    fireEvent.blur(screen.getByLabelText(/email/i));
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();

    const pwdInput = screen.getByLabelText('Password') as HTMLInputElement;
    expect(pwdInput.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(pwdInput.type).toBe('text');
  });

  it('maps server validation errors to form fields', async () => {
    const unwrap = jest.fn().mockRejectedValue({
      data: {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: [
            { field: 'email', message: 'Server email error' },
            { field: 'password', message: 'Server password error' },
          ],
        },
      },
    });
    const loginFn = jest.fn().mockReturnValue({ unwrap });
    (useLoginMutation as jest.Mock).mockReturnValue([loginFn, { isLoading: false }]);

    renderLogin();

    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Server email error')).toBeInTheDocument();
    expect(screen.getByText('Server password error')).toBeInTheDocument();
  });

  it('submits valid credentials and stores session', async () => {
    const unwrap = jest.fn().mockResolvedValue({
      token: 'jwt-token',
      user: {
        id: '1',
        name: 'Alice',
        email: 'alice@example.com',
        role: 'Employee',
        managerId: null,
        isActive: true,
        createdAt: '',
      },
    });
    const loginFn = jest.fn().mockReturnValue({ unwrap });
    (useLoginMutation as jest.Mock).mockReturnValue([loginFn, { isLoading: false }]);

    const { store } = renderLogin();

    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(store.getState().auth.isAuthenticated).toBe(true);
      expect(store.getState().auth.user?.email).toBe('alice@example.com');
    });
  });
});
