import { baseApi } from '../../services/baseApi';
import { ApiSuccessResponse } from '../../types/api.types';
import { AuthResponse, LoginPayload, RegisterPayload, User } from '../../types/auth.types';

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    register: builder.mutation<AuthResponse, RegisterPayload>({
      query: (body) => ({
        url: '/auth/register',
        method: 'POST',
        body,
      }),
      transformResponse: (res: ApiSuccessResponse<AuthResponse>) => res.data,
    }),
    login: builder.mutation<AuthResponse, LoginPayload>({
      query: (body) => ({
        url: '/auth/login',
        method: 'POST',
        body,
      }),
      transformResponse: (res: ApiSuccessResponse<AuthResponse>) => res.data,
    }),
    logout: builder.mutation<{ message: string }, void>({
      query: () => ({
        url: '/auth/logout',
        method: 'POST',
      }),
      transformResponse: (res: ApiSuccessResponse<{ message: string }>) => res.data,
    }),
    getMe: builder.query<User, void>({
      query: () => '/auth/me',
      transformResponse: (res: ApiSuccessResponse<{ user: User }>) => res.data.user,
      providesTags: ['Auth'],
    }),
    checkEmail: builder.query<{ available: boolean }, string>({
      query: (email) => ({ url: '/auth/check-email', params: { email } }),
      transformResponse: (res: ApiSuccessResponse<{ available: boolean }>) => res.data,
    }),
  }),
});

export const {
  useRegisterMutation,
  useLoginMutation,
  useLogoutMutation,
  useLazyGetMeQuery,
  useLazyCheckEmailQuery,
} = authApi;
