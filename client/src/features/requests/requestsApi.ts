import { baseApi } from '../../services/baseApi';
import { ApiSuccessResponse, PaginationMeta } from '../../types/api.types';
import {
  CreateRequestPayload,
  LeaveBalanceSummary,
  RequestDetailResponse,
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
      query: (params) => ({ url: '/requests', params }),
      transformResponse: (res: ApiSuccessResponse<RequestItem[]>) => ({
        items: res.data,
        pagination: res.pagination!,
      }),
      providesTags: ['Requests'],
    }),
    getInbox: builder.query<
      { items: RequestItem[]; pagination: PaginationMeta },
      MyRequestsParams
    >({
      query: (params) => ({ url: '/requests/inbox', params }),
      transformResponse: (res: ApiSuccessResponse<RequestItem[]>) => ({
        items: res.data,
        pagination: res.pagination!,
      }),
      providesTags: ['Inbox'],
    }),
    getLeaveBalance: builder.query<LeaveBalanceSummary, void>({
      query: () => '/leave-balance',
      transformResponse: (res: ApiSuccessResponse<LeaveBalanceSummary>) => res.data,
      providesTags: ['Requests'],
    }),
    getRequestById: builder.query<RequestDetailResponse, string>({
      query: (id) => `/requests/${id}`,
      transformResponse: (res: ApiSuccessResponse<RequestDetailResponse>) => res.data,
      providesTags: ['Requests', 'Inbox'],
    }),
    createRequest: builder.mutation<RequestItem, CreateRequestPayload>({
      query: (body) => ({ url: '/requests', method: 'POST', body }),
      transformResponse: (res: ApiSuccessResponse<RequestItem>) => res.data,
      invalidatesTags: ['Requests', 'Inbox', 'Notifications'],
    }),
    withdrawRequest: builder.mutation<RequestItem, string>({
      query: (id) => ({ url: `/requests/${id}/withdraw`, method: 'POST' }),
      transformResponse: (res: ApiSuccessResponse<RequestItem>) => res.data,
      invalidatesTags: ['Requests', 'Inbox', 'Notifications'],
    }),
    approveRequest: builder.mutation<RequestItem, { id: string; version?: number }>({
      query: ({ id, version }) => ({
        url: `/requests/${id}/actions`,
        method: 'POST',
        body: { action: 'approve', version },
      }),
      transformResponse: (res: ApiSuccessResponse<RequestItem>) => res.data,
      invalidatesTags: ['Requests', 'Inbox', 'Notifications'],
    }),
    rejectRequest: builder.mutation<
      RequestItem,
      { id: string; comment: string; version?: number }
    >({
      query: ({ id, comment, version }) => ({
        url: `/requests/${id}/actions`,
        method: 'POST',
        body: { action: 'reject', comment, version },
      }),
      transformResponse: (res: ApiSuccessResponse<RequestItem>) => res.data,
      invalidatesTags: ['Requests', 'Inbox', 'Notifications'],
    }),
    sendBackRequest: builder.mutation<
      RequestItem,
      { id: string; comment: string; version?: number }
    >({
      query: ({ id, comment, version }) => ({
        url: `/requests/${id}/actions`,
        method: 'POST',
        body: { action: 'send-back', comment, version },
      }),
      transformResponse: (res: ApiSuccessResponse<RequestItem>) => res.data,
      invalidatesTags: ['Requests', 'Inbox', 'Notifications'],
    }),
    resubmitRequest: builder.mutation<
      RequestItem,
      { id: string; payload: CreateRequestPayload; version?: number }
    >({
      query: ({ id, payload, version }) => ({
        url: `/requests/${id}`,
        method: 'PUT',
        body: { ...payload, version },
      }),
      transformResponse: (res: ApiSuccessResponse<RequestItem>) => res.data,
      invalidatesTags: ['Requests', 'Inbox', 'Notifications'],
    }),
    cancelRequest: builder.mutation<RequestItem, { id: string; version?: number }>({
      query: ({ id, version }) => ({
        url: `/requests/${id}/cancel`,
        method: 'POST',
        body: { version },
      }),
      transformResponse: (res: ApiSuccessResponse<RequestItem>) => res.data,
      invalidatesTags: ['Requests', 'Inbox', 'Notifications'],
    }),
  }),
});

export const {
  useGetMyRequestsQuery,
  useGetInboxQuery,
  useGetLeaveBalanceQuery,
  useGetRequestByIdQuery,
  useCreateRequestMutation,
  useWithdrawRequestMutation,
  useApproveRequestMutation,
  useRejectRequestMutation,
  useSendBackRequestMutation,
  useResubmitRequestMutation,
  useCancelRequestMutation,
} = requestsApi;
