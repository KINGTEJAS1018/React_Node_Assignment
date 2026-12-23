import { store } from '../app/store';
import { usersApi } from '../features/users/usersApi';

describe('usersApi server contract', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockImplementation(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: {},
          pagination: { page: 2, limit: 10, total: 0, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as jest.Mock;
  });

  it('sends role and sorting for users, manager-request pagination/sort, and the decision route', async () => {
    await store.dispatch(
      usersApi.endpoints.listUsers.initiate(
        { page: 2, limit: 10, role: 'Manager', sortBy: 'name', sortOrder: 'asc' },
        { forceRefetch: true }
      )
    );
    await store.dispatch(
      usersApi.endpoints.listManagerRequests.initiate(
        { page: 2, size: 10, status: 'Pending', sortBy: 'createdAt', sortOrder: 'desc' },
        { forceRefetch: true }
      )
    );
    await store.dispatch(
      usersApi.endpoints.decideManagerRequest.initiate(
        { id: 'mcr-1', decision: 'Approved', comment: 'Reviewed' }
      )
    );

    const requests = (global.fetch as jest.Mock).mock.calls.map(([input]) => input as Request);
    expect(new URL(requests[0].url).searchParams.get('role')).toBe('Manager');
    expect(new URL(requests[0].url).searchParams.get('sortBy')).toBe('name');
    expect(new URL(requests[0].url).searchParams.get('sortOrder')).toBe('asc');
    expect(new URL(requests[1].url).searchParams.get('page')).toBe('2');
    expect(new URL(requests[1].url).searchParams.get('size')).toBe('10');
    expect(new URL(requests[1].url).searchParams.get('sortBy')).toBe('createdAt');
    expect(requests[2].url).toContain('/manager-change-requests/mcr-1/decision');
    expect(requests[2].method).toBe('POST');
    expect(JSON.parse(requests[2].body || '{}')).toEqual({ decision: 'Approved', comment: 'Reviewed' });
  });
});
