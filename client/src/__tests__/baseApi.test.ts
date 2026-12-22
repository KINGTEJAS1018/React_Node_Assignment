import { store } from '../app/store';
import { authApi } from '../features/auth/authApi';
import { healthApi } from '../features/health/healthApi';
import { setToken, getToken } from '../utils/tokenHelper';

describe('baseApi centralized token & error handling', () => {
  beforeEach(() => {
    sessionStorage.clear();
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
});
