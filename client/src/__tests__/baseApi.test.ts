import { store } from '../app/store';
import { authApi } from '../features/auth/authApi';
import { healthApi } from '../features/health/healthApi';
import { workflowsApi } from '../features/workflows/workflowsApi';
import { requestsApi } from '../features/requests/requestsApi';
import { usersApi } from '../features/users/usersApi';
import { delegationsApi } from '../features/delegations/delegationsApi';
import { dashboardApi } from '../features/dashboard/dashboardApi';
import { auditApi } from '../features/audit/auditApi';
import { notificationsApi } from '../features/notifications/notificationsApi';
import { setToken, getToken, clearToken } from '../utils/tokenHelper';
import { waitFor } from '@testing-library/react';
import { baseApi } from '../services/baseApi';

describe('baseApi centralized token & error handling', () => {
  beforeEach(() => {
    clearToken();
    jest.restoreAllMocks();
  });

  it('attaches token automatically and dispatches error toast on 401', async () => {
    setToken('expired-token');

    global.fetch = jest.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const req = input as Request;
      expect(req.headers.get('Authorization')).toBe('Bearer expired-token');
      return new Response(
        JSON.stringify({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Authentication token is required' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }) as jest.Mock;

    await store.dispatch(authApi.endpoints.getMe.initiate(undefined, { forceRefetch: true }));

    expect(getToken()).toBeNull();
    const toasts = store.getState().ui.toasts;
    expect(toasts.some((t) => t.message === 'Authentication token is required')).toBe(true);
  });

  it('transforms healthApi response', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { status: 'UP', server: 'UP', database: 'UP', timestamp: '2026-01-01' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as jest.Mock;

    const res = await store.dispatch(
      healthApi.endpoints.getHealth.initiate(undefined, { forceRefetch: true })
    );
    expect(res.data?.status).toBe('UP');
  });

  it('transforms workflows, requests, and users API responses', async () => {
    global.fetch = jest.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.url;
      if (
        url.includes('/requests/inbox') ||
        url.includes('/requests/all') ||
        url.includes('/delegations') ||
        url.includes('/audit') ||
        url.includes('/manager-change-requests') ||
        url.endsWith('/requests') ||
        url.includes('/requests?') ||
        url.endsWith('/users') ||
        url.includes('/users?')
      ) {
        return new Response(
          JSON.stringify({
            success: true,
            data: [],
            pagination: { page: 1, limit: 5, total: 0, totalPages: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ success: true, data: [] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as jest.Mock;

    const wf = await store.dispatch(workflowsApi.endpoints.listWorkflows.initiate());
    expect(wf.data).toEqual([]);

    const reqs = await store.dispatch(requestsApi.endpoints.getMyRequests.initiate({}));
    expect(reqs.data?.items).toEqual([]);

    const mgrs = await store.dispatch(usersApi.endpoints.listManagers.initiate());
    expect(mgrs.data).toEqual([]);

    await store.dispatch(workflowsApi.endpoints.upsertWorkflow.initiate({ requestType: 'Leave', steps: [] }));
    await store.dispatch(requestsApi.endpoints.getLeaveBalance.initiate());
    await store.dispatch(requestsApi.endpoints.getRequestById.initiate('1'));
    await store.dispatch(requestsApi.endpoints.createRequest.initiate({ type: 'Leave', reason: 'Test' }));
    await store.dispatch(requestsApi.endpoints.withdrawRequest.initiate('1'));
    await store.dispatch(usersApi.endpoints.listUsers.initiate({}));
    await store.dispatch(usersApi.endpoints.updateUser.initiate({ id: '1', role: 'Admin' }));
    await store.dispatch(usersApi.endpoints.getMyManagerRequests.initiate({}));
    await store.dispatch(usersApi.endpoints.listManagerRequests.initiate({}));
    await store.dispatch(usersApi.endpoints.createManagerRequest.initiate({ requestedManagerId: 'm1', reason: 'Test' }));
    await store.dispatch(usersApi.endpoints.decideManagerRequest.initiate({ id: '1', decision: 'Approved' }));
    await store.dispatch(requestsApi.endpoints.getInbox.initiate({}));
    await store.dispatch(requestsApi.endpoints.approveRequest.initiate({ id: '1', version: 0 }));
    await store.dispatch(requestsApi.endpoints.rejectRequest.initiate({ id: '1', comment: 'No', version: 0 }));
    await store.dispatch(requestsApi.endpoints.sendBackRequest.initiate({ id: '1', comment: 'Fix', version: 0 }));
    await store.dispatch(requestsApi.endpoints.resubmitRequest.initiate({ id: '1', payload: { type: 'Leave', reason: 'Fixed' }, version: 0 }));
    await store.dispatch(requestsApi.endpoints.cancelRequest.initiate({ id: '1', version: 0 }));
    await store.dispatch(delegationsApi.endpoints.listMyDelegations.initiate({}));
    await store.dispatch(delegationsApi.endpoints.listDelegateCandidates.initiate());
    await store.dispatch(delegationsApi.endpoints.createDelegation.initiate({ delegateId: 'u2', startDate: '2026-12-20', endDate: '2026-12-21' }));
    await store.dispatch(delegationsApi.endpoints.revokeDelegation.initiate('d1'));
    await store.dispatch(dashboardApi.endpoints.getDashboard.initiate());
    await store.dispatch(auditApi.endpoints.listAuditEntries.initiate({}));
    await store.dispatch(auditApi.endpoints.listAllRequests.initiate({}));
    await store.dispatch(notificationsApi.endpoints.listNotifications.initiate());
    await store.dispatch(notificationsApi.endpoints.markNotificationRead.initiate('n1'));
    await store.dispatch(notificationsApi.endpoints.markAllNotificationsRead.initiate());
  });

  it('falls back to status-based message when error body has no message', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({}), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as jest.Mock;

    await store.dispatch(authApi.endpoints.getMe.initiate(undefined, { forceRefetch: true }));
    expect(store.getState().ui.toasts.some((t) => t.message === 'Request failed (500)')).toBe(true);
  });

  it('reports a network error when fetch rejects', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('offline')) as jest.Mock;

    await store.dispatch(authApi.endpoints.getMe.initiate(undefined, { forceRefetch: true }));
    expect(store.getState().ui.toasts.some((t) => t.message === 'Network error')).toBe(true);
  });


  it('refetches notifications after request lifecycle and manager decisions', async () => {
    store.dispatch(baseApi.util.resetApiState());
    const notificationFetches = jest.fn();
    global.fetch = jest.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.includes('/notifications')) notificationFetches();
      const data = url.includes('/notifications') ? { items: [], unreadCount: 0 } : {};
      return new Response(JSON.stringify({ success: true, data }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as jest.Mock;

    const subscription = store.dispatch(notificationsApi.endpoints.listNotifications.initiate());
    await subscription.unwrap();
    const decisions = [
      requestsApi.endpoints.createRequest.initiate({ type: 'Leave', reason: 'One day' }),
      requestsApi.endpoints.withdrawRequest.initiate('r1'),
      requestsApi.endpoints.approveRequest.initiate({ id: 'r1', version: 1 }),
      requestsApi.endpoints.rejectRequest.initiate({ id: 'r1', comment: 'No', version: 1 }),
      requestsApi.endpoints.sendBackRequest.initiate({ id: 'r1', comment: 'Fix', version: 1 }),
      requestsApi.endpoints.resubmitRequest.initiate({
        id: 'r1', payload: { type: 'Leave', reason: 'Fixed' }, version: 2,
      }),
      requestsApi.endpoints.cancelRequest.initiate({ id: 'r1', version: 2 }),
      usersApi.endpoints.decideManagerRequest.initiate({ id: 'm1', decision: 'Approved' }),
    ];

    for (let index = 0; index < decisions.length; index += 1) {
      await store.dispatch(decisions[index]).unwrap();
      await waitFor(() => expect(notificationFetches).toHaveBeenCalledTimes(index + 2));
    }

    subscription.unsubscribe();
    store.dispatch(baseApi.util.resetApiState());
  });

  it('runs auth endpoints and unwraps their responses', async () => {
    const user = { id: 'u1', name: 'A', email: 'a@b.co', role: 'Employee' };
    global.fetch = jest.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : (input as Request).url;
      let data: unknown = { user, token: 't' };
      if (url.includes('/auth/me')) data = { user };
      if (url.includes('check-email')) data = { available: true };
      return new Response(JSON.stringify({ success: true, data }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as jest.Mock;

    const reg = await store.dispatch(
      authApi.endpoints.register.initiate({ name: 'A', email: 'a@b.co', password: 'secret1' } as never)
    );
    expect(reg).toMatchObject({ data: { user, token: 't' } });
    const login = await store.dispatch(
      authApi.endpoints.login.initiate({ email: 'a@b.co', password: 'secret1' })
    );
    expect(login).toMatchObject({ data: { token: 't' } });
    const me = await store.dispatch(authApi.endpoints.getMe.initiate(undefined, { forceRefetch: true }));
    expect(me.data).toEqual(user);
    const chk = await store.dispatch(authApi.endpoints.checkEmail.initiate('a@b.co'));
    expect(chk.data).toEqual({ available: true });
    const out = await store.dispatch(authApi.endpoints.logout.initiate());
    expect(out).not.toHaveProperty('error');
  });
});
