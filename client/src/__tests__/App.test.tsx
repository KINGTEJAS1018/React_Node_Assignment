import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { store } from '../app/store';
import App from '../App';
import { setToken, getToken, clearToken } from '../utils/tokenHelper';

describe('App integration & session handling', () => {
  beforeEach(() => {
    clearToken();
    jest.restoreAllMocks();
  });

  it('redirects to Login page on fresh load / page refresh when no in-memory token exists', async () => {
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/']}>
          <App />
        </MemoryRouter>
      </Provider>
    );

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('restores session on load when token exists and logs out', async () => {
    setToken('valid-token');

    global.fetch = jest.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.endsWith('/auth/me')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: '1',
                name: 'Alice',
                email: 'alice@example.com',
                role: 'Employee',
                managerId: null,
                isActive: true,
                createdAt: '',
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/dashboard/summary')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              role: 'Employee',
              leaveBalance: { total: 20, pending: 0, available: 20 },
              countsByStatus: {},
              recentRequests: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/notifications')) {
        return new Response(
          JSON.stringify({ success: true, data: { items: [], unreadCount: 0 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ success: true, data: { message: 'Logged out' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as jest.Mock;

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/']}>
          <App />
        </MemoryRouter>
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('Welcome, Alice')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /logout/i }));

    await waitFor(() => {
      expect(getToken()).toBeNull();
    });
  });

  it('renders 404 page for unknown routes', async () => {
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/does-not-exist']}>
          <App />
        </MemoryRouter>
      </Provider>
    );

    expect(await screen.findByText('404 — Page Not Found')).toBeInTheDocument();
  });
});
