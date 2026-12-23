import { baseApi } from '../../services/baseApi';
import { ApiSuccessResponse, PaginationMeta } from '../../types/api.types';
import { UserRole } from '../../types/auth.types';
import {
  AdminUser,
  ManagerChangeRequestItem,
  ManagerOption,
} from '../../types/user.types';

export const usersApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listUsers: builder.query<
      { items: AdminUser[]; pagination: PaginationMeta },
      {
        page?: number;
        limit?: number;
        search?: string;
        role?: UserRole;
        sortBy?: 'name' | 'email' | 'role' | 'leaveBalance' | 'createdAt';
        sortOrder?: 'asc' | 'desc';
      }
    >({
      query: (params) => ({ url: '/users', params }),
      transformResponse: (res: ApiSuccessResponse<AdminUser[]>) => ({
        items: res.data,
        pagination: res.pagination!,
      }),
      providesTags: ['Users'],
    }),
    listManagers: builder.query<ManagerOption[], void>({
      query: () => '/users/managers',
      transformResponse: (res: ApiSuccessResponse<ManagerOption[]>) => res.data,
      providesTags: ['Users'],
    }),
    updateUser: builder.mutation<
      AdminUser,
      { id: string; role?: UserRole; managerId?: string | null; leaveBalance?: number }
    >({
      query: ({ id, ...body }) => ({ url: `/users/${id}`, method: 'PUT', body }),
      transformResponse: (res: ApiSuccessResponse<AdminUser>) => res.data,
      invalidatesTags: ['Users'],
    }),
    getMyManagerRequests: builder.query<
      { items: ManagerChangeRequestItem[]; pagination: PaginationMeta },
      {
        page?: number;
        limit?: number;
        size?: number;
        sortBy?: 'createdAt' | 'status';
        sortOrder?: 'asc' | 'desc';
      }
    >({
      query: (params) => ({ url: '/manager-change-requests', params }),
      transformResponse: (res: ApiSuccessResponse<ManagerChangeRequestItem[]>) => ({
        items: res.data,
        pagination: res.pagination!,
      }),
      providesTags: ['ManagerRequests'],
    }),
    listManagerRequests: builder.query<
      { items: ManagerChangeRequestItem[]; pagination: PaginationMeta },
      {
        page?: number;
        limit?: number;
        size?: number;
        status?: string;
        sortBy?: 'createdAt' | 'status';
        sortOrder?: 'asc' | 'desc';
      }
    >({
      query: (params) => ({ url: '/manager-change-requests', params }),
      transformResponse: (res: ApiSuccessResponse<ManagerChangeRequestItem[]>) => ({
        items: res.data,
        pagination: res.pagination!,
      }),
      providesTags: ['ManagerRequests'],
    }),
    createManagerRequest: builder.mutation<
      ManagerChangeRequestItem,
      { requestedManagerId: string; reason: string }
    >({
      query: (body) => ({ url: '/manager-change-requests', method: 'POST', body }),
      transformResponse: (res: ApiSuccessResponse<ManagerChangeRequestItem>) => res.data,
      invalidatesTags: ['ManagerRequests'],
    }),
    decideManagerRequest: builder.mutation<
      ManagerChangeRequestItem,
      { id: string; decision: 'Approved' | 'Rejected'; comment?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/manager-change-requests/${id}/decision`,
        method: 'POST',
        body,
      }),
      transformResponse: (res: ApiSuccessResponse<ManagerChangeRequestItem>) => res.data,
      invalidatesTags: ['ManagerRequests', 'Users', 'Auth', 'Notifications'],
    }),
  }),
});

export const {
  useListUsersQuery,
  useListManagersQuery,
  useUpdateUserMutation,
  useGetMyManagerRequestsQuery,
  useListManagerRequestsQuery,
  useCreateManagerRequestMutation,
  useDecideManagerRequestMutation,
} = usersApi;
