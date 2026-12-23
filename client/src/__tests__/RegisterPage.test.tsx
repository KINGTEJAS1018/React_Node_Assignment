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

  const fillValid = () => {
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Bob' } });
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'bob@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByLabelText('Confirm Password'), { target: { value: 'secret123' } });
  };

  it('shows the in-progress label while creating the account', () => {
    (useRegisterMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: true }]);
    renderRegister();
    expect(screen.getByRole('button', { name: 'Creating account...' })).toBeDisabled();
  });

  it('shows an availability status and disables submit while checking the email', () => {
    (useRegisterMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }]);
    (useLazyCheckEmailQuery as jest.Mock).mockReturnValue([jest.fn(), { isFetching: true }]);
    renderRegister();
    fillValid();
    expect(screen.getByRole('status')).toHaveTextContent('Checking email availability...');
    expect(screen.getByRole('button', { name: /create account/i })).toBeDisabled();
  });

  it('shows a sync error on email blur without calling the availability check', () => {
    const checkFn = jest.fn();
    (useRegisterMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }]);
    (useLazyCheckEmailQuery as jest.Mock).mockReturnValue([checkFn, { isFetching: false }]);
    renderRegister();
    fireEvent.blur(screen.getByLabelText(/email/i));
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(checkFn).not.toHaveBeenCalled();
  });

  it('clears the email error when the address is available and tolerates check failures', async () => {
    const checkFn = jest
      .fn()
      .mockReturnValueOnce({ unwrap: jest.fn().mockResolvedValue({ available: false }) })
      .mockReturnValueOnce({ unwrap: jest.fn().mockResolvedValue({ available: true }) })
      .mockReturnValue({ unwrap: jest.fn().mockRejectedValue(new Error('net')) });
    (useRegisterMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }]);
    (useLazyCheckEmailQuery as jest.Mock).mockReturnValue([checkFn, { isFetching: false }]);
    renderRegister();
    const email = screen.getByLabelText(/email/i);

    fireEvent.change(email, { target: { value: ' bob@example.com ' } });
    fireEvent.blur(email);
    expect(await screen.findByText('Email is already registered')).toBeInTheDocument();
    expect(checkFn).toHaveBeenCalledWith('bob@example.com');

    fireEvent.blur(email);
    await waitFor(() =>
      expect(screen.queryByText('Email is already registered')).not.toBeInTheDocument()
    );

    fireEvent.blur(email);
    await waitFor(() => expect(checkFn).toHaveBeenCalledTimes(3));
    expect(screen.queryByText('Email is already registered')).not.toBeInTheDocument();
  });


  it('ignores stale email availability responses after the address changes', async () => {
    let resolveOld: ((result: { available: boolean }) => void) | undefined;
    let resolveCurrent: ((result: { available: boolean }) => void) | undefined;
    const oldRequest = {
      unwrap: () => new Promise<{ available: boolean }>((resolve) => { resolveOld = resolve; }),
      abort: jest.fn(),
    };
    const currentRequest = {
      unwrap: () => new Promise<{ available: boolean }>((resolve) => { resolveCurrent = resolve; }),
      abort: jest.fn(),
    };
    const checkFn = jest.fn().mockReturnValueOnce(oldRequest).mockReturnValueOnce(currentRequest);
    (useRegisterMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }]);
    (useLazyCheckEmailQuery as jest.Mock).mockReturnValue([checkFn, { isFetching: false }]);
    renderRegister();
    fillValid();
    const email = screen.getByLabelText(/email/i);
    fireEvent.change(email, { target: { value: 'old@example.com' } });
    fireEvent.blur(email);
    fireEvent.change(email, { target: { value: 'current@example.com' } });
    expect(oldRequest.abort).toHaveBeenCalled();
    fireEvent.blur(email);

    resolveCurrent?.({ available: false });
    expect(await screen.findByText('Email is already registered')).toBeInTheDocument();
    resolveOld?.({ available: true });
    await waitFor(() => expect(checkFn).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Email is already registered')).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toHaveValue('current@example.com');
  });

  it('aborts an availability request when registration unmounts', () => {
    const request = { unwrap: () => new Promise<{ available: boolean }>(() => {}), abort: jest.fn() };
    (useRegisterMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }]);
    (useLazyCheckEmailQuery as jest.Mock).mockReturnValue([
      jest.fn().mockReturnValue(request),
      { isFetching: false },
    ]);
    const { unmount } = renderRegister();
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'person@example.com' } });
    fireEvent.blur(screen.getByLabelText(/email/i));
    unmount();
    expect(request.abort).toHaveBeenCalled();
  });

  it('does not submit when the form is invalid', () => {
    const registerFn = jest.fn();
    (useRegisterMutation as jest.Mock).mockReturnValue([registerFn, { isLoading: false }]);
    renderRegister();
    fireEvent.submit(screen.getByRole('button', { name: /create account/i }).closest('form')!);
    expect(registerFn).not.toHaveBeenCalled();
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Name must be at least 2 characters')).toBeInTheDocument();
  });

  it('does not submit when the email is known to be taken', async () => {
    const registerFn = jest.fn();
    (useRegisterMutation as jest.Mock).mockReturnValue([registerFn, { isLoading: false }]);
    (useLazyCheckEmailQuery as jest.Mock).mockReturnValue([
      jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({ available: false }) }),
      { isFetching: false },
    ]);
    renderRegister();
    fillValid();
    fireEvent.blur(screen.getByLabelText(/email/i));
    await screen.findByText('Email is already registered');
    fireEvent.submit(screen.getByRole('button', { name: /create account/i }).closest('form')!);
    expect(registerFn).not.toHaveBeenCalled();
  });

  it('revalidates confirm password when the password is blurred', () => {
    (useRegisterMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }]);
    renderRegister();
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByLabelText('Confirm Password'), { target: { value: 'other' } });
    fireEvent.blur(screen.getByLabelText('Password'));
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
  });

  it('trims input and ignores failures without details or with unknown fields', async () => {
    const unwrap = jest
      .fn()
      .mockRejectedValueOnce({ status: 500 })
      .mockRejectedValueOnce({ data: { error: { details: [{ field: 'x', message: 'Nope' }] } } });
    const registerFn = jest.fn().mockReturnValue({ unwrap });
    (useRegisterMutation as jest.Mock).mockReturnValue([registerFn, { isLoading: false }]);
    const { store } = renderRegister();
    fillValid();
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: ' Bob ' } });

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    await waitFor(() => expect(unwrap).toHaveBeenCalledTimes(1));
    expect(registerFn).toHaveBeenCalledWith({
      name: 'Bob',
      email: 'bob@example.com',
      password: 'secret123',
    });

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    await waitFor(() => expect(unwrap).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('Nope')).not.toBeInTheDocument();
    expect(store.getState().auth.isAuthenticated).toBe(false);
  });
});
