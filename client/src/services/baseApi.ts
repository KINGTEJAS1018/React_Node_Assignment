import {
  BaseQueryFn,
  FetchArgs,
  FetchBaseQueryError,
  createApi,
  fetchBaseQuery,
} from '@reduxjs/toolkit/query/react';
import { env } from '../config/env';
import { ApiErrorResponse } from '../types/api.types';
import { getToken } from '../utils/tokenHelper';
import { clearCredentials } from '../features/auth/authSlice';
import { showToast } from '../features/ui/uiSlice';

const rawBaseQuery = fetchBaseQuery({
  baseUrl: env.apiBaseUrl,
  prepareHeaders: (headers) => {
    const token = getToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  },
});

const baseQueryWithErrorHandling: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  const result = await rawBaseQuery(args, api, extraOptions);

  if (result.error) {
    const data = result.error.data as Partial<ApiErrorResponse> | undefined;
    const message =
      data?.error?.message ||
      (typeof result.error.status === 'number'
        ? `Request failed (${result.error.status})`
        : 'Network error');

    if (result.error.status === 401) {
      api.dispatch(clearCredentials());
    }

    api.dispatch(showToast({ type: 'error', message }));
  }

  return result;
};

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithErrorHandling,
  tagTypes: [
    'Health',
    'Auth',
    'Workflows',
    'Requests',
    'Inbox',
    'Users',
    'ManagerRequests',
    'Delegations',
    'Dashboard',
    'Audit',
    'Notifications',
  ],
  endpoints: () => ({}),
});
