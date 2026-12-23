import { render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import { baseApi } from '../services/baseApi';
import authReducer, { setCredentials } from '../features/auth/authSlice';
import uiReducer from '../features/ui/uiSlice';
import App from '../App';
import { User, UserRole } from '../types/auth.types';
import { useLazyGetMeQuery, useLogoutMutation } from '../features/auth/authApi';
import { setToken, getToken, clearToken } from '../utils/tokenHelper';
import { fireEvent } from '@testing-library/react';

jest.mock('../features/auth/authApi', () => ({
  useLazyGetMeQuery: jest.fn(),
  useLogoutMutation: jest.fn(),
}));
jest.mock('../features/notifications/notificationsApi', () => ({
  useListNotificationsQuery: () => ({ data: undefined }),
  useMarkNotificationReadMutation: () => [jest.fn()],
  useMarkAllNotificationsReadMutation: () => [jest.fn()],
}));

const stub = (name: string) => () => <div>{`${name} stub`}</div>;
jest.mock('../pages/HealthPage', () => ({ HealthPage: stub('Health') }));
jest.mock('../pages/LoginPage', () => ({ LoginPage: stub('Login') }));
jest.mock('../pages/RegisterPage', () => ({ RegisterPage: stub('Register') }));
jest.mock('../pages/DashboardPage', () => ({ DashboardPage: stub('Dashboard') }));
jest.mock('../pages/UnauthorizedPage', () => ({ UnauthorizedPage: stub('Unauthorized') }));
jest.mock('../pages/WorkflowsPage', () => ({ WorkflowsPage: stub('Workflows') }));
jest.mock('../pages/UsersPage', () => ({ UsersPage: stub('Users') }));
jest.mock('../pages/RequestsPage', () => ({ RequestsPage: stub('Requests') }));
jest.mock('../pages/InboxPage', () => ({ InboxPage: stub('Inbox') }));
jest.mock('../pages/RequestDetailPage', () => ({ RequestDetailPage: stub('RequestDetail') }));
jest.mock('../pages/DelegationsPage', () => ({ DelegationsPage: stub('Delegations') }));
jest.mock('../pages/AuditExplorerPage', () => ({ AuditExplorerPage: stub('Audit') }));
jest.mock('../pages/NotFoundPage', () => ({ NotFoundPage: stub('NotFound') }));
jest.mock('../pages/RoleWorkspacePage', () => ({
  RoleWorkspacePage: ({ title }: { title: string }) => <div>{title}</div>,
}));

const makeUser = (role: UserRole): User => ({
  id: '1',
  name: 'Tester',
  email: 't@x.co',
  role,
  managerId: null,
  isActive: true,
  createdAt: '',
});

const makeStore = () =>
  configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer, auth: authReducer, ui: uiReducer },
    middleware: (gdm) => gdm().concat(baseApi.middleware),
  });

const renderApp = (path: string, role?: UserRole, store = makeStore()) => {
  if (role) store.dispatch(setCredentials({ user: makeUser(role) }));
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </Provider>
  );
  return store;
};

describe('App route table', () => {
  beforeEach(() => {
    clearToken();
    (useLazyGetMeQuery as jest.Mock).mockReturnValue([jest.fn()]);
    (useLogoutMutation as jest.Mock).mockReturnValue([jest.fn()]);
  });

  it.each([
    ['/health', undefined, 'Health stub'],
    ['/login', undefined, 'Login stub'],
    ['/register', undefined, 'Register stub'],
    ['/unauthorized', undefined, 'Unauthorized stub'],
    ['/nope', undefined, 'NotFound stub'],
    ['/', 'Employee', 'Dashboard stub'],
    ['/requests', 'Employee', 'Requests stub'],
    ['/requests/42', 'Employee', 'RequestDetail stub'],
    ['/manager', 'Manager', 'Manager Workspace'],
    ['/hr', 'HR', 'HR Workspace'],
    ['/admin', 'Admin', 'Admin Workspace'],
    ['/inbox', 'Manager', 'Inbox stub'],
    ['/delegations', 'HR', 'Delegations stub'],
    ['/audit', 'Admin', 'Audit stub'],
    ['/workflows', 'Admin', 'Workflows stub'],
    ['/users', 'Admin', 'Users stub'],
  ] as Array<[string, UserRole | undefined, string]>)('renders %s for %s', async (path, role, text) => {
    renderApp(path, role);
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('redirects unauthenticated users on protected routes to login', async () => {
    renderApp('/requests');
    expect(await screen.findByText('Login stub')).toBeInTheDocument();
  });

  it('redirects users lacking the role to unauthorized', async () => {
    renderApp('/users', 'Employee');
    expect(await screen.findByText('Unauthorized stub')).toBeInTheDocument();
  });

  it('restores the session from a stored token', async () => {
    setToken('tok');
    const me = makeUser('Admin');
    const abort = jest.fn();
    const req = Object.assign(Promise.resolve(me), { unwrap: () => Promise.resolve(me), abort });
    (useLazyGetMeQuery as jest.Mock).mockReturnValue([jest.fn(() => req)]);
    const store = renderApp('/users');
    expect(await screen.findByText('Users stub')).toBeInTheDocument();
    expect(store.getState().auth.user).toEqual(me);
  });

  it('clears credentials when restoring the session fails', async () => {
    setToken('tok');
    const req = { unwrap: () => Promise.reject(new Error('401')), abort: jest.fn() };
    (useLazyGetMeQuery as jest.Mock).mockReturnValue([jest.fn(() => req)]);
    const store = renderApp('/users');
    await waitFor(() => expect(getToken()).toBeNull());
    expect(await screen.findByText('Login stub')).toBeInTheDocument();
    expect(store.getState().auth.isAuthenticated).toBe(false);
  });

  it('logs out even when the logout request fails and navigates to login', async () => {
    const logout = jest.fn(() => ({ unwrap: () => Promise.reject(new Error('fail')) }));
    (useLogoutMutation as jest.Mock).mockReturnValue([logout]);
    setToken('tok');
    const me = makeUser('Employee');
    const req = { unwrap: () => Promise.resolve(me), abort: jest.fn() };
    (useLazyGetMeQuery as jest.Mock).mockReturnValue([jest.fn(() => req)]);
    const store = renderApp('/requests', 'Employee');
    fireEvent.click(await screen.findByRole('button', { name: 'Logout' }));
    expect(await screen.findByText('Login stub')).toBeInTheDocument();
    expect(logout).toHaveBeenCalled();
    expect(getToken()).toBeNull();
    expect(store.getState().auth.user).toBeNull();
  });
});
