import { render, screen, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import authReducer, { setCredentials } from '../features/auth/authSlice';
import { DashboardPage } from '../pages/DashboardPage';
import { useGetDashboardQuery } from '../features/dashboard/dashboardApi';

jest.mock('../features/dashboard/dashboardApi', () => ({
  useGetDashboardQuery: jest.fn(),
}));

describe('DashboardPage', () => {
  it('renders Employee dashboard with live counts and leave balance', () => {
    (useGetDashboardQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        role: 'Employee',
        leaveBalance: { total: 20, pending: 4, available: 16 },
        countsByStatus: { Pending: 2, Approved: 5 },
        recentRequests: [
          {
            id: 'r1',
            requestNumber: 2041,
            ownerName: 'Alex Smith',
            type: 'Leave',
            status: 'Pending',
            days: 4,
            reason: 'Family trip',
          },
        ],
      },
    });

    const store = configureStore({ reducer: { auth: authReducer } });
    store.dispatch(
      setCredentials({
        user: {
          id: 'u1',
          name: 'Alex Smith',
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
          <DashboardPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText('Pending Requests')).toBeInTheDocument();
    expect(screen.getByText('16 days')).toBeInTheDocument();
    expect(screen.getByText('#2041')).toBeInTheDocument();
  });

  it('renders Manager dashboard with pending approvals', () => {
    (useGetDashboardQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        role: 'Manager',
        leaveBalance: { total: 20, pending: 0, available: 20 },
        pendingApprovalsCount: 4,
        teamSize: 6,
        recentRequests: [],
      },
    });

    const store = configureStore({ reducer: { auth: authReducer } });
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
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText('Pending Approvals')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('Recent Team Requests')).toBeInTheDocument();
  });

  it('renders Admin/HR dashboard with org-wide totals', () => {
    (useGetDashboardQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        role: 'Admin',
        leaveBalance: { total: 20, pending: 0, available: 20 },
        totalRequests: 48,
        activeUsersCount: 25,
        countsByStatus: { Pending: 5 },
        recentRequests: [],
      },
    });

    const store = configureStore({ reducer: { auth: authReducer } });
    store.dispatch(
      setCredentials({
        user: {
          id: 'a1',
          name: 'Ada Admin',
          email: 'ada@example.com',
          role: 'Admin',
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
          <DashboardPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText('Total Requests')).toBeInTheDocument();
    expect(screen.getByText('48')).toBeInTheDocument();
    expect(screen.getByText('25')).toBeInTheDocument();
  });

  describe('role variants and states', () => {
    const makeStore = (role: string | null, name = 'Sam Lee') => {
      const store = configureStore({ reducer: { auth: authReducer } });
      if (role) {
        store.dispatch(
          setCredentials({
            user: {
              id: 'x1',
              name,
              email: 'x@example.com',
              role,
              managerId: null,
              leaveBalance: 20,
              isActive: true,
              createdAt: '',
            } as never,
          })
        );
      }
      return store;
    };
    const renderAs = (role: string | null, query: Record<string, unknown>, name?: string) => {
      (useGetDashboardQuery as jest.Mock).mockReturnValue({ isLoading: false, ...query });
      return render(
        <Provider store={makeStore(role, name)}>
          <MemoryRouter>
            <DashboardPage />
          </MemoryRouter>
        </Provider>
      );
    };

    it('renders nothing when there is no user', () => {
      const { container } = renderAs(null, { data: undefined });
      expect(container).toBeEmptyDOMElement();
    });

    it('shows skeleton while loading', () => {
      renderAs('Employee', { isLoading: true });
      expect(screen.queryByText(/Welcome/)).not.toBeInTheDocument();
    });

    it('shows error state with retry', () => {
      const refetch = jest.fn();
      renderAs('Employee', { isError: true, refetch });
      expect(screen.getByText('Failed to load dashboard.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
      expect(refetch).toHaveBeenCalled();
    });

    it('falls back to zero values for an employee without data', () => {
      renderAs('Employee', { data: undefined });
      expect(screen.getByText(/Good day, Sam/)).toHaveTextContent('0 days available');
      expect(screen.getAllByText('0')).toHaveLength(2);
      expect(screen.queryByText('Approval Inbox')).not.toBeInTheDocument();
      expect(screen.queryByText('Audit Explorer')).not.toBeInTheDocument();
      expect(screen.getByText('Recent Requests')).toBeInTheDocument();
    });

    it('falls back to zero values for a manager without data and shows the inbox link', () => {
      renderAs('Manager', { data: undefined });
      expect(screen.getByText('Pending Approvals')).toBeInTheDocument();
      expect(screen.getAllByText('0')).toHaveLength(2);
      expect(screen.getByRole('link', { name: /Open Inbox/ })).toHaveAttribute('href', '/inbox');
      expect(screen.queryByText('Audit Explorer')).not.toBeInTheDocument();
    });

    it('shows HR quick actions without workflow management and zero fallbacks', () => {
      renderAs('HR', { data: undefined });
      expect(screen.getAllByText('0')).toHaveLength(3);
      expect(screen.getByRole('link', { name: /Open Audit/ })).toHaveAttribute('href', '/audit');
      expect(screen.queryByText('Workflows & Users')).not.toBeInTheDocument();
    });

    it('shows permitted admin quick actions', () => {
      renderAs('Admin', { data: undefined });
      expect(screen.queryByRole('link', { name: /Open Inbox/ })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Open Audit/ })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Manage Workflows/ })).toHaveAttribute(
        'href',
        '/workflows'
      );
    });
  });
});
