import { baseApi } from '../../services/baseApi';
import { ApiSuccessResponse, PaginationMeta } from '../../types/api.types';
import {
  AuditEntryItem,
  CreateRequestPayload,
  LeaveBalanceSummary,
  RequestItem,
} from '../../types/request.types';

export interface MyRequestsParams {
  page?: number;
  limit?: number;
  status?: string;
  type?: string;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export const requestsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getMyRequests: builder.query<
      { items: RequestItem[]; pagination: PaginationMeta },
      MyRequestsParams
    >({
      query: (params) => ({ url: '/requests/my', params }),
      transformResponse: (res: ApiSuccessResponse<RequestItem[]>) => ({
        items: res.data,
        pagination: res.pagination!,
      }),
      providesTags: ['Requests'],
    }),
    getLeaveBalance: builder.query<LeaveBalanceSummary, void>({
      query: () => '/requests/balance',
      transformResponse: (res: ApiSuccessResponse<LeaveBalanceSummary>) => res.data,
      providesTags: ['Requests'],
    }),
    getRequestById: builder.query<
      { request: RequestItem; auditTrail: AuditEntryItem[] },
      string
    >({
      query: (id) => `/requests/${id}`,
      transformResponse: (
        res: ApiSuccessResponse<{ request: RequestItem; auditTrail: AuditEntryItem[] }>
      ) => res.data,
      providesTags: ['Requests'],
    }),
    createRequest: builder.mutation<RequestItem, CreateRequestPayload>({
      query: (body) => ({ url: '/requests', method: 'POST', body }),
      transformResponse: (res: ApiSuccessResponse<RequestItem>) => res.data,
      invalidatesTags: ['Requests'],
    }),
    withdrawRequest: builder.mutation<RequestItem, string>({
      query: (id) => ({ url: `/requests/${id}/withdraw`, method: 'POST' }),
      transformResponse: (res: ApiSuccessResponse<RequestItem>) => res.data,
      invalidatesTags: ['Requests'],
    }),
  }),
});

export const {
  useGetMyRequestsQuery,
  useGetLeaveBalanceQuery,
  useGetRequestByIdQuery,
  useCreateRequestMutation,
  useWithdrawRequestMutation,
} = requestsApi;
